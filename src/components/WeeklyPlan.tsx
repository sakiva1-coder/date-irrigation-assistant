import { useEffect, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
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
type Plot = {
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
const needs = (p: Plot) => p.warnings.length > 0;
const action = (p: Plot) => !!(p.pct || p.split || p.forecastRain || p.opening === 'הגיע ליעד');
const rank = (p: Plot) => (needs(p) ? 1 : action(p) ? 0 : 2);

export function WeeklyPlan({ revision }: { revision: number }) {
  const [data, setData] = useState<Report>();
  const [error, setError] = useState('');
  const [filter, setFilter] = useState(0);
  const [query, setQuery] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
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
  const all = data.plots;
  const groups = [
    all,
    all.filter((p) => !needs(p) && action(p)),
    all.filter(needs),
    all.filter((p) => p.pct !== 0),
  ];
  const rows = groups[filter]
    .filter((p) => (p.name + ' ' + p.station).includes(query.trim()))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'he', { numeric: true }));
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
        {['כל החלקות', 'לתשומת לב', 'לבדיקה', 'שינוי כמות'].map((s, i) => (
          <button key={s} aria-pressed={i === filter} onClick={() => setFilter(i)}>
            {s} · {groups[i].length}
          </button>
        ))}
      </div>
      <p>
        תכנון ניסיוני בלבד. הכמות היא לשבוע מלא, כולל מה שכבר ניתן. לפני ביצוע יש לבדוק גשם, מליחות,
        שטיפות וסגירה לפני גדיד.
      </p>
      {data.archiveError && (
        <p role="alert">שמירת ההיסטוריה נכשלה בחלק מהחלקות. מוצגים הנתונים הזמינים מפיטק.</p>
      )}
      {!rows.length && <p>אין חלקות להצגה בבחירה הנוכחית.</p>}
      {rows.map((p) => (
        <details className="wp-row" key={p.id}>
          <summary>
            <div>
              <strong>{p.name}</strong>
              <small>
                {p.station} · ביטחון {p.confidence}
              </small>
            </div>
            <div>
              <small>בפועל בשבוע שעבר</small>
              {p.actual ?? '—'}
            </div>
            <div>
              <small>בסיס אזורי</small>
              {p.base ?? '—'}
            </div>
            <div className="wp-total">
              <small>{needs(p) ? 'בסיס בלבד' : 'סך שבועי'}</small>
              {p.total ?? '—'}{' '}
              {p.pct !== 0 && (
                <bdi>
                  ({p.pct > 0 ? '+' : ''}
                  {p.pct}%)
                </bdi>
              )}
            </div>
            <div>
              <small>השקיות × מנה</small>
              {p.count ? (
                <bdi dir="ltr">
                  {p.count} × {p.dose}
                </bdi>
              ) : (
                '—'
              )}
            </div>
            <div>
              <small>פתיחה קרובה</small>
              {p.opening}
            </div>
            <ChevronDown size={18} />
            <span className={'wp-reason r' + rank(p)}>
              {p.reason}
              {p.split && needs(p) ? ' · תנודה גדולה, לבדוק אפשרות לפיצול' : ''}
            </span>
          </summary>
          <div className="wp-body">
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
              הבסיס חושב לפי {p.etDays} ימי התאדות ומקדמי השבוע הקרוב. מתחילת השבוע דווחו{' '}
              {p.delivered ?? '—'} מ״ק לדונם.
            </p>
            {p.forecastRain && <p>צפוי גשם בטווח התחזית הזמין. יש לבדוק את ההרטבה בפועל לפני הפתיחה.</p>}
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
      ))}
    </section>
  );
}
