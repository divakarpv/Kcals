// Circular progress rings for daily calories and macros
export default function CalorieRing({ consumed = 0, goal, onSetGoal }) {
  const hasGoal = typeof goal === 'number' && Number.isFinite(goal) && goal > 0;
  const eaten = Math.max(0, Math.round(consumed || 0));
  const target = hasGoal ? Math.round(goal) : 0;

  const size = 142;
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const rawRatio = hasGoal ? eaten / target : 0;
  const cappedRatio = Math.min(Math.max(rawRatio, 0), 1);
  const offset = circumference - cappedRatio * circumference;
  const pct = hasGoal ? Math.round((eaten / target) * 100) : 0;
  const over = hasGoal && eaten > target;
  const delta = hasGoal ? Math.abs(target - eaten) : 0;

  const ringColor = over ? 'var(--accent-red)' : 'var(--accent-progress, #43A76A)';
  const ariaLabel = hasGoal
    ? over
      ? `Calories: ${eaten} of ${target} kcal eaten, ${delta} kcal over goal`
      : `Calories: ${eaten} of ${target} kcal eaten, ${delta} kcal left`
    : `Calories: ${eaten} kcal eaten, no daily goal set`;

  return (
    <div className="calorie-ring-wrap">
      <div
        className="ring-container"
        style={{ width: size, height: size }}
        role="img"
        aria-label={ariaLabel}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring-svg">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--ring-track, var(--bg-600))"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={hasGoal ? ringColor : 'var(--bg-500)'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.4s ease, stroke 0.25s ease' }}
          />
        </svg>
        <div className="ring-label" style={{ width: size - stroke * 2 - 12 }}>
          {hasGoal ? (
            <>
              <div className={`ring-cal ${over ? 'over' : ''}`}>
                {delta.toLocaleString()}
              </div>
              <div className="ring-unit">
                {over ? 'kcal over' : 'kcal left'}
              </div>
            </>
          ) : (
            <>
              <div className="ring-cal" style={{ fontSize: 21 }}>
                {eaten.toLocaleString()}
              </div>
              <div className="ring-unit">kcal eaten</div>
            </>
          )}
        </div>
      </div>

      <div className="calorie-summary-side">
        {hasGoal ? (
          <>
            <div className={`calorie-left-headline ${over ? 'over' : ''}`}>
              {over ? `${delta.toLocaleString()} kcal over` : `${delta.toLocaleString()} kcal left`}
            </div>
            <div className="ring-under-text">
              <span>
                <strong>{eaten.toLocaleString()} / {target.toLocaleString()}</strong> kcal eaten
              </span>
              {over && <span className="over-goal-pill">Over goal</span>}
            </div>
            <div className="calorie-pct-sub">{pct}% of daily target</div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No daily calorie target set</span>
            {onSetGoal && (
              <button type="button" className="btn btn-primary btn-sm" onClick={onSetGoal}>
                Set my goal
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function MacroRing({ label, consumed = 0, goal, color, unit = 'g' }) {
  const hasGoal = typeof goal === 'number' && Number.isFinite(goal) && goal > 0;
  const val = Math.max(0, Math.round(consumed || 0));
  const target = hasGoal ? Math.round(goal) : 0;

  const size = 48;
  const stroke = 4.8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const cappedRatio = hasGoal ? Math.min(Math.max(val / target, 0), 1) : 0;
  const offset = circumference - cappedRatio * circumference;
  const over = hasGoal && val > target;
  const strokeColor = over ? 'var(--accent-red)' : (color || 'var(--accent-progress, #43A76A)');

  const ariaLabel = hasGoal
    ? `${label}: ${val} of ${target} ${unit}${over ? ', over target' : ''}`
    : `${label}: ${val} ${unit}, no target set`;

  return (
    <div className="macro-ring-card" role="img" aria-label={ariaLabel}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring-svg">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--macro-ring-track, var(--bg-500))"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={hasGoal ? strokeColor : 'var(--macro-ring-track, var(--bg-500))'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.35s ease' }}
          />
        </svg>
        <div className="macro-ring-pct" style={{ color: over ? 'var(--accent-red)' : 'var(--text-primary)' }}>
          {hasGoal ? `${Math.min(999, Math.round((val / target) * 100))}%` : '—'}
        </div>
      </div>

      <div className="macro-ring-info">
        <div className="macro-ring-label">{label}</div>
        <div className="macro-ring-val">
          {hasGoal ? (
            <>
              <strong>{val}</strong>/{target}{unit}
            </>
          ) : (
            <>
              <strong>{val}</strong>{unit} <span style={{ color: 'var(--text-muted)' }}>· unset</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
