import { useState, useEffect, lazy, Suspense } from 'react';
import './index.css';
import Sidebar, { MobileHeader, MobileBottomNav } from './components/Sidebar';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './data/auth';
import { ByokAiProvider } from './data/byokAi';
import AuthModal from './components/AuthModal';
import OnboardingGuide from './components/OnboardingGuide';
import GoalSetupWizard from './components/GoalSetupWizard';
import Dashboard from './pages/Dashboard';
import {
  getTodayStr, getOnboardingSeen, setOnboardingSeen, hasExistingUserData
} from './data/storage';
import { startStepListening } from './data/stepCounter';
import { X, WifiOff } from 'lucide-react';

const FoodSearch = lazy(() => import('./pages/FoodSearch'));
const AIScan = lazy(() => import('./pages/AIScan'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Steps = lazy(() => import('./pages/Steps'));
const WeightLog = lazy(() => import('./pages/WeightLog'));
const MealPlanner = lazy(() => import('./pages/MealPlanner'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const PrivacyPolicyPage = lazy(() => import('./pages/PublicInfoPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./pages/PublicInfoPages').then((m) => ({ default: m.TermsPage })));
const DeleteAccountPublicPage = lazy(() => import('./pages/PublicInfoPages').then((m) => ({ default: m.DeleteAccountPublicPage })));

const PATH_TO_PAGE = {
  '/': 'dashboard',
  '/today': 'dashboard',
  '/food': 'food',
  '/coach': 'assistant',
  '/scan': 'ai',
  '/steps': 'steps',
  '/weight': 'weight',
  '/planner': 'planner',
  '/settings': 'settings',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/delete-account': 'delete-account',
};

const PAGE_TO_PATH = {
  dashboard: '/',
  food: '/food',
  assistant: '/coach',
  ai: '/scan',
  steps: '/steps',
  weight: '/weight',
  planner: '/planner',
  settings: '/settings',
  privacy: '/privacy',
  terms: '/terms',
  'delete-account': '/delete-account',
};

function resolvePageFromUrl() {
  if (typeof window === 'undefined') return 'dashboard';
  const clean = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE[clean] || 'dashboard';
}

function PageFallback() {
  return (
    <div className="page">
      <div className="loading-wrap" role="status" aria-live="polite">
        <div className="spinner" />
        <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading screen...</span>
      </div>
    </div>
  );
}

function AppShell() {
  const { user, isOnline, syncStatus, syncNow, authConfig } = useAuth();
  const scopeKey = user?.uid || 'guest';
  const [page, setPage] = useState(resolvePageFromUrl);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [diaryDate, setDiaryDate] = useState(getTodayStr());
  const [logContext, setLogContext] = useState({ meal: 'breakfast', date: getTodayStr(), initialTab: 'search' });
  const [focusGoalWizard, setFocusGoalWizard] = useState(false);

  const isPublicLegalRoute = page === 'privacy' || page === 'terms' || page === 'delete-account';

  // First-run onboarding guide: auto-open once for fresh installs (skip if opened directly to a legal/deletion deep link)
  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = resolvePageFromUrl();
      if (p === 'privacy' || p === 'terms' || p === 'delete-account') return false;
    }
    if (getOnboardingSeen()) return false;
    if (hasExistingUserData()) {
      setOnboardingSeen(true);
      return false;
    }
    return true;
  });
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalRefreshKey, setGoalRefreshKey] = useState(0);

  // Sync browser back/forward history with app navigation
  useEffect(() => {
    const onPopState = () => {
      setPage(resolvePageFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keep Android hardware step sensor synced while app is active
  useEffect(() => {
    let stop = () => {};
    startStepListening().then((fn) => { stop = fn; });
    return () => stop();
  }, []);

  const navigateTo = (nextPage, opts = {}) => {
    if (nextPage === 'food') {
      setLogContext({
        meal: opts.meal || 'breakfast',
        date: opts.date || diaryDate || getTodayStr(),
        initialTab: opts.initialTab || 'search',
      });
    } else if (nextPage === 'dashboard' && opts.date) {
      setDiaryDate(opts.date);
    }
    setFocusGoalWizard(Boolean(opts.openGoalWizard));
    setPage(nextPage);

    if (typeof window !== 'undefined' && typeof window.history?.pushState === 'function') {
      const targetPath = PAGE_TO_PATH[nextPage] || '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page: nextPage }, '', targetPath);
      }
    }
  };

  const closeOnboarding = () => {
    setOnboardingSeen(true);
    setShowOnboarding(false);
  };

  return (
    <div className="app-shell">
      <a href="#ck-main-content" className="ck-skip-link">
        Skip to content
      </a>

      <Sidebar
        activePage={page}
        onNavigate={(p) => navigateTo(p)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <main id="ck-main-content" className="main-content" key={scopeKey}>
        <MobileHeader
          onMenuClick={() => setMobileOpen(true)}
          activePage={page}
          onNavigate={(p) => navigateTo(p)}
        />

        {(!isOnline || (user && syncStatus === 'pending')) && !isPublicLegalRoute && (
          <div
            role="status"
            aria-live="polite"
            style={{
              margin: '10px 12px 0',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-saffron-glow)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              fontSize: 12,
              color: 'var(--text-primary)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <WifiOff size={14} color="var(--accent-saffron)" aria-hidden="true" />
              {!isOnline
                ? 'You are offline — changes save locally on this device.'
                : 'Local changes waiting to sync to your account.'}
            </span>
            {isOnline && user && syncStatus === 'pending' && (
              <button type="button" className="btn btn-secondary btn-sm" style={{ minHeight: 30, padding: '3px 10px', fontSize: 11 }} onClick={() => syncNow()}>
                Sync Now
              </button>
            )}
          </div>
        )}

        <Suspense fallback={<PageFallback />}>
          {page === 'dashboard' && (
            <Dashboard
              key={`${scopeKey}_${goalRefreshKey}`}
              selectedDate={diaryDate}
              onDateChange={setDiaryDate}
              onNavigate={navigateTo}
            />
          )}
          {page === 'food' && (
            <FoodSearch
              initialMeal={logContext.meal}
              initialDate={logContext.date}
              initialTab={logContext.initialTab}
              onDone={(date) => navigateTo('dashboard', { date })}
            />
          )}
          {page === 'assistant' && (
            <Assistant onNavigate={(p, opts) => navigateTo(p, opts)} />
          )}
          {page === 'ai' && (
            <AIScan
              initialMeal={logContext.meal}
              initialDate={diaryDate}
              onSwitchToSearch={(opts) => navigateTo('food', { ...opts, initialTab: 'search' })}
              onSwitchToManual={(opts) => navigateTo('food', { ...opts, initialTab: 'manual' })}
              onDone={(date) => navigateTo('dashboard', { date })}
            />
          )}
          {page === 'steps' && <Steps />}
          {page === 'weight' && <WeightLog />}
          {page === 'planner' && <MealPlanner />}
          {page === 'settings' && (
            <SettingsPage
              focusGoalWizard={focusGoalWizard}
              onOpenGuide={() => setShowOnboarding(true)}
              onGoalsUpdated={() => setGoalRefreshKey((k) => k + 1)}
              onNavigate={(p) => navigateTo(p)}
            />
          )}
          {page === 'privacy' && (
            <PrivacyPolicyPage
              supportEmail={authConfig?.supportEmail}
              onBack={() => navigateTo('dashboard')}
              onOpenDelete={() => navigateTo('delete-account')}
            />
          )}
          {page === 'terms' && (
            <TermsPage
              supportEmail={authConfig?.supportEmail}
              onBack={() => navigateTo('dashboard')}
            />
          )}
          {page === 'delete-account' && (
            <DeleteAccountPublicPage
              supportEmail={authConfig?.supportEmail}
              onBack={() => navigateTo('dashboard')}
              onOpenInAppSettings={() => navigateTo('settings')}
            />
          )}
        </Suspense>
      </main>

      <MobileBottomNav activePage={page} onNavigate={(p) => navigateTo(p)} />

      <OnboardingGuide
        open={showOnboarding}
        onSkip={closeOnboarding}
        onSetGoal={() => {
          closeOnboarding();
          setShowGoalModal(true);
        }}
        onStartLogging={() => {
          closeOnboarding();
          navigateTo('food', { meal: 'breakfast', date: getTodayStr() });
        }}
      />

      {showGoalModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="goal-modal-title" onClick={() => setShowGoalModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h2 id="goal-modal-title" className="modal-title" style={{ marginBottom: 0 }}>Set Your Daily Goal</h2>
              <button type="button" className="btn-icon" onClick={() => setShowGoalModal(false)} aria-label="Close goal setup">
                <X size={18} />
              </button>
            </div>
            <GoalSetupWizard
              showCancel
              onCancel={() => setShowGoalModal(false)}
              onSaved={() => {
                setGoalRefreshKey((k) => k + 1);
                setShowGoalModal(false);
              }}
            />
          </div>
        </div>
      )}

      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ByokAiProvider>
          <AppShell />
        </ByokAiProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
