const MACROS = [
  { key: 'protein', label: 'Protein', color: 'var(--protein-ring, #0ea5e9)', unit: 'g' },
  { key: 'carbs', label: 'Carbs', color: 'var(--accent-saffron)', unit: 'g' },
  { key: 'fat', label: 'Fat', color: '#ec4899', unit: 'g' },
  { key: 'fiber', label: 'Fiber', color: 'var(--accent-green)', unit: 'g' },
];

export default function MacroBars({ consumed, goals }) {
  return (
    <div className="macro-bars">
      {MACROS.map(({ key, label, color, unit }) => {
        const val = Math.round(consumed[key] || 0);
        const goal = goals[key] || 1;
        const pct = Math.min((val / goal) * 100, 100);
        return (
          <div className="macro-bar-row" key={key}>
            <div className="macro-bar-top">
              <span className="macro-bar-label">{label}</span>
              <span className="macro-bar-val">{val} / {goal}{unit}</span>
            </div>
            <div className="macro-bar-track">
              <div
                className="macro-bar-fill"
                style={{ width: `${pct}%`, background: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
