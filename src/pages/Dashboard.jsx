import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, Trash2, TrendingUp, Footprints,
  Pencil, BookmarkPlus, Flag, X, Sparkles, Target, Activity, CheckCircle2, Circle,
  Sunrise, Sun, Moon, Apple
} from 'lucide-react';
import CalorieRing, { MacroRing } from '../components/CalorieRing';
import FoodThumbnail from '../components/FoodThumbnail';
import WeeklyCheckInModal from '../components/WeeklyCheckInModal';
import { evaluateAdaptiveGoal } from '../data/adaptiveEstimator';
import {
  getEntriesForDate, removeFoodEntry, restoreFoodEntry, updateFoodEntry,
  getGoals, getProfile, getFoodLog, getEntryDate, sumNutrition, getScaledNutrition,
  getStepsForDate, estimateStepCalories, estimateStepDistanceKm, getTodayStr,
  toLocalDateStr, saveMealTemplate, getCompleteDaysMap, getWeightLog, isDayComplete, setDayComplete
} from '../data/storage';
import { resolveEffectiveTheme } from '../data/theme';
import { getStepSensorStatus, startStepListening } from '../data/stepCounter';
import { useToast } from '../components/Toast';
import ReportFoodModal from '../components/ReportFoodModal';

const WeeklyCaloriesChart = lazy(() => import('../components/WeeklyCaloriesChart'));

const MEALS = [
  { key: 'breakfast', label: 'Breakfast', Icon: Sunrise },
  { key: 'lunch', label: 'Lunch', Icon: Sun },
  { key: 'dinner', label: 'Dinner', Icon: Moon },
  { key: 'snacks', label: 'Snacks', Icon: Apple },
];

const MACRO_ROWS = [
  { key: 'protein', label: 'Protein', color: 'var(--accent-progress, #43A76A)', unit: 'g' },
  { key: 'carbs', label: 'Carbs', color: 'var(--accent-progress, #43A76A)', unit: 'g' },
  { key: 'fat', label: 'Fat', color: 'var(--accent-progress, #43A76A)', unit: 'g' },
  { key: 'fiber', label: 'Fiber', color: 'var(--accent-progress, #43A76A)', unit: 'g' },
];

function shiftDateStr(ds, deltaDays) {
  const d = new Date(`${ds}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateStr(d);
}

function formatDateLabel(ds) {
  const today = getTodayStr();
  if (ds === today) return 'Today';
  if (ds === shiftDateStr(today, -1)) return 'Yesterday';
  return new Date(`${ds}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function getDefaultMealForDate(ds) {
  if (ds !== getTodayStr()) return 'breakfast';
  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 19) return 'snacks';
  return 'dinner';
}

function suggestMealTitle(entries, mealLabel) {
  if (!entries.length) return `My ${mealLabel}`;
  const names = entries.map((e) => e.name.split('(')[0].trim());
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

export default function Dashboard({ selectedDate, onDateChange, onNavigate }) {
  const ds = selectedDate || getTodayStr();
  const today = getTodayStr();

  const [entries, setEntries] = useState([]);
  const [goals, setGoals] = useState(getGoals);
  const [profile, setProfile] = useState(getProfile);
  const [dayComplete, setDayCompleteState] = useState(() => isDayComplete(ds));
  const [steps, setSteps] = useState(0);
  const [editingEntry, setEditingEntry] = useState(null);
  const [editQty, setEditQty] = useState(100);
  const [editLabel, setEditLabel] = useState('');
  const [saveMealModal, setSaveMealModal] = useState(null);
  const [mealNameInput, setMealNameInput] = useState('');
  const [reportTarget, setReportTarget] = useState(null);
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [ringPulse, setRingPulse] = useState(false);
  const [effectiveTheme, setEffectiveTheme] = useState(resolveEffectiveTheme);
  const toast = useToast();

  const triggerRingPulse = useCallback(() => {
    setRingPulse(true);
    setTimeout(() => setRingPulse(false), 450);
  }, []);

  const refreshDiary = useCallback(() => {
    setEntries(getEntriesForDate(ds));
    setGoals(getGoals());
    setProfile(getProfile());
    setDayCompleteState(isDayComplete(ds));
  }, [ds]);

  useEffect(() => {
    refreshDiary();
    setSteps(getStepsForDate(ds));

    const handleDataChange = () => refreshDiary();
    const handleThemeChange = () => setEffectiveTheme(resolveEffectiveTheme());
    window.addEventListener('ck-data-change', handleDataChange);
    window.addEventListener('ck-theme-change', handleThemeChange);

    if (ds !== today) {
      return () => {
        window.removeEventListener('ck-data-change', handleDataChange);
        window.removeEventListener('ck-theme-change', handleThemeChange);
      };
    }

    let stop = () => {};
    (async () => {
      const status = await getStepSensorStatus();
      setSteps(status.steps || getStepsForDate(ds));
      if (status.native && status.permissionGranted) {
        stop = await startStepListening((liveSteps) => setSteps(liveSteps));
      }
    })();
    return () => {
      stop();
      window.removeEventListener('ck-data-change', handleDataChange);
      window.removeEventListener('ck-theme-change', handleThemeChange);
    };
  }, [ds, today, refreshDiary]);

  const adaptiveEval = goals.adaptiveEnabled
    ? evaluateAdaptiveGoal({
        foodLog: getFoodLog(),
        completeDaysMap: getCompleteDaysMap(),
        weightLog: getWeightLog(),
        currentGoals: goals,
        profile,
        referenceDate: today,
      })
    : null;

  const handleToggleDayComplete = () => {
    const next = !dayComplete;
    setDayComplete(ds, next);
    setDayCompleteState(next);
    toast(
      next
        ? `Marked ${formatDateLabel(ds)} fully logged for adaptive estimates`
        : `Unmarked ${formatDateLabel(ds)} (partial days excluded from adaptive average)`,
      'info'
    );
  };

  const totals = sumNutrition(entries);
  const stepGoal = goals.steps || 8000;
  const stepBurned = estimateStepCalories(steps, profile.weight);
  const stepDistKm = estimateStepDistanceKm(steps, profile.height);
  const hasCalGoal = typeof goals.calories === 'number' && Number.isFinite(goals.calories) && goals.calories > 0;
  const effectiveGoal = hasCalGoal
    ? (goals.includeStepCalories ? goals.calories + stepBurned : goals.calories)
    : null;
  const eaten = Math.round(totals.calories);

  const handleDelete = (entry) => {
    removeFoodEntry(entry.id);
    setEntries(getEntriesForDate(ds));
    triggerRingPulse();
    toast(`Removed ${entry.name}`, 'info', {
      actionLabel: 'Undo',
      onAction: () => {
        restoreFoodEntry(entry);
        setEntries(getEntriesForDate(ds));
        triggerRingPulse();
      },
      duration: 6500,
    });
  };

  const openEditModal = (entry) => {
    setEditingEntry(entry);
    setEditQty(entry.quantity || entry.servingSize || 100);
    setEditLabel(entry.portionLabel || '');
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingEntry) return;
    const isUnitBased = editingEntry.hasGramWeight === false;
    const cleanQty = isUnitBased
      ? Math.max(0.25, Math.min(50, Math.round((Number(editQty) || 1) * 4) / 4))
      : Math.max(1, Math.min(5000, Math.round(Number(editQty) || 1)));
    const matchedPreset = editingEntry.portions?.find((p) => Number(p.g) === cleanQty);
    const unitTag = editingEntry.unit === '100ml' ? 'ml' : 'g';
    const nextLabel = matchedPreset
      ? matchedPreset.label
      : (editLabel && Number(editQty) === Number(editingEntry.quantity)
          ? editLabel
          : (isUnitBased ? `${cleanQty} × ${editingEntry.unit || 'serving'}` : `${cleanQty}${unitTag}`));
    updateFoodEntry(editingEntry.id, { quantity: cleanQty, portionLabel: nextLabel });
    setEntries(getEntriesForDate(ds));
    setEditingEntry(null);
    triggerRingPulse();
    toast(`Updated ${editingEntry.name} to ${nextLabel}`, 'success');
  };

  const openSaveMealModal = (meal, mealEntries) => {
    setSaveMealModal({ mealKey: meal.key, mealLabel: meal.label, items: mealEntries });
    setMealNameInput(suggestMealTitle(mealEntries, meal.label));
  };

  const handleConfirmSaveMeal = (e) => {
    e.preventDefault();
    if (!saveMealModal) return;
    saveMealTemplate({
      name: mealNameInput.trim() || `My ${saveMealModal.mealLabel}`,
      defaultMealType: saveMealModal.mealKey,
      items: saveMealModal.items,
    });
    toast(`Saved "${mealNameInput.trim()}" to Repeat Meals`, 'success');
    setSaveMealModal(null);
  };

  // Weekly overview chart data
  const weekData = (() => {
    const labels = [];
    const data = [];
    const all = getFoodLog();
    for (let i = 6; i >= 0; i--) {
      const targetDs = shiftDateStr(today, -i);
      const d = new Date(`${targetDs}T12:00:00`);
      labels.push(d.toLocaleDateString('en-IN', { weekday: 'short' }));
      const dayEntries = all.filter((e) => getEntryDate(e) === targetDs);
      data.push(Math.round(sumNutrition(dayEntries).calories));
    }
    return { labels, data };
  })();

  const isLight = effectiveTheme === 'light';
  const editPreview = editingEntry ? getScaledNutrition(editingEntry, Number(editQty) || 1) : null;

  return (
    <div className="page">
      {/* Header: Title + Date Nav + Desktop Add Food */}
      <div className="page-header">
        <div>
          <h1 className="page-title">{formatDateLabel(ds)}</h1>
          <p className="page-subtitle">
            {new Date(`${ds}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="date-nav" role="group" aria-label="Diary date navigation">
            <button
              type="button"
              className="date-nav-btn"
              onClick={() => onDateChange(shiftDateStr(ds, -1))}
              aria-label="Previous day"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="date-display">{formatDateLabel(ds)}</span>
            <button
              type="button"
              className="date-nav-btn"
              onClick={() => onDateChange(shiftDateStr(ds, 1))}
              disabled={ds >= today}
              aria-label="Next day"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary desktop-only-cta"
            onClick={() => onNavigate('food', { meal: getDefaultMealForDate(ds), date: ds })}
          >
            <Plus size={17} aria-hidden="true" /> {ds === today ? 'Add Food' : `Add Food · ${formatDateLabel(ds)}`}
          </button>
        </div>
      </div>

      {/* Compact Today Summary with Calorie & Macro Rings */}
      <section className={`card today-summary-card ${ringPulse ? 'ck-ring-pop' : ''}`} aria-label="Daily nutrition summary">
        <div className="today-rings-layout">
          <CalorieRing
            consumed={eaten}
            goal={effectiveGoal}
            onSetGoal={() => onNavigate('settings', { openGoalWizard: true })}
          />

          <div style={{ minWidth: 0 }}>
            <div className="macro-rings-grid">
              {MACRO_ROWS.map(({ key, label, color, unit }) => (
                <MacroRing
                  key={key}
                  label={label}
                  consumed={totals[key] || 0}
                  goal={goals[key]}
                  color={color}
                  unit={unit}
                />
              ))}
            </div>

            <div className="today-summary-notes">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${dayComplete ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ minHeight: 34, padding: '5px 10px', fontSize: 12 }}
                  onClick={handleToggleDayComplete}
                  aria-pressed={dayComplete}
                  title="Only days marked fully logged count toward adaptive maintenance estimates"
                >
                  {dayComplete ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
                  {dayComplete ? 'Day fully logged' : 'Mark day logged'}
                </button>
                {goals.includeStepCalories && stepBurned > 0 && hasCalGoal && (
                  <span style={{ fontSize: 12, color: 'var(--accent-green)' }}>
                    Includes +{stepBurned} kcal from {steps.toLocaleString()} steps
                  </span>
                )}
                {totals.hasUnknownCalories && (
                  <span className="badge badge-estimate">Some items have unknown values</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
                {goals.adaptiveEnabled && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm today-quiet-btn"
                    style={{ minHeight: 34, padding: '5px 10px', fontSize: 12 }}
                    onClick={() => setShowCheckIn(true)}
                  >
                    <Activity size={13} color="var(--accent-green)" aria-hidden="true" />
                    {adaptiveEval?.status === 'ready_adjust'
                      ? 'Weekly Check-In · Ready'
                      : `Check-In · ${adaptiveEval?.nextCheckInDate || today}`}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm today-quiet-btn"
                  style={{ minHeight: 34, padding: '5px 10px', fontSize: 12 }}
                  onClick={() => onNavigate('settings', { openGoalWizard: true })}
                >
                  <Target size={13} aria-hidden="true" /> {hasCalGoal ? 'Adjust Goal' : 'Set Goal'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm today-quiet-btn"
                  style={{ minHeight: 34, padding: '5px 10px', fontSize: 12 }}
                  onClick={() => onNavigate('assistant')}
                >
                  <Sparkles size={13} aria-hidden="true" /> Ask AI Coach
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Unified Meal Diary Card directly below summary */}
      <section aria-label="Meal diary" className="meal-diary-card">
        <div className="meal-diary-card-header">
          <span className="meal-diary-card-title">Meal Diary</span>
          <span className="meal-diary-card-total">{eaten.toLocaleString()} kcal</span>
        </div>
        <div className="meal-diary-list">
          {MEALS.map((meal) => {
            const mealEntries = entries.filter((e) => (e.mealType || 'snacks') === meal.key);
            const mealTotals = sumNutrition(mealEntries);
            const mealCals = Math.round(mealTotals.calories);
            const MealIcon = meal.Icon;
            const summaryNames = mealEntries.map((e) => e.name.split('(')[0].trim()).join(', ');

            return (
              <div className={`meal-section ${mealEntries.length === 0 ? 'is-empty' : ''}`} key={meal.key}>
                <div
                  className="meal-section-header"
                  style={mealEntries.length === 0 ? { marginBottom: 0 } : undefined}
                >
                  <div className="meal-icon" aria-hidden="true">
                    <MealIcon size={17} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="meal-title">{meal.label}</div>
                    {summaryNames ? (
                      <div className="meal-summary-sub">{summaryNames}</div>
                    ) : (
                      <div className="meal-summary-sub">No foods logged</div>
                    )}
                  </div>

                  <span className="meal-cal">{mealCals} kcal</span>

                  {mealEntries.length > 0 && (
                    <div className="meal-header-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm today-quiet-btn"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                        onClick={() => openSaveMealModal(meal, mealEntries)}
                        aria-label={`Save ${meal.label} as repeat meal`}
                      >
                        <BookmarkPlus size={14} aria-hidden="true" /> Save meal
                      </button>
                    </div>
                  )}
                </div>

                {mealEntries.length > 0 && (
                  <div className="meal-items">
                    {mealEntries.map((entry) => {
                        const scaled = getScaledNutrition(entry);
                        const portionText = entry.portionLabel || `${entry.quantity || entry.servingSize || 100}g`;
                        return (
                          <div className="meal-item" key={entry.id}>
                            <div className="meal-item-main">
                              <div className="meal-item-name">
                                {entry.name}
                              </div>
                              <div className="meal-item-sub">
                                <span>{portionText}</span>
                                {entry.isEstimate && <span className="badge badge-estimate">Estimate</span>}
                                {entry.sourceLabel && <span style={{ color: 'var(--text-muted)' }}>· {entry.sourceLabel}</span>}
                              </div>
                            </div>

                            <div className="meal-item-right">
                              <div className="meal-item-cal">
                                {scaled.calories === null ? 'Unknown' : `${scaled.calories} kcal`}
                              </div>
                              <button
                                type="button"
                                className="meal-item-action"
                                onClick={() => openEditModal(entry)}
                                aria-label={`Edit portion for ${entry.name}`}
                                title="Edit portion"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="meal-item-action"
                                onClick={() => setReportTarget(entry)}
                                aria-label={`Report inaccuracy for ${entry.name}`}
                                title="Report entry"
                              >
                                <Flag size={14} />
                              </button>
                              <button
                                type="button"
                                className="meal-item-delete"
                                onClick={() => handleDelete(entry)}
                                aria-label={`Remove ${entry.name}`}
                                title="Remove"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Mobile Add Food CTA directly below Meal Diary (matches mobile mockup) */}
      <div className="mobile-thumb-cta">
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          onClick={() => onNavigate('food', { meal: getDefaultMealForDate(ds), date: ds })}
        >
          <Plus size={18} aria-hidden="true" /> {ds === today ? 'Add Food' : `Add Food · ${formatDateLabel(ds)}`}
        </button>
      </div>

      {/* Secondary: Steps & Activity Strip */}
      <div
        className="card"
        style={{ marginBottom: 16 }}
      >
        <div className="card-header" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Footprints size={18} color="var(--accent-green)" aria-hidden="true" />
            <span className="card-title">Steps & Activity</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('steps')}
          >
            {steps.toLocaleString()} / {stepGoal.toLocaleString()} steps →
          </button>
        </div>
        <div className="macro-bar-track" style={{ height: 8, marginBottom: 10 }}>
          <div
            className="macro-bar-fill"
            style={{
              width: `${Math.min(100, Math.round((steps / stepGoal) * 100))}%`,
              background: 'var(--accent-green)',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap', gap: 8 }}>
          <span>Burned: <strong style={{ color: 'var(--text-primary)' }}>{stepBurned} kcal</strong></span>
          <span>Distance: <strong style={{ color: 'var(--text-primary)' }}>{stepDistKm} km</strong></span>
        </div>
      </div>

      {/* Weekly Chart */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">7-Day Calorie Trend</span>
          <TrendingUp size={18} color="var(--accent-green)" aria-hidden="true" />
        </div>
        <div className="chart-container">
          <Suspense fallback={<div className="loading-wrap"><span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Loading chart...</span></div>}>
            <WeeklyCaloriesChart
              labels={weekData.labels}
              data={weekData.data}
              isLight={isLight}
              calorieGoal={goals.calories}
            />
          </Suspense>
        </div>
        <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
          Daily target: {goals.calories.toLocaleString()} kcal
        </div>
      </div>

      {/* Edit Portion Modal */}
      {editingEntry && (
        <div className="modal-backdrop" onClick={() => setEditingEntry(null)} role="dialog" aria-modal="true" aria-labelledby="edit-portion-title">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="edit-portion-title" className="modal-title" style={{ marginBottom: 0 }}>Edit Portion</h2>
              <button type="button" className="btn-icon" onClick={() => setEditingEntry(null)} aria-label="Close edit modal">
                <X size={18} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <FoodThumbnail food={editingEntry} size={44} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{editingEntry.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {editingEntry.sourceLabel || 'Local database'}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {editingEntry.portions?.length > 0 && (
                <div>
                  <div className="form-label" style={{ marginBottom: 6 }}>Quick Portions</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {editingEntry.portions.map((p) => (
                      <button
                        type="button"
                        key={p.label}
                        className={`btn btn-sm ${Number(editQty) === p.g ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => { setEditQty(p.g); setEditLabel(p.label); }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {editingEntry.hasGramWeight !== false ? (
                <div className="form-group">
                  <label htmlFor="edit-gram-input" className="form-label">
                    Amount ({editingEntry.unit === '100ml' ? 'ml' : 'g / ml'})
                  </label>
                  <input
                    id="edit-gram-input"
                    type="number"
                    min="1"
                    max="5000"
                    className="form-input"
                    value={editQty}
                    onChange={(e) => { setEditQty(e.target.value); setEditLabel(''); }}
                    autoFocus
                  />
                </div>
              ) : (
                <div className="form-group">
                  <label htmlFor="edit-unit-input" className="form-label">
                    Servings / Source Units ({editingEntry.unit || 'serving'})
                  </label>
                  <input
                    id="edit-unit-input"
                    type="number"
                    min="0.25"
                    max="50"
                    step="0.25"
                    className="form-input"
                    value={editQty}
                    onChange={(e) => { setEditQty(e.target.value); setEditLabel(''); }}
                    autoFocus
                  />
                </div>
              )}

              {editPreview && (
                <div style={{ padding: 12, background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', fontSize: 13 }}>
                  <div style={{ fontWeight: 700, color: 'var(--accent-saffron)', marginBottom: 4 }}>
                    Updated: {editPreview.calories ?? 'Unknown'} kcal
                  </div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    P: {editPreview.protein ?? 'Unknown'}g · C: {editPreview.carbs ?? 'Unknown'}g · F: {editPreview.fat ?? 'Unknown'}g · Fiber: {editPreview.fiber ?? 'Unknown'}g
                    {editPreview.sugar != null ? ` · Sugar: ${editPreview.sugar}g` : ''}
                    {editPreview.sodium != null ? ` · Sodium: ${editPreview.sodium}mg` : ''}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingEntry(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Portion</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Save Repeat Meal Modal */}
      {saveMealModal && (
        <div className="modal-backdrop" onClick={() => setSaveMealModal(null)} role="dialog" aria-modal="true" aria-labelledby="save-meal-title">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="save-meal-title" className="modal-title" style={{ marginBottom: 0 }}>Save Repeat Meal</h2>
              <button type="button" className="btn-icon" onClick={() => setSaveMealModal(null)} aria-label="Close save meal modal">
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
              Save these {saveMealModal.items.length} item(s) from {saveMealModal.mealLabel} so you can log them again in one tap (with editable portions).
            </p>
            <form onSubmit={handleConfirmSaveMeal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group">
                <label htmlFor="repeat-meal-name" className="form-label">Meal Name</label>
                <input
                  id="repeat-meal-name"
                  className="form-input"
                  value={mealNameInput}
                  onChange={(e) => setMealNameInput(e.target.value)}
                  placeholder="e.g. Two appams and egg curry"
                  autoFocus
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
                {saveMealModal.items.map((item) => (
                  <div key={item.id} style={{ fontSize: 13, padding: '8px 10px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{item.name}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{item.portionLabel || `${item.quantity}g`}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSaveMealModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Repeat Meal</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportTarget && (
        <ReportFoodModal food={reportTarget} onClose={() => setReportTarget(null)} />
      )}

      {showCheckIn && (
        <WeeklyCheckInModal
          onClose={() => setShowCheckIn(false)}
          onGoalsUpdated={(updated) => {
            setGoals(updated);
            triggerRingPulse();
          }}
        />
      )}
    </div>
  );
}
