import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Droplets,
  CloudSun,
  Settings,
  RefreshCw,
  MapPin,
  Split,
  CheckCircle2,
  Gauge,
} from 'lucide-react';
import { fetchRegions } from './api';
import { EvaporationTab } from './components/EvaporationTab';
import { PhytechControlTab } from './components/PhytechControlTab';
import { WeeklyPlan } from './components/WeeklyPlan';
import { SettingsTab } from './components/SettingsTab';
import type { RegionsResponse } from './types';

type TabKey = 'weekly' | 'regions' | 'phytech' | 'evaporation' | 'settings';

const CACHE_KEY = 'date_irrigation_regions_v1';

export function App() {
  const [revision, refreshPlan] = useState(0);
  const [tab, setTab] = useState<TabKey>('regions');
  const [data, setData] = useState<RegionsResponse | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? (JSON.parse(raw) as RegionsResponse) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else {
      try {
        if (!localStorage.getItem(CACHE_KEY)) setLoading(true);
      } catch {
        setLoading(true);
      }
    }
    setError(null);
    try {
      const res = await fetchRegions(force);
      setData(res);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(res));
      } catch {
        // ignore storage quota errors
      }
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

  const dateRangeLabel = useMemo(() => {
    const dates = data?.evaporation?.dates || [];
    if (!dates.length) return '';
    return `${dates[0]} עד ${dates[dates.length - 1]}`;
  }, [data]);

  const splitCount = useMemo(
    () => (data?.regions || []).filter((r) => r.shouldSplit).length,
    [data]
  );

  const rules = data?.config?.irrigationRules || {
    treesPerDunam: 12.3,
    targetDoseLitersPerTree: 750,
    maxDoseLitersPerTree: 1100,
  };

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
              המלצה שבועית לפי אזורים (מצפון לדרום) • התאדות × מקדם • מנה {rules.targetDoseLitersPerTree} ל' לעץ (פיצול מעל {rules.maxDoseLitersPerTree} ל')
              {dateRangeLabel ? ` • ${dateRangeLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <nav className="nav-tabs">
            <button
              className={`nav-tab ${tab === 'regions' ? 'active' : ''}`}
              onClick={() => setTab('regions')}
            >
              <MapPin size={16} />
              המלצות לפי אזורים
            </button>
            <button className={`nav-tab ${tab === 'weekly' ? 'active' : ''}`} onClick={() => setTab('weekly')}>
              <Droplets size={16} /> תכנון שבועי
            </button>
            <button
              className={`nav-tab ${tab === 'phytech' ? 'active' : ''}`}
              onClick={() => setTab('phytech')}
            >
              <Gauge size={16} />
              בקרת פיטק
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

          <button
            className="btn btn-ghost-light"
            onClick={() => tab === 'weekly' ? refreshPlan(v=>v+1) : loadData(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            רענן נתונים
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

        {loading && !data ? (
          <div className="card empty-state">
            <RefreshCw size={28} className="spin" style={{ marginBottom: 10 }} />
            <div>טוען נתוני התאדות מ-9 תחנות...</div>
          </div>
        ) : data && tab === 'regions' ? (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">אזורים במעקב</span>
                <span className="kpi-value">{data.regions.length}</span>
                <span className="kpi-sub">מסודרים מצפון לדרום</span>
              </div>
              <div className="kpi-card kpi-optimal">
                <span className="kpi-label">השקיה 1 בשבוע</span>
                <span className="kpi-value">{data.regions.length - splitCount}</span>
                <span className="kpi-sub">עד {rules.maxDoseLitersPerTree} ל' לעץ</span>
              </div>
              <div className="kpi-card kpi-cb">
                <span className="kpi-label">מומלץ לפצל השקיה</span>
                <span className="kpi-value">{splitCount}</span>
                <span className="kpi-sub">מעל {rules.maxDoseLitersPerTree} ל' לעץ בשבוע</span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">מנת יעד ברירת מחדל</span>
                <span className="kpi-value">{rules.targetDoseLitersPerTree} ל'</span>
                <span className="kpi-sub">
                  {((rules.targetDoseLitersPerTree * rules.treesPerDunam) / 1000).toFixed(1)} קוב/דונם ({rules.treesPerDunam} עצים)
                </span>
              </div>
            </div>

            <section className="orchard-card">
              <div className="orchard-header">
                <div className="orchard-title-wrap">
                  <h2 className="orchard-title">המלצת השקיה שבועית לפי אזורים (מצפון לדרום)</h2>
                  <span className="meta-pill">{dateRangeLabel}</span>
                </div>
                <span className="meta-pill">1 מ"מ = 1 קוב לדונם</span>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>אזור ותחנה</th>
                      <th>התאדות שבועית</th>
                      <th>מקדם השקיה (Kc)</th>
                      <th>מספר השקיות בשבוע</th>
                      <th>מנה להשקיה</th>
                      <th>המלצה שבועית (קוב/דונם)</th>
                      <th>המלצה שבועית (ליטר לעץ)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { title: 'צפון', ids: ['eden'] },
                      { title: 'בקעה', ids: ['argaman', 'gilgal', 'yanshuf', 'beit_haarava'] },
                      { title: 'ערבה', ids: ['sdom', 'hatzeva', 'paran', 'eilat'] },
                    ].map((group) => {
                      const groupRegions = group.ids
                        .map((id) => data.regions.find((r) => r.id === id))
                        .filter((r): r is NonNullable<typeof r> => Boolean(r));
                      if (!groupRegions.length) return null;
                      return (
                        <>
                          <tr key={`hdr-${group.title}`} style={{ background: '#eef4f0' }}>
                            <td
                              colSpan={8}
                              style={{
                                fontWeight: 800,
                                fontSize: '0.96rem',
                                color: 'var(--primary-dark)',
                                padding: '9px 14px',
                              }}
                            >
                              {group.title}
                            </td>
                          </tr>
                          {groupRegions.map((r) => {
                            const idx = data.regions.findIndex((item) => item.id === r.id);
                            return (
                              <tr key={r.id}>
                                <td className="num" style={{ color: 'var(--text-muted)' }}>
                                  {idx + 1}
                                </td>
                                <td>
                                  <div className="plot-name" style={{ color: 'var(--orchard)' }}>
                                    {r.name}
                                  </div>
                                  <div className="plot-sub">
                                    תחנת {r.station} • {r.kcProfileLabel} • {r.treesPerDunam} עצים/דונם
                                  </div>
                                </td>

                                <td className="num">
                                  <div>
                                    {r.dailyAvgEvapMm !== null && r.dailyAvgEvapMm !== undefined
                                      ? `${r.dailyAvgEvapMm.toFixed(1)} מ"מ/יום`
                                      : '—'}
                                  </div>
                                  {r.validDays < r.totalDays && (
                                    <div className="num-muted">
                                      ({r.validDays}/{r.totalDays} ימים)
                                    </div>
                                  )}
                                </td>

                                <td className="num">
                                  <div>{r.avgKc.toFixed(2)}</div>
                                  <div className="num-muted">
                                    {r.kcProfile === 'arava' ? 'עשירון' : 'חודשי'}
                                  </div>
                                </td>

                                <td>
                                  {r.shouldSplit ? (
                                    <span className="badge badge-under_mild">
                                      <Split size={13} />
                                      לפצל ל-{r.irrigationsPerWeek}
                                    </span>
                                  ) : r.irrigationsPerWeek === 1 ? (
                                    <span className="badge badge-optimal">
                                      <CheckCircle2 size={13} />
                                      1 בשבוע
                                    </span>
                                  ) : (
                                    <span className="badge badge-no_data">{r.scheduleLabel}</span>
                                  )}
                                </td>

                                <td className="num">
                                  {r.doseM3PerDunam !== null ? (
                                    <>
                                      <div className="num-lg">{r.doseM3PerDunam} קוב/דונם</div>
                                      <div className="num-muted">{r.doseLitersPerTree} ל' לעץ</div>
                                    </>
                                  ) : (
                                    '—'
                                  )}
                                </td>

                                <td className="num">
                                  <div className="num-lg" style={{ color: 'var(--primary)' }}>
                                    {r.weeklyM3PerDunam !== null ? `${r.weeklyM3PerDunam} קוב` : '—'}
                                  </div>
                                  <div className="num-muted">לדונם בשבוע</div>
                                </td>

                                <td className="num">
                                  <div className="num-lg">
                                    {r.weeklyLitersPerTree !== null ? `${r.weeklyLitersPerTree} ל'` : '—'}
                                  </div>
                                  <div className="num-muted">לעץ בשבוע</div>
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : tab === 'weekly' ? (
          <WeeklyPlan revision={revision} />
        ) : tab === 'phytech' ? (
          <PhytechControlTab />
        ) : data && tab === 'evaporation' ? (
          <EvaporationTab
            evaporation={data.evaporation}
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
          />
        ) : data && tab === 'settings' ? (
          <SettingsTab
            config={data.config}
            areas={[]}
            stations={data.evaporation.stationOrder}
            onSaved={() => loadData(false)}
          />
        ) : null}
      </main>
    </div>
  );
}
export default App;
