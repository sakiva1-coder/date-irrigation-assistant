import { inferAreaDefaults } from '../data/defaultConfig.js';
import { fetchPhytechDatePlots, fetchPhytechPlotTensiometer } from './phytechService.js';

let controlCache = null;
let controlCacheAt = 0;
const CONTROL_TTL_MS = 20 * 60 * 1000;

function round1(n) {
  return Math.round(n * 10) / 10;
}

function getTargetDepthKey(plot) {
  const depthsMap = plot.latestDepthsCb || {};
  if (typeof depthsMap['60'] === 'number') return '60';
  const available = Object.entries(depthsMap)
    .map(([k, v]) => [Number(k), v])
    .filter(([k, v]) => Number.isFinite(k) && typeof v === 'number' && Number.isFinite(v));
  if (!available.length) return null;
  available.sort((a, b) => Math.abs(a[0] - 60) - Math.abs(b[0] - 60));
  return String(available[0][0]);
}

function analyzePlotHistory(plot, detail) {
  const depthKey = getTargetDepthKey(plot) || '60';
  const fieldKey = `d_${depthKey}`;
  const hourly = Array.isArray(detail?.hourlySeries) ? detail.hourlySeries : [];
  const dailyStrip = Array.isArray(detail?.dailyStrip) ? detail.dailyStrip : [];

  // Extract valid 60cm (or closest depth) points from past 7 days
  const nowIso = new Date().toISOString().slice(0, 10);
  const validPoints = hourly
    .filter((pt) => pt?.ts && pt.ts.slice(0, 10) <= nowIso && typeof pt[fieldKey] === 'number')
    .sort((a, b) => a.ts.localeCompare(b.ts));

  let startAvgCb = null;
  let endAvgCb = null;
  let trendDeltaCb = null;
  let trendDirection = 'unknown';
  let trendLabel = 'אין מספיק נתונים';

  if (validPoints.length >= 6) {
    const sliceSize = Math.min(24, Math.floor(validPoints.length / 3));
    const startSlice = validPoints.slice(0, sliceSize);
    const endSlice = validPoints.slice(-sliceSize);
    startAvgCb = round1(startSlice.reduce((s, p) => s + p[fieldKey], 0) / startSlice.length);
    endAvgCb = round1(endSlice.reduce((s, p) => s + p[fieldKey], 0) / endSlice.length);
    trendDeltaCb = round1(endAvgCb - startAvgCb);

    if (trendDeltaCb <= -2) {
      trendDirection = 'falling';
      trendLabel = `יורד (${trendDeltaCb} CB — מתרטב)`;
    } else if (trendDeltaCb >= 2) {
      trendDirection = 'rising';
      trendLabel = `עולה (+${trendDeltaCb} CB — מתייבש)`;
    } else {
      trendDirection = 'stable';
      trendLabel = `יציב (${trendDeltaCb >= 0 ? '+' : ''}${trendDeltaCb} CB)`;
    }
  }

  // Check irrigation events in last 7 days & pre-irrigation CB
  const irrigDays = dailyStrip.filter((d) => !d.isFuture && typeof d.actualMm === 'number' && d.actualMm > 0.5);
  const irrigEvents = [];
  let saturatedIrrigCount = 0;

  for (const day of irrigDays) {
    // Use only the hour immediately before a verified opening.
    const dayPoints = validPoints.filter((pt) => pt.ts.startsWith(day.date));
    const firstIrrigIdx = dayPoints.findIndex((pt) => pt.irrigationPulse === 1 || pt.irrigating || (typeof pt.valveKpa === 'number' && pt.valveKpa > 20));
    let preCb = null;
    if (firstIrrigIdx >= 0) {
      const first = dayPoints[firstIrrigIdx];
      const previous = validPoints[validPoints.indexOf(first)-1];
      if (previous?.irrigationPulse === 0 && Date.parse(first.ts)-Date.parse(previous.ts)===3600000)
        preCb = round1(previous[fieldKey]);
    }

    const isSaturated = preCb !== null && preCb < 15;
    if (isSaturated) saturatedIrrigCount++;

    irrigEvents.push({
      date: day.date,
      amountMm: round1(day.actualMm),
      preCb,
      isSaturated,
    });
  }

  return {
    usedDepth: Number(depthKey),
    startAvgCb,
    endAvgCb,
    trendDeltaCb,
    trendDirection,
    trendLabel,
    irrigEvents,
    saturatedIrrigCount,
  };
}

export async function getPhytechControlReport(regions, customNamesFromEvap, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && controlCache && now - controlCacheAt < CONTROL_TTL_MS) {
    return controlCache;
  }

  const phytech = await fetchPhytechDatePlots();
  if (!phytech.connected) {
    return {
      connected: false,
      webUrl: phytech.webUrl,
      error: phytech.error,
      generatedAt: new Date().toISOString(),
      summary: { total: 0, saturated: 0, dry: 0, ok: 0, sensorIssue: 0 },
      plots: [],
    };
  }

  const plots = phytech.plots;
  const detailsMap = new Map();

  // Fetch 1W tensiometer + irrigation details in batches of 3 to respect Phytech concurrency
  const tensPlots = plots.filter((p) => p.hasTensiometer);
  for (let i = 0; i < tensPlots.length; i += 3) {
    const batch = tensPlots.slice(i, i + 3);
    const results = await Promise.allSettled(
      batch.map(async (p) => {
        const d = await fetchPhytechPlotTensiometer(p.plotId, p.areaId, '1W');
        return { key: `${p.areaId}:${p.plotId}`, detail: d };
      })
    );
    for (const r of results) {
      if (r.status === 'fulfilled') {
        detailsMap.set(r.value.key, r.value.detail);
      }
    }
  }

  const analyzed = plots.map((plot) => {
    const displayAreaName = phytech.customNames.areas?.[plot.areaId] || plot.areaName;
    const displayPlotName = phytech.customNames.plots?.[plot.plotId] || plot.plotName;
    const inferred = inferAreaDefaults(displayAreaName, plot.clientName);
    const regionRec = regions.find((r) => r.station === inferred.station) || null;

    const depthKey = getTargetDepthKey(plot);
    const cb60 = depthKey ? round1(plot.latestDepthsCb[depthKey]) : typeof plot.latestCb === 'number' ? round1(plot.latestCb) : null;

    const detail = detailsMap.get(`${plot.areaId}:${plot.plotId}`) || null;
    const hist = detail ? analyzePlotHistory(plot, detail) : null;

    const actualWeeklyMm = typeof plot.weeklyIrrigMm === 'number' ? round1(plot.weeklyIrrigMm) : 0;
    const regionWeeklyRecMm = regionRec?.weeklyRecMm ?? null;

    let verdict = 'ok';
    let verdictLabel = 'תקין — המשך כרגיל';
    let sundayNote = 'השקיה מאוזנת והקרקע סביב היעד (~20 CB).';

    if (!plot.hasTensiometer || cb60 === null) {
      verdict = 'sensor_issue';
      verdictLabel = 'אין חיישן פעיל';
      sundayNote = 'אין קריאת טנסיומטר זמינה לחלקה זו.';
    } else if (plot.valveWarning) {
      verdict = 'sensor_issue';
      verdictLabel = 'חיישן מגוף לא משדר';
      sundayNote = `${plot.valveWarning.detail || plot.valveWarning.title} — לא ניתן לאמת השקיה בפועל.`;
    } else if ((hist && hist.saturatedIrrigCount > 0) || cb60 < 15 || (hist?.trendDirection === 'falling' && cb60 < 18)) {
      verdict = 'saturated';
      verdictLabel = 'קריאה רטובה';
      if (hist && hist.saturatedIrrigCount > 0) {
        sundayNote = `היו ${hist.saturatedIrrigCount} השקיות על קרקע רוויה (<15 CB). בדוק את תגובת העומק בתכנון השבועי.`;
      } else {
        sundayNote = `הקרקע ב-${depthKey || 60} ס"מ רטובה (${cb60} CB${hist?.trendDirection === 'falling' ? ' ובמגמת ירידה' : ''}). שקול להפחית או לרווח.`;
      }
    } else if (cb60 > 25 || (hist?.trendDirection === 'rising' && cb60 >= 22)) {
      verdict = 'dry';
      verdictLabel = 'מגמת ייבוש';
      sundayNote = `חיישן ${depthKey || 60} ס"מ על ${cb60} CB${hist?.trendDirection === 'rising' ? ` (${hist.trendLabel})` : ''}. בדוק את מועד הפתיחה בתכנון השבועי.`;
    } else {
      verdict = 'ok';
      verdictLabel = 'תקין — סביב 20 CB';
      sundayNote = `חיישן ${depthKey || 60} ס"מ על ${cb60} CB (${hist?.trendLabel || 'יציב'}). המשך לפי טבלת ההתאדות.`;
    }

    return {
      plotId: plot.plotId,
      plotName: displayPlotName,
      areaId: plot.areaId,
      areaName: displayAreaName,
      regionLabel: inferred.regionLabel,
      station: inferred.station,
      variety: plot.variety,
      areaDunam: plot.areaDunam,
      cb60,
      usedDepth: depthKey ? Number(depthKey) : 60,
      actualWeeklyMm,
      regionWeeklyRecMm,
      trendDirection: hist?.trendDirection || 'unknown',
      trendLabel: hist?.trendLabel || '—',
      saturatedIrrigCount: hist?.saturatedIrrigCount || 0,
      irrigEvents: hist?.irrigEvents || [],
      verdict,
      verdictLabel,
      sundayNote,
      tensiometerWarning: plot.tensiometerWarning || null,
      valveWarning: plot.valveWarning || null,
    };
  });

  const summary = {
    total: analyzed.length,
    saturated: analyzed.filter((p) => p.verdict === 'saturated').length,
    dry: analyzed.filter((p) => p.verdict === 'dry').length,
    ok: analyzed.filter((p) => p.verdict === 'ok').length,
    sensorIssue: analyzed.filter((p) => p.verdict === 'sensor_issue').length,
  };

  const result = {
    connected: true,
    webUrl: phytech.webUrl,
    error: null,
    generatedAt: new Date().toISOString(),
    summary,
    plots: analyzed,
  };

  controlCache = result;
  controlCacheAt = now;
  return result;
}
