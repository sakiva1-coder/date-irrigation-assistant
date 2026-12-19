export type IrrigationStatus =
  | 'under_severe'
  | 'under_mild'
  | 'optimal'
  | 'wait_dry'
  | 'over_mild'
  | 'over_severe'
  | 'no_data';

export type SoilStatus =
  | 'very_wet'
  | 'mild_wet'
  | 'optimal'
  | 'mild_dry'
  | 'very_dry'
  | 'no_sensor';

export interface SensorWarning {
  type?: string;
  severity?: string;
  title?: string;
  detail?: string;
}

export interface DailyBreakdownRow {
  date: string;
  evap: number | null;
  kc: number;
  recMm: number | null;
}

export interface AnalyzedPlot {
  plotId: string;
  plotName: string;
  areaId: string;
  areaName: string;
  clientName: string;
  variety: string;
  areaDunam: number;
  region: 'valley' | 'arava' | 'north';
  regionLabel: string;
  station: string;
  kcProfile: 'valley' | 'arava';
  kcProfileLabel: string;
  avgKc: number;
  stationWeeklyEvapMm: number | null;
  stationValidDays: number;
  stationTotalDays: number;
  baseWeeklyMm: number | null;
  recommendedWeeklyMm: number | null;
  recommendedDailyMm: number | null;
  recommendedTotalM3: number | null;
  actualWeeklyMm: number;
  actualTotalM3: number | null;
  lastIrrigDate: string | null;
  diffMm: number | null;
  diffPct: number | null;
  status: IrrigationStatus;
  statusLabel: string;
  hasTensiometer: boolean;
  cb60: number | null;
  cbUsedDepth: number | null;
  isExact60Depth: boolean;
  latestDepthsCb: Record<string, number>;
  adjustmentPct: number;
  soilStatus: SoilStatus;
  soilLabel: string;
  tensiometerWarning: SensorWarning | null;
  valveWarning: SensorWarning | null;
  insight: string;
  dailyBreakdown: DailyBreakdownRow[];
}

export interface AreaSummary {
  areaId: string;
  areaName: string;
  clientName: string;
  region: 'valley' | 'arava' | 'north';
  regionLabel: string;
  station: string;
  kcProfile: 'valley' | 'arava';
  kcProfileLabel: string;
  stationWeeklyEvapMm: number | null;
  plotCount: number;
}

export interface StationSummary {
  station: string;
  source: string;
  validDays: number;
  totalDays: number;
  missingDates: string[];
  rawSumMm: number | null;
  dailyAvgMm: number | null;
  weeklyMm: number | null;
}

export interface EvaporationDailyRow {
  date: string;
  values: Record<string, number | null>;
}

export interface AravaRow {
  month: number;
  decade: number;
  avgEvap: number;
  kc: number;
}

export interface TensiometerRules {
  targetDepthCm: number;
  targetCb: number;
  holdBelowCb: number;
  optimalMinCb: number;
  optimalMaxCb: number;
  veryDryMinCb: number;
  adjustMildDryPct: number;
  adjustVeryDryPct: number;
}

export interface IrrigationRules {
  treesPerDunam: number;
  targetDoseLitersPerTree: number;
  maxDoseLitersPerTree: number;
}

export interface RegionRecommendation {
  id: string;
  name: string;
  station: string;
  kcProfile: 'valley' | 'arava';
  kcProfileLabel: string;
  treesPerDunam: number;
  targetDoseLiters: number;
  maxDoseLiters: number;
  weeklyEvapMm: number | null;
  dailyAvgEvapMm?: number | null;
  validDays: number;
  totalDays: number;
  avgKc: number;
  weeklyRecMm: number | null;
  weeklyM3PerDunam: number | null;
  weeklyLitersPerTree: number | null;
  irrigationsPerWeek: number | null;
  shouldSplit: boolean;
  doseLitersPerTree: number | null;
  doseM3PerDunam: number | null;
  scheduleLabel: string;
}

export interface AssistantConfig {
  valleyKc: Record<string, number>;
  aravaTable: AravaRow[];
  tensiometerRules: TensiometerRules;
  irrigationRules?: IrrigationRules;
  regionOverrides?: Record<
    string,
    {
      treesPerDunam?: number;
      targetDoseLitersPerTree?: number;
      maxDoseLitersPerTree?: number;
      kcProfile?: 'valley' | 'arava';
    }
  >;
  areaMappings: Record<string, { station: string; kcProfile: 'valley' | 'arava' }>;
}

export interface RegionsResponse {
  generatedAt: string;
  regions: RegionRecommendation[];
  evaporation: {
    dates: string[];
    dailyRows: EvaporationDailyRow[];
    stations: Record<string, StationSummary>;
    stationOrder: string[];
    updatedAt: string | null;
  };
  config: AssistantConfig;
}

export interface PhytechControlPlot {
  plotId: string;
  plotName: string;
  areaId: string;
  areaName: string;
  regionLabel: string;
  station: string;
  variety: string;
  areaDunam: number;
  cb60: number | null;
  usedDepth: number;
  actualWeeklyMm: number;
  regionWeeklyRecMm: number | null;
  trendDirection: 'falling' | 'rising' | 'stable' | 'unknown';
  trendLabel: string;
  saturatedIrrigCount: number;
  irrigEvents: Array<{
    date: string;
    amountMm: number;
    preCb: number | null;
    isSaturated: boolean;
  }>;
  verdict: 'saturated' | 'dry' | 'ok' | 'sensor_issue';
  verdictLabel: string;
  sundayNote: string;
  tensiometerWarning: SensorWarning | null;
  valveWarning: SensorWarning | null;
}

export interface PhytechControlResponse {
  connected: boolean;
  webUrl: string;
  error: string | null;
  generatedAt: string;
  summary: {
    total: number;
    saturated: number;
    dry: number;
    ok: number;
    sensorIssue: number;
  };
  plots: PhytechControlPlot[];
}

export interface DashboardResponse {
  generatedAt: string;
  regions?: RegionRecommendation[];
  phytech: {
    connected: boolean;
    apiUrl: string;
    webUrl: string;
    error: string | null;
  };
  summary: {
    totalPlots: number;
    underCount: number;
    overCount: number;
    optimalCount: number;
    waitDryCount: number;
    cbAlertCount: number;
    valveAlertCount: number;
  };
  areas: AreaSummary[];
  plots: AnalyzedPlot[];
  evaporation: {
    dates: string[];
    dailyRows: EvaporationDailyRow[];
    stations: Record<string, StationSummary>;
    stationOrder: string[];
    updatedAt: string | null;
  };
  config: AssistantConfig;
}

export interface PlotTensiometerDetail {
  hourly?: Array<{
    ts?: string;
    date?: string;
    depths?: Record<string, number>;
    rootZone?: number | null;
  }>;
  dailyIrrigation?: Array<{
    date: string;
    amountMm: number;
    durationMin?: number;
  }>;
  irrigations?: Array<{
    date: string;
    amountMm?: number;
    amount?: number;
  }>;
}
