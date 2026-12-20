import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CONFIG,
  DEFAULT_VALLEY_KC,
  DEFAULT_ARAVA_TABLE,
  DEFAULT_TENSIOMETER_RULES,
  DEFAULT_IRRIGATION_RULES,
} from '../data/defaultConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.resolve(__dirname, '..', 'data');
const configPath = path.join(dataDir, 'config.json');

export function readConfig() {
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return {
        valleyKc: { ...DEFAULT_VALLEY_KC, ...(parsed.valleyKc || {}) },
        aravaTable:
          Array.isArray(parsed.aravaTable) && parsed.aravaTable.length === 36
            ? parsed.aravaTable
            : DEFAULT_ARAVA_TABLE,
        tensiometerRules: {
          ...DEFAULT_TENSIOMETER_RULES,
          ...(parsed.tensiometerRules || {}),
        },
        irrigationRules: {
          ...DEFAULT_IRRIGATION_RULES,
          ...(parsed.irrigationRules || {}),
        },
        regionOverrides: {
          ...DEFAULT_CONFIG.regionOverrides,
          ...(parsed.regionOverrides && typeof parsed.regionOverrides === 'object'
            ? parsed.regionOverrides
            : {}),
        },
        areaMappings:
          parsed.areaMappings && typeof parsed.areaMappings === 'object'
            ? parsed.areaMappings
            : {},
      };
    }
  } catch {
    // fallback to defaults
  }
  return structuredClone(DEFAULT_CONFIG);
}

export function writeConfig(nextConfig) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const sanitized = {
    valleyKc: { ...DEFAULT_VALLEY_KC, ...(nextConfig.valleyKc || {}) },
    aravaTable:
      Array.isArray(nextConfig.aravaTable) && nextConfig.aravaTable.length === 36
        ? nextConfig.aravaTable
        : DEFAULT_ARAVA_TABLE,
    tensiometerRules: {
      ...DEFAULT_TENSIOMETER_RULES,
      ...(nextConfig.tensiometerRules || {}),
    },
    irrigationRules: {
      ...DEFAULT_IRRIGATION_RULES,
      ...(nextConfig.irrigationRules || {}),
    },
    regionOverrides:
      nextConfig.regionOverrides && typeof nextConfig.regionOverrides === 'object'
        ? nextConfig.regionOverrides
        : {},
    areaMappings:
      nextConfig.areaMappings && typeof nextConfig.areaMappings === 'object'
        ? nextConfig.areaMappings
        : {},
  };
  fs.writeFileSync(configPath, JSON.stringify(sanitized, null, 2), 'utf8');
  return sanitized;
}

export function resetConfig() {
  return writeConfig(structuredClone(DEFAULT_CONFIG));
}
