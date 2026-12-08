import { useState, useMemo } from 'react';
import { Target, Calculator, AlertTriangle, Check, RefreshCw, Info, Activity, Lock, Unlock } from 'lucide-react';
import {
  GOAL_TYPES, ACTIVITY_OPTIONS, estimateGoalPlan, suggestMacrosForGoal
} from '../data/goals';
import { evaluateAdaptiveGoal } from '../data/adaptiveEstimator';
import {
  getCompleteDaysMap,
  getFoodLog,
  getGoals,
  saveGoals,
  getProfile,
  saveProfile,
  getTodayStr,
  getWeightLog,
  recordGoalChange,
} from '../data/storage';
import { useToast } from './Toast';

export default function GoalSetupWizard({ onSaved, onCancel, showCancel = false }) {
  const savedGoals = useMemo(() => getGoals(), []);
  const savedProfile = useMemo(() => getProfile(), []);

  const [goalType, setGoalType] = useState(savedGoals.goalType || 'maintenance');
  const [adaptiveEnabled, setAdaptiveEnabled] = useState(Boolean(savedGoals.adaptiveEnabled));
  const [lockedMacros, setLockedMacros] = useState(savedGoals.lockedMacros || {});
  const [inputs, setInputs] = useState({
    age: savedProfile.age ?? 25,
    gender: savedProfile.gender || 'male',
    height: savedProfile.height ?? 170,
    weight: savedProfile.weight ?? 70,
    activityLevel: savedProfile.activityLevel || 'moderate',
  });

  // Draft targets stay separate until user clicks Save Goal
  const [draft, setDraft] = useState({
    calories: savedGoals.calories ?? 2000,
    protein: savedGoals.protein ?? 150,
    carbs: savedGoals.carbs ?? 250,
    fat: savedGoals.fat ?? 65,
    fiber: savedGoals.fiber ?? 30,
    steps: savedGoals.steps ?? 8000,
    includeStepCalories: Boolean(savedGoals.includeStepCalories),
  });

  const toast = useToast();

  const estimate = useMemo(
    () => estimateGoalPlan({ ...inputs, goalType }),
    [inputs, goalType]
  );

  const adaptivePreview = useMemo(() => {
    if (!adaptiveEnabled || goalType === 'custom') return null;
    return evaluateAdaptiveGoal({
      foodLog: getFoodLog(),
      completeDaysMap: getCompleteDaysMap(),
      weightLog: getWeightLog(),
      currentGoals: {
        ...savedGoals,
        calories: Number(draft.calories) || savedGoals.calories,
        goalType,
        adaptiveEnabled: true,
        lockedMacros,
      },
      profile: { ...savedProfile, ...inputs },
      referenceDate: getTodayStr(),
    });
  }, [adaptiveEnabled, goalType, draft.calories, lockedMacros, inputs, savedGoals, savedProfile]);

  const selectedActivity = ACTIVITY_OPTIONS.find((a) => a.key === inputs.activityLevel);

  const handleGoalTypeSelect = (nextType) => {
    setGoalType(nextType);
    if (nextType === 'custom') {
      setAdaptiveEnabled(false);
      return;
    }
    const nextEst = estimateGoalPlan({ ...inputs, goalType: nextType });
    if (nextEst.supported && nextEst.suggestedCalories) {
      setDraft((d) => ({
        ...d,
        calories: nextEst.suggestedCalories,
        ...nextEst.macros,
      }));
    }
  };

  const handleInputChange = (field, value) => {
    const nextInputs = { ...inputs, [field]: value };
    setInputs(nextInputs);
    if (goalType !== 'custom') {
      const nextEst = estimateGoalPlan({ ...nextInputs, goalType });
      if (nextEst.supported && nextEst.suggestedCalories) {
        setDraft((d) => ({
          ...d,
          calories: nextEst.suggestedCalories,
          ...nextEst.macros,
        }));
      }
    }
  };

  const handleRecalculateMacros = () => {
    const macros = suggestMacrosForGoal(draft.calories, inputs.weight, goalType);
    setDraft((d) => ({ ...d, ...macros }));
    toast('Updated macro split for your target calories', 'info');
  };

  const canSave = goalType === 'custom'
    ? Number(draft.calories) >= 800 && Number(draft.calories) <= 10000
    : estimate.supported && Number(draft.calories) >= 800;

  const hasChanges =
    Number(draft.calories) !== Number(savedGoals.calories) ||
    Number(draft.protein) !== Number(savedGoals.protein) ||
    Number(draft.carbs) !== Number(savedGoals.carbs) ||
    Number(draft.fat) !== Number(savedGoals.fat) ||
    Number(draft.fiber) !== Number(savedGoals.fiber) ||
    Number(draft.steps) !== Number(savedGoals.steps) ||
    Boolean(draft.includeStepCalories) !== Boolean(savedGoals.includeStepCalories) ||
    Boolean(adaptiveEnabled) !== Boolean(savedGoals.adaptiveEnabled) ||
    JSON.stringify(lockedMacros) !== JSON.stringify(savedGoals.lockedMacros || {}) ||
    goalType !== (savedGoals.goalType || 'maintenance');

  const toggleMacroLock = (key) => {
    setLockedMacros((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!canSave) return;

    if (goalType !== 'custom' && estimate.supported) {
      saveProfile({
        ...getProfile(),
        age: Number(inputs.age),
        gender: inputs.gender,
        height: Number(inputs.height),
        weight: Number(inputs.weight),
        activityLevel: inputs.activityLevel,
      });
    }

    const prevGoals = getGoals();
    const effectiveAdaptive = goalType === 'custom' ? false : Boolean(adaptiveEnabled);
    const nextGoals = {
      ...prevGoals,
      calories: Math.round(Number(draft.calories)),
      protein: Math.max(0, Math.round(Number(draft.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(draft.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(draft.fat) || 0)),
      fiber: Math.max(0, Math.round(Number(draft.fiber) || 0)),
      steps: Math.max(500, Math.round(Number(draft.steps) || 8000)),
      includeStepCalories: Boolean(draft.includeStepCalories),
      goalType,
      adaptiveEnabled: effectiveAdaptive,
      lockedMacros,
      estimatedMaintenance: estimate.supported && !estimate.isCustom
        ? (adaptivePreview?.estimatedMaintenance ?? estimate.maintenance)
        : prevGoals.estimatedMaintenance ?? null,
      lastCheckInDate: prevGoals.lastCheckInDate || null,
    };

    saveGoals(nextGoals);
    recordGoalChange({
      source: effectiveAdaptive ? 'adaptive_setup' : 'manual_setup',
      goalType,
      previousCalories: prevGoals.calories,
      calories: nextGoals.calories,
      protein: nextGoals.protein,
      carbs: nextGoals.carbs,
      fat: nextGoals.fat,
      fiber: nextGoals.fiber,
      estimatedMaintenance: nextGoals.estimatedMaintenance,
      effectiveDate: getTodayStr(),
      note: effectiveAdaptive
        ? `Adaptive ${goalType.replace('_', ' ')} target saved.`
        : `Manual ${goalType.replace('_', ' ')} target saved.`,
    });
    toast(`Daily goal saved (${nextGoals.calories.toLocaleString()} kcal/day)`, 'success');
    onSaved?.(nextGoals);
  };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Step 1: Choose Goal Mode */}
      <div>
        <div className="form-label" style={{ marginBottom: 8 }}>1. Choose your goal</div>
        <div className="grid-2" style={{ gap: 8 }}>
          {GOAL_TYPES.map((g) => {
            const active = goalType === g.key;
            return (
              <button
                type="button"
                key={g.key}
                onClick={() => handleGoalTypeSelect(g.key)}
                aria-pressed={active}
                style={{
                  textAlign: 'left',
                  padding: '11px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: active ? 'var(--accent-green-dim)' : 'var(--bg-surface-soft)',
                  border: `1px solid ${active ? 'var(--accent-green)' : 'var(--glass-border)'}`,
                  transition: 'border-color var(--transition), background var(--transition)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: active ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                  {g.label}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{g.shortDesc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Minimum Inputs for Maintenance Estimate (skipped for Custom) */}
      {goalType !== 'custom' && (
        <div style={{ padding: 14, background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calculator size={15} color="var(--accent-saffron)" aria-hidden="true" />
              2. Adult Maintenance Inputs
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
              onClick={() => handleGoalTypeSelect('custom')}
            >
              Skip estimate · Enter manually
            </button>
          </div>

          <div className="grid-2" style={{ gap: 10 }}>
            <div className="form-group">
              <label htmlFor="gw-age" className="form-label">Age (18–85)</label>
              <input
                id="gw-age"
                type="number"
                min="1"
                max="120"
                className="form-input"
                value={inputs.age}
                onChange={(e) => handleInputChange('age', e.target.value)}
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Resting burn shifts gradually with age.</span>
            </div>

            <div className="form-group">
              <label htmlFor="gw-sex" className="form-label">Sex (for equation)</label>
              <select
                id="gw-sex"
                className="form-select"
                value={inputs.gender}
                onChange={(e) => handleInputChange('gender', e.target.value)}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Required by Mifflin-St Jeor equation.</span>
            </div>

            <div className="form-group">
              <label htmlFor="gw-height" className="form-label">Height (cm)</label>
              <input
                id="gw-height"
                type="number"
                min="50"
                max="260"
                className="form-input"
                value={inputs.height}
                onChange={(e) => handleInputChange('height', e.target.value)}
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Estimates overall body frame size.</span>
            </div>

            <div className="form-group">
              <label htmlFor="gw-weight" className="form-label">Weight (kg)</label>
              <input
                id="gw-weight"
                type="number"
                step="0.1"
                min="20"
                max="350"
                className="form-input"
                value={inputs.weight}
                onChange={(e) => handleInputChange('weight', e.target.value)}
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Body mass drives daily energy burn.</span>
            </div>
          </div>

          <div className="form-group" style={{ marginTop: 10 }}>
            <label htmlFor="gw-activity" className="form-label">Typical weekly activity</label>
            <select
              id="gw-activity"
              className="form-select"
              value={inputs.activityLevel}
              onChange={(e) => handleInputChange('activityLevel', e.target.value)}
            >
              {ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({opt.multiplier}×) — {opt.example}
                </option>
              ))}
            </select>
            {selectedActivity && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {selectedActivity.example} Already includes your normal walks/workouts—do not add them twice.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Validation Error for Unsupported Adult Inputs */}
      {goalType !== 'custom' && !estimate.supported && (
        <div
          role="alert"
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(248, 113, 113, 0.12)',
            border: '1px solid rgba(248, 113, 113, 0.35)',
            color: 'var(--accent-red)',
            fontSize: 13,
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            <strong>Automatic target unavailable:</strong> {estimate.reason}
          </div>
        </div>
      )}

      {/* Side-by-Side Maintenance vs Suggested Daily Target */}
      {goalType !== 'custom' && estimate.supported && (
        <div style={{ padding: 14, background: 'var(--bg-surface-soft)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: 8 }}>
            {estimate.formulaLabel}
          </div>
          <div className="grid-2" style={{ gap: 10 }}>
            <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>Estimated Maintenance</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                {estimate.maintenance.toLocaleString()} kcal
              </div>
            </div>
            <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1.5px solid var(--accent-green)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>Suggested Daily Target</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent-green)', marginTop: 2 }}>
                {estimate.suggestedCalories.toLocaleString()} kcal
              </div>
            </div>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 10, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
            <Info size={14} color="var(--accent-green)" style={{ flexShrink: 0, marginTop: 3 }} aria-hidden="true" />
            <span>{estimate.adjustmentLine}</span>
          </div>
        </div>
      )}

      {/* Step 3: Edit Target & Macros Before Saving */}
      {(goalType === 'custom' || estimate.supported) && (
        <div style={{ padding: 14, background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Target size={15} color="var(--accent-green)" aria-hidden="true" />
              {goalType === 'custom' ? 'Enter Manual Target & Macros' : 'Customize Target & Macros'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
              onClick={handleRecalculateMacros}
            >
              <RefreshCw size={12} aria-hidden="true" /> Auto-fit Macros
            </button>
          </div>

          <div className="grid-3" style={{ gap: 10 }}>
            {[
              { key: 'calories', label: 'Daily Calories', unit: 'kcal', min: 800, max: 10000 },
              { key: 'protein', label: 'Protein', unit: 'g', min: 0, max: 500 },
              { key: 'carbs', label: 'Carbs', unit: 'g', min: 0, max: 1000 },
              { key: 'fat', label: 'Fat', unit: 'g', min: 0, max: 500 },
              { key: 'fiber', label: 'Fiber', unit: 'g', min: 0, max: 100 },
              { key: 'steps', label: 'Daily Steps', unit: 'steps', min: 500, max: 50000 },
            ].map(({ key, label, unit, min, max }) => (
              <div className="form-group" key={key}>
                <label htmlFor={`gw-target-${key}`} className="form-label">{label} ({unit})</label>
                <input
                  id={`gw-target-${key}`}
                  type="number"
                  min={min}
                  max={max}
                  className="form-input"
                  value={draft[key]}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 12, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.includeStepCalories}
              onChange={(e) => setDraft((d) => ({ ...d, includeStepCalories: e.target.checked }))}
              style={{ width: 18, height: 18, marginTop: 1, accentColor: 'var(--accent-green)' }}
            />
            <span>
              Add live phone step calories to daily goal (keep off unless your activity level is Sedentary so steps aren&apos;t counted twice).
            </span>
          </label>

          {/* Manual vs Adaptive Goal Mode */}
          {goalType !== 'custom' && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
              <div className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Activity size={14} color="var(--accent-green)" aria-hidden="true" />
                Target Adaptation Mode
              </div>
              <div className="grid-2" style={{ gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setAdaptiveEnabled(false)}
                  aria-pressed={!adaptiveEnabled}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: !adaptiveEnabled ? 'var(--accent-soft)' : 'var(--bg-800)',
                    border: `1px solid ${!adaptiveEnabled ? 'var(--accent-green)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, color: !adaptiveEnabled ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                    Manual / Fixed
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Target stays fixed until you edit it.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setAdaptiveEnabled(true)}
                  aria-pressed={adaptiveEnabled}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: adaptiveEnabled ? 'var(--accent-soft)' : 'var(--bg-800)',
                    border: `1px solid ${adaptiveEnabled ? 'var(--accent-green)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, color: adaptiveEnabled ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                    Adaptive (Weekly Check-In)
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Suggests &plusmn;150 kcal updates from complete days &amp; smoothed weight trends.
                  </div>
                </button>
              </div>

              {adaptiveEnabled && (
                <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-800)', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <span>Est. Maintenance: <strong>{(adaptivePreview?.estimatedMaintenance ?? estimate.maintenance)?.toLocaleString()} kcal</strong></span>
                    <span>Next Check-In: <strong>{adaptivePreview?.nextCheckInDate || getTodayStr()}</strong></span>
                  </div>
                  <div className="text-xs text-secondary" style={{ marginBottom: 6 }}>
                    Lock any macro to keep it unchanged during adaptive adjustments:
                  </div>
                  <div className="checkin-macro-locks">
                    {['protein', 'carbs', 'fat', 'fiber'].map((k) => {
                      const isLocked = Boolean(lockedMacros[k]);
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`checkin-lock-chip ${isLocked ? 'locked' : ''}`}
                          onClick={() => toggleMacroLock(k)}
                          aria-pressed={isLocked}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 4, textTransform: 'capitalize' }}>
                            {isLocked ? <Lock size={12} /> : <Unlock size={12} />} {k}
                          </span>
                          <strong>{draft[k]}g</strong>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preview Before Saving */}
      {canSave && (
        <div style={{ padding: '10px 12px', background: 'var(--bg-800)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>Preview before saving:</strong>{' '}
          {hasChanges ? (
            <>
              Calories <strong>{savedGoals.calories}</strong> → <strong style={{ color: 'var(--accent-green)' }}>{draft.calories} kcal</strong> ·{' '}
              Protein <strong>{savedGoals.protein}g</strong> → <strong style={{ color: 'var(--accent-green)' }}>{draft.protein}g</strong> ·{' '}
              Carbs <strong>{savedGoals.carbs}g</strong> → <strong style={{ color: 'var(--accent-green)' }}>{draft.carbs}g</strong> ·{' '}
              Fat <strong>{savedGoals.fat}g</strong> → <strong style={{ color: 'var(--accent-green)' }}>{draft.fat}g</strong>. Historical diary entries stay unchanged.
            </>
          ) : (
            <span>No unsaved goal changes yet. Your current saved goal ({savedGoals.calories} kcal/day) remains active.</span>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {showCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Keep Current Goal
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={!canSave}>
          <Check size={16} aria-hidden="true" /> Save & Apply Goal
        </button>
      </div>
    </form>
  );
}
