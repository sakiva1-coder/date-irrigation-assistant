const PHYTECH_API_URL = (process.env.PHYTECH_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
const PHYTECH_WEB_URL = (process.env.PHYTECH_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');
const PHYTECH_DASHBOARD_USER = process.env.PHYTECH_DASHBOARD_USER || 'sakiva1@gmail.com';
const PHYTECH_DASHBOARD_PASSWORD = process.env.PHYTECH_DASHBOARD_PASSWORD || '';

let cachedCookie = '';

async function loginToPhytechDashboard() {
  if (!PHYTECH_DASHBOARD_PASSWORD) return '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${PHYTECH_API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: PHYTECH_DASHBOARD_USER,
        password: PHYTECH_DASHBOARD_PASSWORD,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Login HTTP ${res.status}`);
    }
    const setCookie = res.headers.get('set-cookie') || '';
    const cookiePair = setCookie.split(';')[0]?.trim() || '';
    if (cookiePair) {
      cachedCookie = cookiePair;
    }
    return cachedCookie;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, timeoutMs = 15000, retryAuth = true) {
  if (PHYTECH_DASHBOARD_PASSWORD && !cachedCookie) {
    await loginToPhytechDashboard();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {};
  if (cachedCookie) {
    headers.Cookie = cachedCookie;
  }
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (res.status === 401 && retryAuth && PHYTECH_DASHBOARD_PASSWORD) {
      cachedCookie = '';
      await loginToPhytechDashboard();
      return fetchJson(url, timeoutMs, false);
    }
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
  return fetchJson(`${PHYTECH_API_URL}/api/dates/plots/${encodeURIComponent(plotId)}/tensiometer?${qs}`, range === "1M" ? 60000 : 15000);
}
