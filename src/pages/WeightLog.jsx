import { useState, useEffect } from 'react';
import { Plus, Trash2, TrendingDown, TrendingUp, Minus, Scale } from 'lucide-react';
import { getWeightLog, addWeightEntry, removeWeightEntry, getTodayStr } from '../data/storage';
import { resolveEffectiveTheme } from '../data/theme';
import { useToast } from '../components/Toast';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

export default function WeightLog() {
  const [log, setLog] = useState([]);
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');
  const [dateInput, setDateInput] = useState(getTodayStr);
  const [showForm, setShowForm] = useState(false);
  const [effectiveTheme, setEffectiveTheme] = useState(resolveEffectiveTheme);
  const toast = useToast();

  useEffect(() => {
    const refresh = () => setLog(getWeightLog().sort((a, b) => new Date(b.date) - new Date(a.date)));
    const onTheme = () => setEffectiveTheme(resolveEffectiveTheme());
    refresh();
    window.addEventListener('ck-data-change', refresh);
    window.addEventListener('ck-theme-change', onTheme);
    return () => {
      window.removeEventListener('ck-data-change', refresh);
      window.removeEventListener('ck-theme-change', onTheme);
    };
  }, []);

  const handleAdd = () => {
    const w = parseFloat(weight);
    if (isNaN(w) || w <= 0 || w > 500) { toast('Enter a valid weight', 'error'); return; }
    const updated = addWeightEntry(w, note, dateInput || getTodayStr());
    setLog(updated.sort((a, b) => new Date(b.date) - new Date(a.date)));
    setWeight(''); setNote(''); setDateInput(getTodayStr()); setShowForm(false);
    toast(`Weight logged: ${w} kg ✅`, 'success');
  };

  const handleDelete = (id) => {
    const updated = removeWeightEntry(id);
    setLog(updated.sort((a, b) => new Date(b.date) - new Date(a.date)));
    toast('Entry removed', 'info');
  };

  const isLight = effectiveTheme === 'light';
  const chartEntries = [...log].reverse().slice(-30);
  const accentHex = isLight ? '#237A4D' : '#79D8A0';
  const chartData = {
    labels: chartEntries.map(e => new Date(e.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })),
    datasets: [{
      label: 'Weight (kg)',
      data: chartEntries.map(e => e.weight),
      borderColor: accentHex,
      backgroundColor: isLight ? 'rgba(35, 122, 77, 0.10)' : 'rgba(121, 216, 160, 0.12)',
      pointBackgroundColor: accentHex,
      pointRadius: 5,
      pointHoverRadius: 7,
      fill: true,
      tension: 0.4,
    }]
  };

  const chartOptions = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: {
      backgroundColor: isLight ? '#FFFFFF' : '#1D2922',
      borderColor: isLight ? '#DCE5DD' : '#34463A',
      borderWidth: 1,
      titleColor: isLight ? '#203028' : '#EDF4EF',
      bodyColor: isLight ? '#53645B' : '#ADBCB2',
      callbacks: { label: ctx => `${ctx.raw} kg` }
    }},
    scales: {
      x: { grid: { display: false }, ticks: { color: isLight ? '#62736A' : '#ADBCB2', maxTicksLimit: 10 } },
      y: {
        grid: { color: isLight ? '#DCE5DD' : '#34463A' },
        ticks: { color: isLight ? '#62736A' : '#ADBCB2', callback: v => `${v}kg` },
        suggestedMin: chartEntries.length ? Math.min(...chartEntries.map(e => e.weight)) - 2 : 50,
        suggestedMax: chartEntries.length ? Math.max(...chartEntries.map(e => e.weight)) + 2 : 100,
      },
    },
  };

  // Stats
  const sortedAsc = [...log].reverse();
  const latest = sortedAsc[sortedAsc.length - 1];
  const first = sortedAsc[0];
  const totalChange = latest && first ? (latest.weight - first.weight).toFixed(1) : null;
  const lastChange = sortedAsc.length >= 2
    ? (sortedAsc[sortedAsc.length - 1].weight - sortedAsc[sortedAsc.length - 2].weight).toFixed(1)
    : null;

  return (
    <div className="page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Weight Log</h1>
          <p className="page-subtitle">Track your weight journey over time</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowForm(s => !s)}>
          <Plus size={16} /> Log Weight
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="card ck-step-enter" style={{ marginBottom: 20, background: 'var(--bg-700)' }}>
          <div className="card-title" style={{ marginBottom: 16 }}>Log Weight</div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div className="form-group" style={{ flex: 1, minWidth: 130 }}>
              <label htmlFor="wl-weight-input" className="form-label">Weight (kg)</label>
              <input
                id="wl-weight-input"
                className="form-input"
                type="number" step="0.1" placeholder="e.g. 72.5"
                value={weight} onChange={e => setWeight(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
                autoFocus
              />
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: 150 }}>
              <label htmlFor="wl-date-input" className="form-label">Date</label>
              <input
                id="wl-date-input"
                className="form-input"
                type="date"
                max={getTodayStr()}
                value={dateInput}
                onChange={e => setDateInput(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ flex: 2, minWidth: 180 }}>
              <label htmlFor="wl-note-input" className="form-label">Note (optional)</label>
              <input
                id="wl-note-input"
                className="form-input"
                placeholder="e.g. Morning fasted"
                value={note} onChange={e => setNote(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginTop: 4 }}>
              <button className="btn btn-kerala" onClick={handleAdd}><Plus size={16} /> Save</button>
              <button className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      {log.length > 0 && (
        <div className="grid-4" style={{ marginBottom: 20 }}>
          <div className="summary-pill">
            <div className="summary-pill-val" style={{ color: 'var(--accent-kerala)' }}>{latest?.weight}</div>
            <div className="summary-pill-label">Current (kg)</div>
          </div>
          <div className="summary-pill">
            <div className="summary-pill-val">{first?.weight}</div>
            <div className="summary-pill-label">Starting (kg)</div>
          </div>
          <div className="summary-pill">
            <div className="summary-pill-val" style={{ color: totalChange > 0 ? 'var(--accent-red)' : 'var(--accent-kerala)' }}>
              {totalChange > 0 ? '+' : ''}{totalChange}
            </div>
            <div className="summary-pill-label">Total Change</div>
          </div>
          <div className="summary-pill">
            <div className="summary-pill-val" style={{ color: lastChange > 0 ? 'var(--accent-red)' : 'var(--accent-kerala)' }}>
              {lastChange !== null ? (lastChange > 0 ? '+' : '') + lastChange : '-'}
            </div>
            <div className="summary-pill-label">Last Change</div>
          </div>
        </div>
      )}

      {/* Chart */}
      {chartEntries.length >= 2 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <span className="card-title">Weight Trend</span>
            {totalChange !== null && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: totalChange > 0 ? 'var(--accent-red)' : 'var(--accent-kerala)' }}>
                {totalChange > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                {Math.abs(totalChange)} kg {totalChange > 0 ? 'gained' : 'lost'}
              </div>
            )}
          </div>
          <div className="chart-container">
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>
      )}

      {/* Log entries */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Weight History</span>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{log.length} entries</span>
        </div>
        {log.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Scale size={48} style={{ opacity: 0.3 }} /></div>
            <div className="empty-title">No weight logged yet</div>
            <div className="empty-sub">Log your first weight to start tracking</div>
            <button className="btn btn-kerala btn-sm" style={{ marginTop: 12 }} onClick={() => setShowForm(true)}>
              <Plus size={14} /> Log Now
            </button>
          </div>
        ) : (
          <div className="weight-entries">
            {log.map((entry, i) => {
              const prevEntry = log[i + 1];
              const delta = prevEntry ? (entry.weight - prevEntry.weight).toFixed(1) : null;
              return (
                <div className="weight-entry" key={entry.id}>
                  <div>
                    <div className="weight-val">{entry.weight}</div>
                    <div className="weight-unit">kg</div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="weight-date">
                      {new Date(entry.date + 'T00:00:00').toLocaleDateString('en-IN', {
                        weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
                      })}
                    </div>
                    {entry.note && <div className="weight-note">{entry.note}</div>}
                  </div>
                  {delta !== null && (
                    <div className={delta > 0 ? 'weight-delta-up' : 'weight-delta-down'}>
                      {delta > 0 ? <TrendingUp size={14} /> : delta < 0 ? <TrendingDown size={14} /> : <Minus size={14} />}
                      {delta > 0 ? '+' : ''}{delta} kg
                    </div>
                  )}
                  <button
                    type="button"
                    className="meal-item-delete"
                    aria-label={`Remove weight entry ${entry.weight} kg on ${entry.date}`}
                    onClick={() => handleDelete(entry.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
