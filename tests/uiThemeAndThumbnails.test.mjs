import test from 'node:test';
import assert from 'node:assert/strict';
import { applyThemePreference, getThemePreference, resolveEffectiveTheme } from '../src/data/theme.js';
import { resolveFoodCategoryKind } from '../src/data/foodThumbCategory.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
  };
}

test('theme defaults to light and persists light/dark toggles cleanly', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    assert.equal(getThemePreference(), 'light');
    assert.equal(resolveEffectiveTheme(), 'light');

    const darkApplied = applyThemePreference('dark');
    assert.deepEqual(darkApplied, { pref: 'dark', effective: 'dark' });
    assert.equal(getThemePreference(), 'dark');
    assert.equal(resolveEffectiveTheme(), 'dark');

    // Unknown/legacy preferences fall back cleanly to Light default
    globalThis.localStorage.setItem('ct_theme_pref', 'system');
    assert.equal(getThemePreference(), 'light');
    assert.equal(resolveEffectiveTheme(), 'light');

    const lightApplied = applyThemePreference('light');
    assert.deepEqual(lightApplied, { pref: 'light', effective: 'light' });
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('food thumbnail category resolver categorizes Kerala dishes, packaged items, and neutral fallbacks', () => {
  assert.equal(resolveFoodCategoryKind({ name: 'Matta Rice (Cooked)', category: 'Kerala Rice' }), 'rice');
  assert.equal(resolveFoodCategoryKind({ name: 'Appam (Vellayappam)', category: 'Kerala Breakfast' }), 'bread');
  assert.equal(resolveFoodCategoryKind({ name: 'Kadala Curry', category: 'Curry' }), 'curry');
  assert.equal(resolveFoodCategoryKind({ name: 'Nendran Banana', category: 'Fruit & Sweet' }), 'fruit');
  assert.equal(resolveFoodCategoryKind({ name: 'Chai (Milk Tea)', category: 'Beverage' }), 'drink');
  assert.equal(resolveFoodCategoryKind({ name: 'Protein Bar', source: 'openfoodfacts' }), 'packaged');
  assert.equal(resolveFoodCategoryKind({ name: 'Custom Dish', source: 'manual' }), 'neutral');
  assert.equal(resolveFoodCategoryKind(null), 'neutral');
});
