import { useMemo, useState } from 'react';
import { Activity, Check, ChevronDown, ChevronUp, Info, Lock, RefreshCw, Unlock, X } from 'lucide-react';
import { ADAPTIVE_METHOD_DOC, evaluateAdaptiveGoal } from '../data/adaptiveEstimator';
import {
  getCompleteDaysMap,
  getFoodLog,
  getGoals,
  getProfile,
  getTodayStr,
  getWeightLog,
  recordGoalChange,
  saveGoals,
} from '../data/storage';
import { useToast } from './Toast';

const GOAL_LABELS = {
  fat_loss: 'Fat Loss',
  muscle_gain: 'Muscle Gain',
  maintenance: 'Maintenance',
  custom: 'Custom',
};

export default function WeeklyCheckInModal({ onClose, onGoalsUpdated }) {
  const toast = useToast();
  const [goals, setGoals] = useState(() => getGoals());
  const [showMethod, setShowMethod] = useState(false);

  const today = getTodayStr();
  const alreadyAcceptedToday = (goals.acceptedCheckInDates || []).includes(today);

  const evalResult = useMemo(() => {
    return evaluateAdaptiveGoal({
      foodLog: getFoodLog(),
      completeDaysMap: getCompleteDaysMap(),
      weightLog: getWeightLog(),
      currentGoals: goals,
      profile: getProfile(),
      referenceDate: today,
    });
  }, [goals, today]);

  const toggleMacroLock = (macroKey) => {
    const nextLocked = {
      ...(goals.lockedMacros || {}),
      [macroKey]: !goals.lockedMacros?.[macroKey],
    };
    const updated = { ...goals, lockedMacros: nextLocked };
    saveGoals(updated);
    setGoals(updated);
  };

  const handleAcceptNewTarget = () => {
    if (alreadyAcceptedToday || evalResult.status !== 'ready_adjust' || !evalResult.proposedMacros) {
      return;
    }
    const prevCalories = goals.calories;
    const acceptedDates = Array.from(new Set([...(goals.acceptedCheckInDates || []), today]));
    const updated = {
      ...goals,
      calories: evalResult.proposedCalories,
      protein: evalResult.proposedMacros.protein,
      carbs: evalResult.proposedMacros.carbs,
      fat: evalResult.proposedMacros.fat,
      fiber: evalResult.proposedMacros.fiber,
      estimatedMaintenance: evalResult.estimatedMaintenance,
      lastCheckInDate: today,
      acceptedCheckInDates: acceptedDates,
    };

    saveGoals(updated);
    recordGoalChange({
      source: 'adaptive_checkin',
      goalType: updated.goalType,
      previousCalories: prevCalories,
      calories: updated.calories,
      protein: updated.protein,
      carbs: updated.carbs,
      fat: updated.fat,
      fiber: updated.fiber,
      estimatedMaintenance: updated.estimatedMaintenance,
      effectiveDate: today,
      note: evalResult.reason,
    });
    setGoals(updated);
    toast(`Adaptive target updated to ${updated.calories.toLocaleString()} kcal/day`, 'success');
    onGoalsUpdated?.(updated);
    onClose?.();
  };

  const handleHoldConfirm = () => {
    if (alreadyAcceptedToday) {
      onClose?.();
      return;
    }
    const acceptedDates = Array.from(new Set([...(goals.acceptedCheckInDates || []), today]));
    const updated = {
      ...goals,
      estimatedMaintenance: evalResult.estimatedMaintenance ?? goals.estimatedMaintenance,
      lastCheckInDate: today,
      acceptedCheckInDates: acceptedDates,
    };
    saveGoals(updated);
    recordGoalChange({
      source: 'adaptive_hold',
      goalType: updated.goalType,
      previousCalories: goals.calories,
      calories: goals.calories,
      protein: goals.protein,
      carbs: goals.carbs,
      fat: goals.fat,
      fiber: goals.fiber,
      estimatedMaintenance: updated.estimatedMaintenance,
      effectiveDate: today,
      note: 'Check-in confirmed: kept current calorie target.',
    });
    toast('Weekly check-in recorded; target unchanged', 'success');
    onGoalsUpdated?.(updated);
    onClose?.();
  };

  const locked = goals.lockedMacros || {};
  const isReadyAdjust = evalResult.status === 'ready_adjust' && !alreadyAcceptedToday;
  const diffLabel = evalResult.diffCalories > 0
    ? `+${evalResult.diffCalories}`
    : `${evalResult.diffCalories}`;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="weekly-checkin-title" onClick={onClose}>
      <div className="modal ck-step-enter" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 id="weekly-checkin-title" className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
              <Activity size={18} style={{ color: 'var(--accent)' }} />
              Weekly Adaptive Check-In
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Goal mode: {GOAL_LABELS[goals.goalType] || 'Maintenance'} · Next check-in: {evalResult.nextCheckInDate}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close weekly check-in" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="checkin-metrics-grid">
          <div className="checkin-stat-box">
            <div className="checkin-stat-label">Current Target</div>
            <div className="checkin-stat-val">{evalResult.currentTarget.toLocaleString()} kcal</div>
          </div>
          <div className="checkin-stat-box">
            <div className="checkin-stat-label">Est. Maintenance</div>
            <div className="checkin-stat-val" style={{ color: 'var(--accent)' }}>
              {evalResult.estimatedMaintenance != null ? `${evalResult.estimatedMaintenance.toLocaleString()} kcal` : 'Not ready'}
            </div>
          </div>
          <div className="checkin-stat-box">
            <div className="checkin-stat-label">Complete Days (14d)</div>
            <div className="checkin-stat-val">
              {evalResult.completeDaysCount} {evalResult.avgIntake ? `(${evalResult.avgIntake.toLocaleString()} avg)` : ''}
            </div>
          </div>
          <div className="checkin-stat-box">
            <div className="checkin-stat-label">Smoothed Weight Trend</div>
            <div className="checkin-stat-val">
              {evalResult.weightTrendKgPerWeek !== null && evalResult.weightTrendKgPerWeek !== undefined
                ? `${evalResult.weightTrendKgPerWeek > 0 ? '+' : ''}${evalResult.weightTrendKgPerWeek} kg/wk`
                : 'Need weigh-ins'}
            </div>
            {evalResult.trendStartKg != null && evalResult.trendEndKg != null && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {evalResult.trendStartKg} &rarr; {evalResult.trendEndKg} kg (EWMA)
              </div>
            )}
          </div>
        </div>

        <div className="checkin-feedback-banner" data-status={evalResult.status}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
            {alreadyAcceptedToday
              ? 'Weekly check-in already completed today.'
              : evalResult.status === 'ready_adjust'
                ? 'Adjustment Ready for Review'
                : evalResult.status === 'hold_steady'
                  ? 'Target Looks On Track'
                  : evalResult.status === 'cooldown'
                    ? 'Between Weekly Check-Ins'
                    : 'Holding Target Steady'}
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{evalResult.reason}</p>
          {!alreadyAcceptedToday && evalResult.nextActionSentence && (
            <p style={{ fontSize: 12, marginTop: 6, color: 'var(--accent)', fontWeight: 600 }}>
              Next: {evalResult.nextActionSentence}
            </p>
          )}
        </div>

        {isReadyAdjust && evalResult.proposedMacros && (
          <div className="checkin-proposal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Proposed Daily Target</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
                  <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {evalResult.proposedCalories.toLocaleString()} kcal
                  </span>
                  <span className={`badge ${evalResult.diffCalories > 0 ? 'badge-green' : 'badge-amber'}`}>
                    {diffLabel} kcal/day
                  </span>
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Clamped to &plusmn;{ADAPTIVE_METHOD_DOC.maxWeeklyStepKcal} kcal max step
              </div>
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 12, marginBottom: 6 }}>
              Proposed Macros (lock any macro to keep your current target unchanged):
            </div>
            <div className="checkin-macro-locks">
              {[
                { key: 'protein', label: 'Protein', val: evalResult.proposedMacros.protein },
                { key: 'carbs', label: 'Carbs', val: evalResult.proposedMacros.carbs },
                { key: 'fat', label: 'Fat', val: evalResult.proposedMacros.fat },
                { key: 'fiber', label: 'Fiber', val: evalResult.proposedMacros.fiber },
              ].map((m) => {
                const isLocked = Boolean(locked[m.key]);
                return (
                  <button
                    key={m.key}
                    type="button"
                    className={`checkin-lock-chip ${isLocked ? 'locked' : ''}`}
                    onClick={() => toggleMacroLock(m.key)}
                    aria-pressed={isLocked}
                    title={isLocked ? `${m.label} locked to current target` : `Lock ${m.label} target`}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                      {m.label}
                    </span>
                    <strong>{m.val}g</strong>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', justifyContent: 'space-between' }}
            onClick={() => setShowMethod((v) => !v)}
            aria-expanded={showMethod}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Info size={14} /> How Adaptive Maintenance Works
            </span>
            {showMethod ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showMethod && (
            <div className="checkin-method-doc">
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                {ADAPTIVE_METHOD_DOC.method}
              </div>
              <ul className="checkin-doc-list">
                {ADAPTIVE_METHOD_DOC.assumptions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                Coverage rules: &ge;{ADAPTIVE_METHOD_DOC.minCompleteDays} complete days in {ADAPTIVE_METHOD_DOC.windowDays}d,
                &ge;{ADAPTIVE_METHOD_DOC.minRecentCompleteDays} complete days in last 7d,
                &ge;{ADAPTIVE_METHOD_DOC.minWeighIns} weigh-ins over {ADAPTIVE_METHOD_DOC.minWeightSpanDays}+ days (max {ADAPTIVE_METHOD_DOC.maxWeightStaleDays}d stale).
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 18 }}>
          {isReadyAdjust ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Keep current target ({evalResult.currentTarget.toLocaleString()} kcal)
              </button>
              <button type="button" className="btn btn-primary" onClick={handleAcceptNewTarget}>
                <Check size={16} /> Accept new target ({evalResult.proposedCalories.toLocaleString()} kcal)
              </button>
            </>
          ) : evalResult.status === 'hold_steady' && !alreadyAcceptedToday ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={handleHoldConfirm}>
                <RefreshCw size={15} /> Confirm Check-In (Keep {evalResult.currentTarget.toLocaleString()} kcal)
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Keep current target
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
