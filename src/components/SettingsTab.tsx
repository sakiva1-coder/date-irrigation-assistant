import { useState } from 'react';
import { Save, RotateCcw, CheckCircle2 } from 'lucide-react';
import { saveConfig, resetConfig } from '../api';
import type { AreaSummary, AssistantConfig } from '../types';

const MONTH_NAMES = [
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

interface Props {
  config: AssistantConfig;
  areas: AreaSummary[];
  stations: string[];
  onSaved: () => Promise<void>;
}

export function SettingsTab({ config, areas, stations, onSaved }: Props) {
  const [draft, setDraft] = useState<AssistantConfig>(() => structuredClone(config));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleAreaChange = (areaId: string, field: 'station' | 'kcProfile', value: string) => {
    setDraft((prev) => {
      const areaDef = areas.find((a) => a.areaId === areaId);
      const current = prev.areaMappings[areaId] || {
        station: areaDef?.station || stations[0],
        kcProfile: areaDef?.kcProfile || 'valley',
      };
      return {
        ...prev,
        areaMappings: {
          ...prev.areaMappings,
          [areaId]: {
            ...current,
            [field]: value,
          },
        },
      };
    });
  };

  const handleIrrigationRuleChange = (
    key: 'treesPerDunam' | 'targetDoseLitersPerTree' | 'maxDoseLitersPerTree',
    val: string
  ) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    setDraft((prev) => ({
      ...prev,
      irrigationRules: {
        treesPerDunam: prev.irrigationRules?.treesPerDunam ?? 12.3,
        targetDoseLitersPerTree: prev.irrigationRules?.targetDoseLitersPerTree ?? 750,
        maxDoseLitersPerTree: prev.irrigationRules?.maxDoseLitersPerTree ?? 1100,
        [key]: num,
      },
    }));
  };

  const handleRuleChange = (key: keyof AssistantConfig['tensiometerRules'], val: string) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    setDraft((prev) => ({
      ...prev,
      tensiometerRules: {
        ...prev.tensiometerRules,
        [key]: num,
      },
    }));
  };

  const handleValleyKcChange = (month: number, val: string) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    setDraft((prev) => ({
      ...prev,
      valleyKc: {
        ...prev.valleyKc,
        [String(month)]: num,
      },
    }));
  };

  const handleAravaKcChange = (idx: number, val: string) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    setDraft((prev) => {
      const next = [...prev.aravaTable];
      next[idx] = { ...next[idx], kc: num };
      return { ...prev, aravaTable: next };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    try {
      await saveConfig(draft);
      await onSaved();
      setSavedMsg('ההגדרות נשמרו והחישובים עודכנו בהצלחה!');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('לאפס את כל המקדמים וההגדרות לברירת המחדל?')) return;
    setSaving(true);
    try {
      const res = await resetConfig();
      setDraft(res.config);
      await onSaved();
      setSavedMsg('ההגדרות אופסו לברירת המחדל.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {savedMsg && (
        <div className="banner banner-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} />
            <strong>{savedMsg}</strong>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 14 }}>
        <button className="btn" onClick={handleReset} disabled={saving}>
          <RotateCcw size={15} />
          איפוס לברירת מחדל
        </button>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          <Save size={15} />
          {saving ? 'שומר...' : 'שמור הגדרות וחשב מחדש'}
        </button>
      </div>

      {/* 1. כללי מנה ופיצול */}
      <div className="card">
        <h2>1. כללי מנת השקיה ופיצול</h2>
        <p className="card-desc">
          הגדרת מספר העצים לדונם, מנת היעד להשקיה (למשל 750 ליטר = 9.2 קוב/דונם) והסף שמעליו ממליצים לפצל.
        </p>
        <div className="rules-grid">
          <div className="field">
            <label>עצים לדונם</label>
            <input
              className="input"
              type="number"
              step="0.1"
              value={draft.irrigationRules?.treesPerDunam ?? 12.3}
              onChange={(e) => handleIrrigationRuleChange('treesPerDunam', e.target.value)}
            />
          </div>
          <div className="field">
            <label>מנת יעד להשקיה (ליטר לעץ)</label>
            <input
              className="input"
              type="number"
              step="10"
              value={draft.irrigationRules?.targetDoseLitersPerTree ?? 750}
              onChange={(e) => handleIrrigationRuleChange('targetDoseLitersPerTree', e.target.value)}
            />
          </div>
          <div className="field">
            <label>סף פיצול השקיה (ליטר לעץ)</label>
            <input
              className="input"
              type="number"
              step="10"
              value={draft.irrigationRules?.maxDoseLitersPerTree ?? 1100}
              onChange={(e) => handleIrrigationRuleChange('maxDoseLitersPerTree', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 2. שיוך מטעים לתחנות ולמקדמים */}
      <div className="card">
        <h2>1. שיוך מטעים ← תחנה מטאורולוגית וטבלת מקדמים</h2>
        <p className="card-desc">
          בחר לכל מטע מאיזו תחנה לקחת את ההתאדות ואיזו טבלת מקדמים להפעיל (בקעה חודשי או ערבה לפי עשירונים).
        </p>
        {areas.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            לא נטענו מטעים מפיטק כרגע. הפעל את דשבורד פיטק כדי לשייך את המטעים שלך.
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>מטע</th>
                  <th>אזור</th>
                  <th>חלקות</th>
                  <th>תחנה מטאורולוגית</th>
                  <th>טבלת מקדמים</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => {
                  const mapped = draft.areaMappings[a.areaId];
                  const activeStation = mapped?.station || a.station;
                  const activeProfile = mapped?.kcProfile || a.kcProfile;
                  return (
                    <tr key={a.areaId}>
                      <td style={{ fontWeight: 700, color: 'var(--orchard)' }}>{a.areaName}</td>
                      <td>{a.regionLabel}</td>
                      <td className="num">{a.plotCount}</td>
                      <td>
                        <select
                          className="select"
                          value={activeStation}
                          onChange={(e) => handleAreaChange(a.areaId, 'station', e.target.value)}
                        >
                          {stations.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="select"
                          value={activeProfile}
                          onChange={(e) => handleAreaChange(a.areaId, 'kcProfile', e.target.value)}
                        >
                          <option value="valley">מקדם בקעה (חודשי)</option>
                          <option value="arava">מקדם ערבה (עשירונים)</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. כללי חיישן 60 ס"מ */}
      <div className="card">
        <h2>2. כללי תיקון לפי חיישן פיטק ב-60 ס"מ (יעד ~20 CB)</h2>
        <p className="card-desc">
          קבע את טווח היעד של מתח הקרקע בעומק 60 ס"מ ואת אחוז התיקון שמתווסף או מופחת מהמלצת הבסיס.
        </p>
        <div className="rules-grid">
          <div className="field">
            <label>עומק חיישן יעד (ס"מ)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.targetDepthCm}
              onChange={(e) => handleRuleChange('targetDepthCm', e.target.value)}
            />
          </div>
          <div className="field">
            <label>יעד השקיה מרכזי (CB)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.targetCb}
              onChange={(e) => handleRuleChange('targetCb', e.target.value)}
            />
          </div>
          <div className="field">
            <label>עצור השקיה (0 מ"מ) מתחת ל- (CB)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.holdBelowCb}
              onChange={(e) => {
                handleRuleChange('holdBelowCb', e.target.value);
                handleRuleChange('optimalMinCb', e.target.value);
              }}
            />
          </div>
          <div className="field">
            <label>טווח יעד (100% המלצה) — עד (CB)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.optimalMaxCb}
              onChange={(e) => handleRuleChange('optimalMaxCb', e.target.value)}
            />
          </div>
          <div className="field">
            <label>יבש מאוד מעל (CB)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.veryDryMinCb}
              onChange={(e) => handleRuleChange('veryDryMinCb', e.target.value)}
            />
          </div>
          <div className="field">
            <label>תוספת השקיה מעל טווח היעד (%)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.adjustMildDryPct}
              onChange={(e) => handleRuleChange('adjustMildDryPct', e.target.value)}
            />
          </div>
          <div className="field">
            <label>תוספת השקיה כשיבש מאוד (%)</label>
            <input
              className="input"
              type="number"
              value={draft.tensiometerRules.adjustVeryDryPct}
              onChange={(e) => handleRuleChange('adjustVeryDryPct', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 3. מקדמי בקעה */}
      <div className="card">
        <h2>3. טבלת מקדמי השקיה — בקעה (חודשי)</h2>
        <div className="kc-grid">
          {MONTH_NAMES.map((mName, i) => {
            const month = i + 1;
            return (
              <div className="field" key={month}>
                <label>{mName}</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  value={draft.valleyKc[String(month)] ?? 0.65}
                  onChange={(e) => handleValleyKcChange(month, e.target.value)}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. מקדמי ערבה */}
      <div className="card">
        <h2>4. טבלת מקדמי השקיה — ערבה (לפי חודש ועשרת)</h2>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>חודש</th>
                <th>עשרת 1 (1–10)</th>
                <th>עשרת 2 (11–20)</th>
                <th>עשרת 3 (21–31)</th>
              </tr>
            </thead>
            <tbody>
              {MONTH_NAMES.map((mName, i) => {
                const month = i + 1;
                const rows = [1, 2, 3].map((dec) =>
                  draft.aravaTable.findIndex((r) => r.month === month && r.decade === dec)
                );
                return (
                  <tr key={month}>
                    <td style={{ fontWeight: 700 }}>{mName}</td>
                    {rows.map((idx, dIdx) => (
                      <td key={dIdx}>
                        {idx >= 0 ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              className="input"
                              style={{ width: 82 }}
                              type="number"
                              step="0.01"
                              value={draft.aravaTable[idx].kc}
                              onChange={(e) => handleAravaKcChange(idx, e.target.value)}
                            />
                            <span className="num-muted">
                              (ממוצע {draft.aravaTable[idx].avgEvap} מ"מ)
                            </span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
