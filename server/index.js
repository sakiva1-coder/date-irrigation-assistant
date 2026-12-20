import "dotenv/config";
import { weeklyReport } from "./services/weeklyReport.js";

import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_STATIONS, MONTH_NAMES_HE } from './data/defaultConfig.js';
import { readConfig, writeConfig, resetConfig } from './services/configStore.js';
import { getEvaporationRange } from './services/evaporationService.js';
import {
  fetchPhytechDatePlots,
  fetchPhytechPlotTensiometer,
} from './services/phytechService.js';
import { buildPlotAnalysis, buildRegionsSummary } from './services/recommendationEngine.js';
import { getPhytechControlReport } from './services/phytechControlService.js';



const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
const PORT = Number(process.env.PORT) || 3002;

app.use(cors());
app.use(express.json());

app.get('/api/weekly-plan', async (req,res) => {
  try {
    res.set('Cache-Control','no-store').json(await weeklyReport(req.query.refresh==='1'));
  } catch (error) {
    res.status(503).json({error:'טעינת התכנון נכשלה. בדוק את החיבור לפיטק ולתחנות.'});
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'date-irrigation-assistant',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    config: readConfig(),
    stations: ALL_STATIONS,
    monthNames: MONTH_NAMES_HE,
  });
});

app.put('/api/config', (req, res) => {
  try {
    const saved = writeConfig(req.body || {});
    res.json({ ok: true, config: saved });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'שגיאה בשמירת ההגדרות' });
  }
});

app.post('/api/config/reset', (_req, res) => {
  try {
    const saved = resetConfig();
    res.json({ ok: true, config: saved });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'שגיאה באיפוס ההגדרות' });
  }
});

app.get('/api/evaporation', async (req, res) => {
  try {
    const days = Math.min(14, Math.max(1, Number(req.query.days) || 7));
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getEvaporationRange(days, force);
    res.json({ ...data, stationOrder: ALL_STATIONS });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'שגיאה בשליפת נתוני התאדות' });
  }
});

app.get('/api/regions', async (req, res) => {
  try {
    const forceEvap = req.query.refresh === '1' || req.query.refresh === 'true';
    const config = readConfig();
    const evapData = await getEvaporationRange(7, forceEvap);
    const regions = buildRegionsSummary(evapData, config);

    res.json({
      generatedAt: new Date().toISOString(),
      regions,
      evaporation: {
        dates: evapData.dates,
        dailyRows: evapData.dailyRows,
        stations: evapData.stations,
        stationOrder: ALL_STATIONS,
        updatedAt: evapData.updatedAt,
      },
      config,
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'שגיאה בטעינת נתוני האזורים' });
  }
});

app.get('/api/phytech-control', async (req, res) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const config = readConfig();
    const evapData = await getEvaporationRange(7, false);
    const regions = buildRegionsSummary(evapData, config);
    const report = await getPhytechControlReport(regions, null, force);
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'שגיאה בטעינת בקרת פיטק' });
  }
});

app.get('/api/dashboard', async (req, res) => {
  try {
    const forceEvap = req.query.refresh === '1' || req.query.refresh === 'true';
    const config = readConfig();

    const [evapData, phytech] = await Promise.all([
      getEvaporationRange(7, forceEvap),
      fetchPhytechDatePlots(),
    ]);

    const analyzedPlots = phytech.plots.map((plot) =>
      buildPlotAnalysis(plot, evapData, config, phytech.customNames)
    );

    // Group unique areas with their active station & kcProfile
    const areasMap = new Map();
    for (const p of analyzedPlots) {
      if (!areasMap.has(p.areaId)) {
        areasMap.set(p.areaId, {
          areaId: p.areaId,
          areaName: p.areaName,
          clientName: p.clientName,
          region: p.region,
          regionLabel: p.regionLabel,
          station: p.station,
          kcProfile: p.kcProfile,
          kcProfileLabel: p.kcProfileLabel,
          stationWeeklyEvapMm: p.stationWeeklyEvapMm,
          plotCount: 0,
        });
      }
      areasMap.get(p.areaId).plotCount += 1;
    }

    const summary = {
      totalPlots: analyzedPlots.length,
      underCount: analyzedPlots.filter((p) => p.status === 'under_severe' || p.status === 'under_mild').length,
      overCount: analyzedPlots.filter((p) => p.status === 'over_severe' || p.status === 'over_mild').length,
      optimalCount: analyzedPlots.filter((p) => p.status === 'optimal').length,
      waitDryCount: analyzedPlots.filter((p) => p.status === 'wait_dry').length,
      cbAlertCount: analyzedPlots.filter(
        (p) => p.soilStatus === 'very_dry' || p.soilStatus === 'mild_dry'
      ).length,
      valveAlertCount: analyzedPlots.filter((p) => Boolean(p.valveWarning)).length,
    };

    const regions = buildRegionsSummary(evapData, config);

    res.json({
      generatedAt: new Date().toISOString(),
      regions,
      phytech: {
        connected: phytech.connected,
        apiUrl: phytech.apiUrl,
        webUrl: phytech.webUrl,
        error: phytech.error,
      },
      summary,
      areas: Array.from(areasMap.values()),
      plots: analyzedPlots,
      evaporation: {
        dates: evapData.dates,
        dailyRows: evapData.dailyRows,
        stations: evapData.stations,
        stationOrder: ALL_STATIONS,
        updatedAt: evapData.updatedAt,
      },
      config,
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'שגיאה בטעינת הדשבורד' });
  }
});

app.get('/api/plots/:plotId/detail', async (req, res) => {
  try {
    const plotId = String(req.params.plotId);
    const areaId = String(req.query.areaId || '');
    const range = ['1W', '2W', '1M'].includes(String(req.query.range))
      ? String(req.query.range)
      : '2W';
    const data = await fetchPhytechPlotTensiometer(plotId, areaId, range);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'שגיאה בשליפת פירוט חלקה מפיטק' });
  }
});

if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Date Irrigation Assistant API running at http://localhost:${PORT}`);
  // Pre-warm evaporation cache in background on startup
  getEvaporationRange(7, false).catch((err) =>
    console.warn('[startup] evap pre-warm failed:', err?.message || err)
  );
  // Daily background sync (every 6 hours) so missing/new days are filled even without opening the site
  setInterval(() => {
    getEvaporationRange(7, true).catch((err) =>
      console.warn('[scheduler] daily evap sync failed:', err?.message || err)
    );
  }, 6 * 60 * 60 * 1000);
});
