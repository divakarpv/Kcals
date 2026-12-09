import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Search, Barcode, Globe, Leaf, X, Plus, Camera, CheckCircle,
  ChevronDown, ChevronUp, Minus, ArrowLeft, Star, Clock, Bookmark,
  Edit3, Flag, Trash2, AlertCircle, Calendar, ChevronRight, ExternalLink, Lock
} from 'lucide-react';
import { ALL_COUNTRIES, getCountryMeta } from '../data/countries';
import { deduplicateFoods } from '../data/foodSearchEngine';
import { searchIndianFoods } from '../data/indianFoods';
import { searchGlobalCatalogFoods, lookupBarcode, checkAiServerStatus } from '../data/api';
import {
  addFoodEntry, getMacroBase, getScaledNutrition, getTodayStr,
  toLocalDateStr, getRecentFoods, getFavorites, toggleFavoriteFood,
  isFavoriteFood, getSavedMeals, deleteSavedMeal, getProfile, saveProfile,
  getCustomFoods, deleteCustomFood, getCustomRecipes, deleteCustomRecipe
} from '../data/storage';
import { useToast } from '../components/Toast';
import ReportFoodModal from '../components/ReportFoodModal';
import FoodThumbnail from '../components/FoodThumbnail';
import ManualAndRecipePanel from '../components/ManualAndRecipePanel';
import AIScan from './AIScan';

const MEALS = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snack' },
];
const MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snack' };
const QUICK_SEARCH_CHIPS = ['Appam', 'Puttu', 'Matta rice'];

const MICRO_LABELS = {
  vitaminC_mg: ['Vitamin C', 'mg'],
  vitaminA_ug: ['Vitamin A', 'µg'],
  vitaminD_ug: ['Vitamin D', 'µg'],
  folate_ug: ['Folate', 'µg'],
  vitaminB12_ug: ['Vitamin B12', 'µg'],
  calcium_mg: ['Calcium', 'mg'],
  iron_mg: ['Iron', 'mg'],
  potassium_mg: ['Potassium', 'mg'],
  magnesium_mg: ['Magnesium', 'mg'],
  zinc_mg: ['Zinc', 'mg'],
};

function formatUnknown(val, unit = 'g') {
  if (val === null || val === undefined) return 'Unknown';
  return `${val}${unit}`;
}

function getCompactSourceTag(food) {
  if (!food) return '';
  if (food.region === 'Kerala') return 'Kerala';
  const src = String(food.source || '').toLowerCase();
  if (src.startsWith('usda_')) return 'USDA FDC';
  if (src === 'cnf') return 'Health Canada';
  if (src === 'openfoodfacts') return 'Open Food Facts';
  if (src === 'ifct') return 'IFCT 2017';
  if (src === 'user_food' || src === 'user_recipe') return 'Private';
  if (src === 'community_approved') return 'Verified';
  if (food.isEstimate) return 'Recipe est.';
  return food.region && food.region !== 'Global' ? food.region : '';
}

function getDefaultPortionDisplay(food) {
  const defaultQty = food.servingSize || 100;
  const matched = food.portions?.find((p) => p.g === defaultQty);
  if (matched) return matched.label;
  if (food.unit && food.unit !== '100g' && food.unit !== '100ml') return food.unit;
  return `${defaultQty}${food.unit === '100ml' ? 'ml' : 'g'}`;
}

function formatCompactDateChip(dateStr) {
  const today = getTodayStr();
  if (!dateStr || dateStr === today) return 'Today';
  const yesterdayDate = new Date(`${today}T12:00:00`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  if (dateStr === toLocalDateStr(yesterdayDate)) return 'Yesterday';
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function normalizeInitialTab(initialTab) {
  if (initialTab === 'meals') return { tab: 'meals', scanMode: null };
  if (initialTab === 'barcode') return { tab: 'ai', scanMode: 'barcode' };
  if (initialTab === 'ai') return { tab: 'ai', scanMode: null };
  if (initialTab === 'manual') return { tab: 'manual', scanMode: null };
  return { tab: 'search', scanMode: null };
}

// ─── Full Nutrition Details (shown only on Food Detail card) ────────
function MacroGrid({ food, qty }) {
  const scaled = getScaledNutrition(food, qty);
  const items = [
    { label: 'Calories', val: scaled.calories === null ? 'Unknown' : `${scaled.calories}`, unit: scaled.calories === null ? '' : 'kcal', color: 'var(--accent-green)' },
    { label: 'Protein', val: formatUnknown(scaled.protein, 'g'), unit: '', color: 'var(--accent-progress)' },
    { label: 'Carbs', val: formatUnknown(scaled.carbs, 'g'), unit: '', color: 'var(--accent-amber)' },
    { label: 'Fat', val: formatUnknown(scaled.fat, 'g'), unit: '', color: 'var(--text-primary)' },
    { label: 'Fiber', val: formatUnknown(scaled.fiber, 'g'), unit: '', color: 'var(--accent-green)' },
  ];
  const microChips = [
    { label: 'Sugars', val: formatUnknown(scaled.sugar, 'g') },
    { label: 'Sodium', val: formatUnknown(scaled.sodium, 'mg') },
  ];
  for (const mapObj of [scaled.vitamins, scaled.minerals]) {
    if (!mapObj) continue;
    for (const [key, val] of Object.entries(mapObj)) {
      if (val === null || val === undefined) continue;
      const meta = MICRO_LABELS[key] || [key, ''];
      microChips.push({ label: meta[0], val: `${val}${meta[1]}` });
    }
  }

  return (
    <div style={{ margin: '10px 0 12px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(58px, 1fr))', gap: 6, marginBottom: 8 }}>
        {items.map((m) => (
          <div
            key={m.label}
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 8,
              padding: '7px 4px',
              textAlign: 'center',
              border: '1px solid var(--border-subtle)',
              minWidth: 0,
              overflow: 'hidden',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: m.color, overflowWrap: 'anywhere' }}>
              {m.val}
              {m.unit ? <span style={{ fontSize: 10, fontWeight: 600, marginLeft: 2 }}>{m.unit}</span> : null}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{m.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {microChips.map((chip) => (
          <span
            key={chip.label}
            style={{
              fontSize: 11,
              padding: '3px 8px',
              borderRadius: 6,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              color: chip.val === 'Unknown' ? 'var(--text-muted)' : 'var(--text-secondary)',
            }}
          >
            <strong>{chip.label}:</strong> {chip.val}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Documented Portion / Original-Unit Selector ─────────────────────
function PortionSelector({ food, qty, setQty, setSelectedLabel }) {
  const isUnitOnly = food.hasGramWeight === false;
  const baseDefault = food.servingSize || (isUnitOnly ? 1 : 100);
  const weightUnitTag = food.unit === '100ml' ? 'ml' : 'g';

  const presets = isUnitOnly
    ? [
        { label: `½ × ${food.unit || 'serving'}`, g: Math.round((baseDefault * 0.5) * 100) / 100 },
        { label: `1 × ${food.unit || 'serving'}`, g: baseDefault },
        { label: `1.5 × ${food.unit || 'serving'}`, g: Math.round((baseDefault * 1.5) * 100) / 100 },
        { label: `2 × ${food.unit || 'serving'}`, g: Math.round((baseDefault * 2) * 100) / 100 },
      ]
    : (food.portions && food.portions.length > 0
        ? food.portions
        : [
            { label: `1 serving (${baseDefault}${weightUnitTag})`, g: baseDefault },
            { label: `½ serving (${Math.max(10, Math.round(baseDefault / 2))}${weightUnitTag})`, g: Math.max(10, Math.round(baseDefault / 2)) },
          ]);

  const handleQtyChange = (nextVal) => {
    if (isUnitOnly) {
      const clean = Math.max(0.25, Math.min(50, Math.round((Number(nextVal) || 1) * 4) / 4));
      setQty(clean);
      const matched = presets.find((p) => Number(p.g) === clean);
      setSelectedLabel(matched ? matched.label : `${clean} × ${food.unit || 'serving'}`);
      return;
    }
    const num = Math.max(1, Math.min(3000, Math.round(Number(nextVal) || 1)));
    setQty(num);
    const matched = presets.find((p) => p.g === num);
    setSelectedLabel(matched ? matched.label : `${num}${weightUnitTag}`);
  };

  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}>
        {isUnitOnly ? `Source Unit (${food.unit || 'serving'} — no verified gram weight)` : 'Portion'}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {presets.map((p) => {
          const active = Number(qty) === Number(p.g);
          return (
            <button
              type="button"
              key={p.label}
              onClick={() => { setQty(p.g); setSelectedLabel(p.label); }}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <label htmlFor={`gram-input-${food.id}`} style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
          {isUnitOnly ? 'Servings / Units:' : `Custom (${weightUnitTag}):`}
        </label>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={() => handleQtyChange(isUnitOnly ? Math.max(0.25, Number(qty) - 0.5) : Math.max(5, qty - 25))}
            aria-label={isUnitOnly ? 'Decrease servings by 0.5' : 'Decrease grams by 25'}
          >
            <Minus size={14} />
          </button>
          <input
            id={`gram-input-${food.id}`}
            type="number"
            min={isUnitOnly ? '0.25' : '1'}
            max={isUnitOnly ? '50' : '3000'}
            step={isUnitOnly ? '0.25' : '1'}
            className="form-input"
            style={{ width: 88, textAlign: 'center', fontWeight: 700 }}
            value={qty}
            onChange={(e) => handleQtyChange(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={() => handleQtyChange(isUnitOnly ? Number(qty) + 0.5 : qty + 25)}
            aria-label={isUnitOnly ? 'Increase servings by 0.5' : 'Increase grams by 25'}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Food Result Card ────────────────────────────────────────────────
function FoodCard({ food, meal, targetDate, onAdd, onReport, onFavoriteChange, onDeletePrivate = null }) {
  const initialQty = food.quantity || food.servingSize || 100;
  const [qty, setQty] = useState(initialQty);
  const [portionLabel, setPortionLabel] = useState(() => food.portionLabel || getDefaultPortionDisplay(food));
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fav, setFav] = useState(() => isFavoriteFood(food.foodId || food.id || food.name));

  const defaultScaled = getScaledNutrition(food, food.servingSize || 100);
  const liveScaled = getScaledNutrition(food, qty);
  const mealTitle = MEAL_LABELS[meal] || 'Breakfast';
  const defaultServingText = getDefaultPortionDisplay(food);
  const isPastDay = Boolean(targetDate && targetDate < getTodayStr());
  const dateTag = isPastDay ? ` (${formatCompactDateChip(targetDate)})` : '';

  const handleToggleFav = (e) => {
    e.stopPropagation();
    const { added } = toggleFavoriteFood(food);
    setFav(added);
    onFavoriteChange?.();
  };

  const handleSubmit = () => {
    if (submitting) return;
    setSubmitting(true);
    onAdd({
      ...food,
      foodId: food.foodId || food.id,
      quantity: qty,
      portionLabel,
      mealType: meal,
    });
    setOpen(false);
    setTimeout(() => setSubmitting(false), 350);
  };

  return (
    <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--glass-border)', background: 'var(--bg-700)' }}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        className="food-result-item"
        style={{ border: 'none', borderRadius: 0 }}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="food-result-name" style={{ overflowWrap: 'anywhere' }}>
            {food.name}
            {food.preparation ? <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 6 }}>({food.preparation})</span> : null}
          </div>
          <div className="food-result-meta">
            {defaultServingText}
            {food.brand ? ` · ${food.brand}` : ''}
            {food.isEstimate ? ' · Estimate' : ''}
            {getCompactSourceTag(food) ? ` · ${getCompactSourceTag(food)}` : ''}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div className="food-result-cal">
            {defaultScaled.calories === null ? 'Unknown' : `${defaultScaled.calories} kcal`}
          </div>
        </div>

        <button
          type="button"
          className="meal-item-action"
          onClick={handleToggleFav}
          aria-label={fav ? `Remove ${food.name} from favorites` : `Save ${food.name} to favorites`}
          title={fav ? 'Favorited' : 'Add to Favorites'}
        >
          <Star size={16} fill={fav ? 'var(--accent-saffron)' : 'none'} color={fav ? 'var(--accent-saffron)' : 'var(--text-muted)'} />
        </button>

        {onDeletePrivate && (
          <button
            type="button"
            className="meal-item-delete"
            onClick={(e) => { e.stopPropagation(); onDeletePrivate(food); }}
            aria-label={`Delete private ${food.source === 'user_recipe' ? 'recipe' : 'food'} ${food.name}`}
            title="Delete private item"
          >
            <Trash2 size={15} />
          </button>
        )}

        <div style={{ color: 'var(--text-secondary)', flexShrink: 0 }} aria-hidden="true">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </div>

      {open && (
        <div className="ck-step-enter" style={{ padding: '14px 16px 16px', background: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
            <FoodThumbnail food={food} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{food.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {portionLabel || `${qty}g`} · <strong style={{ color: 'var(--accent-green)' }}>{liveScaled.calories === null ? 'Unknown kcal' : `${liveScaled.calories} kcal`}</strong>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: 12, flexShrink: 0 }}
              onClick={() => onReport(food)}
            >
              <Flag size={12} aria-hidden="true" /> Report
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge badge-kerala">{food.sourceLabel || 'Local Database'}</span>
            {food.isEstimate && <span className="badge badge-estimate">Recipe / Homemade Estimate</span>}
            {food.isPrivate && <span className="badge badge-off">Private</span>}
            {food.sourceUrl && (
              <a
                href={food.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11.5, color: 'var(--accent-green)', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'underline' }}
              >
                Source record <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </div>

          {food.calculationNote && (
            <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-secondary)', padding: '6px 9px', borderRadius: 6, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <strong>Calculation basis:</strong> {food.calculationNote}
            </div>
          )}

          <MacroGrid food={food} qty={qty} />

          <PortionSelector
            food={food}
            qty={qty}
            setQty={setQty}
            setSelectedLabel={setPortionLabel}
          />

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 14 }}
            onClick={handleSubmit}
            disabled={submitting}
          >
            <Plus size={16} aria-hidden="true" />
            Add to {mealTitle}{dateTag} · {liveScaled.calories === null ? 'Unknown kcal' : `${liveScaled.calories} kcal`}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Saved Repeat Meal Card (Editable portions before logging) ──────
function SavedMealCard({ savedMeal, meal, targetDate, onLogMeal, onDelete }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(() => savedMeal.items || []);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setItems(savedMeal.items || []);
  }, [savedMeal]);

  const totalCal = items.reduce((sum, item) => {
    const s = getScaledNutrition(item, item.quantity);
    return sum + (s.calories || 0);
  }, 0);

  const isPastDay = Boolean(targetDate && targetDate < getTodayStr());
  const dateTag = isPastDay ? ` (${formatCompactDateChip(targetDate)})` : '';

  const updateItemQty = (idx, nextQty, nextLabel = null) => {
    const cleanQty = Math.max(1, Math.min(3000, Math.round(Number(nextQty) || 1)));
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const matched = it.portions?.find((p) => p.g === cleanQty);
        return {
          ...it,
          quantity: cleanQty,
          portionLabel: nextLabel || matched?.label || `${cleanQty}g`,
        };
      })
    );
  };

  const handleLog = () => {
    if (submitting || !items.length) return;
    setSubmitting(true);
    onLogMeal(items, savedMeal.name);
    setOpen(false);
    setTimeout(() => setSubmitting(false), 400);
  };

  return (
    <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--glass-border)', background: 'var(--bg-700)' }}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        className="food-result-item"
        style={{ border: 'none', borderRadius: 0 }}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
      >
        <FoodThumbnail food={items[0] || { name: savedMeal.name }} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="food-result-name">{savedMeal.name}</div>
          <div className="food-result-meta">
            {items.length} item{items.length !== 1 ? 's' : ''} · {items.map((i) => i.name.split('(')[0].trim()).join(' + ')}
          </div>
        </div>
        <div className="food-result-cal">{totalCal} kcal</div>
        <button
          type="button"
          className="meal-item-delete"
          onClick={(e) => { e.stopPropagation(); onDelete(savedMeal.id); }}
          aria-label={`Delete saved meal ${savedMeal.name}`}
        >
          <Trash2 size={15} />
        </button>
        <div style={{ color: 'var(--text-secondary)' }} aria-hidden="true">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </div>

      {open && (
        <div style={{ padding: '14px 16px 16px', background: 'var(--bg-surface-soft)', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
            Review items and portions before logging to <strong>{MEAL_LABELS[meal]}</strong> ({formatCompactDateChip(targetDate)}):
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            {items.map((item, idx) => {
              const s = getScaledNutrition(item, item.quantity);
              return (
                <div key={`${item.name}_${idx}`} style={{ padding: 10, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <FoodThumbnail food={item} size={40} />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{item.name}</span>
                    </div>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
                      {s.calories === null ? 'Unknown' : `${s.calories} kcal`}
                    </span>
                  </div>
                  {item.portions?.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      {item.portions.map((p) => (
                        <button
                          type="button"
                          key={p.label}
                          className={`btn btn-sm ${item.quantity === p.g ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                          onClick={() => updateItemQty(idx, p.g, p.label)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {item.hasGramWeight !== false && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label htmlFor={`saved-qty-${savedMeal.id}-${idx}`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        Grams:
                      </label>
                      <input
                        id={`saved-qty-${savedMeal.id}-${idx}`}
                        type="number"
                        min="1"
                        max="3000"
                        className="form-input"
                        style={{ width: 88, minHeight: 36, padding: '4px 8px', textAlign: 'center' }}
                        value={item.quantity}
                        onChange={(e) => updateItemQty(idx, e.target.value)}
                      />
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {item.portionLabel || `${item.quantity}g`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={handleLog}
            disabled={submitting}
          >
            <Plus size={16} aria-hidden="true" />
            Add Meal to {MEAL_LABELS[meal]}{dateTag} · {totalCal} kcal
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Unified Food Logging Screen ────────────────────────────────
export default function FoodSearch({
  initialMeal = 'breakfast',
  initialDate = null,
  initialTab = 'search',
  onDone,
}) {
  const normalizedInit = normalizeInitialTab(initialTab);
  const [meal, setMeal] = useState(initialMeal);
  const [targetDate, setTargetDate] = useState(initialDate || getTodayStr());
  const [tab, setTab] = useState(normalizedInit.tab); // 'search' | 'meals' | 'ai' | 'manual'
  const [scanMode, setScanMode] = useState(normalizedInit.scanMode); // null | 'photo' | 'barcode'
  const [manualReturnTab, setManualReturnTab] = useState('search');

  const [query, setQuery] = useState('');
  const [preferredCountry, setPreferredCountry] = useState(() => getProfile().countryCode || 'GLOBAL');
  const [localResults, setLocalResults] = useState([]);
  const [onlineResults, setOnlineResults] = useState([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [providerWarnings, setProviderWarnings] = useState([]);
  const [recentFoods, setRecentFoods] = useState(getRecentFoods);
  const [favorites, setFavorites] = useState(getFavorites);
  const [savedMeals, setSavedMeals] = useState(getSavedMeals);
  const [customFoods, setCustomFoods] = useState(getCustomFoods);
  const [customRecipes, setCustomRecipes] = useState(getCustomRecipes);
  const [sessionAdded, setSessionAdded] = useState([]);
  const [reportTarget, setReportTarget] = useState(null);
  const [aiStatus, setAiStatus] = useState({ checked: false, reachable: true, photoScanConfigured: true, photoScanDisabledReason: null });

  // Barcode state
  const [scanning, setScanning] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeError, setBarcodeError] = useState('');
  const [barcodeResult, setBarcodeResult] = useState(null);
  const videoRef = useRef(null);
  const readerRef = useRef(null);

  const [manualPrefill, setManualPrefill] = useState('');

  const toast = useToast();

  useEffect(() => { setMeal(initialMeal); }, [initialMeal]);
  useEffect(() => { if (initialDate) setTargetDate(initialDate); }, [initialDate]);
  useEffect(() => {
    const next = normalizeInitialTab(initialTab);
    setTab(next.tab);
    setScanMode(next.scanMode);
  }, [initialTab]);

  useEffect(() => {
    checkAiServerStatus().then((st) => setAiStatus({ checked: true, ...st }));
  }, []);

  useEffect(() => {
    setOnlineResults([]);
    setOnlineError('');
    setProviderWarnings([]);
    if (!query.trim()) {
      setLocalResults([]);
      return;
    }
    setLocalResults(
      searchIndianFoods(query, {
        preferredCountry,
        customFoods: [...customFoods, ...customRecipes],
      })
    );
  }, [query, preferredCountry, customFoods, customRecipes]);

  const stopScanner = useCallback(() => {
    readerRef.current?.reset();
    setScanning(false);
  }, []);

  useEffect(() => () => stopScanner(), [stopScanner]);

  const switchMainTab = (nextTab) => {
    if (nextTab !== 'ai' || scanMode !== 'barcode') {
      stopScanner();
    }
    if (nextTab === 'ai') {
      setScanMode(null);
    }
    setTab(nextTab);
  };

  const openManualEntry = (fromTab = 'search', prefillName = '') => {
    stopScanner();
    setManualPrefill(prefillName || '');
    setManualReturnTab(fromTab);
    setTab('manual');
  };

  const refreshQuickLists = () => {
    setRecentFoods(getRecentFoods());
    setFavorites(getFavorites());
    setSavedMeals(getSavedMeals());
    setCustomFoods(getCustomFoods());
    setCustomRecipes(getCustomRecipes());
  };

  const handleCountryChange = (nextCode) => {
    setPreferredCountry(nextCode);
    const prof = getProfile();
    saveProfile({ ...prof, countryCode: nextCode });
  };

  const handleAdd = (food) => {
    const { entry } = addFoodEntry(food, targetDate);
    setSessionAdded((prev) => [...prev, entry]);
    refreshQuickLists();
    toast(`${food.name} added to ${MEAL_LABELS[food.mealType || meal]} (${formatCompactDateChip(targetDate)})`, 'success');
  };

  const handleLogSavedMeal = (items, mealTitle) => {
    items.forEach((item) => {
      const { entry } = addFoodEntry({ ...item, mealType: meal }, targetDate);
      setSessionAdded((prev) => [...prev, entry]);
    });
    refreshQuickLists();
    toast(`Logged "${mealTitle}" to ${MEAL_LABELS[meal]} (${formatCompactDateChip(targetDate)})`, 'success');
  };

  const searchOnline = async () => {
    if (!query.trim() || onlineLoading) return;
    setOnlineLoading(true);
    setOnlineError('');
    setProviderWarnings([]);
    try {
      const res = await searchGlobalCatalogFoods(query.trim(), { country: preferredCountry, online: true });
      const merged = deduplicateFoods(res.items || []);
      // Filter out exact duplicates already visible in localResults
      const localIds = new Set(localResults.map((f) => f.id));
      const extra = merged.filter((f) => !localIds.has(f.id));
      setOnlineResults(extra);
      setProviderWarnings(res.providerWarnings || []);
      if (extra.length === 0 && localResults.length === 0) {
        setOnlineError('No matching global foods or packaged products found.');
      }
    } catch (e) {
      setOnlineError(e.message || 'Global lookup failed. You can still use offline foods or Add Manually.');
    } finally {
      setOnlineLoading(false);
    }
  };

  const lookupBarcodeCode = async (code) => {
    if (!code.trim() || barcodeLoading) return;
    setBarcodeLoading(true);
    setBarcodeError('');
    setBarcodeResult(null);
    try {
      const product = await lookupBarcode(code.trim());
      if (product) setBarcodeResult(product);
      else setBarcodeError(`Barcode ${code} was not found in Open Food Facts. Try Search or Add Manually.`);
    } catch (e) {
      setBarcodeError(e.message || 'Barcode lookup failed. Try Search or Add Manually.');
    } finally {
      setBarcodeLoading(false);
    }
  };

  const startScanner = async () => {
    setBarcodeError('');
    setBarcodeResult(null);
    setScanning(true);
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/library');
      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      if (!devices.length) throw new Error('No camera detected on this device.');
      const backCam = devices.find((d) => d.label.toLowerCase().includes('back')) || devices[0];
      reader.decodeFromVideoDevice(backCam.deviceId, videoRef.current, async (result) => {
        if (result) {
          stopScanner();
          await lookupBarcodeCode(result.getText());
        }
      });
    } catch (e) {
      setScanning(false);
      setBarcodeError(e.message || 'Camera access denied or unavailable. Enter barcode number below or Add Manually.');
    }
  };

  const sessionCalories = sessionAdded.reduce((sum, entry) => {
    const s = getScaledNutrition(entry);
    return sum + (s.calories || 0);
  }, 0);

  const isPreviousDay = targetDate < getTodayStr();
  const compactDateLabel = formatCompactDateChip(targetDate);
  const isAiTabActive = tab === 'ai' || (tab === 'manual' && manualReturnTab === 'ai');

  return (
    <div className="page log-food-page">
      {/* Compact Header: Back Arrow + Log Food + Tappable Date Chip */}
      <div className="log-header">
        <div className="log-header-left">
          <button
            type="button"
            className="log-back-btn"
            onClick={() => onDone(targetDate)}
            aria-label="Back to Diary"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <h1 className="log-title">Log Food</h1>
        </div>

        <div className="log-date-chip-wrap" title="Change diary date">
          <span className={`log-date-chip ${isPreviousDay ? 'is-past' : ''}`} aria-hidden="true">
            <Calendar size={14} />
            <span>{compactDateLabel}</span>
          </span>
          <input
            id="log-target-date"
            type="date"
            aria-label={`Change diary date (currently ${compactDateLabel})`}
            className="log-date-native-overlay"
            max={getTodayStr()}
            value={targetDate}
            onChange={(e) => {
              if (e.target.value) setTargetDate(e.target.value);
            }}
          />
        </div>
      </div>

      {/* Meal Selector Row (4-up on typical phones, deliberate 2x2 on very narrow widths or larger text) */}
      <div className="log-meal-grid" role="group" aria-label="Select meal">
        {MEALS.map((m) => {
          const active = meal === m.key;
          return (
            <button
              type="button"
              key={m.key}
              aria-pressed={active}
              className={`log-meal-pill ${active ? 'active' : ''}`}
              onClick={() => setMeal(m.key)}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Multi-item Session Banner */}
      {sessionAdded.length > 0 && (
        <div
          className="card card-sm"
          style={{
            background: 'var(--accent-green-dim)',
            borderColor: 'var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: 13 }}>
            <strong style={{ color: 'var(--accent-green)' }}>
              Added {sessionAdded.length} item{sessionAdded.length !== 1 ? 's' : ''} · {sessionCalories} kcal
            </strong>{' '}
            <span style={{ color: 'var(--text-secondary)' }}>({MEAL_LABELS[meal]} · {compactDateLabel})</span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onDone(targetDate)}>
            View {MEAL_LABELS[meal]} ({compactDateLabel})
          </button>
        </div>
      )}

      {/* Three Tabs Below Meal Selector */}
      <div className="log-tabs-3" role="tablist" aria-label="Food logging modes">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search' || (tab === 'manual' && manualReturnTab === 'search')}
          className={`log-tab-btn ${(tab === 'search' || (tab === 'manual' && manualReturnTab === 'search')) ? 'active' : ''}`}
          onClick={() => switchMainTab('search')}
        >
          <Search size={14} aria-hidden="true" /> Search
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'meals'}
          className={`log-tab-btn ${tab === 'meals' ? 'active' : ''}`}
          onClick={() => switchMainTab('meals')}
        >
          <Bookmark size={14} aria-hidden="true" /> Saved Meals
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isAiTabActive}
          className={`log-tab-btn ${isAiTabActive ? 'active' : ''}`}
          onClick={() => switchMainTab('ai')}
        >
          <Camera size={14} aria-hidden="true" /> AI Photo Search
        </button>
      </div>

      {/* ── SEARCH TAB ── */}
      {tab === 'search' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="search-bar">
            <Search size={18} color="var(--text-secondary)" aria-hidden="true" />
            <input
              aria-label="Search worldwide, Kerala, native-script, or packaged foods"
              placeholder="Search appam, kimchi, 김치, phở, tacos, packaged foods..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && localResults.length === 0) searchOnline(); }}
              autoFocus
            />
            {query && (
              <button type="button" className="btn-icon" style={{ minWidth: 36, minHeight: 36 }} onClick={() => setQuery('')} aria-label="Clear search">
                <X size={16} color="var(--text-secondary)" />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <label htmlFor="food-country-boost" style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Globe size={13} color="var(--accent-green)" aria-hidden="true" />
              Region boost:
            </label>
            <select
              id="food-country-boost"
              className="form-select"
              style={{ flex: 1, minWidth: 160, maxWidth: '100%', minHeight: 36, padding: '6px 10px', fontSize: 12.5 }}
              value={preferredCountry}
              onChange={(e) => handleCountryChange(e.target.value)}
            >
              <option value="GLOBAL">Worldwide (All Regions)</option>
              {ALL_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
              ))}
            </select>
          </div>

          {/* Empty Query: Up to 3 Quick-Search Chips + Recent & Favorites */}
          {!query && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="log-quick-chips" aria-label="Quick searches">
                {QUICK_SEARCH_CHIPS.map((chip) => (
                  <button
                    type="button"
                    key={chip}
                    className="log-chip"
                    onClick={() => setQuery(chip)}
                  >
                    <Leaf size={13} color="var(--accent-green)" aria-hidden="true" />
                    <span>{chip}</span>
                  </button>
                ))}
              </div>

              {recentFoods.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 8 }}>
                    <Clock size={13} color="var(--accent-green)" aria-hidden="true" /> Recent Foods
                  </div>
                  <div className="food-results" style={{ marginTop: 0 }}>
                    {recentFoods.slice(0, 6).map((food) => (
                      <FoodCard
                        key={`rec_${food.id}`}
                        food={food}
                        meal={meal}
                        targetDate={targetDate}
                        onAdd={handleAdd}
                        onReport={setReportTarget}
                        onFavoriteChange={refreshQuickLists}
                      />
                    ))}
                  </div>
                </div>
              )}

              {favorites.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 8 }}>
                    <Star size={13} color="var(--accent-saffron)" aria-hidden="true" /> Favorites
                  </div>
                  <div className="food-results" style={{ marginTop: 0 }}>
                    {favorites.slice(0, 5).map((food) => (
                      <FoodCard
                        key={`fav_${food.id}`}
                        food={food}
                        meal={meal}
                        targetDate={targetDate}
                        onAdd={handleAdd}
                        onReport={setReportTarget}
                        onFavoriteChange={refreshQuickLists}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Typed Query: Local Results + Online Lookup */}
          {query && (
            <div>
              {localResults.length > 0 ? (
                <div className="food-results" style={{ marginTop: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    {localResults.length} local match{localResults.length !== 1 ? 'es' : ''} — tap to pick portion
                  </div>
                  {localResults.map((food) => (
                    <FoodCard
                      key={food.id}
                      food={food}
                      meal={meal}
                      targetDate={targetDate}
                      onAdd={handleAdd}
                      onReport={setReportTarget}
                      onFavoriteChange={refreshQuickLists}
                    />
                  ))}
                </div>
              ) : (
                !onlineLoading && onlineResults.length === 0 && (
                  <div className="empty-state" style={{ padding: '22px 16px' }}>
                    <div className="empty-title">No local match for &ldquo;{query}&rdquo;</div>
                    <div className="empty-sub">Search Open Food Facts online below, or enter it manually.</div>
                  </div>
                )
              )}

              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Want broader global &amp; packaged results ({getCountryMeta(preferredCountry).name})?
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={searchOnline} disabled={onlineLoading}>
                  <Globe size={14} aria-hidden="true" /> {onlineLoading ? 'Searching...' : `Search Global Catalog`}
                </button>
              </div>

              {providerWarnings.length > 0 && (
                <div role="status" style={{ marginTop: 10, padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-700)', border: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--text-secondary)' }}>
                  {providerWarnings[0]}
                </div>
              )}

              {onlineLoading && (
                <div className="loading-wrap">
                  <div className="spinner" />
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Searching Open Food Facts...</span>
                </div>
              )}

              {onlineError && (
                <div style={{ marginTop: 10, fontSize: 13, color: 'var(--text-secondary)' }}>{onlineError}</div>
              )}

              {onlineResults.length > 0 && (
                <div className="food-results">
                  {onlineResults.map((food) => (
                    <FoodCard
                      key={food.id}
                      food={food}
                      meal={meal}
                      targetDate={targetDate}
                      onAdd={handleAdd}
                      onReport={setReportTarget}
                      onFavoriteChange={refreshQuickLists}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Add Manually CTA below Search */}
          <button
            type="button"
            className="log-manual-cta-card"
            onClick={() => openManualEntry('search', query.trim())}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Edit3 size={18} color="var(--accent-green)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>Add Manually</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Enter custom dish, portion &amp; calories for {MEAL_LABELS[meal]} ({compactDateLabel})
                </div>
              </div>
            </div>
            <ChevronRight size={18} color="var(--text-secondary)" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── SAVED MEALS & PRIVATE FOODS/RECIPES TAB ── */}
      {tab === 'meals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {savedMeals.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon" aria-hidden="true">
                  <Bookmark size={34} color="var(--accent-green)" />
                </div>
                <div className="empty-title">No saved meals yet</div>
                <div className="empty-sub">
                  Log a meal in your diary, then tap <strong>Save meal</strong> on that meal card to log it in one tap here.
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => switchMainTab('search')}>
                  <Search size={14} aria-hidden="true" /> Back to Search
                </button>
              </div>
            </div>
          ) : (
            <div className="food-results" style={{ marginTop: 0 }}>
              {savedMeals.map((sm) => (
                <SavedMealCard
                  key={sm.id}
                  savedMeal={sm}
                  meal={meal}
                  targetDate={targetDate}
                  onLogMeal={handleLogSavedMeal}
                  onDelete={(id) => { deleteSavedMeal(id); refreshQuickLists(); toast('Saved meal deleted', 'info'); }}
                />
              ))}
            </div>
          )}

          {(customFoods.length > 0 || customRecipes.length > 0) && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 8 }}>
                <Lock size={13} color="var(--accent-green)" aria-hidden="true" /> My Private Foods &amp; Recipes
              </div>
              <div className="food-results" style={{ marginTop: 0 }}>
                {[...customRecipes, ...customFoods].map((item) => (
                  <FoodCard
                    key={item.id}
                    food={item}
                    meal={meal}
                    targetDate={targetDate}
                    onAdd={handleAdd}
                    onReport={setReportTarget}
                    onFavoriteChange={refreshQuickLists}
                    onDeletePrivate={(entry) => {
                      if (entry.source === 'user_recipe') deleteCustomRecipe(entry.id);
                      else deleteCustomFood(entry.id);
                      refreshQuickLists();
                      toast(`Removed ${entry.name}`, 'info');
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── AI PHOTO SEARCH TAB (2-Option Submenu + Scanners) ── */}
      {tab === 'ai' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {scanMode === null && (
            <>
              <div className="log-scan-chooser">
                <button
                  type="button"
                  className="log-scan-option is-primary"
                  onClick={() => setScanMode('photo')}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <Camera size={24} color="currentColor" aria-hidden="true" />
                    {aiStatus.checked && !aiStatus.photoScanConfigured && (
                      <span className="badge badge-amber">Unavailable</span>
                    )}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>Scan a meal photo</div>
                    <div className="log-scan-sub" style={{ fontSize: 12.5, marginTop: 4 }}>
                      Take or choose a photo of your meal and get an instant estimate of calories.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="log-scan-option"
                  onClick={() => setScanMode('barcode')}
                >
                  <Barcode size={22} color="var(--accent-green)" aria-hidden="true" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>Scan a barcode</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                      Scan a product barcode or enter digits to look up packaged foods.
                    </div>
                  </div>
                </button>
              </div>

              <button
                type="button"
                className="log-manual-cta-card"
                onClick={() => openManualEntry('ai')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Edit3 size={18} color="var(--accent-green)" aria-hidden="true" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>Add Manually</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Skip scanning and type food nutrition directly
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} color="var(--text-secondary)" aria-hidden="true" />
              </button>
            </>
          )}

          {scanMode === 'photo' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setScanMode(null)}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back to scan options
                </button>
              </div>
              <AIScan
                embedded
                initialMeal={meal}
                initialDate={targetDate}
                onMealChange={setMeal}
                onLogged={(entry) => { setSessionAdded((prev) => [...prev, entry]); refreshQuickLists(); }}
                onSwitchToSearch={() => switchMainTab('search')}
                onSwitchToManual={() => openManualEntry('ai')}
              />
            </div>
          )}

          {scanMode === 'barcode' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { stopScanner(); setScanMode(null); }}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back to scan options
                </button>
              </div>

              <div className="card">
                <div className="card-header">
                  <span className="card-title">Barcode Scanner</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 14 }}>
                  Scan a packaged food barcode or type the barcode number below to look it up on Open Food Facts.
                </p>

                <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                  <input
                    aria-label="Enter barcode number manually"
                    className="form-input"
                    style={{ flex: 1, minWidth: 160 }}
                    placeholder="Or type barcode (e.g. 8901063152816)"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') lookupBarcodeCode(barcodeInput); }}
                  />
                  <button type="button" className="btn btn-secondary" onClick={() => lookupBarcodeCode(barcodeInput)} disabled={barcodeLoading}>
                    {barcodeLoading ? 'Looking up...' : 'Look Up'}
                  </button>
                </div>

                {!scanning && !barcodeResult && (
                  <div style={{ textAlign: 'center', padding: '16px 0' }}>
                    <button type="button" className="btn btn-primary" onClick={startScanner}>
                      <Camera size={17} aria-hidden="true" /> Open Camera Scanner
                    </button>
                  </div>
                )}

                {scanning && (
                  <div>
                    <div className="scanner-container" style={{ maxWidth: 420, margin: '0 auto' }}>
                      <video ref={videoRef} style={{ width: '100%', maxHeight: 280 }} autoPlay playsInline muted />
                      <div className="scanner-overlay">
                        <div className="scanner-frame" />
                      </div>
                    </div>
                    <div style={{ textAlign: 'center', marginTop: 12 }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={stopScanner}>
                        <X size={14} aria-hidden="true" /> Cancel Scan
                      </button>
                    </div>
                  </div>
                )}

                {barcodeError && (
                  <div role="alert" style={{ marginTop: 14, padding: 12, background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.35)', borderRadius: 'var(--radius-md)', fontSize: 13, color: 'var(--danger-text)' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{barcodeError}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => switchMainTab('search')}>Search Foods</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openManualEntry('ai')}>Add Manually</button>
                    </div>
                  </div>
                )}

                {barcodeResult && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--accent-green)', fontWeight: 700 }}>
                      <CheckCircle size={18} aria-hidden="true" /> Product Found
                    </div>
                    <FoodCard
                      food={barcodeResult}
                      meal={meal}
                      targetDate={targetDate}
                      onAdd={(food) => { handleAdd(food); setBarcodeResult(null); }}
                      onReport={setReportTarget}
                      onFavoriteChange={refreshQuickLists}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── MANUAL / RECIPE / SUGGEST FLOW ── */}
      {tab === 'manual' && (
        <ManualAndRecipePanel
          meal={meal}
          mealLabel={MEAL_LABELS[meal]}
          compactDateLabel={compactDateLabel}
          preferredCountry={preferredCountry}
          initialQuery={manualPrefill}
          onAddFoodToDiary={handleAdd}
          onBack={() => switchMainTab(manualReturnTab)}
          onSavedPrivateItem={refreshQuickLists}
          toast={toast}
        />
      )}

      {reportTarget && (
        <ReportFoodModal food={reportTarget} onClose={() => setReportTarget(null)} />
      )}
    </div>
  );
}
