type Num = number | null;
export type Evidence = {
  regionId?: string;
  sourceName?: string;
  reference: Num;
  maxDose: number;
  targetDose: number;
  sensorNote?: string;
  sensorFault: boolean;
  stale: boolean;
  deepCb: Num;
  coverage: number;
  valveIssue: boolean;
  todayRain: boolean;
  rainUnknown: boolean;
  rain: boolean;
  active: boolean;
  recentlyWatered: boolean;
  completed: number;
  wetCount: number;
  dryCount: number;
  cb?: number;
  target: number;
  depth: number;
  deep?: number;
  total: Num;
  count: Num;
  delivered: Num;
  opening: string;
  forecastRain: boolean;
  actual: Num;
  rate: Num;
  station: string;
  etDays: number;
  split: boolean;
  pct: number;
  reason: string;
  warnings: string[];
  events: { pre: Num; low: Num; hours: Num; mm: Num; rain: boolean }[];
};
const round = (x: number) => Math.round(x * 100) / 100;
export function decide(p: Evidence, meter?: number) {
  const given = meter ?? p.delivered;
  const left = p.total == null || given == null ? null : Math.max(0, round(p.total - given));
  const budget = left ?? p.total;
  const limit = p.maxDose > 0 && p.targetDose > 0;
  const last = p.events.filter((e) => e.pre != null && e.low != null && !e.rain).slice(-1)[0];
  const viableSplit = p.split && !p.rain && p.events.length < 7;
  const normal =
    p.total && limit
      ? Math.max(
          1,
          Math.ceil(p.total / p.maxDose),
          p.total > p.maxDose ? Math.round(p.total / p.targetDose) : 1,
        )
      : 0;
  const planned = Math.max(normal, p.count ?? 0, viableSplit ? p.events.length + 1 : 0);
  const n =
    budget != null && budget > 0 && limit && p.total
      ? Math.max(
          1,
          Math.ceil(budget / p.maxDose),
          given == null || given === 0
            ? planned
            : Math.min(
                Math.max(1, planned - p.completed),
                Math.ceil(round(budget / (p.total / planned))),
              ),
        )
      : 0;
  const dose = n && budget != null ? round(budget / n) : null;
  const qty = n > 1 ? n + ' מנות של כ־' + dose : 'מנה אחת של ' + dose;
  const qtyText = dose == null ? '' : qty + ' מ״ק לדונם';
  const checkMeter = given == null ? 'אם טרם השקית השבוע, ' : '';
  const value = p.cb == null ? '' : p.cb + ' סנטיבר בעומק ' + p.depth + ' ס״מ מול יעד ' + p.target;
  const deep = p.deepCb != null ? ' ובעומק ' + p.deep + ' ס״מ נמדדו ' + p.deepCb : '';
  const trend =
    p.rate != null && Math.abs(p.rate) >= 0.1
      ? ' · ' + (p.rate > 0 ? 'עלייה' : 'ירידה') + ' של ' + Math.abs(p.rate) + ' ביממה'
      : '';
  const signal = value + deep + trend;
  const previous =
    last && last.mm != null && last.pre! > last.low!
      ? 'בהשקיה של ' +
        last.mm +
        ' מ״ק לדונם המתח ירד מ־' +
        last.pre +
        ' ל־' +
        last.low +
        (last.hours != null ? ' וחזר ליעד אחרי ' + last.hours + ' שעות' : '') +
        '.'
      : p.actual === 0
        ? 'בשבוע שעבר לא דווחה השקיה.'
        : '';
  const rainCheck = p.rainUnknown ? 'לאמת שלא ירד גשם לפני פתיחה.' : '';
  let kind = 'check',
    title = '',
    next = '',
    why = signal;
  if (p.active) {
    kind = 'wait';
    title = 'השקיה פעילה';
    next = 'לא לפתוח מנה נוספת. לבדוק במד את הכמות בסיום ולעדכן יתרה.';
  } else if (left === 0) {
    kind = 'done';
    title = 'המנה השבועית הושלמה';
    next =
      p.cb != null && p.cb >= p.target
        ? 'לפני תוספת, לבדוק פיזור מים ותגובת החיישן.'
        : 'אין צורך לתכנן מנה נוספת לפי היעד השבועי.';
  } else if (p.cb == null || p.stale || p.sensorFault || p.warnings.some((x) => x.includes('קבועה'))) {
    title = p.cb == null ? 'לקבוע פתיחה לפי בדיקת שטח' : 'לאמת את החיישן לפני פתיחה';
    why =
      p.sensorNote ||
      (p.cb == null
        ? 'אין קריאה בעומק ' + p.depth + ' ס״מ.'
        : p.stale
          ? 'הקריאה האחרונה בת יותר משש שעות.'
          : 'הקריאה אינה משתנה.');
    next = 'לבדוק רטיבות ליד הטפטפת ולהשוות למד המים לפני קביעת מועד.';
  } else if (p.todayRain || p.forecastRain) {
    kind = 'wait';
    title = p.todayRain ? 'להמתין אחרי הגשם' : 'לבדוק גשם לפני פתיחה';
    next = 'לקרוא שוב את שני העומקים לאחר הגשם לפני קביעת המנה.';
  } else if (p.recentlyWatered) {
    kind = 'wait';
    title = 'להמתין לתגובת ההשקיה';
    next = 'לבדוק שוב 12 שעות מסיום ההשקיה לפני הוספת מים.';
  } else if (p.cb < p.target) {
    kind = 'wait';
    title = 'להמתין עם ההשקיה';
    next =
      (p.opening.startsWith('סביב') ? 'לבדוק שוב ' + p.opening : 'לבדוק שוב מחר בבוקר') +
      '. לשקול פתיחה רק כשהמתח יגיע ל־' +
      p.target +
      ' סנטיבר.';
    if (p.wetCount >= 2)
      next += ' בשתי פתיחות לפחות הקרקע עדיין הייתה רטובה בשני העומקים. להאריך את המרווח.';
    if (p.sensorNote) next += ' ' + p.sensorNote + '.';
  } else if (!qtyText) {
    title = 'לאמת את המנה היום';
    next = 'המתח הגיע ליעד. לבדוק התאדות והגדרות מנה לפני תכנון.';
  } else if (p.valveIssue || p.warnings.some((x) => x.includes('תגובה חלשה'))) {
    title = 'לבדוק היום אספקת מים';
    next = 'להשוות את מד המים לזמן פתיחת המגוף ולבדוק טפטפות לפני תוספת.';
  } else {
    kind = 'open';
    const verify = p.coverage < 126 || !!p.sensorNote;
    title = verify
      ? 'לאמת קריאה ולשקול פתיחה היום'
      : p.cb > p.target + 2
        ? 'לתת עדיפות לפתיחה היום'
        : 'לתכנן פתיחה היום';
    next =
      (verify ? 'לאמת שוב את המתח. ' : '') +
      checkMeter +
      'לתת ' +
      dose +
      ' מ״ק לדונם' +
      (n > 1 ? ' ולשמור ' + round(budget! - dose!) + ' להמשך השבוע. לבדוק שוב לפני המנה הבאה.' : '.');
    if (verify)
      next += ' ' + (p.sensorNote || 'בשבוע שעבר התקבלו רק ' + p.coverage + ' מתוך 168 קריאות.');
  }
  if (kind === 'wait' && p.sensorNote && !next.includes(p.sensorNote)) next += ' ' + p.sensorNote + '.';
  if (kind === 'open' && meter!=null && meter>0) next+=' אם השקית מאז קריאת החיישן, להמתין לקריאה חדשה לפני פתיחה.';
  if (!limit && p.total != null) next += ' יש לבדוק את הגדרות גודל המנה.';
  const splitNote =
    viableSplit && n > 1
      ? 'בגלל התנודה הגדולה כדאי לבחון פיצול ל־' + n + ' מנות בלי להגדיל את הסך.'
      : '';
  const missing =
    p.total == null
      ? 'יש רק ' + p.etDays + ' ימי התאדות בתחנת ' + p.station + '. להשלים נתונים לפני קביעת כמות.'
      : '';
  // Show sensitivity separately. It never changes the working budget without corroboration.
  const trial = !p.pct && !p.split && !p.rain && !p.todayRain && !p.forecastRain && p.rainUnknown &&
    !p.warnings.length && p.total!=null && p.actual!=null && p.cb!=null &&
    p.wetCount>=2 && p.wetCount===p.events.length && p.cb<p.target && p.actual>=p.total;
  const adjustment = trial
    ? 'אם לא ירד גשם ואין צורך בשטיפה, אפשר לבחון הפחתה של 10% ל־'+round(p.total!*0.9)+' מ״ק לדונם במקום '+p.total+'. ההפחתה לא נכללה ביתרה.'
    : p.pct
    ? 'תיקון של ' +
      Math.abs(p.pct) +
      '% ' +
      (p.pct > 0 ? 'כלפי מעלה' : 'כלפי מטה') +
      ' בגלל ' +
      p.reason +
      '.'
    : '';
  return {
    kind,
    title,
    why,
    next,
    previous,
    splitNote,
    missing,
    adjustment,
    rainCheck,
    given,
    left,
    qtyText,
    n,
    dose,
  };
}
