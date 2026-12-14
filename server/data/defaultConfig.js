export const AWS_STATIONS = {
  'חוות עדן': 'ims146',
  'גלגל': 'pen128',
  'בית הערבה': 'pen147',
  'סדום': 'pen310',
  'חצבה': 'pen130',
  'פארן': 'a125h24',
  'אילת': 'pen122',
};

export const MOP_STATIONS = {
  'ביצת ארגמן': 6,
  'ינשוף': 8,
};

export const ALL_STATIONS = [
  'חוות עדן',
  'ביצת ארגמן',
  'גלגל',
  'ינשוף',
  'בית הערבה',
  'סדום',
  'חצבה',
  'פארן',
  'אילת',
];

export const MONTH_NAMES_HE = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
];

// מקדם בקעה — חודשי (1..12)
export const DEFAULT_VALLEY_KC = {
  1: 0.62,
  2: 0.61,
  3: 0.63,
  4: 1.2,
  5: 1.25,
  6: 1.3,
  7: 1.3,
  8: 0.7,
  9: 0.69,
  10: 0.67,
  11: 0.65,
  12: 0.65,
};

// מקדם ערבה — לפי חודש ועשרת (1: 1-10, 2: 11-20, 3: 21-31) + ממוצע התאדות רב-שנתי במ"מ
export const DEFAULT_ARAVA_TABLE = [
  { month: 1, decade: 1, avgEvap: 2.4, kc: 0.81 },
  { month: 1, decade: 2, avgEvap: 2.3, kc: 0.81 },
  { month: 1, decade: 3, avgEvap: 2.7, kc: 0.81 },
  { month: 2, decade: 1, avgEvap: 3.0, kc: 0.81 },
  { month: 2, decade: 2, avgEvap: 3.4, kc: 0.81 },
  { month: 2, decade: 3, avgEvap: 3.7, kc: 0.81 },
  { month: 3, decade: 1, avgEvap: 4.1, kc: 0.82 },
  { month: 3, decade: 2, avgEvap: 4.8, kc: 0.82 },
  { month: 3, decade: 3, avgEvap: 5.5, kc: 0.82 },
  { month: 4, decade: 1, avgEvap: 5.8, kc: 0.92 },
  { month: 4, decade: 2, avgEvap: 6.8, kc: 0.92 },
  { month: 4, decade: 3, avgEvap: 7.0, kc: 0.92 },
  { month: 5, decade: 1, avgEvap: 7.9, kc: 0.92 },
  { month: 5, decade: 2, avgEvap: 8.2, kc: 0.95 },
  { month: 5, decade: 3, avgEvap: 8.8, kc: 0.95 },
  { month: 6, decade: 1, avgEvap: 9.1, kc: 0.95 },
  { month: 6, decade: 2, avgEvap: 9.4, kc: 0.98 },
  { month: 6, decade: 3, avgEvap: 9.7, kc: 0.98 },
  { month: 7, decade: 1, avgEvap: 9.9, kc: 0.98 },
  { month: 7, decade: 2, avgEvap: 9.8, kc: 0.98 },
  { month: 7, decade: 3, avgEvap: 9.7, kc: 0.5 },
  { month: 8, decade: 1, avgEvap: 9.6, kc: 0.5 },
  { month: 8, decade: 2, avgEvap: 9.0, kc: 0.53 },
  { month: 8, decade: 3, avgEvap: 8.6, kc: 0.53 },
  { month: 9, decade: 1, avgEvap: 8.0, kc: 0.53 },
  { month: 9, decade: 2, avgEvap: 7.3, kc: 0.53 },
  { month: 9, decade: 3, avgEvap: 6.6, kc: 0.58 },
  { month: 10, decade: 1, avgEvap: 6.1, kc: 0.84 },
  { month: 10, decade: 2, avgEvap: 5.3, kc: 0.84 },
  { month: 10, decade: 3, avgEvap: 4.5, kc: 0.84 },
  { month: 11, decade: 1, avgEvap: 3.9, kc: 0.84 },
  { month: 11, decade: 2, avgEvap: 3.4, kc: 0.84 },
  { month: 11, decade: 3, avgEvap: 3.1, kc: 0.84 },
  { month: 12, decade: 1, avgEvap: 2.8, kc: 0.84 },
  { month: 12, decade: 2, avgEvap: 2.6, kc: 0.84 },
  { month: 12, decade: 3, avgEvap: 2.3, kc: 0.84 },
];

export const DEFAULT_TENSIOMETER_RULES = {
  targetDepthCm: 60,
  targetCb: 20,
  holdBelowCb: 18,
  optimalMinCb: 18,
  optimalMaxCb: 22,
  veryDryMinCb: 28,
  adjustMildDryPct: 15,
  adjustVeryDryPct: 30,
};

export const REGIONS_NORTH_TO_SOUTH = [
  { id: 'eden', name: 'עמק בית שאן (חוות עדן)', station: 'חוות עדן', kcProfile: 'valley' },
  { id: 'argaman', name: 'בקעה צפונית (ביצת ארגמן)', station: 'ביצת ארגמן', kcProfile: 'valley' },
  { id: 'gilgal', name: 'בקעה מרכזית (גלגל)', station: 'גלגל', kcProfile: 'valley' },
  { id: 'yanshuf', name: 'בקעה (ינשוף)', station: 'ינשוף', kcProfile: 'valley' },
  { id: 'beit_haarava', name: 'צפון ים המלח (בית הערבה)', station: 'בית הערבה', kcProfile: 'valley' },
  { id: 'sdom', name: 'דרום ים המלח (סדום)', station: 'סדום', kcProfile: 'arava' },
  { id: 'hatzeva', name: 'ערבה צפונית (חצבה)', station: 'חצבה', kcProfile: 'arava' },
  { id: 'paran', name: 'ערבה מרכזית (פארן)', station: 'פארן', kcProfile: 'arava' },
  { id: 'eilat', name: 'ערבה דרומית (אילת)', station: 'אילת', kcProfile: 'arava' },
];

export const DEFAULT_IRRIGATION_RULES = {
  treesPerDunam: 12.3,
  targetDoseLitersPerTree: 750, // ~9.2 קוב לדונם
  maxDoseLitersPerTree: 1100, // מעל זה ממליץ לפצל
};

export const DEFAULT_CONFIG = {
  valleyKc: DEFAULT_VALLEY_KC,
  aravaTable: DEFAULT_ARAVA_TABLE,
  tensiometerRules: DEFAULT_TENSIOMETER_RULES,
  irrigationRules: DEFAULT_IRRIGATION_RULES,
  // regionId -> { treesPerDunam?, targetDoseLitersPerTree?, maxDoseLitersPerTree?, kcProfile? }
  regionOverrides: {
    sdom: { targetDoseLitersPerTree: 650, maxDoseLitersPerTree: 850 },
    hatzeva: { targetDoseLitersPerTree: 650, maxDoseLitersPerTree: 850 },
    paran: { targetDoseLitersPerTree: 650, maxDoseLitersPerTree: 850 },
    eilat: { targetDoseLitersPerTree: 650, maxDoseLitersPerTree: 850 },
  },
  // areaId -> { station: string, kcProfile: 'valley' | 'arava' }
  areaMappings: {},
};

/**
 * ניחוש ברירת מחדל חכם לאזור ותחנה לפי שם המטע/לקוח (ניתן לדריסה מלאה בהגדרות)
 */
export function inferAreaDefaults(areaName = '', clientName = '') {
  const hay = `${areaName} ${clientName}`;
  if (/רשפים|עמק|צפון|בית שאן|חוות עדן/.test(hay)) {
    return { region: 'north', regionLabel: 'הצפון', station: 'חוות עדן', kcProfile: 'valley' };
  }
  if (/ארגמן|יפית/.test(hay)) {
    return { region: 'valley', regionLabel: 'מטעי הבקעה', station: 'ביצת ארגמן', kcProfile: 'valley' };
  }
  if (/גלגל|תומר|פצאל|נערן|אביחי|בראשית|שורשים|בקעת/.test(hay)) {
    return { region: 'valley', regionLabel: 'מטעי הבקעה', station: 'גלגל', kcProfile: 'valley' };
  }
  if (/בית הערבה|אלמוג|קליה|מצפה שלם/.test(hay)) {
    return { region: 'valley', regionLabel: 'מטעי הבקעה', station: 'בית הערבה', kcProfile: 'valley' };
  }
  if (/עין תמר|נאות הכיכר|סדום/.test(hay)) {
    return { region: 'arava', regionLabel: 'ערבה', station: 'סדום', kcProfile: 'arava' };
  }
  if (/עין יהב|חצבה|עידן/.test(hay)) {
    return { region: 'arava', regionLabel: 'ערבה', station: 'חצבה', kcProfile: 'arava' };
  }
  if (/פארן|צופר|צוקים|יהל/.test(hay)) {
    return { region: 'arava', regionLabel: 'ערבה', station: 'פארן', kcProfile: 'arava' };
  }
  if (/אילות|אילת|סמר|קטורה|גרופית|יטבתה|אליפז|ערבה/.test(hay)) {
    return { region: 'arava', regionLabel: 'ערבה', station: 'אילת', kcProfile: 'arava' };
  }
  return { region: 'valley', regionLabel: 'מטעי הבקעה', station: 'גלגל', kcProfile: 'valley' };
}
