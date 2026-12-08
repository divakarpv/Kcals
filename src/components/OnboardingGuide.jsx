import { useState } from 'react';
import { X, ArrowRight, ArrowLeft, Target, Plus, Flame, Dumbbell, Scale } from 'lucide-react';

const CARDS = [
  {
    icon: Flame,
    badge: '1 of 3 · Energy Balance',
    title: 'Calories & Maintenance',
    points: [
      'Calories simply measure the energy in food and drinks.',
      'Maintenance calories are roughly what keeps your body weight stable over time.',
      'Fat loss generally comes from eating consistently below maintenance over weeks—no extreme crash diets needed.',
    ],
  },
  {
    icon: Dumbbell,
    badge: '2 of 3 · Building Muscle',
    title: 'Muscle Takes Training, Protein & Recovery',
    points: [
      'Weights or bodyweight resistance training gives your muscles the signal to grow.',
      'Getting enough daily protein plus quality sleep and recovery repairs and builds muscle tissue.',
      'Eating in a small calorie surplus above maintenance can help support steady muscle gain.',
    ],
  },
  {
    icon: Scale,
    badge: '3 of 3 · Macros & Weight Trends',
    title: 'What Macros & Daily Weight Mean',
    points: [
      'Protein supports muscle & fullness · Carbs fuel workouts & daily energy · Fat supports hormones · Fiber keeps digestion & satiety steady.',
      'Daily scale weight fluctuates from water, salt, carbs, and meal timing—watching the trend over several weeks is much more useful.',
    ],
  },
];

export default function OnboardingGuide({ open, onSkip, onSetGoal, onStartLogging }) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const current = CARDS[step];
  const Icon = current.icon;
  const isLast = step === CARDS.length - 1;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={onSkip}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        {/* Header with step indicator + Skip */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <span className="badge badge-kerala">{current.badge}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
              onClick={onSkip}
            >
              Skip
            </button>
            <button
              type="button"
              className="btn-icon"
              style={{ minWidth: 36, minHeight: 36 }}
              onClick={onSkip}
              aria-label="Close beginner guide"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Card Content */}
        <div style={{ padding: '16px', background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: 'var(--radius-sm)', background: 'var(--accent-green-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={20} color="var(--accent-green)" aria-hidden="true" />
            </div>
            <h2 id="onboarding-title" style={{ fontFamily: 'Outfit, sans-serif', fontSize: 19, fontWeight: 700, color: 'var(--text-primary)' }}>
              {current.title}
            </h2>
          </div>

          <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {current.points.map((pt, idx) => (
              <li key={idx} style={{ fontSize: 14, color: 'var(--text-secondary)', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--accent-green)', fontWeight: 800, lineHeight: 1.35 }} aria-hidden="true">•</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress dots */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 16 }} aria-hidden="true">
          {CARDS.map((_, idx) => (
            <div
              key={idx}
              style={{
                width: idx === step ? 22 : 8,
                height: 8,
                borderRadius: 999,
                background: idx === step ? 'var(--accent-green)' : 'var(--bg-500)',
                transition: 'width 0.2s ease',
              }}
            />
          ))}
        </div>

        {/* Navigation / Final CTAs */}
        {!isLast ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={15} aria-hidden="true" /> Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((s) => Math.min(CARDS.length - 1, s + 1))}
            >
              Next <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, minWidth: 140 }}
                onClick={onSetGoal}
              >
                <Target size={16} aria-hidden="true" /> Set my goal
              </button>
              <button
                type="button"
                className="btn btn-saffron"
                style={{ flex: 1, minWidth: 140 }}
                onClick={onStartLogging}
              >
                <Plus size={16} aria-hidden="true" /> Start logging
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={14} aria-hidden="true" /> Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
