const PHYTECH_API_URL = (process.env.PHYTECH_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
const PHYTECH_WEB_URL = (process.env.PHYTECH_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');
const PHYTECH_DASHBOARD_PASSWORD = process.env.PHYTECH_DASHBOARD_PASSWORD || '';

async function fetchJson(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {};
  if (PHYTECH_DASHBOARD_PASSWORD) {
    headers.Authorization = `Basic ${Buffer.from(`admin:${PHYTECH_DASHBOARD_PASSWORD}`).toString('base64')}`;
  }
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPhytechDatePlots() {
  try {
    const [plotsData, customNames] = await Promise.all([
      fetchJson(`${PHYTECH_API_URL}/api/dates/plots`),
      fetchJson(`${PHYTECH_API_URL}/api/custom-names`).catch(() => ({
        areas: {},
        plots: {},
        dryLines: {},
      })),
    ]);

    return {
      connected: true,
      apiUrl: PHYTECH_API_URL,
      webUrl: PHYTECH_WEB_URL,
      plots: Array.isArray(plotsData?.plots) ? plotsData.plots : [],
      areasWithDates: Array.isArray(plotsData?.areasWithDates) ? plotsData.areasWithDates : [],
      customNames: {
        areas: customNames?.areas || {},
        plots: customNames?.plots || {},
        dryLines: customNames?.dryLines || {},
      },
      error: null,
    };
  } catch (err) {
    return {
      connected: false,
      apiUrl: PHYTECH_API_URL,
      webUrl: PHYTECH_WEB_URL,
      plots: [],
      areasWithDates: [],
      customNames: { areas: {}, plots: {}, dryLines: {} },
      error: `לא ניתן להתחבר לשרת דשבורד פיטק (${PHYTECH_API_URL}): ${err?.message || 'שגיאת חיבור'}`,
    };
  }
}

export async function fetchPhytechPlotTensiometer(plotId, areaId, range = '2W') {
  const qs = new URLSearchParams({ areaId: String(areaId || ''), range });
  return fetchJson(`${PHYTECH_API_URL}/api/dates/plots/${encodeURIComponent(plotId)}/tensiometer?${qs}`);
}
