import { useState, useEffect, useRef } from 'react';
import {
  Save, Server, Download, Trash2, Database, Flag, BookOpen, Target,
  SunMoon, UserCheck, Link2, LogIn, LogOut, Activity, History, ShieldAlert,
  UploadCloud, Sparkles, MessageSquare, Shield, RefreshCw, Inbox, FileText, Mail, Globe
} from 'lucide-react';
import {
  getAiProxyUrl, saveAiProxyUrl, exportAllData, exportDiaryCSV,
  clearDiaryData, clearAllAppData, getFoodReports, getGoals,
  getGoalHistory, getGuestLocalImportPreview, getProfile, saveProfile
} from '../data/storage';
import { ALL_COUNTRIES, getCountryMeta } from '../data/countries';
import {
  checkAiServerStatus,
  fetchAdminFeedback,
  updateAdminFeedbackStatus,
} from '../data/api';
import { useAuth } from '../data/auth';
import { applyThemePreference, getThemePreference } from '../data/theme';
import { useToast } from '../components/Toast';
import GoalSetupWizard from '../components/GoalSetupWizard';
import WeeklyCheckInModal from '../components/WeeklyCheckInModal';
import ConnectAiPanel from '../components/ConnectAiPanel';
import FeedbackModal from '../components/FeedbackModal';

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function SettingsPage({ focusGoalWizard = false, onOpenGuide, onGoalsUpdated, onNavigate }) {
  const {
    authConfig,
    user,
    token,
    syncStatus,
    lastSyncAt,
    isOnline,
    openSignIn,
    signOut,
    deleteAccount,
    syncNow,
    setShowImportModal,
  } = useAuth();
  const [proxyUrl, setProxyUrl] = useState(getAiProxyUrl);
  const [aiStatus, setAiStatus] = useState({ checked: false, reachable: false, aiConfigured: false });
  const [reports, setReports] = useState(getFoodReports);
  const [goals, setGoals] = useState(getGoals);
  const [goalHistory, setGoalHistory] = useState(getGoalHistory);
  const [countryPref, setCountryPref] = useState(() => getProfile().countryCode || 'GLOBAL');
  const [themePref, setThemePref] = useState(getThemePreference);
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [confirmReset, setConfirmReset] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [wizardKey, setWizardKey] = useState(0);

  // Owner Feedback Review state
  const [showOwnerInbox, setShowOwnerInbox] = useState(false);
  const [adminKey, setAdminKey] = useState('');
  const [inboxStatusFilter, setInboxStatusFilter] = useState('all');
  const [inboxSort, setInboxSort] = useState('newest');
  const [inboxItems, setInboxItems] = useState([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState('');

  const goalSectionRef = useRef(null);
  const toast = useToast();
  const supportEmail = authConfig?.supportEmail || aiStatus?.supportEmail || 'support@caloriekerala.app';

  const localGuestPreview = getGuestLocalImportPreview();

  useEffect(() => {
    checkAiServerStatus().then((st) => setAiStatus({ checked: true, ...st }));
    const handleData = () => {
      setReports(getFoodReports());
      setGoals(getGoals());
      setGoalHistory(getGoalHistory());
      setWizardKey((k) => k + 1);
    };
    const handleTheme = () => setThemePref(getThemePreference());
    window.addEventListener('ck-data-change', handleData);
    window.addEventListener('ck-theme-change', handleTheme);
    return () => {
      window.removeEventListener('ck-data-change', handleData);
      window.removeEventListener('ck-theme-change', handleTheme);
    };
  }, []);

  useEffect(() => {
    if (focusGoalWizard && goalSectionRef.current) {
      goalSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusGoalWizard]);

  const saveProxySettings = () => {
    saveAiProxyUrl(proxyUrl);
    checkAiServerStatus().then((st) => setAiStatus({ checked: true, ...st }));
    toast('AI proxy settings saved!', 'success');
  };

  const handleExportJson = () => {
    const snapshot = exportAllData();
    downloadFile(
      JSON.stringify(snapshot, null, 2),
      `caloriekerala-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    toast('Backup JSON downloaded', 'success');
  };

  const handleExportCsv = () => {
    const csv = exportDiaryCSV();
    downloadFile(
      csv,
      `caloriekerala-diary-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    toast('Diary CSV downloaded', 'success');
  };

  const handleConfirmDelete = async () => {
    if (confirmReset === 'diary') {
      clearDiaryData();
      toast('Food diary cleared', 'info');
      setConfirmReset(null);
      return;
    }
    if (confirmReset === 'all') {
      clearAllAppData();
      setProxyUrl('');
      setReports([]);
      setWizardKey((k) => k + 1);
      toast('All local app data deleted', 'info');
      onGoalsUpdated?.();
      setConfirmReset(null);
      return;
    }
    if (confirmReset === 'account') {
      if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
        toast('Type DELETE to confirm permanent account deletion.', 'error');
        return;
      }
      setDeletingAccount(true);
      try {
        const res = await deleteAccount({ reason: 'User self-service deletion from Settings' });
        setWizardKey((k) => k + 1);
        onGoalsUpdated?.();
        toast(
          res.firebaseRequiresRecentLogin
            ? `Server & device data deleted (${res.deletionId}). Re-authenticate once in Firebase if needed to remove sign-in credentials.`
            : `Account & synced data permanently deleted (${res.deletionId}).`,
          'success'
        );
        setConfirmReset(null);
        setDeleteConfirmText('');
      } catch (e) {
        toast(e.message || 'Could not delete account right now.', 'error');
      } finally {
        setDeletingAccount(false);
      }
    }
  };

  const loadFeedbackInbox = async (nextStatus = inboxStatusFilter, nextSort = inboxSort) => {
    setInboxLoading(true);
    setInboxError('');
    try {
      const res = await fetchAdminFeedback({
        adminKey,
        status: nextStatus,
        sort: nextSort,
        authToken: token,
      });
      setInboxItems(res.items || []);
    } catch (e) {
      setInboxError(e.message || 'Could not load feedback inbox.');
    } finally {
      setInboxLoading(false);
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await updateAdminFeedbackStatus({ id, status: nextStatus, adminKey, authToken: token });
      setInboxItems((items) => items.map((it) => (it.id === id ? { ...it, status: nextStatus } : it)));
      toast(`Marked feedback as ${nextStatus}`, 'success');
    } catch (e) {
      toast(e.message || 'Could not update status.', 'error');
    }
  };

  const syncLabel = !user
    ? 'Saved locally (Guest)'
    : syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'pending'
        ? (isOnline ? 'Waiting to sync…' : 'Offline · Saved on device, waiting to sync')
        : syncStatus === 'error'
          ? 'Sync error · Tap Sync Now'
          : 'Synced';

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings & Goals</h1>
          <p className="page-subtitle">Personalized calorie targets, beginner guide, AI proxy, and local data controls</p>
        </div>
        {onOpenGuide && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenGuide}>
            <BookOpen size={15} aria-hidden="true" /> Open Beginner Guide
          </button>
        )}
      </div>

      {/* Account, Sync & Verified Sign-In Methods */}
      <div className="card settings-section">
        <div className="settings-title"><UserCheck size={16} aria-hidden="true" /> Account &amp; Multi-Method Sign-In</div>
        {authConfig.checked && !authConfig.authAvailable && (
          <div className="auth-dev-banner" style={{ marginBottom: 12, background: 'rgba(220,38,38,0.1)', borderColor: 'rgba(220,38,38,0.3)' }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Cloud Sign-In Unavailable:</strong> {authConfig.unavailableReason || 'Authentication is unavailable until production Firebase configuration is supplied.'}
            </div>
          </div>
        )}
        {authConfig.checked && authConfig.devMockActive && (
          <div className="auth-dev-banner" style={{ marginBottom: 12 }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Development Auth Mode:</strong> Firebase Web/Admin env vars are missing, so local test tokens &amp; simulated SMS OTP (<code>123456</code>) are active. Add <code>VITE_FIREBASE_*</code> in <code>.env.local</code> for live Google/SMS.
            </div>
          </div>
        )}

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: '12px 14px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {user.displayName || user.phoneNumber || user.email || user.uid}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {[user.email, user.phoneNumber].filter(Boolean).join(' · ') || `UID: ${user.uid}`}
                </div>
                <div style={{ fontSize: 11, color: syncStatus === 'pending' ? 'var(--accent-saffron)' : syncStatus === 'error' ? 'var(--danger-text)' : 'var(--accent-green)', marginTop: 4, fontWeight: 600 }}>
                  Sync status: {syncLabel}{lastSyncAt ? ` · Last synced ${new Date(lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Linked methods: {(user.linkedMethods || []).join(', ') || 'active'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(syncStatus === 'pending' || syncStatus === 'error') && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => syncNow()}>
                    <RefreshCw size={14} aria-hidden="true" /> Sync Now
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={signOut}>
                  <LogOut size={14} aria-hidden="true" /> Sign Out
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!(user.linkedMethods || []).includes('google') && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openSignIn('link')}>
                  <Link2 size={14} aria-hidden="true" /> Verify &amp; Link Google / Phone
                </button>
              )}
              {(user.linkedMethods || []).includes('google') && !(user.linkedMethods || []).includes('phone') && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openSignIn('link')}>
                  <Link2 size={14} aria-hidden="true" /> Verify &amp; Link Phone Number
                </button>
              )}
              {localGuestPreview.hasAny && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowImportModal(true)}>
                  <UploadCloud size={14} aria-hidden="true" /> Import Local Diary ({localGuestPreview.foodCount} items)
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 520 }}>
              You are currently using the local guest diary. Sign in with Google or phone number anytime to isolate and sync your diary across sessions.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openSignIn('signin')}>
              <LogIn size={14} aria-hidden="true" /> Sign In (Google / Phone)
            </button>
          </div>
        )}
      </div>

      {/* Theme Preference */}
      <div className="card settings-section">
        <div className="settings-title"><SunMoon size={16} aria-hidden="true" /> Appearance</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Light (pale mint &amp; white) is the default theme. Choose Dark for deep green-charcoal surfaces. Your choice stays saved across refreshes.
        </p>
        <div className="grid-2" style={{ gap: 10 }}>
          {[
            { key: 'light', label: 'Light', desc: 'Pale mint & white surfaces (default)' },
            { key: 'dark', label: 'Dark', desc: 'Deep green-charcoal & soft green' },
          ].map((opt) => {
            const active = themePref === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  applyThemePreference(opt.key);
                  setThemePref(opt.key);
                }}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-700)',
                  border: `1.5px solid ${active ? 'var(--accent-green)' : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: active ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                  {opt.label}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Region & Global Catalog Preference */}
      <div className="card settings-section">
        <div className="settings-title"><Globe size={16} aria-hidden="true" /> Region &amp; Food Sources</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Search works worldwide by default. Pick a country or territory below to boost local staples and regional brands while keeping global results accessible.
        </p>
        <div className="form-group">
          <label htmlFor="settings-country-select" className="form-label">Preferred Country / Territory Boost</label>
          <select
            id="settings-country-select"
            className="form-select"
            value={countryPref}
            onChange={(e) => {
              const code = e.target.value;
              setCountryPref(code);
              const prof = getProfile();
              saveProfile({ ...prof, countryCode: code });
              toast(`Search boost set to ${getCountryMeta(code).name}`, 'success');
            }}
          >
            <option value="GLOBAL">Worldwide (No regional boost — default)</option>
            {ALL_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.name} ({c.code})</option>
            ))}
          </select>
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          Sources: IFCT 2017 / NIN Hyderabad, USDA FoodData Central (CC0 1.0), Canadian Nutrient File (Health Canada, OGL-Canada), Open Food Facts (ODbL), and documented homemade recipe estimates.
        </div>
      </div>

      {/* Personalized Goal Calculator & Preview */}
      <div ref={goalSectionRef} className="card settings-section">
        <div className="settings-title" style={{ justifyContent: 'space-between', width: '100%' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Target size={16} aria-hidden="true" /> Personalized Calorie & Macro Goals
          </span>
          {goals.adaptiveEnabled && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCheckIn(true)}>
              <Activity size={14} aria-hidden="true" /> Open Weekly Check-In
            </button>
          )}
        </div>
        <GoalSetupWizard
          key={wizardKey}
          onSaved={(updated) => {
            setGoals(updated);
            setGoalHistory(getGoalHistory());
            onGoalsUpdated?.();
          }}
        />

        {goalHistory.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8 }}>
              <History size={14} aria-hidden="true" /> Target History ({goalHistory.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {goalHistory.slice(0, 5).map((item) => (
                <div key={item.id} style={{ padding: '8px 10px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 12, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span>
                    <strong>{item.effectiveDate}</strong> · {item.calories?.toLocaleString()} kcal ({String(item.source || '').replace('_', ' ')})
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    P {item.protein}g · C {item.carbs}g · F {item.fat}g
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* AI Coach Bring-Your-Own-Key Settings */}
      <div className="card settings-section">
        <div className="settings-title"><Sparkles size={16} aria-hidden="true" /> AI Coach Connection (Bring Your Own Key)</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Connect Gemini, OpenAI, Anthropic, or an allowlisted OpenAI-compatible provider for AI Coach. Session-only connections let you switch models, replace a key, or disconnect without touching Photo Scan.
        </p>
        <ConnectAiPanel />
      </div>

      {/* Server-side Photo Scan Proxy */}
      <div className="card settings-section">
        <div className="settings-title"><Server size={16} aria-hidden="true" /> Photo Scan Server Proxy</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Photo Scan uses the server-side Gemini key (in <code>.env.local</code> as <code>GEMINI_API_KEY</code>). AI Coach never falls back to this key.
        </p>
        <div style={{ padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 13, marginBottom: 12 }}>
          Server proxy status:{' '}
          {!aiStatus.checked
            ? 'Checking...'
            : aiStatus.reachable && aiStatus.aiConfigured
              ? <strong style={{ color: 'var(--accent-green)' }}>Connected & ready</strong>
              : aiStatus.reachable
                ? <strong style={{ color: 'var(--accent-saffron)' }}>Proxy running, GEMINI_API_KEY missing on server</strong>
                : <strong style={{ color: 'var(--text-secondary)' }}>Offline / not reachable (use local Vite dev server or configure proxy URL below)</strong>}
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label htmlFor="ai-proxy-url" className="form-label">Optional External Proxy URL (for mobile APK)</label>
          <input
            id="ai-proxy-url"
            className="form-input"
            placeholder="Leave blank for local /api/analyze-food and /api/assistant"
            value={proxyUrl}
            onChange={(e) => setProxyUrl(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={saveProxySettings}>
          <Save size={14} aria-hidden="true" /> Save Proxy URL
        </button>
      </div>

      {/* Data Transparency, Export & Deletion */}
      <div className="card settings-section">
        <div className="settings-title"><Database size={16} aria-hidden="true" /> Where Your Data Is Saved</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
          All diary logs, repeat meals, favorites, weight entries, steps, and meal plans are stored locally on this device in browser <code>localStorage</code> (keys <code>ct_food_log</code>, <code>ct_saved_meals</code>, <code>ct_favorites</code>, <code>ct_weight_log</code>, <code>ct_meal_plan</code>, <code>ct_steps_log</code>, <code>ct_goals</code>, <code>ct_profile</code>). Nothing is sent externally unless you explicitly upload a meal photo or ask the AI Coach with context sharing enabled.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJson}>
            <Download size={14} aria-hidden="true" /> Export Full Backup (JSON)
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={14} aria-hidden="true" /> Export Diary (CSV)
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 12, borderTop: '1px solid var(--glass-border)' }}>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmReset('diary')}>
            <Trash2 size={14} aria-hidden="true" /> Clear Food Diary
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmReset('all')}>
            <Trash2 size={14} aria-hidden="true" /> Delete All Local Data
          </button>
          {user && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => { setDeleteConfirmText(''); setConfirmReset('account'); }}>
              <Trash2 size={14} aria-hidden="true" /> Delete Account Permanently
            </button>
          )}
        </div>

        {confirmReset && (
          <div style={{ marginTop: 12, padding: 12, background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.35)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              {confirmReset === 'diary'
                ? 'Delete all logged food entries? Export a backup first if needed.'
                : confirmReset === 'account'
                  ? 'Permanently delete your account, cloud diary, and device cache? Live server data deletes immediately; encrypted backups expire within 30 days.'
                  : 'Delete ALL local diary, meals, weight, steps, and settings?'}
            </div>
            {confirmReset === 'account' && (
              <div className="form-group" style={{ marginBottom: 10 }}>
                <label htmlFor="confirm-delete-account" className="form-label">Type DELETE to confirm</label>
                <input
                  id="confirm-delete-account"
                  className="form-input"
                  placeholder="DELETE"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                />
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={deletingAccount}
                onClick={handleConfirmDelete}
              >
                {deletingAccount ? 'Deleting...' : 'Confirm Delete'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      {/* Help, Customer Feedback & Legal */}
      <div className="card settings-section">
        <div className="settings-title"><MessageSquare size={16} aria-hidden="true" /> Help &amp; Feedback</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
          Suggest features, report bugs, or flag inaccurate nutrition items. Diary contents, photos, and API keys are never attached unless you describe them.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowFeedbackModal(true)}>
            <MessageSquare size={14} aria-hidden="true" /> Send feedback
          </button>
          <a href={`mailto:${supportEmail}`} className="btn btn-secondary btn-sm">
            <Mail size={14} aria-hidden="true" /> Email {supportEmail}
          </a>
          {onNavigate && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('privacy')}>
                <Shield size={14} aria-hidden="true" /> Privacy Policy
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('terms')}>
                <FileText size={14} aria-hidden="true" /> Terms
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('delete-account')}>
                <Trash2 size={14} aria-hidden="true" /> Deletion Policy
              </button>
            </>
          )}
        </div>

        {/* Owner Triage Dashboard */}
        <div style={{ paddingTop: 12, borderTop: '1px solid var(--glass-border)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowOwnerInbox((v) => !v)}
          >
            <Inbox size={14} aria-hidden="true" /> {showOwnerInbox ? 'Hide Owner Feedback Inbox' : 'Owner Feedback Inbox'}
          </button>

          {showOwnerInbox && (
            <div style={{ marginTop: 12, padding: 12, background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="form-group" style={{ flex: 1, minWidth: 160 }}>
                  <label htmlFor="owner-admin-key" className="form-label">Owner Review Key (X-Admin-Key)</label>
                  <input
                    id="owner-admin-key"
                    type="password"
                    className="form-input"
                    placeholder="Set ADMIN_REVIEW_KEY on server"
                    value={adminKey}
                    onChange={(e) => setAdminKey(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="owner-status-filter" className="form-label">Status</label>
                  <select
                    id="owner-status-filter"
                    className="form-select"
                    value={inboxStatusFilter}
                    onChange={(e) => { setInboxStatusFilter(e.target.value); loadFeedbackInbox(e.target.value, inboxSort); }}
                  >
                    <option value="all">All</option>
                    <option value="new">New</option>
                    <option value="planned">Planned</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="owner-sort-filter" className="form-label">Sort</label>
                  <select
                    id="owner-sort-filter"
                    className="form-select"
                    value={inboxSort}
                    onChange={(e) => { setInboxSort(e.target.value); loadFeedbackInbox(inboxStatusFilter, e.target.value); }}
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => loadFeedbackInbox()} disabled={inboxLoading}>
                  {inboxLoading ? 'Loading...' : 'Load Inbox'}
                </button>
              </div>

              {inboxError && (
                <div role="alert" style={{ fontSize: 12, color: 'var(--danger-text)' }}>{inboxError}</div>
              )}

              {inboxItems.length === 0 && !inboxLoading && !inboxError ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No feedback entries loaded yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {inboxItems.map((item) => (
                    <div key={item.id} style={{ padding: 10, background: 'var(--bg-800)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)', fontSize: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                        <span>
                          <strong>{item.category}</strong> · <code>{item.id}</code>
                          {item.foodName ? ` · ${item.foodName}` : ''}
                        </span>
                        <span className={`badge ${item.status === 'resolved' ? 'badge-green' : item.status === 'planned' ? 'badge-kerala' : 'badge-amber'}`}>
                          {item.status}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-primary)', marginBottom: 6 }}>{item.message}</p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                          {new Date(item.createdAt).toLocaleString()} {item.replyEmail ? `· ${item.replyEmail}` : ''}
                        </span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {['new', 'planned', 'resolved'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              className={`btn btn-sm ${item.status === st ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ minHeight: 28, padding: '2px 8px', fontSize: 11 }}
                              onClick={() => handleStatusChange(item.id, st)}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reported Food Entries */}
      {reports.length > 0 && (
        <div className="card settings-section">
          <div className="settings-title"><Flag size={16} aria-hidden="true" /> Submitted Food Reports ({reports.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {reports.slice(0, 5).map((r) => (
              <div key={r.id} style={{ padding: 10, background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 12 }}>
                <strong>{r.foodName}</strong> · {r.issueType}
                {r.note ? <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{r.note}</div> : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {showFeedbackModal && (
        <FeedbackModal
          open={showFeedbackModal}
          supportEmail={supportEmail}
          onClose={() => setShowFeedbackModal(false)}
        />
      )}

      {showCheckIn && (
        <WeeklyCheckInModal
          onClose={() => setShowCheckIn(false)}
          onGoalsUpdated={(updated) => {
            setGoals(updated);
            setGoalHistory(getGoalHistory());
            onGoalsUpdated?.();
          }}
        />
      )}
    </div>
  );
}
