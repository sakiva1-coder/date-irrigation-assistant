import type {
  AssistantConfig,
  DashboardResponse,
  PhytechControlResponse,
  PlotTensiometerDetail,
  RegionsResponse,
} from './types';

export async function fetchPhytechControl(refresh = false): Promise<PhytechControlResponse> {
  const url = refresh ? '/api/phytech-control?refresh=1' : '/api/phytech-control';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`שגיאה בטעינת בקרת פיטק (HTTP ${res.status})`);
  }
  return res.json();
}

export async function fetchRegions(refresh = false): Promise<RegionsResponse> {
  const url = refresh ? '/api/regions?refresh=1' : '/api/regions';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`שגיאה בטעינת נתוני האזורים (HTTP ${res.status})`);
  }
  return res.json();
}

export async function fetchDashboard(refresh = false): Promise<DashboardResponse> {
  const url = refresh ? '/api/dashboard?refresh=1' : '/api/dashboard';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`שגיאה בטעינת הדשבורד (HTTP ${res.status})`);
  }
  return res.json();
}

export async function fetchPlotDetail(
  plotId: string,
  areaId: string,
  range: '1W' | '2W' | '1M' = '2W'
): Promise<PlotTensiometerDetail> {
  const qs = new URLSearchParams({ areaId, range });
  const res = await fetch(`/api/plots/${encodeURIComponent(plotId)}/detail?${qs}`);
  if (!res.ok) {
    throw new Error(`שגיאה בשליפת פירוט חלקה (HTTP ${res.status})`);
  }
  return res.json();
}

export async function saveConfig(config: AssistantConfig): Promise<{ ok: boolean; config: AssistantConfig }> {
  const res = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    throw new Error(`שגיאה בשמירת ההגדרות (HTTP ${res.status})`);
  }
  return res.json();
}

export async function resetConfig(): Promise<{ ok: boolean; config: AssistantConfig }> {
  const res = await fetch('/api/config/reset', { method: 'POST' });
  if (!res.ok) {
    throw new Error(`שגיאה באיפוס ההגדרות (HTTP ${res.status})`);
  }
  return res.json();
}
