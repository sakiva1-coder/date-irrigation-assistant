import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { RefreshCw, CloudSun } from 'lucide-react';
import type { DashboardResponse } from '../types';

interface Props {
  evaporation: DashboardResponse['evaporation'];
  refreshing: boolean;
  onRefresh: () => void;
}

export function EvaporationTab({ evaporation, refreshing, onRefresh }: Props) {
  const chartData = evaporation.stationOrder.map((name) => ({
    station: name,
    weeklyMm: evaporation.stations[name]?.weeklyMm ?? 0,
    dailyAvgMm: evaporation.stations[name]?.dailyAvgMm ?? 0,
  }));

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CloudSun size={20} color="var(--primary)" />
              נתוני התאדות פנמן — 9 תחנות מטאורולוגיות (7 ימים אחרונים)
            </h2>
            <p className="card-desc" style={{ marginBottom: 0 }}>
              משיכה אוטומטית מ-AWS (7 תחנות) ומ-MOP akol.co.il (ביצת ארגמן וינשוף).
              {evaporation.updatedAt && (
                <> עודכן לאחרונה: {new Date(evaporation.updatedAt).toLocaleString('he-IL')}</>
              )}
            </p>
          </div>
          <button className="btn btn-primary" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            רענן נתונים מהתחנות
          </button>
        </div>

        <div style={{ width: '100%', height: 250, marginTop: 18, direction: 'ltr' }}>
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e4ece7" />
              <XAxis dataKey="station" tick={{ fontSize: 12 }} />
              <YAxis unit=" מ״מ" tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="weeklyMm" name="סה״כ התאדות שבועית (מ״מ)" fill="#1b6b46" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <h2>פירוט התאדות יומית (מ"מ ליום)</h2>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>תאריך</th>
                {evaporation.stationOrder.map((st) => (
                  <th key={st}>{st}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {evaporation.dailyRows.map((row) => (
                <tr key={row.date}>
                  <td className="num">{row.date}</td>
                  {evaporation.stationOrder.map((st) => {
                    const v = row.values[st];
                    return (
                      <td key={st} className="num" style={{ color: v === null ? '#b0bec5' : undefined }}>
                        {v !== null ? v.toFixed(1) : 'חסר'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr style={{ background: '#f2f7f4', fontWeight: 800 }}>
                <td>סה"כ שבועי (מ"מ)</td>
                {evaporation.stationOrder.map((st) => {
                  const s = evaporation.stations[st];
                  return (
                    <td key={st} className="num">
                      {s?.weeklyMm !== null && s?.weeklyMm !== undefined ? s.weeklyMm.toFixed(1) : '—'}
                      {s && s.validDays < s.totalDays && (
                        <div className="num-muted">({s.validDays}/{s.totalDays} ימים)</div>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr style={{ background: '#fafcfb' }}>
                <td>ממוצע יומי (מ"מ)</td>
                {evaporation.stationOrder.map((st) => {
                  const s = evaporation.stations[st];
                  return (
                    <td key={st} className="num">
                      {s?.dailyAvgMm !== null && s?.dailyAvgMm !== undefined ? s.dailyAvgMm.toFixed(2) : '—'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
