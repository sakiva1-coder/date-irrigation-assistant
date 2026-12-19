import { inferAreaDefaults, REGIONS_NORTH_TO_SOUTH, DEFAULT_IRRIGATION_RULES } from '../data/defaultConfig.js';

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

export function getDecadeForDay(dayOfMonth) {
  if (dayOfMonth <= 10) return 1;
  if (dayOfMonth <= 20) return 2;
  return 3;
}

export function getKcForDate(dateStr, kcProfile, config) {
  const [, mStr, dStr] = dateStr.split('-');
  const month = Number(mStr);
  const day = Number(dStr);
  if (kcProfile === 'arava') {
    const decade = getDecadeForDay(day);
    const row = config.aravaTable.find((r) => r.month === month && r.decade === decade);
    return row ? Number(row.kc) : 0.8;
  }
  return Number(config.valleyKc[month] ?? config.valleyKc[String(month)] ?? 0.65);
}

export function getAravaAvgEvapForDate(dateStr, config) {
  const [, mStr, dStr] = dateStr.split('-');
  const month = Number(mStr);
  const decade = getDecadeForDay(Number(dStr));
  const row = config.aravaTable.find((r) => r.month === month && r.decade === decade);
  return row ? Number(row.avgEvap) : null;
}

/**
 * חישוב התאמה באחוזים לפי קריאת חיישן 60 ס"מ (יעד ~20 CB)
 */
export function evaluateTensiometerAdjustment(plot, rules) {
  const targetDepth = String(rules.targetDepthCm || 60);
  const depthsMap = plot.latestDepthsCb || {};

  let cbValue = null;
  let usedDepth = null;
  let isExactTargetDepth = false;

  if (typeof depthsMap[targetDepth] === 'number' && Number.isFinite(depthsMap[targetDepth])) {
    cbValue = depthsMap[targetDepth];
    usedDepth = Number(targetDepth);
    isExactTargetDepth = true;
  } else {
    // Fallback to closest depth if 60 cm isn't installed on this specific plot
    const available = Object.entries(depthsMap)
      .map(([k, v]) => [Number(k), v])
      .filter(([k, v]) => Number.isFinite(k) && typeof v === 'number' && Number.isFinite(v));
    if (available.length > 0) {
      available.sort((a, b) => Math.abs(a[0] - Number(targetDepth)) - Math.abs(b[0] - Number(targetDepth)));
      usedDepth = available[0][0];
      cbValue = available[0][1];
    } else if (typeof plot.latestCb === 'number' && Number.isFinite(plot.latestCb)) {
      cbValue = plot.latestCb;
    }
  }

  if (cbValue === null) {
    return {
      cb60: null,
      usedDepth: null,
      isExactTargetDepth: false,
      adjustmentPct: 0,
      holdIrrigation: false,
      soilStatus: 'no_sensor',
      soilLabel: 'אין קריאת חיישן',
    };
  }

  const holdBelow = Number(rules.holdBelowCb ?? rules.optimalMinCb ?? 18);
  const optimalMax = Number(rules.optimalMaxCb ?? 22);
  const veryDryMin = Number(rules.veryDryMinCb ?? 28);

  if (cbValue < holdBelow) {
    return {
      cb60: round1(cbValue),
      usedDepth,
      isExactTargetDepth,
      adjustmentPct: -100,
      holdIrrigation: true,
      soilStatus: cbValue < 12 ? 'very_wet' : 'mild_wet',
      soilLabel: `רטוב — המתן לייבוש (מתחת ל-${holdBelow} CB)`,
    };
  }
  if (cbValue <= optimalMax) {
    return {
      cb60: round1(cbValue),
      usedDepth,
      isExactTargetDepth,
      adjustmentPct: 0,
      holdIrrigation: false,
      soilStatus: 'optimal',
      soilLabel: `בטווח היעד (~${rules.targetCb ?? 20} CB)`,
    };
  }
  if (cbValue <= veryDryMin) {
    return {
      cb60: round1(cbValue),
      usedDepth,
      isExactTargetDepth,
      adjustmentPct: Number(rules.adjustMildDryPct ?? 15),
      holdIrrigation: false,
      soilStatus: 'mild_dry',
      soilLabel: 'מתחיל להתייבש (מעל היעד)',
    };
  }
  return {
    cb60: round1(cbValue),
    usedDepth,
    isExactTargetDepth,
    adjustmentPct: Number(rules.adjustVeryDryPct ?? 30),
    holdIrrigation: false,
    soilStatus: 'very_dry',
    soilLabel: 'יבש מאוד (מעל היעד)',
  };
}

export function buildPlotAnalysis(plot, evapData, config, customNames) {
  const displayAreaName = customNames.areas?.[plot.areaId] || plot.areaName;
  const displayPlotName = customNames.plots?.[plot.plotId] || plot.plotName;

  const inferred = inferAreaDefaults(displayAreaName, plot.clientName);
  const mapping = config.areaMappings?.[plot.areaId] || {};
  const station = mapping.station || inferred.station;
  const kcProfile = mapping.kcProfile || inferred.kcProfile;
  const region = inferred.region;
  const regionLabel = inferred.regionLabel;

  const stationSummary = evapData.stations?.[station] || null;

  // Calculate base weekly recommendation day-by-day (ET0 * Kc)
  let baseSumMm = 0;
  let validDays = 0;
  let kcSum = 0;
  const dailyBreakdown = [];

  for (const row of evapData.dailyRows || []) {
    const kc = getKcForDate(row.date, kcProfile, config);
    const evap = row.values?.[station] ?? null;
    kcSum += kc;
    if (evap !== null) {
      const recDay = evap * kc;
      baseSumMm += recDay;
      validDays++;
      dailyBreakdown.push({ date: row.date, evap, kc, recMm: round2(recDay) });
    } else {
      dailyBreakdown.push({ date: row.date, evap: null, kc, recMm: null });
    }
  }

  const totalDays = (evapData.dates || []).length || 7;
  const avgKc = round2(kcSum / totalDays);

  let baseWeeklyMm = null;
  if (validDays > 0) {
    // Extrapolate if some days are missing from weather station
    baseWeeklyMm = round1((baseSumMm / validDays) * totalDays);
  } else if (kcProfile === 'arava') {
    // Fallback to multi-year average from Arava table if station had 0 valid days
    let fallbackSum = 0;
    for (const date of evapData.dates || []) {
      const avgE = getAravaAvgEvapForDate(date, config) ?? 0;
      const kc = getKcForDate(date, kcProfile, config);
      fallbackSum += avgE * kc;
    }
    baseWeeklyMm = fallbackSum > 0 ? round1(fallbackSum) : null;
  }

  // Tensiometer 60cm evaluation (target 20 CB)
  const tens = evaluateTensiometerAdjustment(plot, config.tensiometerRules);

  const recommendedWeeklyMm = tens.holdIrrigation
    ? 0
    : baseWeeklyMm !== null
    ? round1(baseWeeklyMm * (1 + tens.adjustmentPct / 100))
    : null;

  const recommendedDailyMm =
    recommendedWeeklyMm !== null ? round1(recommendedWeeklyMm / totalDays) : null;

  const areaDunam = Number(plot.areaDunam || 0);
  const recommendedTotalM3 =
    recommendedWeeklyMm !== null && areaDunam > 0
      ? round1(recommendedWeeklyMm * areaDunam)
      : null;

  const actualWeeklyMm =
    typeof plot.weeklyIrrigMm === 'number' && Number.isFinite(plot.weeklyIrrigMm)
      ? round1(plot.weeklyIrrigMm)
      : 0;

  const actualTotalM3 = areaDunam > 0 ? round1(actualWeeklyMm * areaDunam) : null;

  let diffMm = null;
  let diffPct = null;
  let status = 'no_data';
  let statusLabel = 'חסרים נתונים';

  if (tens.holdIrrigation) {
    diffMm = round1(actualWeeklyMm);
    diffPct = actualWeeklyMm > 0.5 ? 100 : 0;
    if (actualWeeklyMm <= 0.5) {
      status = 'wait_dry';
      statusLabel = 'המתנה לייבוש — תקין';
    } else {
      status = 'over_severe';
      statusLabel = 'משקה יותר מדי (קרקע רטובה)';
    }
  } else if (recommendedWeeklyMm !== null && recommendedWeeklyMm > 0) {
    diffMm = round1(actualWeeklyMm - recommendedWeeklyMm);
    diffPct = Math.round(((actualWeeklyMm - recommendedWeeklyMm) / recommendedWeeklyMm) * 100);

    if (diffPct < -15) {
      status = 'under_severe';
      statusLabel = 'משקה פחות מדי';
    } else if (diffPct < -7) {
      status = 'under_mild';
      statusLabel = 'מעט פחות מההמלצה';
    } else if (diffPct <= 7) {
      status = 'optimal';
      statusLabel = 'בול בהמלצה';
    } else if (diffPct <= 15) {
      status = 'over_mild';
      statusLabel = 'מעט יותר מההמלצה';
    } else {
      status = 'over_severe';
      statusLabel = 'משקה יותר מדי';
    }
  }

  // Generate actionable Hebrew insight combining irrigation gap + 60cm CB + sensor warnings
  const insight = buildHebrewInsight({
    status,
    diffMm,
    diffPct,
    recommendedWeeklyMm,
    actualWeeklyMm,
    tens,
    valveWarning: plot.valveWarning,
    tensiometerWarning: plot.tensiometerWarning,
    targetCb: config.tensiometerRules.targetCb,
  });

  return {
    plotId: plot.plotId,
    plotName: displayPlotName,
    areaId: plot.areaId,
    areaName: displayAreaName,
    clientName: plot.clientName,
    variety: plot.variety,
    areaDunam,
    region,
    regionLabel,
    station,
    kcProfile,
    kcProfileLabel: kcProfile === 'arava' ? 'מקדם ערבה (עשירונים)' : 'מקדם בקעה (חודשי)',
    avgKc,
    stationWeeklyEvapMm: stationSummary?.weeklyMm ?? null,
    stationValidDays: stationSummary?.validDays ?? 0,
    stationTotalDays: stationSummary?.totalDays ?? totalDays,
    baseWeeklyMm,
    recommendedWeeklyMm,
    recommendedDailyMm,
    recommendedTotalM3,
    actualWeeklyMm,
    actualTotalM3,
    lastIrrigDate: plot.lastIrrigDate || null,
    diffMm,
    diffPct,
    status,
    statusLabel,
    hasTensiometer: plot.hasTensiometer,
    cb60: tens.cb60,
    cbUsedDepth: tens.usedDepth,
    isExact60Depth: tens.isExactTargetDepth,
    latestDepthsCb: plot.latestDepthsCb || {},
    adjustmentPct: tens.adjustmentPct,
    soilStatus: tens.soilStatus,
    soilLabel: tens.soilLabel,
    tensiometerWarning: plot.tensiometerWarning || null,
    valveWarning: plot.valveWarning || null,
    insight,
    dailyBreakdown,
  };
}

function buildHebrewInsight({
  status,
  diffMm,
  diffPct,
  recommendedWeeklyMm,
  actualWeeklyMm,
  tens,
  valveWarning,
  tensiometerWarning,
  targetCb,
}) {
  const parts = [];

  if (valveWarning) {
    parts.push('שים לב: חיישן לחץ המגוף לא משדר — ייתכן שהשקיה בפועל חלקית.');
  }

  if (tens.holdIrrigation) {
    if (status === 'wait_dry') {
      parts.push(
        `מצוין שלא הושקה (${actualWeeklyMm} מ"מ): הקרקע בעומק ${tens.usedDepth ?? 60} ס"מ רטובה (${tens.cb60} CB) — יש להמתין לייבוש לכיוון ${targetCb} CB לפני מתן השקיה.`
      );
    } else {
      parts.push(
        `השקיית יתר: החלקה קיבלה ${actualWeeklyMm} מ"מ למרות שחיישן ${tens.usedDepth ?? 60} ס"מ רטוב (${tens.cb60} CB, מתחת לסף ההפעלה סביב ${targetCb} CB). מומלץ לעצור ולהמתין לייבוש.`
      );
    }
    if (tensiometerWarning) {
      parts.push(`אזהרת חיישן קרקע: ${tensiometerWarning.title || 'קריאה חריגה'}.`);
    }
    return parts.join(' ');
  }

  if (recommendedWeeklyMm === null) {
    return 'חסרים נתוני התאדות מהתחנה לחישוב המלצה.';
  }

  const absDiff = Math.abs(diffMm ?? 0);
  const absPct = Math.abs(diffPct ?? 0);

  if (status === 'under_severe' || status === 'under_mild') {
    if (tens.soilStatus === 'very_dry' || tens.soilStatus === 'mild_dry') {
      parts.push(
        `דחוף להעלות השקיה: הושקה ${actualWeeklyMm} מ"מ מול המלצה של ${recommendedWeeklyMm} מ"מ (חסר ${absDiff} מ"מ / ${absPct}%-), וגם חיישן ${tens.usedDepth ?? 60} ס"מ יבש (${tens.cb60} CB מול יעד ${targetCb}).`
      );
    } else if (tens.soilStatus === 'very_wet' || tens.soilStatus === 'mild_wet') {
      parts.push(
        `הושקה פחות מההמלצה (${absDiff} מ"מ פחות), אך הקרקע ב-${tens.usedDepth ?? 60} ס"מ עדיין רטובה (${tens.cb60} CB) — כדאי להמתין לייבוש קל לכיוון ${targetCb} CB לפני העלאה.`
      );
    } else {
      parts.push(
        `משקה פחות מההמלצה ב-${absDiff} מ"מ (${absPct}%-). מומלץ להוסיף כ-${absDiff} מ"מ בשבוע הקרוב.`
      );
    }
  } else if (status === 'over_severe' || status === 'over_mild') {
    if (tens.soilStatus === 'very_wet' || tens.soilStatus === 'mild_wet') {
      parts.push(
        `השקיית יתר ברורה: הושקה ${actualWeeklyMm} מ"מ מול המלצה של ${recommendedWeeklyMm} מ"מ (עודף ${absDiff} מ"מ / ${absPct}%+), וחיישן ${tens.usedDepth ?? 60} ס"מ רטוב (${tens.cb60} CB). מומלץ להפחית השקיה.`
      );
    } else if (tens.soilStatus === 'very_dry' || tens.soilStatus === 'mild_dry') {
      parts.push(
        `הושקה מעל ההמלצה (${absDiff} מ"מ יותר), אבל חיישן ${tens.usedDepth ?? 60} ס"מ עדיין יבש (${tens.cb60} CB) — שווה לבדוק פיזור מים/סתימות או קרקע קלה.`
      );
    } else {
      parts.push(
        `משקה יותר מההמלצה ב-${absDiff} מ"מ (${absPct}%+). ניתן להפחית בהדרגה כ-${absDiff} מ"מ לשבוע.`
      );
    }
  } else if (status === 'optimal') {
    if (tens.soilStatus === 'optimal') {
      parts.push(
        `השקיה מאוזנת מצוין (${actualWeeklyMm} מ"מ מול ${recommendedWeeklyMm} מ"מ) וחיישן ${tens.usedDepth ?? 60} ס"מ בדיוק סביב היעד (${tens.cb60} CB).`
      );
    } else if (tens.cb60 !== null) {
      parts.push(
        `כמות ההשקיה קרובה להמלצה (${actualWeeklyMm} מ"מ), אך חיישן ${tens.usedDepth ?? 60} ס"מ עומד על ${tens.cb60} CB (${tens.soilLabel}).`
      );
    } else {
      parts.push(`השקיה מאוזנת לפי התאדות ומקדם (${actualWeeklyMm} מ"מ מול ${recommendedWeeklyMm} מ"מ).`);
    }
  }

  if (tensiometerWarning) {
    parts.push(`אזהרת חיישן קרקע: ${tensiometerWarning.title || 'קריאה חריגה'}.`);
  }

  return parts.join(' ');
}

/**
 * חישוב המלצת השקיה שבועית לפי אזורים מצפון לדרום (התאדות × מקדם + פיצול מנות)
 */
export function buildRegionsSummary(evapData, config) {
  const globalRules = {
    ...DEFAULT_IRRIGATION_RULES,
    ...(config.irrigationRules || {}),
  };

  return REGIONS_NORTH_TO_SOUTH.map((reg) => {
    const ov = config.regionOverrides?.[reg.id] || {};
    const kcProfile = ov.kcProfile || reg.kcProfile;
    const treesPerDunam = Number(ov.treesPerDunam || globalRules.treesPerDunam || 12.3);
    const targetDoseLiters = Number(
      ov.targetDoseLitersPerTree || globalRules.targetDoseLitersPerTree || 750
    );
    const maxDoseLiters = Number(
      ov.maxDoseLitersPerTree || globalRules.maxDoseLitersPerTree || 1100
    );

    const stationSummary = evapData.stations?.[reg.station] || null;
    const weeklyEvapMm = stationSummary?.weeklyMm ?? null;

    let baseSumMm = 0;
    let validDays = 0;
    let kcSum = 0;
    const dailyRows = evapData.dailyRows || [];
    const totalDays = dailyRows.length || 7;

    for (const row of dailyRows) {
      const kc = getKcForDate(row.date, kcProfile, config);
      kcSum += kc;
      const evap = row.values?.[reg.station] ?? null;
      if (evap !== null) {
        baseSumMm += evap * kc;
        validDays++;
      }
    }

    const avgKc = round2(kcSum / totalDays);
    let weeklyRecMm = null;

    if (validDays > 0) {
      weeklyRecMm = round1((baseSumMm / validDays) * totalDays);
    } else if (kcProfile === 'arava') {
      let fallbackSum = 0;
      for (const date of evapData.dates || []) {
        const avgE = getAravaAvgEvapForDate(date, config) ?? 0;
        const kc = getKcForDate(date, kcProfile, config);
        fallbackSum += avgE * kc;
      }
      weeklyRecMm = fallbackSum > 0 ? round1(fallbackSum) : null;
    }

    const weeklyM3PerDunam = weeklyRecMm; // 1 מ"מ = 1 קוב לדונם
    const weeklyLitersPerTree =
      weeklyRecMm !== null && treesPerDunam > 0
        ? Math.round((weeklyRecMm * 1000) / treesPerDunam)
        : null;

    let irrigationsPerWeek = null;
    let shouldSplit = false;
    let doseLitersPerTree = null;
    let doseM3PerDunam = null;
    let scheduleLabel = 'חסרים נתונים';

    if (weeklyLitersPerTree !== null) {
      if (weeklyLitersPerTree <= 0) {
        irrigationsPerWeek = 0;
        doseLitersPerTree = 0;
        doseM3PerDunam = 0;
        scheduleLabel = 'אין צורך בהשקיה';
      } else if (weeklyLitersPerTree <= maxDoseLiters) {
        irrigationsPerWeek = 1;
        shouldSplit = false;
        doseLitersPerTree = weeklyLitersPerTree;
        doseM3PerDunam = round1((doseLitersPerTree * treesPerDunam) / 1000);
        scheduleLabel = `השקיה 1 בשבוע (${doseLitersPerTree} ל' לעץ)`;
      } else {
        shouldSplit = true;
        const minSplits = Math.ceil(weeklyLitersPerTree / maxDoseLiters);
        const targetSplits = Math.round(weeklyLitersPerTree / targetDoseLiters);
        irrigationsPerWeek = Math.max(2, minSplits, targetSplits);
        doseLitersPerTree = Math.round(weeklyLitersPerTree / irrigationsPerWeek);
        doseM3PerDunam = round1((doseLitersPerTree * treesPerDunam) / 1000);
        scheduleLabel = `לפצל ל-${irrigationsPerWeek} השקיות בשבוע (${doseLitersPerTree} ל' לעץ)`;
      }
    }

    return {
      id: reg.id,
      name: reg.name,
      station: reg.station,
      kcProfile,
      kcProfileLabel: kcProfile === 'arava' ? 'ערבה (עשירונים)' : 'בקעה (חודשי)',
      treesPerDunam,
      targetDoseLiters,
      maxDoseLiters,
      weeklyEvapMm,
      dailyAvgEvapMm: stationSummary?.dailyAvgMm ?? null,
      validDays: stationSummary?.validDays ?? 0,
      totalDays,
      avgKc,
      weeklyRecMm,
      weeklyM3PerDunam,
      weeklyLitersPerTree,
      irrigationsPerWeek,
      shouldSplit,
      doseLitersPerTree,
      doseM3PerDunam,
      scheduleLabel,
    };
  });
}
