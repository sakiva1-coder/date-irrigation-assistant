import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { regionGroups } from '../regionGroups';
import { decide, type Evidence } from '../decision';
import './weekly.css';

type Num = number | null;
type EventRow = {
  ts: string;
  mm: Num;
  pre: Num;
  low: Num;
  deepPre: Num;
  deepLow: Num;
  hours: Num;
  et: Num;
  rain: boolean;
};
type Plot = Omit<Evidence, 'events'> & {
  previous?: { total: number; count: Num; pct: number; target: number } | null;
  id: string;
  name: string;
  station: string;
  etDays: number;
  actual: Num;
  base: Num;
  total: Num;
  pct: number;
  delivered: Num;
  count: Num;
  dose: Num;
  opening: string;
  confidence: string;
  reason: string;
  warnings: string[];
  depth: number;
  deep?: number;
  target: number;
  cb?: number;
  ts?: string;
  rate: Num;
  typical: Num;
  typicalEt: Num;
  cycles: number;
  historyDays: number;
  events: EventRow[];
  forecastRain: boolean;
  check: string;
  split: boolean;
  priorScore: string | null;
  scoreNow: string | null;
  learned: Num;
  useHistory: boolean;
};
type Report = {
  generated: string;
  archiveError: boolean;
  week: { dates: string[]; past: string[] };
  plots: Plot[];
};
const day = (s: string) => s.slice(5, 10).split('-').reverse().join('/');
const interval = (ds: string[]) => day(ds[0]) + ' – ' + day(ds[6]);
const order = regionGroups.flatMap((group) => group.ids);
const groupName = (p: Plot) =>
  regionGroups.find((group) => group.ids.includes(p.regionId ?? ''))?.title ?? 'ללא שיוך';
const plotName = (p: Plot) =>
  p.sourceName && p.name.indexOf(p.sourceName) < 0 && p.sourceName === 'נערן'
    ? 'נערן · ' + p.name.split(' · ').pop()
    : p.name;
const index = (p: Plot) =>
  order.includes(p.regionId ?? '') ? order.indexOf(p.regionId!) : order.length;
export function WeeklyPlan({ revision }: { revision: number }) {
  const [data, setData] = useState<Report>();
  const [error, setError] = useState('');
  const [filter, setFilter] = useState(0);
  const [meters, setMeters] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    setMeters({});
    setData(undefined);
    setError('');
    fetch('/api/weekly-plan' + (revision ? '?refresh=1' : ''), { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((r) => {
        if (!ctrl.signal.aborted) setData(r);
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setError('לא ניתן לטעון את התכנון. בדוק את החיבור לפיטק ולתחנות ולחץ על רענן נתונים.');
      });
    return () => ctrl.abort();
  }, [revision]);
  if (!data)
    return (
      <div role="status" className="card empty-state">
        {error || 'מנתח את ההשקיות ותגובת הקרקע בכל חלקה. הטעינה הראשונה עשויה להימשך כמה דקות…'}
      </div>
    );
  const all = data.plots.map((p) => {
    const input = meters[p.id];
    const meter =
      input?.trim() && Number.isFinite(Number(input)) && Number(input) >= 0 ? Number(input) : undefined;
    return { p, advice: decide(p, meter), manual: meter != null };
  });
  const groups = [
    all,
    ...['open', 'wait', 'check', 'done'].map((k) => all.filter((x) => x.advice.kind === k)),
  ];
  const rows = groups[filter]
    .filter(({ p }) =>
      (p.name + ' ' + p.sourceName + ' ' + p.station + ' ' + groupName(p)).includes(query.trim()),
    )
    .sort(
      ({ p: a }, { p: b }) =>
        index(a) - index(b) || plotName(a).localeCompare(plotName(b), 'he', { numeric: true }),
    );
  return (
    <section className="weekly">
      <div className="wp-head">
        <div>
          <h2>
            תכנון השקיה <bdi>{interval(data.week.dates)}</bdi>
          </h2>
          <p>
            לפי ביצוע והתאדות בשבוע <bdi>{interval(data.week.past)}</bdi> · מ״ק לדונם · עודכן{' '}
            {new Date(data.generated).toLocaleString('he-IL', {
              timeZone: 'Asia/Jerusalem',
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </p>
        </div>
        <label>
          <Search size={16} />
          <input
            aria-label="חיפוש חלקה"
            placeholder="חיפוש חלקה או תחנה"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="wp-filters">
        {['כל החלקות', 'פתיחה היום בכפוף לאימות', 'להמתין', 'בדיקת שטח', 'הושלמו'].map((s, i) => (
          <button key={s} aria-pressed={i === filter} onClick={() => setFilter(i)}>
            {s} · {groups[i].length}
          </button>
        ))}
      </div>
      <p>
        מנות במ״ק לדונם. כשחסר דיווח ביצוע, הזן את הכמות מהמד בפירוט החלקה לחישוב היתרה. לפני שינוי יש
        לוודא שאין שטיפה או סגירה מתוכננת.
      </p>
      {data.archiveError && (
        <p role="alert">שמירת ההיסטוריה נכשלה בחלק מהחלקות. מוצגים הנתונים הזמינים מפיטק.</p>
      )}
      {!rows.length && <p>אין חלקות להצגה בבחירה הנוכחית.</p>}
      {rows.map(({ p, advice: a, manual }, i) => (
        <Fragment key={p.id}>
          {(!i || groupName(rows[i - 1].p) !== groupName(p)) && (
            <h3 className="wp-zone">{groupName(p)}</h3>
          )}
          {(!i || rows[i - 1].p.station !== p.station) && (
            <div className="wp-station">
              תחנת {p.station} · {p.etDays} מתוך 7 ימי התאדות
            </div>
          )}
          <details className={'wp-row ' + a.kind}>
            <summary>
              <div className="wp-name">
                <strong>{plotName(p)}</strong>
                <small>{p.ts ? 'עדכון חיישן ' + day(p.ts) + ' ' + p.ts.slice(11) : 'ללא קריאה'}</small>
              </div>
              <div className="wp-action">
                <strong>{a.title}</strong>
                <span>{a.next}</span>
              </div>
              <div>
                <small>שבוע שעבר</small>
                {p.actual ?? 'לא דווח'}
              </div>
              <div>
                <small>{p.total == null ? 'אומדן אזורי בלבד' : 'תכנון שבועי'}</small>
                {p.total ?? p.reference ?? '—'}{' '}
                {p.pct !== 0 && (
                  <bdi>
                    ({p.pct > 0 ? '+' : ''}
                    {p.pct}%)
                  </bdi>
                )}
              </div>
              <div>
                <small>{manual ? 'לפי המד' : 'ניתן השבוע'}</small>
                {a.given ?? 'לא דווח'}
              </div>
              <div className="wp-total">
                <small>נותר השבוע</small>
                {p.total == null ? 'חסרה התאדות' : (a.left ?? 'הזן ביצוע בפירוט')}
              </div>
              <ChevronDown size={18} />
              <div className="wp-evidence">
                <span>
                  {a.why}
                  {a.why && a.previous ? ' · ' : ''}
                  {a.previous} {a.splitNote} {a.adjustment} {a.missing}
                </span>
                {a.qtyText && (
                  <b>
                    {a.given == null ? 'תכנון אם טרם השקית' : 'חלוקת היתרה'} · {a.qtyText}
                  </b>
                )}
              </div>
              {(a.kind === 'open' || p.valveIssue) && (
                <small className="wp-alert">
                  {a.kind === 'open' ? a.rainCheck : ''}{' '}
                  {p.valveIssue && p.cb != null ? 'להצליב את דיווח המגוף עם מד המים.' : ''}
                </small>
              )}
            </summary>
            <div className="wp-body">
              <div className="wp-meter">
                <label>
                  כמה מ״ק לדונם נתת מתחילת השבוע?{' '}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    placeholder="כולל היום"
                    value={meters[p.id] ?? ''}
                    onChange={(e) => {
                      setMeters({ ...meters, [p.id]: e.target.value });
                      if (filter) setFilter(0);
                    }}
                  />
                </label>
                <button type="button" onClick={() => setMeters({ ...meters, [p.id]: '' })}>
                  חזרה לפיטק
                </button>
                <span aria-live="polite">
                  {Number(meters[p.id]) < 0
                    ? 'יש להזין ערך חיובי או אפס'
                    : manual && a.left != null
                      ? 'נותרו ' + a.left + ' מ״ק לדונם. ' + a.qtyText
                      : 'החישוב זמני עד לרענון, ללא שינוי בבקר'}
                </span>
              </div>
              <p>
                ביטחון {p.confidence} · {p.name} · {p.station} · {p.reason} {a.rainCheck}
              </p>
              {p.warnings.length > 0 && <strong>{p.warnings.join(' · ')}</strong>}
              <p>
                בעומק {p.depth} ס״מ נמדדו {p.cb ?? '—'} סנטיבר{' '}
                {p.ts && (
                  <bdi>
                    {day(p.ts)} {p.ts.slice(11)}
                  </bdi>
                )}{' '}
                · יעד {p.target} · שינוי ב־24 שעות <bdi>{p.rate ?? '—'}</bdi> סנטיבר
              </p>
              <p>
                מנת הבסיס {p.base ?? 'לא נקבעה'} לפי {p.etDays} ימי התאדות ומקדמי השבוע הקרוב. מתחילת
                השבוע דווחו {p.delivered ?? '—'} מ״ק לדונם.
              </p>
              {p.forecastRain && (
                <p>צפוי גשם בטווח התחזית הזמין. יש לבדוק את ההרטבה בפועל לפני הפתיחה.</p>
              )}
              <h3>השקיות בשבוע הקודם</h3>
              {p.events.length ? (
                <div className="wp-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>תחילת השקיה</th>
                        <th>מ״ק לדונם</th>
                        <th>{p.depth} ס״מ לפני / מינימום</th>
                        <th>{p.deep ?? '—'} ס״מ לפני / מינימום</th>
                        <th>שעות עד היעד</th>
                        <th>התאדות עד היעד (מ״מ)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.events.map((e) => (
                        <tr key={e.ts}>
                          <td>
                            <bdi>
                              {day(e.ts)} {e.ts.slice(11)}
                            </bdi>{' '}
                            {e.rain ? '· גשם' : ''}
                          </td>
                          <td>{e.mm ?? '—'}</td>
                          <td>
                            {e.pre ?? '—'} / {e.low ?? '—'}
                          </td>
                          <td>
                            {e.deepPre ?? '—'} / {e.deepLow ?? '—'}
                          </td>
                          <td>{e.hours ?? '—'}</td>
                          <td>{e.et ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>לא זוהתה פתיחת מגוף בשעות המדווחות.</p>
              )}
              <small>
                מינימום ב־12 שעות מסיום ההשקיה. הכמות לפי דיווח יומי, ללא חלוקה בין פתיחות באותו יום. קו
                מציין נתון חסר או יעד שטרם נצפה.
              </small>
              <h3>מה השתנה בחלקה?</h3>
              {p.previous && (
                <p>
                  בהמלצה הראשונה של יום ראשון שעבר הוצעו {p.previous.total} מ״ק לדונם ב־
                  {p.previous.count ?? '—'} השקיות. בפועל דווחו {p.actual ?? '—'} מ״ק לדונם וזוהו{' '}
                  {p.events.length} פתיחות.
                </p>
              )}
              <p>
                פתיחות בטווח היעד מתוך פתיחות שנמדדו · בשבוע הקודם <bdi>{p.scoreNow ?? '—'}</bdi> · שבוע
                לפניו <bdi>{p.priorScore ?? '—'}</bdi>
              </p>
              <p>
                {p.historyDays} ימי היסטוריה · {p.cycles} השקיות עם תגובה מדודה · חציון זמן חזרה ליעד{' '}
                {p.typical ?? '—'} שעות · חציון התאדות מצטברת {p.typicalEt ?? '—'} מ״מ
              </p>
              <p>
                {p.useHistory
                  ? 'מועד הפתיחה משקלל גם מנות דומות בעבר.'
                  : 'מועד משוער מבוסס על קצב ההתייבשות ביממה האחרונה.'}{' '}
                יש לאמת מול קריאה עדכנית.
              </p>
              <strong>לבדיקה בשבוע הבא · {p.check}</strong>
            </div>
          </details>
        </Fragment>
      ))}
    </section>
  );
}
