// Personalized adult calorie & macro estimation using the Mifflin-St Jeor (1990) equation

export const GOAL_TYPES = [
  {
    key: 'fat_loss',
    label: 'Fat Loss',
    shortDesc: 'Moderate ~400 kcal/day deficit',
    adjustmentDesc: 'Moderate ~400 kcal/day deficit below estimated maintenance for steady fat loss.',
  },
  {
    key: 'muscle_gain',
    label: 'Muscle Gain',
    shortDesc: 'Modest +250 kcal/day surplus',
    adjustmentDesc: 'Modest +250 kcal/day surplus above estimated maintenance to support muscle growth alongside training.',
  },
  {
    key: 'maintenance',
    label: 'Maintenance',
    shortDesc: 'Matches estimated maintenance',
    adjustmentDesc: 'Matches estimated maintenance to keep body weight broadly stable over time.',
  },
  {
    key: 'custom',
    label: 'Custom',
    shortDesc: 'Enter your own manual target',
    adjustmentDesc: 'Manual calorie target set directly by you (skips automatic equation).',
  },
];

export const ACTIVITY_OPTIONS = [
  {
    key: 'sedentary',
    label: 'Sedentary',
    multiplier: 1.2,
    example: 'Desk job, minimal walking (<4,000 steps/day), no regular workouts.',
  },
  {
    key: 'light',
    label: 'Light',
    multiplier: 1.375,
    example: 'Light daily movement (~5,000–7,000 steps/day) or 1–3 workouts/week.',
  },
  {
    key: 'moderate',
    label: 'Moderate',
    multiplier: 1.55,
    example: 'Active routine (~7,500–10,000 steps/day) or 3–5 workouts/week.',
  },
  {
    key: 'active',
    label: 'Active',
    multiplier: 1.725,
    example: 'On your feet most of the day or 6–7 intense workouts/week.',
  },
  {
    key: 'veryActive',
    label: 'Very Active',
    multiplier: 1.9,
    example: 'Heavy physical labor or twice-daily athletic training.',
  },
];

export function validateAdultInputs({ age, weight, height, gender, activityLevel }) {
  const numAge = Number(age);
  const numWeight = Number(weight);
  const numHeight = Number(height);

  if (!age || Number.isNaN(numAge)) {
    return { valid: false, reason: 'Enter your age (18–85 years) to calculate an adult maintenance estimate.' };
  }
  if (numAge < 18) {
    return {
      valid: false,
      reason: 'Automatic estimates only support adults aged 18+. For ages under 18, please consult a doctor/dietitian or use a clinician-guided Custom target.',
    };
  }
  if (numAge > 85) {
    return {
      valid: false,
      reason: 'Automatic estimates are calibrated for ages 18–85. Please use a Custom target or consult a healthcare professional.',
    };
  }
  if (!numHeight || Number.isNaN(numHeight) || numHeight < 120 || numHeight > 230) {
    return { valid: false, reason: 'Enter a valid adult height between 120 cm and 230 cm.' };
  }
  if (!numWeight || Number.isNaN(numWeight) || numWeight < 35 || numWeight > 250) {
    return { valid: false, reason: 'Enter a valid adult weight between 35 kg and 250 kg.' };
  }
  if (gender !== 'male' && gender !== 'female') {
    return { valid: false, reason: 'Select Male or Female for the Mifflin-St Jeor equation.' };
  }
  const act = ACTIVITY_OPTIONS.find((a) => a.key === activityLevel);
  if (!act) {
    return { valid: false, reason: 'Select an activity level.' };
  }

  return {
    valid: true,
    age: numAge,
    weight: numWeight,
    height: numHeight,
    gender,
    activity: act,
  };
}

export function suggestMacrosForGoal(targetCalories, weightKg = 70, goalType = 'maintenance') {
  const cal = Math.max(800, Math.round(Number(targetCalories) || 2000));
  const wt = Math.max(35, Number(weightKg) || 70);
  const proteinPerKg = goalType === 'fat_loss' ? 1.8 : goalType === 'muscle_gain' ? 1.7 : 1.4;
  const maxProteinFromCal = Math.floor((cal * 0.40) / 4);
  const protein = Math.min(maxProteinFromCal, Math.max(50, Math.round(wt * proteinPerKg)));
  const fat = Math.max(35, Math.round((cal * 0.28) / 9));
  const remainingCal = cal - protein * 4 - fat * 9;
  const carbs = Math.max(40, Math.round(remainingCal / 4));
  const fiber = Math.max(25, Math.min(38, Math.round((cal / 1000) * 14)));
  return { protein, carbs, fat, fiber };
}

export function estimateGoalPlan({ age, weight, height, gender, activityLevel, goalType }) {
  if (goalType === 'custom') {
    return {
      supported: true,
      isCustom: true,
      maintenance: null,
      suggestedCalories: null,
      adjustmentLine: 'Manual target — enter your preferred daily calories and macros below.',
    };
  }

  const check = validateAdultInputs({ age, weight, height, gender, activityLevel });
  if (!check.valid) {
    return {
      supported: false,
      reason: check.reason,
      maintenance: null,
      suggestedCalories: null,
    };
  }

  // Mifflin-St Jeor (1990) adult RMR equation
  const bmr =
    check.gender === 'male'
      ? 10 * check.weight + 6.25 * check.height - 5 * check.age + 5
      : 10 * check.weight + 6.25 * check.height - 5 * check.age - 161;

  const maintenance = Math.round(bmr * check.activity.multiplier);
  const minSafe = check.gender === 'male' ? 1500 : 1200;

  let suggestedCalories = maintenance;
  let adjustmentLine = 'Matches estimated maintenance to keep body weight broadly stable over time.';

  if (goalType === 'fat_loss') {
    const rawTarget = maintenance - 400;
    if (rawTarget < minSafe) {
      suggestedCalories = minSafe;
      adjustmentLine = `Moderate deficit floored at ${minSafe.toLocaleString()} kcal/day minimum safety guideline (from ${maintenance.toLocaleString()} kcal maintenance).`;
    } else {
      suggestedCalories = rawTarget;
      adjustmentLine = 'Moderate -400 kcal/day deficit below estimated maintenance for steady fat loss.';
    }
  } else if (goalType === 'muscle_gain') {
    suggestedCalories = maintenance + 250;
    adjustmentLine = 'Modest +250 kcal/day surplus above estimated maintenance to support muscle growth.';
  }

  const macros = suggestMacrosForGoal(suggestedCalories, check.weight, goalType);

  return {
    supported: true,
    isCustom: false,
    bmr: Math.round(bmr),
    maintenance,
    suggestedCalories,
    adjustmentLine,
    macros,
    formulaLabel: 'Mifflin-St Jeor (1990) adult estimate',
  };
}
