import test from 'node:test';
import assert from 'node:assert/strict';
import { indianFoodsDB, searchIndianFoods } from '../src/data/indianFoods.js';
import { getScaledNutrition } from '../src/data/storage.js';

test('Catalog preserves IDs, has unique IDs, respects explicit sourceLabel, and maps Noolputtu -> Idiyappam', () => {
  const ids = indianFoodsDB.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, 'Food IDs must remain unique');

  const appam = indianFoodsDB.find((f) => f.id === 'kb005');
  assert.equal(appam.calories, 142);

  const idiyappam = indianFoodsDB.find((f) => f.id === 'kb007');
  assert.equal(idiyappam.calories, 175);

  const noolputtuResults = searchIndianFoods('noolputtu');
  assert.ok(noolputtuResults.length >= 1);
  assert.equal(noolputtuResults[0].id, 'kb007');
  assert.equal(noolputtuResults.filter((f) => f.name.toLowerCase().includes('noolputtu')).length, 0);

  // Malayalam alias search works cleanly
  const mlNool = searchIndianFoods('നൂൽപുട്ട്');
  assert.equal(mlNool[0]?.id, 'kb007');
});

test('Newly requested Kerala foods exist with accurate source labels, serving bases, and unknown nutrient preservation', () => {
  const required = [
    ['Ney Pathiri', 'kb018', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Orotti', 'kb019', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Cheratta Puttu', 'kb016', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Undampori', 'ks012', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Neyyappam', 'kp010', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Kuzhalappam', 'ks013', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Kinnathappam', 'kp011', 'Documented Recipe Estimate (Ingredients & Yield)'],
    ['Roasted Peanuts', 'ks018', 'IFCT 2017 / NIN Hyderabad'],
    ['White Rice', 'kr011', 'IFCT 2017 / NIN Hyderabad'],
  ];

  for (const [query, expectedId, expectedSource] of required) {
    const res = searchIndianFoods(query);
    assert.ok(res.length > 0, `Expected search results for ${query}`);
    assert.equal(res[0].id, expectedId, `Expected ${query} top result to be ${expectedId}`);
    assert.equal(res[0].sourceLabel, expectedSource, `Expected ${query} sourceLabel to not default blindly`);
  }

  // Verify 3-piece basis preserved on Kuzhalappam
  const kuzhal = indianFoodsDB.find((f) => f.id === 'ks013');
  assert.equal(kuzhal.unit, '3 pieces (36g)');
  assert.equal(kuzhal.servingSize, 36);
  assert.equal(getScaledNutrition(kuzhal, 36).calories, kuzhal.calories);

  // Verify unknown fiber stays null
  const kinnath = indianFoodsDB.find((f) => f.id === 'kp011');
  assert.equal(kinnath.fiber, null);
  assert.equal(getScaledNutrition(kinnath, 60).fiber, null);
});
