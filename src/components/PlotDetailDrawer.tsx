import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { X, ExternalLink, AlertTriangle, Droplets } from 'lucide-react';
import { fetchPlotDetail } from '../api';
import type { AnalyzedPlot, PlotTensiometerDetail } from '../types';

interface Props {
  plot: AnalyzedPlot;
  phytechWebUrl: string;
  targetCb: number;
  onClose: () => void;
}

export function PlotDetailDrawer({ plot, phytechWebUrl, targetCb, onClose }: Props) {
  const [detail, setDetail] = useState<PlotTensiometerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchPlotDetail(plot.plotId, plot.areaId, '2W')
      .then((d) => {
        if (active) setDetail(d);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'שגיאה בטעינת פירוט');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [plot.plotId, plot.areaId]);

  const chartData = useMemo(() => {
    if (!detail) return [];
    const byDate = new Map<string, { date: string; cb60Sum: number; cb60Cnt: number; irrigMm: number }>();

    for (const h of detail.hourly || []) {
      const d = (h.date || h.ts || '').slice(0, 10);
      if (!d) continue;
      if (!byDate.has(d)) byDate.set(d, { date: d, cb60Sum: 0, cb60Cnt: 0, irrigMm: 0 });
      const entry = byDate.get(d)!;
      const depthKey = String(plot.cbUsedDepth ?? 60);
      const val =
        typeof h.depths?.[depthKey] === 'number'
          ? h.depths[depthKey]
          : typeof h.rootZone === 'number'
          ? h.rootZone
          : null;
      if (val !== null) {
        entry.cb60Sum += val;
        entry.cb60Cnt += 1;
      }
    }

    const irrigList = detail.dailyIrrigation || detail.irrigations || [];
    for (const ir of irrigList) {
      const d = (ir.date || '').slice(0, 10);
      if (!d) continue;
      if (!byDate.has(d)) byDate.set(d, { date: d, cb60Sum: 0, cb60Cnt: 0, irrigMm: 0 });
      const entry = byDate.get(d)!;
      const amt = Number((ir as { amountMm?: number; amount?: number }).amountMm ?? (ir as { amount?: number }).amount ?? 0);
      if (Number.isFinite(amt)) {
        entry.irrigMm += amt;
      }
    }

    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((row) => ({
        date: row.date.slice(5),
        cb60: row.cb60Cnt > 0 ? Math.round((row.cb60Sum / row.cb60Cnt) * 10) / 10 : null,
        irrigMm: Math.round(row.irrigMm * 10) / 10,
      }));
  }, [detail, plot.cbUsedDepth]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--orchard)', fontWeight: 700 }}>
              {plot.areaName} • {plot.regionLabel}
            </div>
            <h2 style={{ margin: '2px 0 4px', fontSize: '1.2rem' }}>{plot.plotName}</h2>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {plot.variety} • {plot.areaDunam > 0 ? `${plot.areaDunam} דונם` : 'שטח לא הוזן'} • תחנה: {plot.station} ({plot.kcProfileLabel})
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a
              className="btn btn-sm"
              href={phytechWebUrl}
              target="_blank"
              rel="noreferrer"
              title="פתיחת דשבורד פיטק בחלון חדש"
            >
              <ExternalLink size={14} />
              פיטק
            </a>
            <button className="btn btn-sm" onClick={onClose} aria-label="סגור">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="insight-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Droplets size={17} color="var(--primary)" />
              <strong>המלצת העוזר לשבוע הקרוב</strong>
              <span className={`badge badge-${plot.status}`}>{plot.statusLabel}</span>
            </div>
            <div>{plot.insight}</div>
          </div>

          {(plot.valveWarning || plot.tensiometerWarning) && (
            <div className="banner banner-warn" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={18} />
                <div>
                  {plot.valveWarning && <div><strong>מגוף:</strong> {plot.valveWarning.detail || plot.valveWarning.title}</div>}
                  {plot.tensiometerWarning && <div><strong>חיישן קרקע:</strong> {plot.tensiometerWarning.detail || plot.tensiometerWarning.title}</div>}
                </div>
              </div>
            </div>
          )}

          <div className="drawer-stats">
            <div className="stat-box">
              <div className="stat-box-label">המלצת בסיס (פנמן × Kc)</div>
              <div className="stat-box-val">{plot.baseWeeklyMm ?? '—'} מ"מ</div>
            </div>
            <div className="stat-box">
              <div className="stat-box-label">חיישן {plot.cbUsedDepth ?? 60} ס"מ</div>
              <div className="stat-box-val">
                {plot.cb60 !== null ? `${plot.cb60} CB` : '—'}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                תיקון: {plot.adjustmentPct === -100 ? 'עצור השקיה' : plot.adjustmentPct > 0 ? `+${plot.adjustmentPct}%` : `${plot.adjustmentPct}%`}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-box-label">המלצה מתוקנת לשבוע</div>
              <div className="stat-box-val" style={{ color: 'var(--primary)' }}>
                {plot.recommendedWeeklyMm ?? '—'} מ"מ
              </div>
              {plot.recommendedTotalM3 !== null && (
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  {plot.recommendedTotalM3} קוב לחלקה
                </div>
              )}
            </div>
            <div className="stat-box">
              <div className="stat-box-label">השקיה בפועל (7 ימים)</div>
              <div className="stat-box-val">{plot.actualWeeklyMm} מ"מ</div>
              {plot.diffMm !== null && (
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  פער: {plot.diffMm > 0 ? `+${plot.diffMm}` : plot.diffMm} מ"מ ({plot.diffPct! > 0 ? `+${plot.diffPct}%` : `${plot.diffPct}%`})
                </div>
              )}
            </div>
          </div>

          {Object.keys(plot.latestDepthsCb).length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="section-title">קריאות אחרונות לפי עומק (CB)</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {Object.entries(plot.latestDepthsCb)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([depth, val]) => (
                    <span
                      key={depth}
                      className="meta-pill"
                      style={
                        Number(depth) === 60
                          ? { background: '#e8f5e9', color: '#1b5e20', border: '1px solid #a5d6a7' }
                          : undefined
                      }
                    >
                      {depth} ס"מ: <strong>{val} CB</strong>
                    </span>
                  ))}
              </div>
            </div>
          )}

          <div className="section-title">מגמת 14 ימים — חיישן {plot.cbUsedDepth ?? 60} ס"מ מול השקיה יומית</div>
          {loading ? (
            <div style={{ padding: 20, color: 'var(--text-muted)' }}>טוען נתוני חיישן והשקיה מפיטק...</div>
          ) : error ? (
            <div style={{ padding: 12, color: 'var(--under-severe)', fontSize: '0.85rem' }}>{error}</div>
          ) : chartData.length === 0 ? (
            <div style={{ padding: 12, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              אין נתוני היסטוריה זמינים לחלקה זו.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240, direction: 'ltr' }}>
              <ResponsiveContainer>
                <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4ece7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="cb" orientation="left" tick={{ fontSize: 11 }} unit=" CB" />
                  <YAxis yAxisId="mm" orientation="right" tick={{ fontSize: 11 }} unit=" מ״מ" />
                  <Tooltip />
                  <ReferenceLine
                    yAxisId="cb"
                    y={targetCb}
                    stroke="#2e7d32"
                    strokeDasharray="4 4"
                    label={{ value: `יעד ${targetCb} CB`, position: 'insideTopLeft', fontSize: 11, fill: '#2e7d32' }}
                  />
                  <Bar yAxisId="mm" dataKey="irrigMm" name="השקיה (מ״מ)" fill="#64b5f6" radius={[4, 4, 0, 0]} />
                  <Line
                    yAxisId="cb"
                    type="monotone"
                    dataKey="cb60"
                    name={`מתח קרקע ${plot.cbUsedDepth ?? 60} ס״מ (CB)`}
                    stroke="#e65100"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="section-title">פירוט חישוב יומי (7 ימים אחרונים — תחנת {plot.station})</div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>תאריך</th>
                  <th>התאדות (מ"מ)</th>
                  <th>מקדם Kc</th>
                  <th>המלצת בסיס (מ"מ)</th>
                </tr>
              </thead>
              <tbody>
                {plot.dailyBreakdown.map((d) => (
                  <tr key={d.date}>
                    <td className="num">{d.date}</td>
                    <td className="num">{d.evap !== null ? d.evap.toFixed(1) : 'חסר'}</td>
                    <td className="num">{d.kc.toFixed(2)}</td>
                    <td className="num">{d.recMm !== null ? d.recMm.toFixed(2) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
