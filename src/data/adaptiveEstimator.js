import { suggestMacrosForGoal, validateAdultInputs } from './goals.js';
import { getEntryDate, sumNutrition, toLocalDateStr } from './storage.js';

export const ADAPTIVE_METHOD_DOC = {
  method: 'EWMA Weight Trend + Complete-Day Energy Balance',
  windowDays: 14,
  minCompleteDays: 5,
  minRecentCompleteDays: 2,
  minWeighIns: 4,
  minWeightSpanDays: 7,
  maxWeightStaleDays: 4,
  ewmaAlpha: 0.25,
  kcalPerKg: 7700,
  maxWeeklyStepKcal: 150,
  minHoldThresholdKcal: 50,
  checkInCadenceDays: 7,
  assumptions: [
    'Only days marked "Day fully logged" with > 0 kcal are averaged; partial and unlogged days are excluded.',
    'Daily scale weight is smoothed with an Exponentially Weighted Moving Average (alpha = 0.25) to damp isolated water/salt spikes.',
    'Maintenance = Average Complete Intake - (Weekly Trend kg/wk * 7,700 / 7). Because actual weight change reflects all movement, exercise/steps are not added twice.',
    'Recommendations clamp changes to +/-150 kcal/day per weekly check-in and respect adult safety floors (1,200 kcal female / 1,500 kcal male).',
  ],
};

function addDaysStr(ds, deltaDays) {
  const d = new Date(`${ds}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateStr(d);
}

function diffDays(earlierDs, laterDs) {
  const a = new Date(`${earlierDs}T12:00:00`).getTime();
  const b = new Date(`${laterDs}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Compute EWMA smoothed weight series from chronological weigh-ins.
 * Multiple weigh-ins on the same date are averaged first.
 */
export function computeEwmaWeights(weightLog = [], alpha = ADAPTIVE_METHOD_DOC.ewmaAlpha) {
  const byDay = new Map();
  for (const item of weightLog) {
    const w = Number(item?.weight);
    const ds = item?.date;
    if (!ds || Number.isNaN(w) || w < 25 || w > 350) continue;
    if (!byDay.has(ds)) byDay.set(ds, []);
    byDay.get(ds).push(w);
  }

  const daily = [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, vals]) => ({
      date,
      rawWeight: vals.reduce((s, v) => s + v, 0) / vals.length,
    }));

  let ewma = null;
  return daily.map((point) => {
    ewma = ewma === null ? point.rawWeight : alpha * point.rawWeight + (1 - alpha) * ewma;
    return {
      ...point,
      trendWeight: Math.round(ewma * 100) / 100,
    };
  });
}

/**
 * Pure, deterministic weekly adaptive maintenance & target estimator.
 */
export function evaluateAdaptiveGoal({
  foodLog = [],
  completeDaysMap = {},
  weightLog = [],
  currentGoals = {},
  profile = {},
  referenceDate = toLocalDateStr(new Date()),
  ignoreCadence = false,
}) {
  const goalType = ['fat_loss', 'muscle_gain', 'maintenance'].includes(currentGoals.goalType)
    ? currentGoals.goalType
    : 'maintenance';
  const currentTarget = Math.round(Number(currentGoals.calories) || 2000);
  const lockedMacros = currentGoals.lockedMacros || {};
  const lastCheckInDate = currentGoals.lastCheckInDate || null;
  const nextCheckInDate = lastCheckInDate
    ? addDaysStr(lastCheckInDate, ADAPTIVE_METHOD_DOC.checkInCadenceDays)
    : referenceDate;

  // Verify adult eligibility before generating automatic recommendations
  const adultCheck = validateAdultInputs({
    age: profile.age ?? 25,
    weight: profile.weight ?? 70,
    height: profile.height ?? 170,
    gender: profile.gender || 'male',
    activityLevel: profile.activityLevel || 'moderate',
  });
  if (!adultCheck.valid) {
    return {
      status: 'ineligible',
      eligible: false,
      goalType,
      currentTarget,
      estimatedMaintenance: currentGoals.estimatedMaintenance ?? null,
      proposedCalories: currentTarget,
      diffCalories: 0,
      nextCheckInDate,
      completeDaysCount: 0,
      avgIntake: null,
      weightTrendKgPerWeek: null,
      reason: adultCheck.reason,
      nextActionSentence: 'Update your adult profile in Settings or switch to a manual goal.',
      proposedMacros: null,
    };
  }

  // 1. Collect complete intake days within 14-day window
  const windowStart = addDaysStr(referenceDate, -(ADAPTIVE_METHOD_DOC.windowDays - 1));
  const recent7Start = addDaysStr(referenceDate, -6);

  const dailyCompleteCalories = [];
  let recent7CompleteCount = 0;

  for (let i = 0; i < ADAPTIVE_METHOD_DOC.windowDays; i++) {
    const ds = addDaysStr(windowStart, i);
    if (completeDaysMap?.[ds] !== true) continue;
    const dayEntries = foodLog.filter((e) => getEntryDate(e) === ds);
    const dayCal = Math.round(sumNutrition(dayEntries).calories);
    if (dayCal <= 0) continue;
    dailyCompleteCalories.push({ date: ds, calories: dayCal });
    if (ds >= recent7Start) recent7CompleteCount += 1;
  }

  const completeDaysCount = dailyCompleteCalories.length;
  const avgIntake = completeDaysCount > 0
    ? Math.round(dailyCompleteCalories.reduce((s, d) => s + d.calories, 0) / completeDaysCount)
    : null;

  // 2. Smooth weigh-ins & slice window
  const warmStart = addDaysStr(referenceDate, -27);
  const smoothedAll = computeEwmaWeights(
    weightLog.filter((w) => w?.date && w.date >= warmStart && w.date <= referenceDate)
  );
  const windowWeights = smoothedAll.filter((w) => w.date >= windowStart && w.date <= referenceDate);

  const latestWeightPoint = windowWeights[windowWeights.length - 1] || smoothedAll[smoothedAll.length - 1] || null;
  const earliestWindowWeight = windowWeights[0] || null;

  const weightDaysStale = latestWeightPoint ? diffDays(latestWeightPoint.date, referenceDate) : Infinity;
  const weightSpanDays = earliestWindowWeight && latestWeightPoint && latestWeightPoint.date >= windowStart
    ? diffDays(earliestWindowWeight.date, latestWeightPoint.date)
    : 0;

  const baseTelemetry = {
    eligible: true,
    goalType,
    currentTarget,
    nextCheckInDate,
    completeDaysCount,
    avgIntake,
    weighInCount: windowWeights.length,
    weightSpanDays,
    trendStartKg: earliestWindowWeight ? earliestWindowWeight.trendWeight : null,
    trendEndKg: latestWeightPoint ? latestWeightPoint.trendWeight : null,
    estimatedMaintenance: currentGoals.estimatedMaintenance ?? null,
    proposedCalories: currentTarget,
    diffCalories: 0,
    proposedMacros: null,
  };

  // 3. Check freshness & coverage
  if (completeDaysCount < ADAPTIVE_METHOD_DOC.minCompleteDays) {
    const needed = ADAPTIVE_METHOD_DOC.minCompleteDays - completeDaysCount;
    return {
      ...baseTelemetry,
      status: 'insufficient_data',
      weightTrendKgPerWeek: null,
      reason: `Need at least ${ADAPTIVE_METHOD_DOC.minCompleteDays} complete logged days in the last 14 days (currently ${completeDaysCount}).`,
      nextActionSentence: `Log and mark ${needed} more full day${needed > 1 ? 's' : ''} as "Day fully logged" to unlock an adaptive estimate.`,
    };
  }

  if (recent7CompleteCount < ADAPTIVE_METHOD_DOC.minRecentCompleteDays) {
    return {
      ...baseTelemetry,
      status: 'stale_data',
      weightTrendKgPerWeek: null,
      reason: `Only ${recent7CompleteCount} complete day(s) in the last 7 days; recent intake data is stale.`,
      nextActionSentence: 'Mark today or yesterday as "Day fully logged" after logging all meals.',
    };
  }

  if (!latestWeightPoint || weightDaysStale > ADAPTIVE_METHOD_DOC.maxWeightStaleDays) {
    return {
      ...baseTelemetry,
      status: 'stale_data',
      weightTrendKgPerWeek: null,
      reason: latestWeightPoint
        ? `Latest weigh-in was ${weightDaysStale} days ago (${latestWeightPoint.date}).`
        : 'No recent weight entries logged.',
      nextActionSentence: 'Log a fresh morning weigh-in in Weight Log to update your trend.',
    };
  }

  if (windowWeights.length < ADAPTIVE_METHOD_DOC.minWeighIns || weightSpanDays < ADAPTIVE_METHOD_DOC.minWeightSpanDays) {
    return {
      ...baseTelemetry,
      status: 'insufficient_data',
      weightTrendKgPerWeek: null,
      reason: `Need at least ${ADAPTIVE_METHOD_DOC.minWeighIns} weigh-ins spanning ${ADAPTIVE_METHOD_DOC.minWeightSpanDays}+ days (currently ${windowWeights.length} weigh-ins over ${weightSpanDays} days).`,
      nextActionSentence: 'Keep logging morning weights over the next few days so the trend is reliable.',
    };
  }

  // 4. Calculate smoothed weekly weight trend & estimated maintenance
  const deltaKg = latestWeightPoint.trendWeight - earliestWindowWeight.trendWeight;
  const weeklySlopeKg = Math.round(((deltaKg / weightSpanDays) * 7) * 100) / 100;
  const rawMaintenance = Math.round(avgIntake - (weeklySlopeKg * ADAPTIVE_METHOD_DOC.kcalPerKg) / 7);

  if (Math.abs(weeklySlopeKg) > 2.0 || rawMaintenance < 900 || rawMaintenance > 5500) {
    return {
      ...baseTelemetry,
      status: 'noisy_data',
      weightTrendKgPerWeek: weeklySlopeKg,
      reason: 'Recent weight swings or intake values look unusually noisy to adjust reliably.',
      nextActionSentence: 'Continue logging normal complete days and morning weigh-ins for a cleaner trend.',
    };
  }

  const estimatedMaintenance = rawMaintenance;

  // 5. Hold steady between weekly check-ins unless check-in due or ignored for preview
  if (!ignoreCadence && lastCheckInDate && referenceDate < nextCheckInDate) {
    const daysLeft = diffDays(referenceDate, nextCheckInDate);
    return {
      ...baseTelemetry,
      status: 'cooldown',
      estimatedMaintenance,
      weightTrendKgPerWeek: weeklySlopeKg,
      reason: `Target stays steady between weekly check-ins (next check-in in ${daysLeft} day${daysLeft > 1 ? 's' : ''} on ${nextCheckInDate}).`,
      nextActionSentence: `Keep following ${currentTarget.toLocaleString()} kcal/day until your next check-in on ${nextCheckInDate}.`,
    };
  }

  // 6. Compute conservative target adjustment
  const goalOffset = goalType === 'fat_loss' ? -400 : goalType === 'muscle_gain' ? 250 : 0;
  const minSafe = adultCheck.gender === 'male' ? 1500 : 1200;
  const idealTarget = Math.min(4500, Math.max(minSafe, estimatedMaintenance + goalOffset));
  const rawDiff = idealTarget - currentTarget;

  if (Math.abs(rawDiff) < ADAPTIVE_METHOD_DOC.minHoldThresholdKcal) {
    return {
      ...baseTelemetry,
      status: 'hold_steady',
      estimatedMaintenance,
      weightTrendKgPerWeek: weeklySlopeKg,
      proposedCalories: currentTarget,
      diffCalories: 0,
      reason: `Estimated maintenance (${estimatedMaintenance.toLocaleString()} kcal/day) matches your current ${currentTarget.toLocaleString()} kcal target within 50 kcal—no change warranted.`,
      nextActionSentence: `Stay consistent around ${currentTarget.toLocaleString()} kcal/day and check back next week.`,
    };
  }

  const clampedDiff = Math.max(
    -ADAPTIVE_METHOD_DOC.maxWeeklyStepKcal,
    Math.min(ADAPTIVE_METHOD_DOC.maxWeeklyStepKcal, rawDiff)
  );
  const proposedCalories = Math.min(4500, Math.max(minSafe, currentTarget + clampedDiff));
  const actualDiff = proposedCalories - currentTarget;

  if (actualDiff === 0) {
    return {
      ...baseTelemetry,
      status: 'hold_steady',
      estimatedMaintenance,
      weightTrendKgPerWeek: weeklySlopeKg,
      proposedCalories: currentTarget,
      diffCalories: 0,
      reason: `Current target is already at the ${minSafe.toLocaleString()} kcal/day safety floor for your profile.`,
      nextActionSentence: 'Stay steady here and focus on protein, steps, and recovery.',
    };
  }

  // 7. Preserve manually locked macros when proposing macro targets
  const freshMacros = suggestMacrosForGoal(proposedCalories, latestWeightPoint.rawWeight, goalType);
  const finalProtein = lockedMacros.protein ? Math.round(Number(currentGoals.protein) || 0) : freshMacros.protein;
  const finalFat = lockedMacros.fat ? Math.round(Number(currentGoals.fat) || 0) : freshMacros.fat;
  const finalFiber = lockedMacros.fiber ? Math.round(Number(currentGoals.fiber) || 0) : freshMacros.fiber;
  const finalCarbs = lockedMacros.carbs
    ? Math.round(Number(currentGoals.carbs) || 0)
    : Math.max(40, Math.round((proposedCalories - finalProtein * 4 - finalFat * 9) / 4));

  const trendDir = weeklySlopeKg > 0.05 ? `+${weeklySlopeKg}` : `${weeklySlopeKg}`;
  const diffDir = actualDiff > 0 ? `+${actualDiff}` : `${actualDiff}`;

  return {
    ...baseTelemetry,
    status: 'ready_adjust',
    estimatedMaintenance,
    weightTrendKgPerWeek: weeklySlopeKg,
    proposedCalories,
    diffCalories: actualDiff,
    proposedMacros: {
      protein: finalProtein,
      carbs: finalCarbs,
      fat: finalFat,
      fiber: finalFiber,
    },
    reason: `Based on ${completeDaysCount} complete days (${avgIntake.toLocaleString()} kcal avg) and a ${trendDir} kg/week smoothed trend, maintenance is ~${estimatedMaintenance.toLocaleString()} kcal/day. Suggesting ${diffDir} kcal/day.`,
    nextActionSentence: 'Review the proposed calories and macros below, then choose Accept or Keep current target.',
  };
}
