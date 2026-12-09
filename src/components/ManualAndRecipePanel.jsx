import { useState } from 'react';
import {
  ArrowLeft, Plus, Trash2, Search, CheckCircle, AlertCircle, Lock, Send, ChefHat, Tag
} from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { searchIndianFoods } from '../data/indianFoods';
import { suggestCatalogFood } from '../data/api';
import {
  computeRecipeNutrition,
  getCustomFoods,
  getCustomRecipes,
  getScaledNutrition,
  saveCustomFood,
  saveCustomRecipe,
} from '../data/storage';
import { useAuth } from '../data/auth';
import FoodThumbnail from './FoodThumbnail';

const PORTION_UNITS = ['serving', 'piece', 'bowl', 'cup', 'g', 'ml'];

export default function ManualAndRecipePanel({
  meal,
  mealLabel,
  compactDateLabel,
  preferredCountry = 'GLOBAL',
  initialQuery = '',
  onAddFoodToDiary,
  onBack,
  onSavedPrivateItem,
  toast,
}) {
  const { token } = useAuth();
  const [mode, setMode] = useState('label'); // 'label' | 'recipe' | 'suggest'

  // ── Mode 1: Label / Custom Food ──
  const [manualName, setManualName] = useState(initialQuery);
  const [manualBrand, setManualBrand] = useState('');
  const [manualPortionQty, setManualPortionQty] = useState('1');
  const [manualPortionUnit, setManualPortionUnit] = useState('serving');
  const [manualGrams, setManualGrams] = useState('');
  const [manualCalories, setManualCalories] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [manualCarbs, setManualCarbs] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [manualFiber, setManualFiber] = useState('');
  const [manualSugar, setManualSugar] = useState('');
  const [manualSodium, setManualSodium] = useState('');
  const [savePrivate, setSavePrivate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ── Mode 2: Build Recipe from Known Ingredients ──
  const [recipeName, setRecipeName] = useState('');
  const [recipeServings, setRecipeServings] = useState('2');
  const [recipeYieldG, setRecipeYieldG] = useState('');
  const [ingQuery, setIngQuery] = useState('');
  const [ingredients, setIngredients] = useState([]);

  // ── Mode 3: Suggest Food for Catalog Review ──
  const [sugName, setSugName] = useState(initialQuery);
  const [sugNativeName, setSugNativeName] = useState('');
  const [sugBrand, setSugBrand] = useState('');
  const [sugCountry, setSugCountry] = useState(preferredCountry || 'GLOBAL');
  const [sugQty, setSugQty] = useState('100');
  const [sugUnit, setSugUnit] = useState('100g');
  const [sugCal, setSugCal] = useState('');
  const [sugProtein, setSugProtein] = useState('');
  const [sugCarbs, setSugCarbs] = useState('');
  const [sugFat, setSugFat] = useState('');
  const [sugFiber, setSugFiber] = useState('');
  const [sugSugar, setSugSugar] = useState('');
  const [sugSodium, setSugSodium] = useState('');
  const [sugSourceNote, setSugSourceNote] = useState('');
  const [sugSourceUrl, setSugSourceUrl] = useState('');
  const [sugReceipt, setSugReceipt] = useState(null);
  const [sugError, setSugError] = useState('');

  const toOpt = (val, dec = 1) => {
    if (val === '' || val === null || val === undefined || Number.isNaN(Number(val))) return null;
    const n = Number(val);
    if (n < 0) return null;
    if (dec === 0) return Math.round(n);
    const mult = 10 ** dec;
    return Math.round(n * mult) / mult;
  };

  const handleLabelSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    const cleanName = manualName.trim();
    const cal = Number(manualCalories);
    if (!cleanName || manualCalories === '' || Number.isNaN(cal) || cal < 0) {
      toast('Enter a food name and valid calories.', 'error');
      return;
    }
    setSubmitting(true);

    const portionAmountNum = Math.max(0.1, Number(manualPortionQty) || 1);
    const portionUnitText = manualPortionUnit || 'serving';
    const portionDisplay = `${portionAmountNum} ${portionUnitText}`.trim();

    const parsedManualGrams = manualGrams !== '' && Number(manualGrams) > 0
      ? Math.round(Number(manualGrams))
      : ((portionUnitText === 'g' || portionUnitText === 'ml') && portionAmountNum > 0
          ? Math.round(portionAmountNum)
          : null);

    const hasGramWeight = Boolean(parsedManualGrams);
    const effectiveServing = parsedManualGrams || 1;
    const unitLabel = parsedManualGrams
      ? (portionUnitText === 'ml' ? `${parsedManualGrams}ml` : `${parsedManualGrams}g`)
      : portionDisplay;

    const payload = {
      id: `user_food_${Date.now()}`,
      name: cleanName,
      brand: manualBrand.trim(),
      calories: Math.round(cal),
      protein: toOpt(manualProtein),
      carbs: toOpt(manualCarbs),
      fat: toOpt(manualFat),
      fiber: toOpt(manualFiber),
      sugar: toOpt(manualSugar),
      sodium: toOpt(manualSodium, 0),
      vitamins: null,
      minerals: null,
      servingSize: effectiveServing,
      quantity: effectiveServing,
      portionLabel: parsedManualGrams && portionUnitText !== 'g' && portionUnitText !== 'ml'
        ? `${portionDisplay} (${parsedManualGrams}g)`
        : unitLabel,
      unit: unitLabel,
      hasGramWeight,
      portions: hasGramWeight
        ? [{ label: `${portionDisplay} (${parsedManualGrams}${portionUnitText === 'ml' ? 'ml' : 'g'})`, g: parsedManualGrams, documented: true }]
        : [{ label: portionDisplay, g: 1, documented: false }],
      mealType: meal,
      source: savePrivate ? 'user_food' : 'manual',
      sourceLabel: savePrivate ? 'My Private Food' : 'User Entry',
      isEstimate: true,
      isPrivate: true,
      category: manualBrand.trim() ? 'Packaged Label' : 'Manual Entry',
      region: 'Custom',
      countries: [preferredCountry || 'GLOBAL'],
    };

    if (savePrivate) {
      saveCustomFood(payload);
      onSavedPrivateItem?.();
    }
    onAddFoodToDiary(payload);

    setManualName('');
    setManualBrand('');
    setManualPortionQty('1');
    setManualPortionUnit('serving');
    setManualGrams('');
    setManualCalories('');
    setManualProtein('');
    setManualCarbs('');
    setManualFat('');
    setManualFiber('');
    setManualSugar('');
    setManualSodium('');
    setTimeout(() => setSubmitting(false), 300);
  };

  const ingredientMatches = ingQuery.trim()
    ? searchIndianFoods(ingQuery, {
        preferredCountry,
        customFoods: [...getCustomFoods(), ...getCustomRecipes()],
        limit: 8,
      })
    : [];

  const addIngredientToRecipe = (food) => {
    const qty = food.servingSize || 100;
    setIngredients((prev) => [
      ...prev,
      {
        ...food,
        rowId: `${food.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        quantity: qty,
        portionLabel: food.unit && food.unit !== '100g' && food.unit !== '100ml'
          ? food.unit
          : `${qty}${food.unit === '100ml' ? 'ml' : 'g'}`,
      },
    ]);
    setIngQuery('');
  };

  const updateIngredientQty = (rowId, nextQty) => {
    setIngredients((prev) => prev.map((it) => {
      if (it.rowId !== rowId) return it;
      const clean = it.hasGramWeight === false
        ? Math.max(0.25, Math.min(50, Number(nextQty) || 1))
        : Math.max(1, Math.min(5000, Math.round(Number(nextQty) || 1)));
      return {
        ...it,
        quantity: clean,
        portionLabel: it.hasGramWeight === false ? `${clean} × ${it.unit || 'serving'}` : `${clean}g`,
      };
    }));
  };

  const recipeCalc = ingredients.length > 0
    ? computeRecipeNutrition(ingredients, Number(recipeServings) || 1, Number(recipeYieldG) || null)
    : null;

  const handleRecipeSubmit = (e) => {
    e.preventDefault();
    if (!recipeName.trim() || ingredients.length === 0) {
      toast('Enter a recipe name and at least one ingredient.', 'error');
      return;
    }
    const saved = saveCustomRecipe({
      name: recipeName.trim(),
      ingredients,
      servings: Number(recipeServings) || 1,
      cookedYieldG: Number(recipeYieldG) || null,
      countries: [preferredCountry || 'GLOBAL'],
    });
    onSavedPrivateItem?.();
    onAddFoodToDiary({ ...saved, mealType: meal });
    setRecipeName('');
    setIngredients([]);
    setRecipeYieldG('');
    setRecipeServings('2');
  };

  const handleSuggestSubmit = async (e) => {
    e.preventDefault();
    setSugError('');
    setSugReceipt(null);
    if (!sugName.trim() || sugCal === '') {
      setSugError('Enter the food name and calories.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await suggestCatalogFood({
        name: sugName.trim(),
        nativeName: sugNativeName.trim() || null,
        brand: sugBrand.trim() || null,
        countryCode: sugCountry || 'GLOBAL',
        servingQty: Number(sugQty) || 100,
        servingUnit: sugUnit.trim() || '100g',
        hasGramWeight: /g|ml/i.test(sugUnit),
        calories: Number(sugCal),
        protein: toOpt(sugProtein),
        carbs: toOpt(sugCarbs),
        fat: toOpt(sugFat),
        fiber: toOpt(sugFiber),
        sugar: toOpt(sugSugar),
        sodium: toOpt(sugSodium, 0),
        sourceNote: sugSourceNote.trim() || null,
        sourceUrl: sugSourceUrl.trim() || null,
        isEstimate: !sugBrand.trim() && !sugSourceUrl.trim(),
      }, token);
      setSugReceipt(res.suggestion);
      toast('Food suggestion queued for review.', 'success');
    } catch (err) {
      setSugError(err.message || 'Could not submit suggestion right now (server may be offline). Your private foods & recipes still work locally.');
    } finally {
      setSubmitting(false);
    }
  };

  const manualPortionPreview = `${(manualPortionQty || '1').trim()} ${manualPortionUnit}`;

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button>
        <span className="badge badge-kerala">
          <Lock size={11} aria-hidden="true" /> Works offline · Private by default
        </span>
      </div>

      {/* Mode Switcher */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }} role="tablist" aria-label="Manual food entry modes">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'label'}
          className={`btn btn-sm ${mode === 'label' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMode('label')}
        >
          <Tag size={14} aria-hidden="true" /> Custom / Label
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'recipe'}
          className={`btn btn-sm ${mode === 'recipe' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMode('recipe')}
        >
          <ChefHat size={14} aria-hidden="true" /> Build Recipe
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'suggest'}
          className={`btn btn-sm ${mode === 'suggest' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMode('suggest')}
        >
          <Send size={14} aria-hidden="true" /> Suggest a Food
        </button>
      </div>

      {/* ── MODE 1: CUSTOM / LABEL FOOD ── */}
      {mode === 'label' && (
        <form onSubmit={handleLabelSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title" style={{ marginBottom: 0 }}>Add Label or Custom Food</h2>

          <div className="grid-2" style={{ gap: 10 }}>
            <div className="form-group">
              <label htmlFor="manual-name" className="form-label">Food Name *</label>
              <input
                id="manual-name"
                className="form-input"
                required
                placeholder="e.g. Homemade Egg Curry"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-group">
              <label htmlFor="manual-brand" className="form-label">Brand / Preparation (optional)</label>
              <input
                id="manual-brand"
                className="form-input"
                placeholder="e.g. Meiji, Roasted, label"
                value={manualBrand}
                onChange={(e) => setManualBrand(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="form-group">
              <label htmlFor="manual-portion-qty" className="form-label">Portion Amount *</label>
              <input
                id="manual-portion-qty"
                type="number"
                min="0.1"
                step="any"
                required
                className="form-input"
                value={manualPortionQty}
                onChange={(e) => setManualPortionQty(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="manual-portion-unit" className="form-label">Unit *</label>
              <select
                id="manual-portion-unit"
                className="form-select"
                value={manualPortionUnit}
                onChange={(e) => setManualPortionUnit(e.target.value)}
              >
                {PORTION_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="manual-cal" className="form-label">Calories for portion (kcal) *</label>
              <input
                id="manual-cal"
                type="number"
                min="0"
                required
                className="form-input"
                placeholder="e.g. 210"
                value={manualCalories}
                onChange={(e) => setManualCalories(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="manual-grams" className="form-label">Optional Weight / Volume (g or ml, leave blank to keep source unit)</label>
            <input
              id="manual-grams"
              type="number"
              min="1"
              className="form-input"
              placeholder="Leave blank if unknown"
              value={manualGrams}
              onChange={(e) => setManualGrams(e.target.value)}
            />
          </div>

          <div className="grid-3" style={{ gap: 10 }}>
            <div className="form-group">
              <label htmlFor="manual-protein" className="form-label">Protein (g)</label>
              <input id="manual-protein" type="number" min="0" step="0.1" placeholder="Unknown" className="form-input" value={manualProtein} onChange={(e) => setManualProtein(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="manual-carbs" className="form-label">Carbs (g)</label>
              <input id="manual-carbs" type="number" min="0" step="0.1" placeholder="Unknown" className="form-input" value={manualCarbs} onChange={(e) => setManualCarbs(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="manual-fat" className="form-label">Fat (g)</label>
              <input id="manual-fat" type="number" min="0" step="0.1" placeholder="Unknown" className="form-input" value={manualFat} onChange={(e) => setManualFat(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="manual-fiber" className="form-label">Fiber (g)</label>
              <input id="manual-fiber" type="number" min="0" step="0.1" placeholder="Unknown" className="form-input" value={manualFiber} onChange={(e) => setManualFiber(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="manual-sugar" className="form-label">Sugars (g)</label>
              <input id="manual-sugar" type="number" min="0" step="0.1" placeholder="Unknown" className="form-input" value={manualSugar} onChange={(e) => setManualSugar(e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="manual-sodium" className="form-label">Sodium (mg)</label>
              <input id="manual-sodium" type="number" min="0" step="1" placeholder="Unknown" className="form-input" value={manualSodium} onChange={(e) => setManualSodium(e.target.value)} />
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={savePrivate} onChange={(e) => setSavePrivate(e.target.checked)} />
            <span>Save to <strong>My Private Foods</strong> (reusable offline; never shared publicly)</span>
          </label>

          <div className="log-target-preview" role="status" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <FoodThumbnail food={{ name: manualName.trim() || 'Food item', foodType: 'manual' }} size={40} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong>Save preview:</strong>{' '}
              {manualName.trim() || 'Food item'} ({manualPortionPreview}) ·{' '}
              {manualCalories !== '' ? `${Math.round(Number(manualCalories) || 0)} kcal` : '0 kcal'} →{' '}
              <strong>{mealLabel}</strong> on <strong>{compactDateLabel}</strong>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Plus size={16} aria-hidden="true" />
            Save to {mealLabel} ({compactDateLabel}) · {manualCalories !== '' ? `${Math.round(Number(manualCalories) || 0)} kcal` : '0 kcal'}
          </button>
        </form>
      )}

      {/* ── MODE 2: BUILD RECIPE FROM KNOWN INGREDIENTS ── */}
      {mode === 'recipe' && (
        <form onSubmit={handleRecipeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title" style={{ marginBottom: 0 }}>Build Private Recipe from Ingredients</h2>

          <div className="grid-3" style={{ gap: 10 }}>
            <div className="form-group">
              <label htmlFor="recipe-name" className="form-label">Recipe Name *</label>
              <input
                id="recipe-name"
                className="form-input"
                required
                placeholder="e.g. Home Chicken Rice Bowl"
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="recipe-servings" className="form-label">Total Servings *</label>
              <input
                id="recipe-servings"
                type="number"
                min="1"
                max="50"
                required
                className="form-input"
                value={recipeServings}
                onChange={(e) => setRecipeServings(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="recipe-yield" className="form-label">Cooked Yield (g, optional)</label>
              <input
                id="recipe-yield"
                type="number"
                min="1"
                className="form-input"
                placeholder="Optional weight"
                value={recipeYieldG}
                onChange={(e) => setRecipeYieldG(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="recipe-ing-search" className="form-label">Search &amp; Add Ingredients</label>
            <div className="search-bar" style={{ minHeight: 44 }}>
              <Search size={16} color="var(--text-secondary)" aria-hidden="true" />
              <input
                id="recipe-ing-search"
                placeholder="Search rice, olive oil, chicken breast, egg..."
                value={ingQuery}
                onChange={(e) => setIngQuery(e.target.value)}
              />
            </div>
            {ingredientMatches.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6, maxHeight: 200, overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: 6, background: 'var(--bg-700)' }}>
                {ingredientMatches.map((item) => {
                  const s = getScaledNutrition(item, item.servingSize || 100);
                  return (
                    <button
                      type="button"
                      key={`ing_${item.id}`}
                      className="btn btn-secondary btn-sm"
                      style={{ justifyContent: 'space-between', width: '100%', textAlign: 'left', fontWeight: 600 }}
                      onClick={() => addIngredientToRecipe(item)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</span>
                      <span style={{ color: 'var(--accent-green)', flexShrink: 0 }}>{s.calories ?? 'Unknown'} kcal</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {ingredients.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="form-label">Added Ingredients ({ingredients.length})</div>
              {ingredients.map((ing) => {
                const sc = getScaledNutrition(ing, ing.quantity);
                return (
                  <div key={ing.rowId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-700)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{ing.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{sc.calories ?? 'Unknown'} kcal</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        min={ing.hasGramWeight === false ? '0.25' : '1'}
                        step={ing.hasGramWeight === false ? '0.25' : '1'}
                        aria-label={`Quantity for ${ing.name}`}
                        className="form-input"
                        style={{ width: 82, minHeight: 36, padding: '4px 8px', textAlign: 'center' }}
                        value={ing.quantity}
                        onChange={(e) => updateIngredientQty(ing.rowId, e.target.value)}
                      />
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ing.hasGramWeight === false ? 'srv' : 'g'}</span>
                      <button
                        type="button"
                        className="meal-item-delete"
                        aria-label={`Remove ${ing.name}`}
                        onClick={() => setIngredients((prev) => prev.filter((x) => x.rowId !== ing.rowId))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {recipeCalc && (
            <div className="log-target-preview" role="status">
              <div>
                <strong>Per serving (1 of {recipeCalc.servingsCount}):</strong>{' '}
                {recipeCalc.calories ?? 'Unknown'} kcal · P: {recipeCalc.protein ?? 'Unknown'}g · C: {recipeCalc.carbs ?? 'Unknown'}g · F: {recipeCalc.fat ?? 'Unknown'}g
                {recipeCalc.sugar != null ? ` · Sugar: ${recipeCalc.sugar}g` : ''}
                {recipeCalc.sodium != null ? ` · Sodium: ${recipeCalc.sodium}mg` : ''}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                {recipeCalc.calculationNote}
                {recipeCalc.hasPartialMissing ? ' · Missing ingredient nutrients remain partial/unknown.' : ''}
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={!recipeName.trim() || ingredients.length === 0}>
            <Plus size={16} aria-hidden="true" />
            Save Private Recipe &amp; Log to {mealLabel} ({compactDateLabel})
          </button>
        </form>
      )}

      {/* ── MODE 3: SUGGEST A FOOD (Moderation Queue) ── */}
      {mode === 'suggest' && (
        <form onSubmit={handleSuggestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="card-title" style={{ marginBottom: 0 }}>Suggest a Food for Public Catalog</h2>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Submitted foods enter a moderation queue (`pending`) and require review before appearing in public search. Personal foods &amp; recipes in the other tabs stay private to you.
          </p>

          {sugReceipt ? (
            <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--accent-green-dim)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--accent-green)' }}>
                <CheckCircle size={17} aria-hidden="true" /> Suggestion received for review
              </div>
              <p style={{ fontSize: 12.5, marginTop: 6 }}>
                ID: <code>{sugReceipt.id}</code> · Food: <strong>{sugReceipt.name}</strong> · Status: <strong>{sugReceipt.status}</strong>
              </p>
              <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} onClick={() => setSugReceipt(null)}>
                Suggest Another Food
              </button>
            </div>
          ) : (
            <>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="sug-name" className="form-label">Food Name *</label>
                  <input id="sug-name" className="form-input" required value={sugName} onChange={(e) => setSugName(e.target.value)} placeholder="e.g. Nasi Goreng" />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-native" className="form-label">Local / Native Script Name</label>
                  <input id="sug-native" className="form-input" value={sugNativeName} onChange={(e) => setSugNativeName(e.target.value)} placeholder="Optional native spelling" />
                </div>
              </div>

              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="sug-brand" className="form-label">Brand (for packaged products)</label>
                  <input id="sug-brand" className="form-input" value={sugBrand} onChange={(e) => setSugBrand(e.target.value)} placeholder="Optional brand" />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-country" className="form-label">Country / Territory</label>
                  <select id="sug-country" className="form-select" value={sugCountry} onChange={(e) => setSugCountry(e.target.value)}>
                    <option value="GLOBAL">Global</option>
                    {ALL_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid-3" style={{ gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="sug-qty" className="form-label">Serving Amount *</label>
                  <input id="sug-qty" type="number" min="0.1" step="any" required className="form-input" value={sugQty} onChange={(e) => setSugQty(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-unit" className="form-label">Basis Unit *</label>
                  <input id="sug-unit" required className="form-input" value={sugUnit} onChange={(e) => setSugUnit(e.target.value)} placeholder="100g, 100ml, 1 piece" />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-cal" className="form-label">Calories (kcal) *</label>
                  <input id="sug-cal" type="number" min="0" required className="form-input" value={sugCal} onChange={(e) => setSugCal(e.target.value)} />
                </div>
              </div>

              <div className="grid-3" style={{ gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="sug-p" className="form-label">Protein (g)</label>
                  <input id="sug-p" type="number" min="0" step="0.1" className="form-input" placeholder="Unknown" value={sugProtein} onChange={(e) => setSugProtein(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-c" className="form-label">Carbs (g)</label>
                  <input id="sug-c" type="number" min="0" step="0.1" className="form-input" placeholder="Unknown" value={sugCarbs} onChange={(e) => setSugCarbs(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-f" className="form-label">Fat (g)</label>
                  <input id="sug-f" type="number" min="0" step="0.1" className="form-input" placeholder="Unknown" value={sugFat} onChange={(e) => setSugFat(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-fib" className="form-label">Fiber (g)</label>
                  <input id="sug-fib" type="number" min="0" step="0.1" className="form-input" placeholder="Unknown" value={sugFiber} onChange={(e) => setSugFiber(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-sug" className="form-label">Sugars (g)</label>
                  <input id="sug-sug" type="number" min="0" step="0.1" className="form-input" placeholder="Unknown" value={sugSugar} onChange={(e) => setSugSugar(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-sod" className="form-label">Sodium (mg)</label>
                  <input id="sug-sod" type="number" min="0" step="1" className="form-input" placeholder="Unknown" value={sugSodium} onChange={(e) => setSugSodium(e.target.value)} />
                </div>
              </div>

              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label htmlFor="sug-note" className="form-label">Source / Recipe Notes</label>
                  <input id="sug-note" className="form-input" value={sugSourceNote} onChange={(e) => setSugSourceNote(e.target.value)} placeholder="e.g. Package label or ingredient yield" />
                </div>
                <div className="form-group">
                  <label htmlFor="sug-url" className="form-label">Reference URL (optional)</label>
                  <input id="sug-url" type="url" className="form-input" value={sugSourceUrl} onChange={(e) => setSugSourceUrl(e.target.value)} placeholder="https://..." />
                </div>
              </div>

              {sugError && (
                <div role="alert" style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(220,38,38,0.1)', color: 'var(--danger-text)', fontSize: 12.5, display: 'flex', gap: 6 }}>
                  <AlertCircle size={15} aria-hidden="true" /> <span>{sugError}</span>
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Send size={15} aria-hidden="true" /> {submitting ? 'Submitting...' : 'Submit Food Suggestion'}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
