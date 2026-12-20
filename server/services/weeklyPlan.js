import { inferAreaDefaults, REGIONS_NORTH_TO_SOUTH } from '../data/defaultConfig.js';
import { getKcForDate } from './recommendationEngine.js';

const hour = 3600000;
const time = (ts) => Date.parse(ts.replace(' ', 'T') + 'Z') / hour; // local civil hours
const date = (h) => new Date(h * hour).toISOString().slice(0, 10);
const round = (x) => Math.round(x * 10) / 10;
const valid = Number.isFinite;
const sum = (xs) => xs.reduce((s, n) => s + n, 0);
const median = (xs) => {
  const a = xs.filter(valid).sort((a, b) => a - b);
  return a.length ? round((a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2) : null;
};

export function week(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' }).format(now);
  const start = Date.parse(today) / hour - new Date(today).getUTCDay() * 24;
  const dates = Array.from({ length: 7 }, (_, i) => date(start + i * 24));
  return { today, start, dates, past: dates.map((d) => date(Date.parse(d) / hour - 168)) };
}

export function cycles(points, daily, key, deep, target) {
  const events = [];
  for (const p of points) {
    if (p.irrigationPulse !== 1) continue;
    const prev = events.at(-1);
    if (prev && prev.end === p.h) prev.end++;
    else events.push({ start: p.h, end: p.h + 1, ts: p.ts });
  }
  const owners = new Map();
  for (const e of events) {
    e.days = [...new Set(Array.from({ length: e.end - e.start }, (_, i) => date(e.start + i)))];
    for (const d of e.days) owners.set(d, (owners.get(d) || 0) + 1);
  }
  for (const [i, e] of events.entries()) {
    const before = points.find((p) => p.h === e.start - 1 && p.irrigationPulse === 0);
    const next = events[i + 1]?.start ?? Infinity;
    const after = points.filter((p) => p.h >= e.end && p.h < next && p.h < e.end + 240);
    const response = after.filter((p) => p.h < e.end + 12);
    const minimum = (k) => {
      const values = response.map((p) => p[k]).filter(valid);
      return values.length >= 3 ? Math.min(...values) : null;
    };
    e.pre = before?.[key] ?? null;
    e.low = minimum(key);
    e.deepPre = before?.[deep] ?? null;
    e.deepLow = minimum(deep);
    e.mm = e.days.every((d) => owners.get(d) === 1 && valid(daily[d]?.actualMm))
      ? round(sum(e.days.map((d) => daily[d].actualMm)))
      : null;
    const lowIdx = valid(e.low) ? response.findIndex((p) => p[key] === e.low) : -1;
    const back =
      lowIdx >= 0 &&
      e.low < target &&
      after
        .slice(lowIdx + 1)
        .find((p, j, a) => p[key] >= target && a[j + 1]?.[key] >= target && a[j + 1].h === p.h + 1);
    const continuous =
      back &&
      after.filter((p) => p.h <= back.h && valid(p[key]) && p.irrigationPulse === 0).length ===
        back.h - e.end + 1;
    e.hours = continuous ? back.h - e.end : null;
    e.et = null;
    if (continuous) {
      let total = 0;
      for (let h = e.end; h < back.h; h++) {
        const day = daily[date(h)];
        if (!valid(day?.etoMm) || day.forecastEto || day.rainMm > 0) {
          total = null;
          break;
        }
        total += day.etoMm / 24;
      }
      if (valid(total)) e.et = round(total);
    }
    e.rain = [...e.days, date(e.end + 12)].some((d) => daily[d]?.rainMm > 0);
  }
  return events;
}

export function plan(plot, detail, weather, config, w, nowHour) {
  const rules = config.tensiometerRules;
  const depth = Number(rules.targetDepthCm),
    key = 'd_' + depth,
    target = Number(rules.targetCb);
  const mapping = config.areaMappings[plot.areaId] || {};
  const station = mapping.station || inferAreaDefaults(plot.areaName, plot.clientName).station;
  const reg = REGIONS_NORTH_TO_SOUTH.find((r) => r.station === station);
  const override = config.regionOverrides[reg?.id] || {};
  const profile = mapping.kcProfile || override.kcProfile || reg?.kcProfile;
  const rates = { ...config.irrigationRules, ...override };
  const et = weather.dailyRows
    .filter((d) => w.past.includes(d.date))
    .map((d) => d.values[station])
    .filter(valid);
  const base =
    et.length >= 5
      ? round((sum(et) / et.length) * sum(w.dates.map((d) => getKcForDate(d, profile, config))))
      : null;
  const daily = Object.fromEntries((detail?.dailyStrip || []).map((d) => [d.date, d]));
  const amount = (dates) =>
    dates.every((d) => valid(daily[d]?.actualMm))
      ? round(sum(dates.map((d) => daily[d].actualMm)))
      : null;
  const actual = amount(w.past);
  const delivered = amount(w.dates.filter((d) => d <= w.today));
  const points = (detail?.hourlySeries || [])
    .map((p) => ({ ...p, h: time(p.ts) }))
    .filter((p) => p.h <= nowHour)
    .sort((a, b) => a.h - b.h);
  const last = points.findLast((p) => valid(p[key]));
  const deep = [120, 90].find(
    (d) => d > depth && points.some((p) => p.h >= w.start - 168 && valid(p['d_' + d])),
  );
  const deepKey = 'd_' + deep;
  const deepLast = points.findLast((p) => valid(p[deepKey]) && nowHour - p.h <= 6);
  const history = cycles(points, daily, key, deepKey, target);
  const events = history.filter((e) => e.start >= w.start - 168 && e.start < w.start);
  const usable = events.filter(
    (e) =>
      !e.rain &&
      valid(e.pre) &&
      valid(e.low) &&
      valid(e.deepPre) &&
      valid(e.deepLow) &&
      e.mm > 0 &&
      e.end + 12 <= w.start,
  );
  const past = points.filter((p) => p.h >= w.start - 168 && p.h < w.start);
  const wet = usable.filter((e) => e.pre < rules.optimalMinCb && e.deepPre < rules.optimalMinCb);
  const dry = usable.filter((e) => e.pre > rules.optimalMaxCb && e.deepPre > rules.optimalMaxCb);
  const rain = w.past.some((d) => daily[d]?.rainMm > 0);
  const warnings = [];
  if (w.dates.some((d) => d <= w.today && daily[d]?.rainMm > 0))
    warnings.push('נמדד גשם השבוע, לבדוק את ההרטבה לפני פתיחה');
  if (!detail || !plot.hasTensiometer) warnings.push('אין היסטוריית טנסיומטר זמינה');
  if (!last || nowHour - last.h > 6 || past.filter((p) => valid(p[key])).length < 126)
    warnings.push('חסרות קריאות עדכניות או רציפות בעומק היעד');
  if (past.length && past.every((p) => p[key] === past[0][key]) && valid(past[0][key]))
    warnings.push('קריאת החיישן קבועה לאורך השבוע');
  if (!(rates.treesPerDunam > 0 && rates.targetDoseLitersPerTree > 0 && rates.maxDoseLitersPerTree > 0))
    warnings.push('יש לבדוק הגדרות מנה וצפיפות');
  if (plot.tensiometerWarning || detail?.tensiometerWarning) warnings.push('התראת טנסיומטר');
  if (
    plot.valveWarning ||
    actual === null ||
    past.filter((p) => valid(p.irrigationPulse)).length < 126 ||
    w.past.some((d) => daily[d]?.actualMm > 0.5 && !history.some((e) => e.days.includes(d)))
  )
    warnings.push('דיווח המגוף חלקי או אינו תואם לכמות');
  if (!valid(base)) warnings.push('חסרים ימי התאדות');
  if (usable.some((e) => e.pre > target && e.pre - e.low < 2))
    warnings.push('תגובה חלשה להשקיה, לבדוק אספקה וחיישן');
  const comparable = history.filter(
    (e) =>
      e.start < w.start && e.end + 12 <= w.start && !e.rain && e.mm > 0 && valid(e.pre) && valid(e.low),
  );
  const typical = median(comparable.map((e) => e.hours));
  const typicalEt = median(comparable.map((e) => e.et));
  const inBand = (es) => es.filter((e) => valid(e.pre) && !e.rain);
  const score = (es) => {
    const samples = inBand(es);
    return samples.length
      ? samples.filter((e) => e.pre >= rules.optimalMinCb && e.pre <= rules.optimalMaxCb).length +
          '/' +
          samples.length
      : null;
  };
  const priorScore = score(history.filter((e) => e.start >= w.start - 336 && e.start < w.start - 168));
  const scoreNow = score(events);
  const recent = history.at(-1);
  const similar = comparable.filter(
    (e) =>
      e !== recent &&
      recent?.mm > 0 &&
      valid(e.hours) &&
      e.end + e.hours < w.start &&
      Math.abs(e.mm / recent.mm - 1) <= 0.25,
  );
  const learned = similar.length >= 3 ? median(similar.map((e) => e.hours)) : null;
  const split = usable.some(
    (e) => e.pre >= rules.veryDryMinCb && e.low < rules.optimalMinCb && e.deepPre - e.deepLow >= 3,
  );
  let pct = 0,
    reason = 'שמירה על מנת הבסיס';
  if (warnings.length) reason = 'נדרשת בדיקה';
  else if (w.past.some((d) => !valid(daily[d]?.rainMm))) reason = 'דיווח הגשם חלקי, התיקון מושהה';
  else if (rain) reason = 'גשם בשבוע הקודם, לבדוק את התרומה לקרקע';
  else if (!deep || !usable.length) reason = 'אין מחזור מלא בשני עומקים לתיקון הכמות';
  else if (split) reason = 'תנודה גדולה בין יובש להרטבה, לבחון פיצול';
  else if (wet.length >= 2 && wet.length === usable.length && actual <= base && last[key] < target) {
    pct = wet.every((e) => e.deepPre < 15 && e.pre < 15) ? -15 : -10;
    reason = 'השקיות חוזרות כשהקרקע עדיין רטובה בשני העומקים';
  } else if (dry.length >= 2 && dry.length === usable.length && actual >= base && last[key] > target) {
    pct = dry.every((e) => e.deepPre > rules.veryDryMinCb && e.pre > rules.veryDryMinCb) ? 15 : 10;
    reason = 'יובש חוזר בשני העומקים למרות אספקת מנת הבסיס';
  } else if (actual < base * 0.85 && last[key] > target)
    reason = 'לבדוק מדוע ניתנה פחות ממנת הבסיס לפני תוספת';
  const total = valid(base) ? round(base * (1 + pct / 100)) : null;
  const liters = (total * 1000) / rates.treesPerDunam;
  const count =
    total > 0 && !warnings.length
      ? Math.max(
          1,
          Math.ceil(liters / rates.maxDoseLitersPerTree),
          liters > rates.maxDoseLitersPerTree ? Math.round(liters / rates.targetDoseLitersPerTree) : 1,
          split && !rain && w.past.every((d) => valid(daily[d]?.rainMm))
            ? Math.min(7, events.length + 1)
            : 1,
        )
      : null;
  const since = history.at(-1)?.end ?? -Infinity;
  const match = (n) => points.find((p) => p.h === last?.h - n)?.[key];
  const rate = last && last.h - 24 >= since && valid(match(24)) ? round(last[key] - match(24)) : null;
  const etaRate =
    rate > 0 && last.h - 24 >= since && last[key] < target
      ? Math.ceil(((target - last[key]) / rate) * 24)
      : null;
  const learnedEta = learned && recent && !recent.rain && last ? recent.end + learned - last.h : null;
  const useHistory = learnedEta > 0 && etaRate > 0 && Math.abs(learnedEta - etaRate) <= 24;
  const eta = useHistory ? Math.round((learnedEta + etaRate) / 2) : etaRate;
  const forecastRain = w.dates.some((d) => d >= w.today && daily[d]?.forecastRainMm > 0);
  let opening = 'לבדיקה';
  if (!warnings.length) {
    if (points.at(-1)?.irrigationPulse === 1) opening = 'השקיה פעילה';
    else if (forecastRain) opening = 'לבדוק גשם צפוי';
    else if (last[key] >= target) opening = 'הגיע ליעד';
    else if (eta && eta <= 168 && last.h + eta > nowHour)
      opening =
        'סביב ' +
        date(last.h + eta)
          .slice(5)
          .split('-')
          .reverse()
          .join('/');
    else opening = 'להמתין ולמדוד שוב';
  }
  const confidence = warnings.length
    ? 'נמוכה'
    : usable.length >= 2 && !rain && et.length === 7 && w.past.every((d) => valid(daily[d]?.rainMm))
      ? 'גבוהה'
      : 'בינונית';
  const todayRain = w.dates.some((d) => d <= w.today && daily[d]?.rainMm > 0);
  const rainUnknown = w.past.some((d) => !valid(daily[d]?.rainMm)) || !valid(daily[w.today]?.rainMm);
  const sensor = detail?.tensiometerWarning || plot.tensiometerWarning;
  const reference = et.length
    ? round((sum(et) / et.length) * sum(w.dates.map((d) => getKcForDate(d, profile, config))))
    : null;
  const maxDose = (rates.maxDoseLitersPerTree * rates.treesPerDunam) / 1000;
  const targetDose = (rates.targetDoseLitersPerTree * rates.treesPerDunam) / 1000;
  const active =
    points.findLast((p) => valid(p.irrigationPulse) && nowHour - p.h <= 2)?.irrigationPulse === 1;
  const latest = history.at(-1);
  return {
    regionId: reg?.id,
    reference,
    maxDose,
    targetDose,
    sourceName: detail?.plot?.areaName || plot.sourceAreaName || plot.areaName,
    sensorNote: sensor?.summary || sensor?.title || null,
    sensorFault:
      !!sensor &&
      (sensor.severity === 'critical' ||
        !sensor.items?.length ||
        sensor.items.some((i) => i.type !== 'hydraulic_inversion' && i.title?.includes(String(depth)))),
    stale: !last || nowHour - last.h > 6,
    deepCb: deepLast?.[deepKey] ?? null,
    coverage: past.filter((p) => valid(p[key])).length,
    valveIssue: warnings.some((s) => s.includes('מגוף')),
    todayRain,
    rainUnknown,
    rain,
    active,
    recentlyWatered: !!latest && nowHour - latest.end < 12,
    completed: history.filter((e) => e.start >= w.start && e.end <= nowHour && e.mm > 0.5).length,
    wetCount: wet.length,
    dryCount: dry.length,
    id: plot.areaId + '-' + plot.plotId,
    name: plot.areaName + ' · ' + plot.plotName,
    station,
    etDays: et.length,
    base,
    actual,
    delivered,
    pct,
    total,
    count,
    dose: count ? Math.round((total / count) * 100) / 100 : null,
    opening,
    confidence,
    reason,
    warnings,
    depth,
    deep,
    target,
    cb: last?.[key],
    ts: last?.ts,
    rate,
    typical,
    typicalEt,
    cycles: comparable.length,
    priorScore,
    scoreNow,
    learned,
    useHistory,
    split,
    historyDays: Object.keys(daily).filter((d) => d < w.today).length,
    events,
    forecastRain,
    check: split
      ? 'האם פחתו התנודות לפני ואחרי ההשקיה?'
      : pct < 0
        ? 'האם המתח חזר ליעד לפני הפתיחה הבאה?'
        : 'האם המתח לפני הפתיחה הבאה קרוב ליעד והעומק מגיב?',
  };
}
