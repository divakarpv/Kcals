// Strict shared validation for AI-returned structured meal plans

export const VALID_MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snacks'];

function optNonNegNumber(val, roundInt = false) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 10000) return null;
  return roundInt ? Math.round(n) : Math.round(n * 10) / 10;
}

/**
 * Validates and normalizes an AI-proposed meal plan object.
 * Returns { valid: true, plan } or { valid: false, reason }.
 */
export function validateProposedPlan(rawPlan) {
  if (!rawPlan || typeof rawPlan !== 'object' || Array.isArray(rawPlan)) {
    return { valid: false, reason: 'No structured meal plan object provided.' };
  }

  if (!Array.isArray(rawPlan.items) || rawPlan.items.length === 0) {
    return { valid: false, reason: 'Meal plan contains no food items.' };
  }

  const normalizedItems = [];
  for (const item of rawPlan.items.slice(0, 20)) {
    if (!item || typeof item !== 'object') {
      return { valid: false, reason: 'Meal plan item must be an object.' };
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 120) {
      return { valid: false, reason: 'Every meal plan item must include a valid food name.' };
    }

    const mealType = typeof item.mealType === 'string' ? item.mealType.trim().toLowerCase() : '';
    if (!VALID_MEAL_TYPES.includes(mealType)) {
      return { valid: false, reason: `Invalid meal slot "${item.mealType}" in proposed plan.` };
    }

    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty < 1 || qty > 3000) {
      return { valid: false, reason: `Invalid gram/ml quantity for "${name}".` };
    }

    const calories = optNonNegNumber(item.calories, true);
    if (calories === null && item.calories !== null) {
      return { valid: false, reason: `Invalid calorie value for "${name}".` };
    }

    normalizedItems.push({
      mealType,
      foodId: typeof item.foodId === 'string' && item.foodId.trim() ? item.foodId.trim() : null,
      name,
      quantity: Math.round(qty),
      portionLabel: typeof item.portionLabel === 'string' && item.portionLabel.trim()
        ? item.portionLabel.trim().slice(0, 80)
        : `${Math.round(qty)}g`,
      calories,
      protein: optNonNegNumber(item.protein),
      carbs: optNonNegNumber(item.carbs),
      fat: optNonNegNumber(item.fat),
      fiber: optNonNegNumber(item.fiber),
    });
  }

  const title = typeof rawPlan.title === 'string' && rawPlan.title.trim()
    ? rawPlan.title.trim().slice(0, 80)
    : 'Proposed Kerala Meal Plan';

  return {
    valid: true,
    plan: {
      title,
      items: normalizedItems,
    },
  };
}
