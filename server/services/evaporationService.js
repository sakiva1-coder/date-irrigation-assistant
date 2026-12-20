import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AWS_STATIONS, MOP_STATIONS, ALL_STATIONS } from '../data/defaultConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.resolve(__dirname, '..', 'data');
const cachePath = path.join(dataDir, 'evaporation-cache.json');

const AWS_ENDPOINT =
  'https://uny9pigfrl.execute-api.eu-north-1.amazonaws.com/Observation/daily_summary/get-data';
const MOP_ENDPOINT = 'http://www.akol.co.il/mop/meteo_report.asp';

const mopWeekMemoryCache = new Map();
let memoryEvapCache = null;

function formatYmdJerusalem(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function getRecentDates(days = 7) {
  const out = [];
  const now = new Date();
  for (let i = days; i >= 1; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    out.push(formatYmdJerusalem(d));
  }
  return out;
}

function readDiskCache() {
  try {
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
          updatedAt: parsed.updatedAt || null,
        };
      }
    }
  } catch {
    // ignore corrupt cache
  }
  return { days: {}, updatedAt: null };
}

function writeDiskCache(cache) {
  const dir = path.dirname(cachePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
}

async function fetchAwsPenman(dateStr, retries = 1) {
  const out = {};
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${AWS_ENDPOINT}?date=${encodeURIComponent(dateStr)}`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return out;
      }
      const json = await res.json();
      const ds = json?.dailySummaryFinalData || {};
      for (const [name, code] of Object.entries(AWS_STATIONS)) {
        const val = ds?.[code]?.penman?.value;
        if (val !== null && val !== undefined && Number.isFinite(Number(val))) {
          out[name] = Math.round(Number(val) * 10) / 10;
        }
      }
      if (Object.keys(out).length > 0 || attempt === retries) {
        return out;
      }
    } catch (err) {
      if (attempt === retries) {
        console.warn(`[evap] AWS fetch failed for ${dateStr}:`, err?.message || err);
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  return out;
}

function parseMopWeekHtml(html) {
  const lower = html.toLowerCase();
  const i = lower.indexOf('<table border=1');
  if (i < 0) return null;
  let t = html.substring(i);
  const j = t.toLowerCase().indexOf('</table>');
  if (j >= 0) t = t.substring(0, j);

  const rows = t.split(/<tr[^>]*>/i).slice(1);
  const clean = (x) =>
    x
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  let dates = null;
  const candidateRows = [];

  for (const row of rows) {
    const cells = row.split(/<td[^>]*>/i).slice(1).map(clean);
    if (!cells.length) continue;

    if (!dates) {
      const found = [];
      for (const c of cells) {
        const m = c.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (m) {
          found.push(`${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`);
        }
      }
      if (found.length) {
        dates = found;
        continue;
      }
    }

    const rowText = cells.join(' ');
    if (rowText.includes('ממוצע')) continue;

    if (rowText.includes('פנמן') && rowText.includes('יומית')) {
      candidateRows.push({ priority: 1, cells });
    } else if (
      rowText.includes('התאדות יומית') ||
      (rowText.includes('התאדות') && rowText.includes('יומית'))
    ) {
      candidateRows.push({ priority: 2, cells });
    }
  }

  if (!dates || !candidateRows.length) return null;
  candidateRows.sort((a, b) => a.priority - b.priority);
  const bestCells = candidateRows[0].cells;
  if (bestCells.length < dates.length) return null;

  const tail = bestCells.slice(-dates.length);
  const out = {};
  for (let k = 0; k < dates.length; k++) {
    const raw = tail[k];
    if (raw) {
      const valStr = String(raw).replace(',', '.');
      const num = parseFloat(valStr);
      if (!Number.isNaN(num) && /^\d+(\.\d+)?$/.test(valStr)) {
        out[dates[k]] = Math.round(num * 10) / 10;
        continue;
      }
    }
    out[dates[k]] = null;
  }
  return out;
}

async function fetchMopEvapForDate(stationNum, dateStr, force = false) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const wantedStr = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  const dow = dateObj.getUTCDay(); // 0=Sun..6=Sat
  const end = new Date(dateObj.getTime() + (6 - dow) * 86400000);
  const endParam = `${end.getUTCDate()}/${end.getUTCMonth() + 1}/${end.getUTCFullYear()}`;
  const key = `mop${stationNum}_${endParam}`;

  const cachedMop = force ? null : mopWeekMemoryCache.get(key);
  let week =
    cachedMop && Date.now() - cachedMop.ts < 10 * 60 * 1000 ? cachedMop.week : null;
  if (!week) {
    try {
      const body = new URLSearchParams({
        station: String(stationNum),
        report: '1',
        DateBot: endParam,
      });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const resp = await fetch(MOP_ENDPOINT, {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) return null;
      const buf = await resp.arrayBuffer();
      const html = new TextDecoder('windows-1255').decode(buf);
      week = parseMopWeekHtml(html);
      if (week) {
        mopWeekMemoryCache.set(key, { week, ts: Date.now() });
      }
    } catch (err) {
      console.warn(`[evap] MOP fetch failed for station ${stationNum} (${dateStr}):`, err?.message || err);
      return null;
    }
  }

  const v = week?.[wantedStr];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function isDayComplete(dayObj) {
  if (!dayObj || typeof dayObj !== 'object') return false;
  return ALL_STATIONS.every((s) => typeof dayObj[s] === 'number' && Number.isFinite(dayObj[s]));
}

export async function getEvaporationRange(daysCount = 7, forceRefresh = false, dates = getRecentDates(daysCount)) {
  const cache = readDiskCache();
  if (forceRefresh) {
    mopWeekMemoryCache.clear();
  }

  const nowMs = Date.now();
  const cacheAgeMs = cache.updatedAt ? nowMs - Date.parse(cache.updatedAt) : Infinity;
  const allComplete = dates.every((d) => isDayComplete(cache.days[d]));
  const staleCache = allComplete
    ? cacheAgeMs > 12 * 60 * 60 * 1000 // 12 hours when all days are complete
    : cacheAgeMs > 15 * 60 * 1000; // 15 minutes when any day is incomplete

  if (!forceRefresh && memoryEvapCache && !staleCache && memoryEvapCache.dates.join(',') === dates.join(',')) {
    return memoryEvapCache;
  }

  let modified = false;

  const daysToFetch = dates.filter((dateStr) => {
    const existing = cache.days[dateStr] || {};
    if (isDayComplete(existing)) return false; // Never re-fetch days that already have all 9 stations
    return forceRefresh || staleCache || Object.keys(existing).length === 0;
  });

  if (daysToFetch.length > 0) {
    // Process in batches of 2 to avoid AWS API rate-limiting
    for (let i = 0; i < daysToFetch.length; i += 2) {
      const batch = daysToFetch.slice(i, i + 2);
      const fetchedResults = await Promise.all(
        batch.map(async (dateStr) => {
          const existing = cache.days[dateStr] || {};
          const awsVals = await fetchAwsPenman(dateStr, 1);
          const merged = { ...existing, ...awsVals };

          await Promise.all(
            Object.entries(MOP_STATIONS).map(async ([name, stationId]) => {
              if (forceRefresh || merged[name] === undefined || merged[name] === null) {
                const val = await fetchMopEvapForDate(stationId, dateStr, forceRefresh);
                if (val !== null) {
                  merged[name] = val;
                }
              }
            })
          );
          return { dateStr, merged };
        })
      );

      for (const { dateStr, merged } of fetchedResults) {
        cache.days[dateStr] = merged;
      }
    }
    modified = true;
  }

  if (modified || forceRefresh) {
    cache.updatedAt = new Date().toISOString();
    writeDiskCache(cache);
  }

  // Build structured station summaries
  const dailyRows = dates.map((date) => {
    const values = {};
    for (const station of ALL_STATIONS) {
      const v = cache.days[date]?.[station];
      values[station] = typeof v === 'number' && Number.isFinite(v) ? v : null;
    }
    return { date, values };
  });

  const stations = {};
  for (const station of ALL_STATIONS) {
    const validVals = [];
    const missingDates = [];
    for (const row of dailyRows) {
      const v = row.values[station];
      if (v !== null) {
        validVals.push(v);
      } else {
        missingDates.push(row.date);
      }
    }
    const rawSum = validVals.reduce((s, v) => s + v, 0);
    const dailyAvg = validVals.length > 0 ? rawSum / validVals.length : null;
    // If some days are missing, extrapolate to full period using dailyAvg so weekly recommendation isn't artificially halved
    const estimatedWeeklyMm =
      dailyAvg !== null ? Math.round(dailyAvg * dates.length * 10) / 10 : null;

    stations[station] = {
      station,
      source: Object.prototype.hasOwnProperty.call(AWS_STATIONS, station) ? 'AWS' : 'MOP (akol)',
      validDays: validVals.length,
      totalDays: dates.length,
      missingDates,
      rawSumMm: validVals.length > 0 ? Math.round(rawSum * 10) / 10 : null,
      dailyAvgMm: dailyAvg !== null ? Math.round(dailyAvg * 100) / 100 : null,
      weeklyMm: estimatedWeeklyMm,
    };
  }

  const result = {
    dates,
    dailyRows,
    stations,
    updatedAt: cache.updatedAt,
  };
  memoryEvapCache = result;
  return result;
}
