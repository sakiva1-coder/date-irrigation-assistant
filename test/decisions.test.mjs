import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/decision.ts';
const sample = {
  cb: 29,
  depth: 60,
  deep: 90,
  deepCb: 25,
  target: 20,
  coverage: 110,
  total: 5.5,
  delivered: null,
  count: null,
  actual: 6.9,
  events: [{ pre: 60.3, low: 9.1, mm: 6.9, hours: 85 }],
  split: true,
  maxDose: 13.53,
  targetDose: 9.225,
  completed: 0,
  opening: '',
  warnings: [],
};
test('missing quantity stays conditional and overnight response supports split', () => {
  const a = decide(sample);
  assert.equal(a.left, null);
  assert.equal(a.dose, 2.75);
  assert.match(a.next, /טרם השקית/);
  assert.match(a.previous, /85/);
});
test('meter input overrides, subtracts, and caps at zero', () => {
  assert.equal(decide(sample, 0.9).left, 4.6);
  assert.equal(decide(sample, 2.75).n, 1);
  assert.equal(decide(sample, 6).kind, 'done');
  assert.equal(decide(sample, 6).dose, null);
});
test('wet soil after irrigation delays without deleting remainder', () => {
  const a = decide({ ...sample, split: false, delivered: 0.9, cb: 11, recentlyWatered: true });
  assert.equal(a.kind, 'wait');
  assert.equal(a.dose, 4.6);
});
test('broken sensor and unreliable volume cannot authorize a start', () => {
  for (const flag of ['stale', 'sensorFault', 'valveIssue'])
    assert.equal(decide({ ...sample, [flag]: true }).kind, 'check');
  assert.equal(decide({ ...sample, total: null }).dose, null);
});
test('active irrigation and rain take precedence', () => {
  for (const flag of ['active', 'todayRain', 'forecastRain'])
    assert.equal(decide({ ...sample, [flag]: true }).kind, 'wait');
});
test('dry soil with two planned doses shows the next dose and unspent volume', () => {
  const a = decide({ ...sample, total: 18, count: 2, split: false, coverage: 168, cb: 20.8 });
  assert.equal(a.dose, 9);
  assert.match(a.next, /9/);
  assert.equal(decide({ ...sample, total: 18, count: 2, split: false }, 9).n, 1);
});
test('wet cycles with unknown rain show a conditional trial without changing the balance',()=>{
 const p={...sample,cb:11,actual:16.1,total:15.3,events:[{},{ }],wetCount:2,split:false,rainUnknown:true};
 const a=decide(p,0);assert.equal(a.left,15.3);assert.match(a.adjustment,/13.77/);assert.equal(decide({...p,rain:true}).adjustment,'');
});
