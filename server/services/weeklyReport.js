import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './configStore.js';
import { getEvaporationRange } from './evaporationService.js';
import { fetchPhytechDatePlots, fetchPhytechPlotTensiometer } from './phytechService.js';
import { week, plan } from './weeklyPlan.js';

const directory = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'weekly-history')
  : fileURLToPath(new URL('../data/weekly-history/', import.meta.url));
function extend(plot, detail, w) {
  if (!/^\d+$/.test(plot.areaId) || !/^\d+$/.test(plot.plotId)) return detail;
  const file = path.join(directory, plot.areaId + '-' + plot.plotId + '.json');
  const cutoff = new Date((w.start - 84 * 24) * 3600000).toISOString().slice(0, 10);
  try {
    fs.mkdirSync(directory, { recursive: true });
    const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    const archive = { plans: saved.plans || {} };
    for (const [field, key] of [
      ['hourlySeries', 'ts'],
      ['dailyStrip', 'date'],
    ]) {
      const merged = new Map();
      for (const row of [...(saved[field] || []), ...detail[field]]) {
        if (row[key] >= cutoff && row[key].slice(0, 10) < w.today) merged.set(row[key], row);
      }
      archive[field] = [...merged.values()];
    }
    fs.writeFileSync(file + '.tmp', JSON.stringify(archive), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
    const result = { ...detail };
    for (const field of ['hourlySeries', 'dailyStrip'])
      result[field] = archive[field].concat(detail[field].filter((p) => (p.ts || p.date) >= w.today));
    return { ...result, plans: archive.plans, archivePath: file };
  } catch {
    return { ...detail, archiveError: true };
  }
}

async function build(w, config) {
  const [source, weather] = await Promise.all([
    fetchPhytechDatePlots(),
    getEvaporationRange(7, false, w.past),
  ]);
  if (!source.connected) throw new Error('פיטק אינו זמין. בדוק את החיבור לדשבורד.');
  const now = new Date();
  const nowHour =
    Date.parse(w.today) / 3600000 +
    Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jerusalem',
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(now),
    );
  const plots = [];
  let archiveError = false;
  const queue = [...source.plots];
  async function worker() {
    while (queue.length) {
      const p = queue.shift();
      let detail = null;
      if (p.hasTensiometer) {
        try {
          const data = await fetchPhytechPlotTensiometer(p.plotId, p.areaId, '1M');
          if (Array.isArray(data.hourlySeries) && Array.isArray(data.dailyStrip))
            detail = extend(p, data, w);
          if (detail?.archiveError) archiveError = true;
        } catch {
          /* Keep the regional baseline and flag missing evidence. */
        }
      }
      const row = plan(
        {
          ...p,
          sourceAreaName:p.areaName,
          areaName: source.customNames.areas?.[p.areaId] || p.areaName,
          plotName: source.customNames.plots?.[p.plotId] || p.plotName,
        },
        detail,
        weather,
        config,
        w,
        nowHour,
      );
      row.previous = detail?.plans?.[w.past[0]] ?? null;
      // Keep the first eligible Sunday plan, independent of later refreshes.
      if (
        detail?.archivePath &&
        w.today === w.dates[0] &&
        !row.warnings.length &&
        !detail.plans[w.today]
      ) {
        try {
          const file = detail.archivePath;
          const archive = JSON.parse(fs.readFileSync(file, 'utf8'));
          archive.plans = Object.fromEntries(
            Object.entries(archive.plans).filter(([d]) => Date.parse(d) / 3600000 >= w.start - 84 * 24),
          );
          archive.plans[w.today] = {
            total: row.total,
            count: row.count,
            pct: row.pct,
            target: row.target,
          };
          fs.writeFileSync(file + '.tmp', JSON.stringify(archive), { mode: 0o600 });
          fs.renameSync(file + '.tmp', file);
        } catch {
          archiveError = true;
        }
      }
      plots.push(row);
    }
  }
  await Promise.all([worker(), worker()]);
  return { week: w, plots, archiveError, generated: now.toISOString() };
}
let cache;
export function weeklyReport(refresh = false) {
  const w = week(),
    config = readConfig(),
    key = JSON.stringify([w.today, config]);
  if (cache?.key === key && (cache.pending || (!refresh && Date.now() < cache.until)))
    return cache.promise;
  const entry = { key, pending: true };
  entry.promise = build(w, config)
    .then((result) => {
      entry.until = Date.now() + 15 * 60000;
      return result;
    })
    .finally(() => {
      entry.pending = false;
    });
  cache = entry;
  return entry.promise;
}
