import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Gauge,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  TrendingDown,
  TrendingUp,
  Minus,
  Search,
} from 'lucide-react';
import { fetchPhytechControl } from '../api';
import type { PhytechControlPlot, PhytechControlResponse } from '../types';

const CONTROL_CACHE_KEY = 'date_irrigation_phytech_control_v1';

function verdictBadgeClass(v: PhytechControlPlot['verdict']) {
  switch (v) {
    case 'saturated':
      return 'badge-over_severe';
    case 'dry':
      return 'badge-under_severe';
    case 'ok':
      return 'badge-optimal';
    default:
      return 'badge-no_data';
  }
}

export function PhytechControlTab() {
  const [data, setData] = useState<PhytechControlResponse | null>(() => {
    try {
      const raw = localStorage.getItem(CONTROL_CACHE_KEY);
      return raw ? (JSON.parse(raw) as PhytechControlResponse) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else if (!data) setLoading(true);
    setError(null);
    try {
      const res = await fetchPhytechControl(force);
      setData(res);
      try {
        localStorage.setItem(CONTROL_CACHE_KEY, JSON.stringify(res));
      } catch {
        // ignore quota
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בטעינת בקרת פיטק');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data]);

  useEffect(() => {
    load(false);
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.plots.filter((p) => {
      if (verdictFilter !== 'all' && p.verdict !== verdictFilter) return false;
      if (q) {
        const hay = `${p.areaName} ${p.plotName} ${p.station} ${p.variety}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, verdictFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, { areaName: string; regionLabel: string; station: string; plots: PhytechControlPlot[] }>();
    for (const p of filtered) {
      if (!map.has(p.areaId)) {
        map.set(p.areaId, {
          areaName: p.areaName,
          regionLabel: p.regionLabel,
          station: p.station,
          plots: [],
        });
      }
      map.get(p.areaId)!.plots.push(p);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Gauge size={20} color="var(--primary)" />
              בקרת פיטק · מצב החיישנים
            </h2>
            <p className="card-desc" style={{ marginBottom: 0 }}>
              לקביעת המנה השתמש בלשונית תכנון שבועי. כאן מוצגים מצב חיישן 60 ס"מ, המגמה השבועית, והאם היו השקיות על קרקע רוויה (&lt;15 CB לפני השקיה).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {data?.webUrl && (
              <a className="btn" href={data.webUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={15} />
                דשבורד פיטק
              </a>
            )}
            <button className="btn btn-primary" onClick={() => load(true)} disabled={refreshing || loading}>
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
              רענן בקרת פיטק
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="banner banner-error">
          <div>
            <strong>שגיאה:</strong> {error}
          </div>
          <button className="btn btn-sm" onClick={() => load(false)}>
            נסה שוב
          </button>
        </div>
      )}

      {data && !data.connected && (
        <div className="banner banner-warn">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={20} />
            <div>
              <strong>דשבורד פיטק אינו זמין כרגע:</strong> {data.error}
            </div>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="card empty-state">
          <RefreshCw size={28} className="spin" style={{ marginBottom: 10 }} />
          <div>מנתח היסטוריית 7 ימים מפיטק לכל החלקות...</div>
        </div>
      ) : data && data.connected ? (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">סה"כ חלקות</span>
              <span className="kpi-value">{data.summary.total}</span>
              <span className="kpi-sub">נבדקו ב-7 ימים אחרונים</span>
            </div>
            <div className="kpi-card kpi-over">
              <span className="kpi-label">רווי מדי / הושקה על רטוב</span>
              <span className="kpi-value">{data.summary.saturated}</span>
              <span className="kpi-sub">שקול להפחית 10%–15%</span>
            </div>
            <div className="kpi-card kpi-under">
              <span className="kpi-label">מגמת ייבוש</span>
              <span className="kpi-value">{data.summary.dry}</span>
              <span className="kpi-sub">שקול לתגבר / להקדים</span>
            </div>
            <div className="kpi-card kpi-optimal">
              <span className="kpi-label">תקין (סביב 20 CB)</span>
              <span className="kpi-value">{data.summary.ok}</span>
              <span className="kpi-sub">להמשיך לפי טבלת ההתאדות</span>
            </div>
          </div>

          <div className="filters-bar">
            <div className="filter-group" style={{ flex: '1 1 220px' }}>
              <Search size={16} color="var(--text-muted)" />
              <input
                className="input"
                style={{ width: '100%' }}
                placeholder="חיפוש לפי מטע, חלקה או תחנה..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <label>תוצאת בקרה:</label>
              <select
                className="select"
                value={verdictFilter}
                onChange={(e) => setVerdictFilter(e.target.value)}
              >
                <option value="all">הכל</option>
                <option value="saturated">רווי מדי (הושקה על רטוב)</option>
                <option value="dry">מגמת ייבוש</option>
                <option value="ok">תקין</option>
                <option value="sensor_issue">בעיית חיישן / מגוף</option>
              </select>
            </div>
          </div>

          {grouped.length === 0 ? (
            <div className="card empty-state">אין חלקות להצגה לפי הסינון.</div>
          ) : (
            grouped.map(([areaId, group]) => (
              <section className="orchard-card" key={areaId}>
                <div className="orchard-header">
                  <div className="orchard-title-wrap">
                    <h2 className="orchard-title">{group.areaName}</h2>
                    <span className="meta-pill">{group.regionLabel}</span>
                    <span className="meta-pill meta-pill-station">תחנת {group.station}</span>
                  </div>
                  <span className="meta-pill">{group.plots.length} חלקות</span>
                </div>

                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>חלקה</th>
                        <th>חיישן 60 ס"מ</th>
                        <th>מגמה שבועית</th>
                        <th>השקיה בפועל (7 ימים)</th>
                        <th>בדיקת רוויה לפני השקיה</th>
                        <th>הערה לפי החיישן בלבד</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.plots.map((p) => (
                        <tr key={`${p.areaId}-${p.plotId}`}>
                          <td>
                            <div className="plot-name">{p.plotName}</div>
                            <div className="plot-sub">
                              {p.variety}
                              {p.areaDunam > 0 ? ` • ${p.areaDunam} דונם` : ''}
                            </div>
                          </td>

                          <td className="num">
                            {p.cb60 !== null ? (
                              <>
                                <div className="num-lg">{p.cb60} CB</div>
                                <div className="num-muted">עומק {p.usedDepth} ס"מ</div>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>

                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.84rem', fontWeight: 600 }}>
                              {p.trendDirection === 'falling' && <TrendingDown size={15} color="#1565c0" />}
                              {p.trendDirection === 'rising' && <TrendingUp size={15} color="#c62828" />}
                              {p.trendDirection === 'stable' && <Minus size={15} color="#2e7d32" />}
                              <span>{p.trendLabel}</span>
                            </div>
                          </td>

                          <td className="num">
                            <div>{p.actualWeeklyMm} מ"מ</div>
                            {p.regionWeeklyRecMm !== null && (
                              <div className="num-muted">מומלץ אזור: {p.regionWeeklyRecMm} מ"מ</div>
                            )}
                          </td>

                          <td>
                            {p.irrigEvents.length === 0 ? (
                              <span className="num-muted">לא זוהו השקיות</span>
                            ) : p.saturatedIrrigCount > 0 ? (
                              <span className="badge badge-over_severe">
                                {p.saturatedIrrigCount} השקיות על &lt;15 CB
                              </span>
                            ) : (
                              <span className="badge badge-optimal">
                                {p.irrigEvents.length} השקיות (לא רווי)
                              </span>
                            )}
                          </td>

                          <td style={{ maxWidth: 320 }}>
                            <div style={{ marginBottom: 4 }}>
                              <span className={`badge ${verdictBadgeClass(p.verdict)}`}>{p.verdictLabel}</span>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                              {p.sundayNote}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))
          )}
        </>
      ) : null}
    </div>
  );
}
