import { useState, useMemo } from 'react';
import {
  Sparkles, Send, ShieldCheck, RefreshCw, AlertCircle, Plus,
  Trash2, Calendar, CheckCircle, Eye, EyeOff, Utensils, KeyRound, Settings2
} from 'lucide-react';
import { indianFoodsDB } from '../data/indianFoods';
import { askFitnessAssistant } from '../data/api';
import { classifyAssistantIntent } from '../data/aiProvidersCatalog';
import { checkAssistantSafety } from '../data/assistantSafety';
import { validateProposedPlan, VALID_MEAL_TYPES } from '../data/mealPlanValidation';
import { useAuth } from '../data/auth';
import { useByokAi } from '../data/byokAi';
import ConnectAiPanel from '../components/ConnectAiPanel';
import {
  getGoals, getEntriesForDate, getFoodLog, getEntryDate, sumNutrition,
  getWeightLog, getTodayStr, toLocalDateStr, getScaledNutrition, getMacroBase,
  setMealPlanItem
} from '../data/storage';
import { useToast } from '../components/Toast';

const STARTERS = [
  {
    label: 'Plan my meals',
    prompt: 'Plan my meals for today using Kerala foods that fit my remaining calories and protein goal.',
  },
  {
    label: 'Help me hit my protein goal',
    prompt: 'Help me hit my daily protein goal using practical Kerala and Indian options.',
  },
  {
    label: 'Explain my weekly trend',
    prompt: 'Explain my weekly calorie and weight trend honestly based on my logged data.',
  },
];

function getMondayKey(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toLocalDateStr(d);
}

function buildScopedContext(intent = 'general') {
  const today = getTodayStr();
  const goals = getGoals();
  const todayEntries = getEntriesForDate(today);
  const todayTotals = sumNutrition(todayEntries);

  const hasCalGoal = Number(goals.calories) > 0;
  const eaten = Math.round(todayTotals.calories);

  const base = {
    goals: {
      calories: goals.calories,
      protein: goals.protein,
      carbs: goals.carbs,
      fat: goals.fat,
      fiber: goals.fiber,
      goalType: goals.goalType || 'maintenance',
    },
    today: {
      loggedItemCount: todayEntries.length,
      eatenCalories: eaten,
      remainingCalories: hasCalGoal ? Math.round(goals.calories - eaten) : null,
      proteinEaten: Math.round(todayTotals.protein),
      proteinRemaining: Number(goals.protein) > 0 ? Math.round(goals.protein - todayTotals.protein) : null,
    },
  };

  // Send only the context needed for the current request intent
  if (intent === 'trend' || intent === 'general') {
    const allLogs = getFoodLog();
    let loggedDays = 0;
    let total7DayCal = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(`${today}T12:00:00`);
      d.setDate(d.getDate() - i);
      const ds = toLocalDateStr(d);
      const dayItems = allLogs.filter((e) => getEntryDate(e) === ds);
      if (dayItems.length > 0) {
        loggedDays += 1;
        total7DayCal += Math.round(sumNutrition(dayItems).calories);
      }
    }

    const weights = [...getWeightLog()].sort((a, b) => new Date(a.date) - new Date(b.date));
    const weightSummary = weights.length >= 2
      ? `${weights.length} entries, latest ${weights[weights.length - 1].weight} kg (${(weights[weights.length - 1].weight - weights[0].weight).toFixed(1)} kg overall change)`
      : weights.length === 1
        ? `1 entry (${weights[0].weight} kg) — need more days for a trend`
        : 'No weight entries logged';

    base.weeklyDiary = loggedDays > 0
      ? `${loggedDays} of last 7 days logged, avg ${Math.round(total7DayCal / loggedDays)} kcal/logged day`
      : 'No food entries logged in the last 7 days';
    base.weightTrend = weightSummary;
  }

  return base;
}

function selectCatalogSubset(dietary = '', cooking = '') {
  const noFish = /no fish|no seafood|veg|egg/i.test(dietary);
  const vegOnly = /^vegetarian$/i.test(dietary.trim());
  const noKitchen = /no kitchen|hostel/i.test(cooking);

  const filtered = indianFoodsDB.filter((f) => {
    const lower = f.name.toLowerCase();
    if (noFish && /(fish|meen|prawn|chemmeen|karimeen|netholi|anchov|konju)/i.test(lower)) return false;
    if (vegOnly && /(chicken|beef|mutton|duck|egg|mutta|fish|meen|prawn)/i.test(lower)) return false;
    if (noKitchen && f.category === 'Thoran' && !['th001', 'th002'].includes(f.id)) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => (b.protein || 0) - (a.protein || 0));
  return sorted.slice(0, 40).map((f) => {
    const scaled = getScaledNutrition(f, f.servingSize || 100);
    return {
      id: f.id,
      name: f.name,
      category: f.category,
      servingSize: f.servingSize || 100,
      unit: f.unit,
      calories: scaled.calories,
      protein: scaled.protein,
      carbs: scaled.carbs,
      fat: scaled.fat,
      fiber: scaled.fiber,
    };
  });
}

function findCatalogFood(item) {
  if (item.foodId) {
    const byId = indianFoodsDB.find((f) => f.id === item.foodId);
    if (byId) return byId;
  }
  const lower = String(item.name || '').toLowerCase();
  return indianFoodsDB.find((f) => f.name.toLowerCase() === lower) || null;
}

export default function Assistant({ onNavigate }) {
  const { token: authToken } = useAuth();
  const {
    connection,
    coachToken,
    isConnected,
    handleSessionError,
  } = useByokAi();

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Connect your own Gemini, OpenAI, Anthropic, or allowlisted OpenAI-compatible key to ask Kerala meal-planning or weekly trend questions. Food logging and manual Meal Planner always stay available without AI.',
    },
  ]);
  const [input, setInput] = useState('');
  const [shareContext, setShareContext] = useState(true);
  const [showDataPreview, setShowDataPreview] = useState(false);
  const [showConnectPanel, setShowConnectPanel] = useState(false);
  const [preferences, setPreferences] = useState({
    dietary: 'None',
    cooking: 'Home kitchen',
    budget: 'Standard',
  });
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null);

  const [draftPlan, setDraftPlan] = useState(null);
  const [plannerDate, setPlannerDate] = useState(getTodayStr);
  const [savedPlanFlag, setSavedPlanFlag] = useState(false);

  const toast = useToast();

  const previewIntent = classifyAssistantIntent(input);
  const previewSummary = useMemo(() => buildScopedContext(previewIntent), [previewIntent, messages.length]);

  const sendPrompt = async (promptText) => {
    const clean = (promptText || input).trim();
    if (!clean || loading) return;

    if (!isConnected || !coachToken) {
      setShowConnectPanel(true);
      setErrorState({
        message: 'Connect your own AI provider API key first, or use Search Food and Meal Planner manually.',
        lastPrompt: clean,
      });
      return;
    }

    const userMsg = { id: `u_${Date.now()}`, role: 'user', text: clean };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setInput('');

    // Shared safety rules apply before calling any external AI provider
    const safety = checkAssistantSafety(clean);
    if (safety.blocked) {
      setErrorState(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `safe_${Date.now()}`,
          role: 'assistant',
          text: safety.reply,
          followUpQuestions: safety.followUpQuestions || [],
        },
      ]);
      return;
    }

    setLoading(true);
    setErrorState(null);

    const intent = classifyAssistantIntent(clean);
    const effectiveContext = shareContext ? buildScopedContext(intent) : null;
    const catalogFoods = intent === 'trend'
      ? []
      : selectCatalogSubset(`${clean} ${preferences.dietary}`, `${clean} ${preferences.cooking}`);

    try {
      const data = await askFitnessAssistant({
        message: clean,
        contextSummary: effectiveContext,
        preferences,
        catalogFoods,
        coachToken,
        authToken,
      });

      const assistantMsg = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Here are my suggestions.',
        followUpQuestions: data.followUpQuestions || [],
        providerNote: `${connection.providerLabel} · ${data.model || connection.model}`,
        planValidationNote: data.planValidationNote || null,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      // Client-side validation guard before showing Meal Planner save controls
      const planCheck = validateProposedPlan(data.proposedPlan);
      if (planCheck.valid) {
        setDraftPlan({
          title: planCheck.plan.title,
          items: planCheck.plan.items.map((it, idx) => ({
            ...it,
            _key: `plan_${Date.now()}_${idx}`,
          })),
        });
        setSavedPlanFlag(false);
      }
    } catch (e) {
      handleSessionError(e);
      setErrorState({
        message: e.message || `${connection.providerLabel || 'AI Coach'} request failed.`,
        lastPrompt: clean,
      });
    } finally {
      setLoading(false);
    }
  };

  const updateDraftItem = (idx, field, value) => {
    setDraftPlan((prev) => {
      if (!prev) return prev;
      const nextItems = prev.items.map((it, i) => {
        if (i !== idx) return it;
        if (field === 'quantity') {
          const nextQty = Math.max(1, Math.min(3000, Math.round(Number(value) || 1)));
          const catalogMatch = findCatalogFood(it);
          if (catalogMatch) {
            const s = getScaledNutrition(catalogMatch, nextQty);
            return {
              ...it,
              quantity: nextQty,
              portionLabel: `${nextQty}g`,
              calories: s.calories,
              protein: s.protein,
              carbs: s.carbs,
              fat: s.fat,
              fiber: s.fiber,
            };
          }
          const oldQty = Math.max(1, Number(it.quantity) || getMacroBase(it));
          const ratio = nextQty / oldQty;
          return {
            ...it,
            quantity: nextQty,
            portionLabel: `${nextQty}g`,
            calories: it.calories != null ? Math.round(it.calories * ratio) : null,
            protein: it.protein != null ? Math.round(it.protein * ratio * 10) / 10 : null,
            carbs: it.carbs != null ? Math.round(it.carbs * ratio * 10) / 10 : null,
            fat: it.fat != null ? Math.round(it.fat * ratio * 10) / 10 : null,
          };
        }
        return { ...it, [field]: value };
      });
      return { ...prev, items: nextItems };
    });
    setSavedPlanFlag(false);
  };

  const removeDraftItem = (idx) => {
    setDraftPlan((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((_, i) => i !== idx);
      return items.length ? { ...prev, items } : null;
    });
    setSavedPlanFlag(false);
  };

  const confirmSaveToPlanner = () => {
    const validated = validateProposedPlan(draftPlan);
    if (!validated.valid) {
      toast(validated.reason || 'Meal plan did not pass validation.', 'error');
      return;
    }
    const wKey = getMondayKey(plannerDate);
    validated.plan.items.forEach((it, idx) => {
      setMealPlanItem(wKey, plannerDate, it.mealType, {
        id: Date.now() + idx,
        name: it.name,
        calories: Math.round(Number(it.calories) || 0),
        servingSize: it.quantity || 100,
        portionLabel: it.portionLabel || `${it.quantity || 100}g`,
      });
    });
    setSavedPlanFlag(true);
    toast(`Saved ${validated.plan.items.length} planned item(s) to Meal Planner (${plannerDate})`, 'success');
  };

  const planTotals = useMemo(() => {
    if (!draftPlan?.items?.length) return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    return draftPlan.items.reduce(
      (acc, it) => {
        acc.calories += Number(it.calories) || 0;
        acc.protein += Number(it.protein) || 0;
        acc.carbs += Number(it.carbs) || 0;
        acc.fat += Number(it.fat) || 0;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [draftPlan]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={22} color="var(--accent-saffron)" aria-hidden="true" />
            AI Fitness Coach
          </h1>
          <p className="page-subtitle">Bring-your-own-key Kerala meal planning & coaching — nothing saves without confirmation</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${isConnected ? 'badge-green' : 'badge-amber'}`}>
            {isConnected ? `Connected: ${connection.providerLabel} · ${connection.model}` : 'No AI Connected'}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowConnectPanel((s) => !s)}
          >
            {isConnected ? <Settings2 size={14} aria-hidden="true" /> : <KeyRound size={14} aria-hidden="true" />}
            {isConnected ? (showConnectPanel ? 'Hide AI Settings' : 'Switch Model / Manage') : (showConnectPanel ? 'Hide Connect AI' : 'Connect AI')}
          </button>
        </div>
      </div>

      {/* Inline Connect AI Setup (auto-shown when disconnected or toggled) */}
      {(!isConnected || showConnectPanel) && (
        <div style={{ marginBottom: 14 }}>
          <ConnectAiPanel
            compact
            onConnected={() => {
              setShowConnectPanel(false);
              setErrorState(null);
            }}
          />
          {!isConnected && (
            <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>
              <span>Prefer not to use AI?</span>
              {onNavigate && (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('food')}>
                    Add Food Manually
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('planner')}>
                    Open Meal Planner
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Data Privacy & Provider Disclosure Bar */}
      <div className="card card-sm" style={{ marginBottom: 14, borderColor: 'rgba(34, 197, 94, 0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={shareContext}
              onChange={(e) => setShareContext(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: 'var(--accent-green)' }}
            />
            <ShieldCheck size={16} color="var(--accent-green)" aria-hidden="true" />
            Share minimized goals & diary summary with {isConnected ? `${connection.providerLabel} (${connection.model})` : 'selected AI provider'}
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
            onClick={() => setShowDataPreview((s) => !s)}
          >
            {showDataPreview ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
            {showDataPreview ? 'Hide shared data' : 'What is sent?'}
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
          {isConnected
            ? shareContext
              ? <>Requests go strictly to <strong>{connection.providerLabel}</strong> ({connection.model}) with only the minimized fields needed for your question.</>
              : <>Diary sharing is <strong>OFF</strong>. Only your message and dietary/cooking preferences go to <strong>{connection.providerLabel}</strong> ({connection.model}).</>
            : 'No AI provider is connected yet, so no diary data or prompts are sent externally.'}
        </div>

        {showDataPreview && (
          <div style={{ marginTop: 10, padding: 10, background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-secondary)' }}>
            <div style={{ marginBottom: 4 }}>
              <strong>Recipient provider:</strong> {isConnected ? `${connection.providerLabel} (${connection.model})` : 'None connected yet'} · Intent scope: <code>{previewIntent}</code>
            </div>
            {shareContext ? (
              <>
                <div>• Goal: {previewSummary.goals.calories} kcal · {previewSummary.goals.protein}g P · {previewSummary.goals.carbs}g C · {previewSummary.goals.fat}g F ({previewSummary.goals.goalType})</div>
                <div>• Today: {previewSummary.today.loggedItemCount} items ({previewSummary.today.eatenCalories} kcal eaten, {previewSummary.today.remainingCalories ?? 'unset'} left)</div>
                {previewSummary.weeklyDiary && <div>• 7-day diary: {previewSummary.weeklyDiary}</div>}
                {previewSummary.weightTrend && <div>• Weight trend: {previewSummary.weightTrend}</div>}
                {previewIntent !== 'trend' && <div>• App food catalog subset: included only for food/meal planning questions</div>}
                <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>
                  No account name, email, phone number, or raw photos are included. Raw API keys never appear in diary payloads or responses.
                </div>
              </>
            ) : (
              <div>Context sharing is OFF. Only your prompt and the dietary/cooking preferences below are sent to your connected provider.</div>
            )}
          </div>
        )}

        {/* Dietary, Cooking Setup & Budget */}
        <div className="grid-3" style={{ gap: 8, marginTop: 12 }}>
          <div className="form-group">
            <label htmlFor="ai-pref-diet" className="form-label" style={{ fontSize: 12 }}>Dietary Restriction</label>
            <select
              id="ai-pref-diet"
              className="form-select"
              style={{ minHeight: 38, padding: '6px 10px', fontSize: 13 }}
              value={preferences.dietary}
              onChange={(e) => setPreferences((p) => ({ ...p, dietary: e.target.value }))}
            >
              <option value="None">No restrictions</option>
              <option value="No fish">No fish / seafood</option>
              <option value="Vegetarian">Vegetarian</option>
              <option value="Eggetarian">Eggetarian (eggs OK, no meat/fish)</option>
              <option value="No beef">No beef</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="ai-pref-cook" className="form-label" style={{ fontSize: 12 }}>Cooking Setup</label>
            <select
              id="ai-pref-cook"
              className="form-select"
              style={{ minHeight: 38, padding: '6px 10px', fontSize: 13 }}
              value={preferences.cooking}
              onChange={(e) => setPreferences((p) => ({ ...p, cooking: e.target.value }))}
            >
              <option value="Home kitchen">Home kitchen</option>
              <option value="Hostel / Canteen">Hostel / Canteen food</option>
              <option value="No kitchen">No kitchen (ready-to-eat / mess)</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="ai-pref-budget" className="form-label" style={{ fontSize: 12 }}>Budget</label>
            <select
              id="ai-pref-budget"
              className="form-select"
              style={{ minHeight: 38, padding: '6px 10px', fontSize: 13 }}
              value={preferences.budget}
              onChange={(e) => setPreferences((p) => ({ ...p, budget: e.target.value }))}
            >
              <option value="Standard">Standard</option>
              <option value="Budget-friendly">Budget-friendly</option>
            </select>
          </div>
        </div>
      </div>

      {/* Starter Action Chips */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {STARTERS.map((s) => (
          <button
            type="button"
            key={s.label}
            className="btn btn-secondary btn-sm"
            onClick={() => sendPrompt(s.prompt)}
            disabled={loading || !isConnected}
          >
            <Sparkles size={13} color="var(--accent-saffron)" aria-hidden="true" /> {s.label}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="card" style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '92%',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: m.role === 'user' ? 'var(--accent-soft)' : 'var(--bg-700)',
              border: `1px solid ${m.role === 'user' ? 'var(--border-subtle)' : 'var(--border-subtle)'}`,
              fontSize: 14,
              color: 'var(--text-primary)',
            }}
          >
            {m.providerNote && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                {m.providerNote}
              </div>
            )}
            <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
            {m.planValidationNote && (
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--accent-saffron)' }}>
                {m.planValidationNote}
              </div>
            )}
            {m.followUpQuestions?.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                {m.followUpQuestions.map((q, idx) => (
                  <button
                    type="button"
                    key={idx}
                    className="btn btn-secondary btn-sm"
                    style={{ minHeight: 32, padding: '4px 10px', fontSize: 12 }}
                    onClick={() => sendPrompt(q)}
                    disabled={loading || !isConnected}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', fontSize: 13 }}>
            <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
            <span>Sending request to {connection.providerLabel} ({connection.model})...</span>
          </div>
        )}

        {errorState && (
          <div role="alert" style={{ padding: 12, background: 'rgba(248, 113, 113, 0.12)', border: '1px solid rgba(248, 113, 113, 0.35)', borderRadius: 'var(--radius-md)', fontSize: 13 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: 'var(--danger-text)', marginBottom: 10 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>{errorState.message}</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {isConnected && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => sendPrompt(errorState.lastPrompt)}
                >
                  <RefreshCw size={13} aria-hidden="true" /> Retry
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowConnectPanel(true)}
              >
                <KeyRound size={13} aria-hidden="true" /> Configure AI Connection
              </button>
              {onNavigate && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('planner')}
                >
                  <Calendar size={13} aria-hidden="true" /> Open Manual Meal Planner
                </button>
              )}
            </div>
          </div>
        )}

        {/* Input Row */}
        <form
          onSubmit={(e) => { e.preventDefault(); sendPrompt(); }}
          style={{ display: 'flex', gap: 8, marginTop: 4 }}
        >
          <input
            aria-label="Ask the AI fitness coach"
            className="form-input"
            placeholder={isConnected
              ? `Ask ${connection.providerLabel} (${connection.model})...`
              : 'Connect your own AI key above to chat...'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !input.trim()} aria-label="Send message">
            <Send size={16} aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Editable Proposed Meal Plan Preview (Rendered ONLY if proposedPlan passed validation) */}
      {draftPlan && validateProposedPlan(draftPlan).valid && (
        <section className="card" aria-label="Proposed meal plan preview" style={{ borderColor: 'rgba(34, 197, 94, 0.35)' }}>
          <div className="card-header" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Utensils size={17} color="var(--accent-green)" aria-hidden="true" />
                <h2 className="card-title">{draftPlan.title}</h2>
                <span className="badge badge-estimate">Estimate · Planned Only</span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                Edit any meal or gram amount below. Saving puts these into your <strong>Meal Planner</strong> (separate from foods already eaten).
              </p>
            </div>
          </div>

          <div style={{ padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', marginBottom: 12, fontSize: 13, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>Estimated Plan Total: <strong style={{ color: 'var(--accent-saffron)' }}>{Math.round(planTotals.calories)} kcal</strong></span>
            <span style={{ color: 'var(--text-secondary)' }}>
              P: {Math.round(planTotals.protein)}g · C: {Math.round(planTotals.carbs)}g · F: {Math.round(planTotals.fat)}g
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            {draftPlan.items.map((item, idx) => (
              <div
                key={item._key}
                style={{ padding: 10, background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)' }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                  <select
                    aria-label={`Meal slot for ${item.name}`}
                    className="form-select"
                    style={{ minHeight: 36, padding: '4px 8px', fontSize: 12 }}
                    value={item.mealType}
                    onChange={(e) => updateDraftItem(idx, 'mealType', e.target.value)}
                  >
                    {VALID_MEAL_TYPES.map((mt) => (
                      <option key={mt} value={mt}>{mt.charAt(0).toUpperCase() + mt.slice(1)}</option>
                    ))}
                  </select>
                  <input
                    aria-label={`Planned food ${idx + 1} name`}
                    className="form-input"
                    style={{ flex: 1, minWidth: 160, minHeight: 36, padding: '6px 10px' }}
                    value={item.name}
                    onChange={(e) => updateDraftItem(idx, 'name', e.target.value)}
                  />
                  <button
                    type="button"
                    className="meal-item-delete"
                    onClick={() => removeDraftItem(idx)}
                    aria-label={`Remove ${item.name} from proposed plan`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <label htmlFor={`plan-qty-${idx}`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Amount (g/ml):</label>
                    <input
                      id={`plan-qty-${idx}`}
                      type="number"
                      min="1"
                      max="3000"
                      className="form-input"
                      style={{ width: 84, minHeight: 34, padding: '4px 8px', textAlign: 'center' }}
                      value={item.quantity}
                      onChange={(e) => updateDraftItem(idx, 'quantity', e.target.value)}
                    />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--accent-saffron)' }}>{item.calories ?? 'Unknown'} kcal</strong> · P:{item.protein ?? '—'}g C:{item.carbs ?? '—'}g F:{item.fat ?? '—'}g
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label htmlFor="planner-save-date" style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                Planner Date:
              </label>
              <input
                id="planner-save-date"
                type="date"
                className="form-input"
                style={{ width: 'auto', minHeight: 38, padding: '6px 10px' }}
                value={plannerDate}
                onChange={(e) => { setPlannerDate(e.target.value); setSavedPlanFlag(false); }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={confirmSaveToPlanner}
              >
                {savedPlanFlag ? <CheckCircle size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                {savedPlanFlag ? 'Saved to Meal Planner' : 'Confirm & Save to Meal Planner'}
              </button>
              {savedPlanFlag && onNavigate && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onNavigate('planner')}
                >
                  <Calendar size={16} aria-hidden="true" /> Open Meal Planner
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
