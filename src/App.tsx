import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Droplets,
  CloudSun,
  Settings,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Search,
  BarChart3,
  Gauge,
} from 'lucide-react';
import { fetchDashboard } from './api';
import { PlotDetailDrawer } from './components/PlotDetailDrawer';
import { EvaporationTab } from './components/EvaporationTab';
import { SettingsTab } from './components/SettingsTab';
import type { AnalyzedPlot, DashboardResponse } from './types';

type TabKey = 'dashboard' | 'evaporation' | 'settings';

function barColor(status: AnalyzedPlot['status']) {
  switch (status) {
    case 'under_severe':
      return '#c62828';
    case 'under_mild':
      return '#ef6c00';
    case 'optimal':
      return '#2e7d32';
    case 'wait_dry':
      return '#00897b';
    case 'over_mild':
      return '#0288d1';
    case 'over_severe':
      return '#1565c0';
    default:
      return '#9e9e9e';
  }
}

export function App() {
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedPlot, setSelectedPlot] = useState<AnalyzedPlot | null>(null);

  const loadData = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboard(force);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שגיאה בטעינת הנתונים');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const filteredPlots = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.plots.filter((p) => {
      if (regionFilter !== 'all' && p.region !== regionFilter) return false;
      if (statusFilter === 'under' && p.status !== 'under_severe' && p.status !== 'under_mild') {
        return false;
      }
      if (statusFilter === 'over' && p.status !== 'over_severe' && p.status !== 'over_mild') {
        return false;
      }
      if (statusFilter === 'optimal' && p.status !== 'optimal') return false;
      if (statusFilter === 'wait_dry' && p.status !== 'wait_dry') return false;
      if (
        statusFilter === 'cb_alert' &&
        p.soilStatus !== 'very_dry' &&
        p.soilStatus !== 'mild_dry'
      ) {
        return false;
      }
      if (q) {
        const hay = `${p.areaName} ${p.plotName} ${p.station} ${p.variety}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, regionFilter, statusFilter, search]);

  const groupedByOrchard = useMemo(() => {
    const map = new Map<string, { areaName: string; regionLabel: string; station: string; kcProfileLabel: string; evapMm: number | null; plots: AnalyzedPlot[] }>();
    for (const p of filteredPlots) {
      if (!map.has(p.areaId)) {
        map.set(p.areaId, {
          areaName: p.areaName,
          regionLabel: p.regionLabel,
          station: p.station,
          kcProfileLabel: p.kcProfileLabel,
          evapMm: p.stationWeeklyEvapMm,
          plots: [],
        });
      }
      map.get(p.areaId)!.plots.push(p);
    }
    return Array.from(map.entries());
  }, [filteredPlots]);

  const dateRangeLabel = useMemo(() => {
    const dates = data?.evaporation?.dates || [];
    if (!dates.length) return '';
    return `${dates[0]} עד ${dates[dates.length - 1]}`;
  }, [data]);

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand">
          <div className="brand-icon">
            <Droplets size={24} />
          </div>
          <div>
            <h1>עוזר השקיה למטעי תמרים</h1>
            <p>
              המלצה שבועית לפי התאדות פנמן × מקדם השקיה + חיישן פיטק 60 ס"מ (יעד {data?.config.tensiometerRules.targetCb ?? 20} CB)
              {dateRangeLabel ? ` • ${dateRangeLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <nav className="nav-tabs">
            <button
              className={`nav-tab ${tab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setTab('dashboard')}
            >
              <BarChart3 size={16} />
              המלצות וניתוח שבועי
            </button>
            <button
              className={`nav-tab ${tab === 'evaporation' ? 'active' : ''}`}
              onClick={() => setTab('evaporation')}
            >
              <CloudSun size={16} />
              תחנות התאדות (9)
            </button>
            <button
              className={`nav-tab ${tab === 'settings' ? 'active' : ''}`}
              onClick={() => setTab('settings')}
            >
              <Settings size={16} />
              מקדמים והגדרות
            </button>
          </nav>

          {data?.phytech.webUrl && (
            <a
              className="btn btn-ghost-light"
              href={data.phytech.webUrl}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={15} />
              דשבורד פיטק
            </a>
          )}

          <button
            className="btn btn-ghost-light"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            רענן הכל
          </button>
        </div>
      </header>

      <main className="main-content">
        {error && (
          <div className="banner banner-error">
            <div>
              <strong>שגיאה:</strong> {error}
            </div>
            <button className="btn btn-sm" onClick={() => loadData(false)}>
              נסה שוב
            </button>
          </div>
        )}

        {data && !data.phytech.connected && (
          <div className="banner banner-warn">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <AlertTriangle size={20} />
              <div>
                <strong>דשבורד פיטק אינו זמין כרגע</strong> — {data.phytech.error}.
                הפעל את <code>phytech-dashboard</code> (פורט 3001) כדי למשוך אוטומטית את חלקות התמרים, חיישני ה-60 ס"מ וההשקיה בפועל. בינתיים נתוני ההתאדות והמקדמים זמינים בטאבים.
              </div>
            </div>
            <button className="btn btn-sm" onClick={() => loadData(false)}>
              בדוק חיבור מחדש
            </button>
          </div>
        )}

        {loading && !data ? (
          <div className="card empty-state">
            <RefreshCw size={28} className="spin" style={{ marginBottom: 10 }} />
            <div>טוען נתוני התאדות מ-9 תחנות ונתוני חלקות מפיטק...</div>
          </div>
        ) : data && tab === 'dashboard' ? (
          <>
            {/* KPI Strip */}
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">סה"כ חלקות תמרים</span>
                <span className="kpi-value">{data.summary.totalPlots}</span>
                <span className="kpi-sub">ב-{data.areas.length} מטעים</span>
              </div>
              <div className="kpi-card kpi-under">
                <span className="kpi-label">משקה פחות מההמלצה</span>
                <span className="kpi-value">{data.summary.underCount}</span>
                <span className="kpi-sub">חלקות בחסר השקיה</span>
              </div>
              <div className="kpi-card kpi-over">
                <span className="kpi-label">משקה יותר מההמלצה</span>
                <span className="kpi-value">{data.summary.overCount}</span>
                <span className="kpi-sub">חלקות בעודף השקיה</span>
              </div>
              <div className="kpi-card kpi-optimal">
                <span className="kpi-label">מאוזן / המתנה לייבוש</span>
                <span className="kpi-value">{data.summary.optimalCount + (data.summary.waitDryCount || 0)}</span>
                <span className="kpi-sub">
                  {data.summary.waitDryCount || 0} ממתינות לייבוש • {data.summary.optimalCount} בול בהמלצה
                </span>
              </div>
              <div className="kpi-card kpi-cb">
                <span className="kpi-label">חיישן 60 ס"מ יבש</span>
                <span className="kpi-value">{data.summary.cbAlertCount}</span>
                <span className="kpi-sub">מעל {data.config.tensiometerRules.optimalMaxCb} CB (צריך תגבור)</span>
              </div>
            </div>

            {/* Filters */}
            <div className="filters-bar">
              <div className="filter-group" style={{ flex: '1 1 220px' }}>
                <Search size={16} color="var(--text-muted)" />
                <input
                  className="input"
                  style={{ width: '100%' }}
                  placeholder="חיפוש לפי מטע, חלקה, זן או תחנה..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="filter-group">
                <label>אזור:</label>
                <select
                  className="select"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                >
                  <option value="all">כל האזורים</option>
                  <option value="valley">מטעי הבקעה</option>
                  <option value="arava">ערבה</option>
                  <option value="north">הצפון</option>
                </select>
              </div>

              <div className="filter-group">
                <label>מצב השקיה:</label>
                <select
                  className="select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">הכל</option>
                  <option value="under">פחות מההמלצה (חסר)</option>
                  <option value="over">יותר מההמלצה (עודף)</option>
                  <option value="optimal">בול בהמלצה</option>
                  <option value="wait_dry">המתנה לייבוש — תקין</option>
                  <option value="cb_alert">חיישן 60 ס"מ יבש (מעל היעד)</option>
                </select>
              </div>
            </div>

            {/* Orchard Tables */}
            {groupedByOrchard.length === 0 ? (
              <div className="card empty-state">
                אין חלקות להצגה לפי הסינון הנוכחי.
              </div>
            ) : (
              groupedByOrchard.map(([areaId, group]) => (
                <section className="orchard-card" key={areaId}>
                  <div className="orchard-header">
                    <div className="orchard-title-wrap">
                      <h2 className="orchard-title">{group.areaName}</h2>
                      <span className="meta-pill">{group.regionLabel}</span>
                      <span className="meta-pill meta-pill-station">
                        <CloudSun size={13} />
                        תחנת {group.station}
                        {group.evapMm !== null ? ` • ${group.evapMm} מ"מ/שבוע` : ''}
                      </span>
                      <span className="meta-pill">{group.kcProfileLabel}</span>
                    </div>
                    <span className="meta-pill">{group.plots.length} חלקות</span>
                  </div>

                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>חלקה</th>
                          <th>המלצת בסיס</th>
                          <th>חיישן 60 ס"מ</th>
                          <th>המלצה מתוקנת</th>
                          <th>השקיה בפועל</th>
                          <th>השוואה ופער</th>
                          <th>סטטוס וניתוח</th>
                          <th>פעולות</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.plots.map((p) => {
                          const ratio =
                            p.recommendedWeeklyMm && p.recommendedWeeklyMm > 0
                              ? Math.min(150, Math.round((p.actualWeeklyMm / p.recommendedWeeklyMm) * 100))
                              : 0;
                          return (
                            <tr key={`${p.areaId}-${p.plotId}`}>
                              <td>
                                <div className="plot-name">{p.plotName}</div>
                                <div className="plot-sub">
                                  {p.variety}
                                  {p.areaDunam > 0 ? ` • ${p.areaDunam} דונם` : ''}
                                  {` • Kc ${p.avgKc}`}
                                </div>
                                {(p.valveWarning || p.tensiometerWarning) && (
                                  <div className="warn-icon-row">
                                    {p.valveWarning && (
                                      <span className="mini-warn" title={p.valveWarning.detail}>
                                        <AlertTriangle size={11} /> מגוף לא משדר
                                      </span>
                                    )}
                                    {p.tensiometerWarning && (
                                      <span className="mini-warn" title={p.tensiometerWarning.detail}>
                                        <AlertTriangle size={11} /> חיישן קרקע
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>

                              <td className="num">
                                <div>{p.baseWeeklyMm !== null ? `${p.baseWeeklyMm} מ"מ` : '—'}</div>
                                <div className="num-muted">פנמן × מקדם</div>
                              </td>

                              <td>
                                <span className={`cb-chip cb-${p.soilStatus}`}>
                                  <Gauge size={13} />
                                  {p.cb60 !== null ? `${p.cb60} CB` : 'אין חיישן'}
                                </span>
                                {p.cb60 !== null && (
                                  <div className="plot-sub">
                                    {!p.isExact60Depth && p.cbUsedDepth ? `עומק ${p.cbUsedDepth} ס"מ • ` : ''}
                                    <span
                                      className={`adj-tag ${
                                        p.adjustmentPct > 0
                                          ? 'adj-pos'
                                          : p.adjustmentPct < 0
                                          ? 'adj-neg'
                                          : 'adj-zero'
                                      }`}
                                    >
                                      {p.adjustmentPct === -100
                                        ? 'עצור השקיה'
                                        : p.adjustmentPct > 0
                                        ? `+${p.adjustmentPct}%`
                                        : `${p.adjustmentPct}%`}
                                    </span>
                                  </div>
                                )}
                              </td>

                              <td className="num">
                                <div className="num-lg" style={{ color: p.recommendedWeeklyMm === 0 ? '#00695c' : 'var(--primary)' }}>
                                  {p.recommendedWeeklyMm !== null ? `${p.recommendedWeeklyMm} מ"מ` : '—'}
                                </div>
                                <div className="num-muted">
                                  {p.recommendedWeeklyMm === 0 && p.adjustmentPct === -100
                                    ? `המתן לייבוש (~${data.config.tensiometerRules.targetCb} CB)`
                                    : p.recommendedTotalM3 !== null
                                    ? `${p.recommendedTotalM3} קוב לחלקה`
                                    : p.recommendedDailyMm !== null
                                    ? `${p.recommendedDailyMm} מ"מ/יום`
                                    : ''}
                                </div>
                              </td>

                              <td className="num">
                                <div className="num-lg">{p.actualWeeklyMm} מ"מ</div>
                                <div className="num-muted">
                                  {p.actualTotalM3 !== null ? `${p.actualTotalM3} קוב` : '7 ימים אחרונים'}
                                </div>
                              </td>

                              <td>
                                <div className="compare-bar-wrap">
                                  <div className="num" style={{ fontSize: '0.82rem' }}>
                                    {p.status === 'wait_dry'
                                      ? 'לא הושקה (תקין)'
                                      : p.diffMm !== null
                                      ? `${p.diffMm > 0 ? '+' : ''}${p.diffMm} מ"מ${
                                          p.recommendedWeeklyMm && p.recommendedWeeklyMm > 0
                                            ? ` (${p.diffPct! > 0 ? '+' : ''}${p.diffPct}%)`
                                            : ' (עודף)'
                                        }`
                                      : '—'}
                                  </div>
                                  <div className="compare-bar-track">
                                    <div
                                      className="compare-bar-fill"
                                      style={{
                                        width: `${p.status === 'wait_dry' ? 100 : p.recommendedWeeklyMm === 0 && p.actualWeeklyMm > 0 ? 100 : Math.min(100, ratio)}%`,
                                        background: barColor(p.status),
                                      }}
                                    />
                                  </div>
                                </div>
                              </td>

                              <td>
                                <span className={`badge badge-${p.status}`}>{p.statusLabel}</span>
                              </td>

                              <td>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button
                                    className="btn btn-sm btn-primary"
                                    onClick={() => setSelectedPlot(p)}
                                  >
                                    פירוט
                                  </button>
                                  <a
                                    className="btn btn-sm"
                                    href={data.phytech.webUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="פתח בדשבורד פיטק"
                                  >
                                    <ExternalLink size={13} />
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))
            )}
          </>
        ) : data && tab === 'evaporation' ? (
          <EvaporationTab
            evaporation={data.evaporation}
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
          />
        ) : data && tab === 'settings' ? (
          <SettingsTab
            config={data.config}
            areas={data.areas}
            stations={data.evaporation.stationOrder}
            onSaved={() => loadData(false)}
          />
        ) : null}
      </main>

      {selectedPlot && data && (
        <PlotDetailDrawer
          plot={selectedPlot}
          phytechWebUrl={data.phytech.webUrl}
          targetCb={data.config.tensiometerRules.targetCb}
          onClose={() => setSelectedPlot(null)}
        />
      )}
    </div>
  );
}
export default App;
