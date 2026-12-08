import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEwmaWeights, evaluateAdaptiveGoal } from '../src/data/adaptiveEstimator.js';

function makeDays(startDs, count, calPerDay, complete = true) {
  const entries = [];
  const completeDaysMap = {};
  for (let i = 0; i < count; i++) {
    const d = new Date(`${startDs}T12:00:00`);
    d.setDate(d.getDate() + i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    entries.push({ id: `f_${i}`, date: ds, calories: calPerDay, servingSize: 100, quantity: 100, unit: '100g' });
    if (complete) completeDaysMap[ds] = true;
  }
  return { entries, completeDaysMap };
}

const baseProfile = { age: 26, weight: 75, height: 175, gender: 'male', activityLevel: 'moderate' };

test('stable weight trend at 2200 kcal holds maintenance target steady', () => {
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2200, true);
  const weights = [
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-26', weight: 75.0 },
    { date: '2026-12-01', weight: 75.0 },
    { date: '2026-12-05', weight: 75.0 },
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2200, goalType: 'maintenance' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'hold_steady');
  assert.equal(res.estimatedMaintenance, 2200);
  assert.equal(res.diffCalories, 0);
});

test('falling weight trend on fat_loss adjusts conservatively when maintenance exceeds estimate', () => {
  // Eating 2000 kcal while losing ~0.5 kg/wk => maintenance ~2550 kcal; fat_loss desired = 2150 -> +150 clamped step
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2000, true);
  const weights = [
    { date: '2026-11-22', weight: 77.0 },
    { date: '2026-11-26', weight: 76.2 },
    { date: '2026-12-01', weight: 75.5 },
    { date: '2026-12-05', weight: 74.7 },
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2000, protein: 160, carbs: 200, fat: 60, fiber: 30, goalType: 'fat_loss', lockedMacros: { protein: true } },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'ready_adjust');
  assert.ok(res.diffCalories > 0 && res.diffCalories <= 150);
  assert.equal(res.proposedMacros.protein, 160); // Locked protein preserved
});

test('rising weight trend during fat_loss lowers target conservatively by at most 150 kcal', () => {
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2400, true);
  const weights = [
    { date: '2026-11-22', weight: 74.0 },
    { date: '2026-11-26', weight: 74.2 },
    { date: '2026-12-01', weight: 74.5 },
    { date: '2026-12-05', weight: 74.8 },
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2400, goalType: 'fat_loss' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'ready_adjust');
  assert.equal(res.diffCalories, -150);
  assert.equal(res.proposedCalories, 2250);
});

test('isolated weigh-in spike is smoothed by EWMA without causing wild swings', () => {
  const ewma = computeEwmaWeights([
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-25', weight: 75.0 },
    { date: '2026-11-28', weight: 77.0 }, // +2kg salty meal spike
    { date: '2026-12-01', weight: 75.0 },
    { date: '2026-12-05', weight: 75.0 },
  ]);
  const last = ewma[ewma.length - 1];
  assert.ok(Math.abs(last.trendWeight - 75.0) < 0.35, `Expected EWMA near 75.0, got ${last.trendWeight}`);
});

test('incomplete diary days are excluded from average intake and sparse logs hold target', () => {
  const { entries } = makeDays('2026-11-22', 14, 1800, false);
  // Only 3 complete days marked, remaining 11 are partial and must be excluded
  const completeDaysMap = {
    '2026-11-24': true,
    '2026-12-03': true,
    '2026-12-05': true,
  };
  const weights = [
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-26', weight: 75.0 },
    { date: '2026-12-01', weight: 75.0 },
    { date: '2026-12-05', weight: 75.0 },
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2200, goalType: 'maintenance' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'insufficient_data');
  assert.equal(res.completeDaysCount, 3);
  assert.equal(res.proposedCalories, 2200);
});

test('stale weigh-ins or stale complete days hold target cleanly', () => {
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2100, true);
  const weights = [
    { date: '2026-11-15', weight: 75.0 },
    { date: '2026-11-18', weight: 75.0 },
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-27', weight: 75.0 }, // 8 days stale on 2026-12-05
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2100, goalType: 'maintenance' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'stale_data');
  assert.equal(res.proposedCalories, 2100);
});

test('correcting past entries immediately recalculates average intake and maintenance', () => {
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2200, true);
  const weights = [
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-26', weight: 75.0 },
    { date: '2026-12-01', weight: 75.0 },
    { date: '2026-12-05', weight: 75.0 },
  ];
  // Correct entries on past days upward by +400 kcal/day -> average becomes 2600 -> maintenance 2600
  const corrected = entries.map((e) => ({ ...e, calories: 2600 }));
  const res = evaluateAdaptiveGoal({
    foodLog: corrected,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2200, goalType: 'maintenance' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.avgIntake, 2600);
  assert.equal(res.estimatedMaintenance, 2600);
  assert.equal(res.status, 'ready_adjust');
  assert.equal(res.diffCalories, 150);
});

test('cooldown holds target steady between weekly check-ins', () => {
  const { entries, completeDaysMap } = makeDays('2026-11-22', 14, 2500, true);
  const weights = [
    { date: '2026-11-22', weight: 75.0 },
    { date: '2026-11-26', weight: 75.0 },
    { date: '2026-12-01', weight: 75.0 },
    { date: '2026-12-05', weight: 75.0 },
  ];
  const res = evaluateAdaptiveGoal({
    foodLog: entries,
    completeDaysMap,
    weightLog: weights,
    currentGoals: { calories: 2200, goalType: 'maintenance', lastCheckInDate: '2026-12-03' },
    profile: baseProfile,
    referenceDate: '2026-12-05',
  });
  assert.equal(res.status, 'cooldown');
  assert.equal(res.nextCheckInDate, '2026-12-10');
});
