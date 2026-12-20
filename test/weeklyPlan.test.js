import test from 'node:test';
import assert from 'node:assert/strict';
import { week, plan } from '../server/services/weeklyPlan.js';
import { DEFAULT_CONFIG as config } from '../server/data/defaultConfig.js';

const w = week(new Date('2026-12-20T05:00:00Z'));
const plot = { areaId: 110457, plotId: 1, areaName: 'נערן', hasTensiometer: true };
const weather = { dailyRows: w.past.map((date) => ({ date, values: { ינשוף: 3 } })) };
const mapping = { ...config, areaMappings: { 110457: { station: 'ינשוף', kcProfile: 'valley' } } };
function sample(cb = 16) {
  const dailyStrip = w.past.map((date, i) => ({
    date,
    actualMm: i === 1 || i === 4 ? 4 : 0,
    rainMm: 0,
    etoMm: 3,
  }));
  const hourlySeries = Array.from({ length: 168 }, (_, i) => {
    const active = i === 30 || i === 102;
    const low = (i > 30 && i < 43) || (i > 102 && i < 115);
    return {
      ts: new Date((w.start - 168 + i) * 3600000).toISOString().slice(0, 16).replace('T', ' '),
      irrigationPulse: +active,
      d_60: low ? 10 : cb,
      d_90: low ? 11 : cb,
    };
  });
  return { dailyStrip, hourlySeries };
}
const run = (detail, met = weather) => plan(plot, detail, met, mapping, w, w.start);
test('Jerusalem Sunday boundary and fixed previous week', () => {
  assert.equal(week(new Date('2026-12-19T22:01Z')).past[0], '2026-12-13');
  assert.deepEqual(week(new Date('2026-12-24T09:00Z')).past, w.past);
});
test('missing reports are unknown, never zero', () => {
  const p = run(null);
  assert.equal(p.actual, null);
  assert.equal(p.count, null);
  assert.equal(p.confidence, 'נמוכה');
  assert.equal(run(sample(), { dailyRows: [] }).total, null);
});
test('wet or dry adjustments require repeated corroboration', () => {
  assert.equal(run(sample()).pct, -10);
  const d = sample(25);
  d.dailyStrip[1].actualMm = 10;
  assert.equal(run(d).pct, 10);
  d.dailyStrip[2].rainMm = 2;
  assert.equal(run(d).pct, 0);
  assert.equal(run(sample(20)).pct, 0);
});
test('one wet current value cannot cancel the weekly amount', () => {
  const d = sample(20);
  d.hourlySeries.at(-1).d_60 = 8;
  const p = run(d);
  assert.ok(p.total > 0);
  assert.equal(p.total, p.base);
});
test('join midnight pulse, preserve exact pre-opening hour and total', () => {
  const d = sample();
  d.hourlySeries.forEach((p, i) => (p.irrigationPulse = +(i >= 43 && i < 51)));
  d.dailyStrip[1].actualMm = 4.633;
  d.dailyStrip[2].actualMm = 2.267;
  d.dailyStrip[4].actualMm = 0;
  d.hourlySeries[42].d_60 = 60.3;
  const p = run(d);
  assert.equal(p.events.length, 1);
  assert.equal(p.events[0].mm, 6.9);
  assert.equal(p.events[0].pre, 60.3);
});
test('same-day pulses do not double-count volume', () => {
  const d = sample();
  d.hourlySeries[35].irrigationPulse = 1;
  const p = run(d);
  assert.equal(p.events[0].mm, null);
  assert.equal(p.actual, 8);
});
test('no silent depth substitution or missing valve estimate', () => {
  const d = sample();
  d.hourlySeries.forEach((p) => delete p.d_60);
  assert.equal(run(d).count, null);
  const v = sample();
  v.dailyStrip[0].actualMm = null;
  assert.equal(run(v).pct, 0);
  assert.equal(run(v).actual, null);
});
test('return to threshold uses two sustained readings and prorated ET', () => {
  const e = run(sample(21)).events[0];
  assert.equal(e.hours, 12);
  assert.equal(e.et, 1.5);
});
