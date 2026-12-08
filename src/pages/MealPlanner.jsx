import { useState, useEffect, Fragment } from 'react';
import { ChevronLeft, ChevronRight, Plus, X, Search } from 'lucide-react';
import { getMealPlan, setMealPlanItem, removeMealPlanItem, getMacroBase, toLocalDateStr } from '../data/storage';
import { searchIndianFoods } from '../data/indianFoods';
import { useToast } from '../components/Toast';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snacks'];
const MEAL_ICONS = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snacks: '🍌' };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getWeekStart(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const diff = (day === 0 ? -6 : 1 - day);
  const mon = new Date(now);
  mon.setDate(now.getDate() + diff + offset * 7);
  mon.setHours(0, 0, 0, 0);
  return mon;
}

function getWeekDates(weekStart) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
}

function weekKey(weekStart) { return toLocalDateStr(weekStart); }
function dayKey(date) { return toLocalDateStr(date); }

export default function MealPlanner() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [plan, setPlan] = useState({});
  const [modal, setModal] = useState(null); // { dayKey, mealType }
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const toast = useToast();

  const weekStart = getWeekStart(weekOffset);
  const weekDates = getWeekDates(weekStart);
  const wKey = weekKey(weekStart);
  const today = dayKey(new Date());

  useEffect(() => { setPlan(getMealPlan()); }, []);

  useEffect(() => {
    if (searchQ.trim().length >= 2) {
      setSearchResults(searchIndianFoods(searchQ).slice(0, 8));
    } else {
      setSearchResults([]);
    }
  }, [searchQ]);

  const addItem = (food) => {
    const servingCal = Math.round((food.calories || 0) * ((food.servingSize || 100) / getMacroBase(food)));
    const item = { id: Date.now(), name: food.name, calories: servingCal, servingSize: food.servingSize };
    const updated = setMealPlanItem(wKey, modal.dayKey, modal.mealType, item);
    setPlan({ ...updated });
    setSearchQ('');
    toast(`${food.name} added to plan ✅`, 'success');
  };

  const removeItem = (dKey, mealType, itemId) => {
    const updated = removeMealPlanItem(wKey, dKey, mealType, itemId);
    setPlan({ ...updated });
  };

  const addCustomItem = () => {
    if (!searchQ.trim()) return;
    const item = { id: Date.now(), name: searchQ, calories: 0, servingSize: 100 };
    const updated = setMealPlanItem(wKey, modal.dayKey, modal.mealType, item);
    setPlan({ ...updated });
    setSearchQ('');
    toast(`${searchQ} added to plan ✅`, 'success');
  };

  const getDayTotal = (dKey) => {
    const dayData = plan[wKey]?.[dKey] || {};
    return Object.values(dayData).flat().reduce((s, item) => s + (item.calories || 0), 0);
  };

  return (
    <div className="page" style={{ maxWidth: '100%' }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Meal Planner</h1>
          <p className="page-subtitle">Plan your weekly meals in advance</p>
        </div>
        <div className="date-nav">
          <button type="button" className="date-nav-btn" aria-label="Previous week" onClick={() => setWeekOffset(w => w - 1)}><ChevronLeft size={16} /></button>
          <span className="date-display" style={{ minWidth: 160, textAlign: 'center' }}>
            {weekDates[0].toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} –{' '}
            {weekDates[6].toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
          <button type="button" className="date-nav-btn" aria-label="Next week" onClick={() => setWeekOffset(w => w + 1)}><ChevronRight size={16} /></button>
        </div>
      </div>

      {/* Planner Grid */}
      <div style={{ overflowX: 'auto', marginBottom: 20 }}>
        <div className="meal-planner-grid" style={{ minWidth: 700 }}>
          {/* Header row */}
          <div className="planner-header">Meal</div>
          {weekDates.map((date, i) => (
            <div key={i} className="planner-day-header">
              <div className="planner-day-name">{DAYS[i]}</div>
              <div className={`planner-day-num ${dayKey(date) === today ? 'today' : ''}`}>
                {date.getDate()}
              </div>
              {getDayTotal(dayKey(date)) > 0 && (
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{getDayTotal(dayKey(date))} kcal</div>
              )}
            </div>
          ))}

          {/* Meal rows */}
          {MEAL_TYPES.map(mealType => (
            <Fragment key={mealType}>
              <div className="planner-meal-label">
                <span style={{ marginRight: 4 }}>{MEAL_ICONS[mealType]}</span>
                {mealType.charAt(0).toUpperCase() + mealType.slice(1)}
              </div>
              {weekDates.map((date, i) => {
                const dKey = dayKey(date);
                const items = plan[wKey]?.[dKey]?.[mealType] || [];
                return (
                  <div key={`${mealType}-${i}`} className="planner-cell">
                    {items.map(item => (
                      <div key={item.id} className="planner-item" title={item.name}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.name}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${item.name}`}
                            style={{ marginLeft: 2, color: 'var(--accent-red)', fontSize: 10, lineHeight: 1 }}
                            onClick={() => removeItem(dKey, mealType, item.id)}
                          >
                            <X size={10} />
                          </button>
                        </div>
                        {item.calories > 0 && (
                          <div style={{ fontSize: 10, color: 'var(--accent-saffron)', marginTop: 2 }}>{item.calories} kcal</div>
                        )}
                      </div>
                    ))}
                    <button
                      className="planner-add-btn"
                      onClick={() => { setModal({ dayKey: dKey, mealType }); setSearchQ(''); setSearchResults([]); }}
                    >
                      <Plus size={10} /> Add
                    </button>
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      {/* Quick Stats Card */}
      <div className="card">
        <div className="card-title" style={{ marginBottom: 16 }}>Weekly Overview</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 8 }}>
          {weekDates.map((date, i) => {
            const dKey = dayKey(date);
            const total = getDayTotal(dKey);
            const isToday = dKey === today;
            return (
              <div key={i} style={{
                textAlign: 'center', padding: '12px 4px',
                background: isToday ? 'var(--accent-green-dim)' : 'var(--bg-surface-soft)',
                borderRadius: 'var(--radius-md)',
                border: isToday ? '1.5px solid var(--accent-green)' : '1px solid var(--border-subtle)'
              }}>
                <div style={{ fontSize: 11, color: isToday ? 'var(--accent-green)' : 'var(--text-muted)', fontWeight: 700 }}>{DAYS[i]}</div>
                <div style={{ fontSize: 18, fontWeight: 800, margin: '4px 0', color: total > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                  {total > 0 ? total : '–'}
                </div>
                {total > 0 && <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>kcal</div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Food Modal */}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">
              {MEAL_ICONS[modal.mealType]} Add to {modal.mealType.charAt(0).toUpperCase() + modal.mealType.slice(1)}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
              {new Date(modal.dayKey + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>

            <div className="search-bar" style={{ marginBottom: 12 }}>
              <Search size={16} color="var(--text-muted)" />
              <input
                placeholder="Search Indian foods or type custom name..."
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                autoFocus
              />
            </div>

            {searchResults.length > 0 && (
              <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                {searchResults.map(food => (
                  <button
                    key={food.id}
                    onClick={() => addItem(food)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '10px 14px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)',
                      border: '1px solid transparent', transition: 'all 0.2s', textAlign: 'left',
                      cursor: 'pointer',
                    }}
                    className="food-result-item"
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>{food.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{food.region} · {food.servingSize}g</div>
                    </div>
                    <div style={{ color: 'var(--accent-saffron)', fontWeight: 700 }}>
                      {Math.round((food.calories || 0) * ((food.servingSize || 100) / getMacroBase(food)))} kcal
                    </div>
                  </button>
                ))}
              </div>
            )}

            {searchQ && searchResults.length === 0 && (
              <div style={{ marginBottom: 12 }}>
                <button className="btn btn-secondary" style={{ width: '100%' }} onClick={addCustomItem}>
                  <Plus size={14} /> Add "{searchQ}" as custom item
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
