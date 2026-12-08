import { useEffect } from 'react';
import { Home, Search, Camera, Scale, Calendar, Settings, X, Menu, Footprints, Sparkles, LogIn, LogOut, User } from 'lucide-react';
import { useAuth } from '../data/auth';
import BackwaterThemeToggle from './BackwaterThemeToggle';
import KcalsBrand from './KcalsBrand';

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Today', shortLabel: 'Today', icon: Home },
  { key: 'food', label: 'Log Food', shortLabel: 'Log Food', icon: Search },
  { key: 'assistant', label: 'AI Coach', shortLabel: 'AI Coach', icon: Sparkles },
  { key: 'ai', label: 'Photo Scan', shortLabel: 'Scan', icon: Camera },
  { key: 'steps', label: 'Steps', shortLabel: 'Steps', icon: Footprints },
  { key: 'weight', label: 'Weight Log', shortLabel: 'Weight', icon: Scale },
  { key: 'planner', label: 'Meal Planner', shortLabel: 'Plan', icon: Calendar },
  { key: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const BOTTOM_NAV_KEYS = ['dashboard', 'food', 'assistant', 'planner', 'settings'];

export default function Sidebar({ activePage, onNavigate, mobileOpen, onMobileClose }) {
  const { user, openSignIn, signOut, syncStatus } = useAuth();
  const displayIdentity = user?.displayName || user?.phoneNumber || user?.email || 'Account';

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onMobileClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      {mobileOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 99 }}
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-logo">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <KcalsBrand size={26} />
            <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 34 }}>Kerala Nutrition Diary</div>
          </div>
          <button
            type="button"
            className="btn-icon sidebar-close-btn"
            style={{ marginLeft: 'auto' }}
            onClick={onMobileClose}
            aria-label="Close navigation menu"
          >
            <X size={18} color="var(--text-secondary)" />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <button
              type="button"
              key={key}
              className={`nav-item ${activePage === key ? 'active' : ''}`}
              onClick={() => { onNavigate(key); onMobileClose?.(); }}
              aria-current={activePage === key ? 'page' : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <BackwaterThemeToggle />

          {user ? (
            <div className="sidebar-account-pill">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                <div className="sidebar-avatar" aria-hidden="true">
                  <User size={14} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {displayIdentity}
                  </div>
                  <div style={{ fontSize: 10, color: syncStatus === 'pending' ? 'var(--accent-saffron)' : syncStatus === 'error' ? 'var(--danger-text)' : 'var(--text-muted)' }}>
                    {syncStatus === 'syncing'
                      ? 'Syncing…'
                      : syncStatus === 'pending'
                        ? 'Saved locally · Waiting to sync'
                        : syncStatus === 'error'
                          ? 'Sync error'
                          : 'Synced'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={signOut}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => { openSignIn('signin'); onMobileClose?.(); }}
            >
              <LogIn size={15} aria-hidden="true" /> Sign in / Sync
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

export function MobileHeader({ onMenuClick, activePage, onNavigate }) {
  const current = NAV_ITEMS.find((n) => n.key === activePage);
  const { user, openSignIn } = useAuth();
  return (
    <header className="mobile-header">
      <button type="button" className="mobile-menu-btn" onClick={onMenuClick} aria-label="Open navigation menu">
        <Menu size={20} color="var(--text-primary)" />
      </button>
      <button
        type="button"
        className="mobile-header-brand"
        onClick={() => onNavigate('dashboard')}
        aria-label="Go to Today dashboard"
      >
        <KcalsBrand size={22} compact />
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto', flexShrink: 0 }}>
        <span className="mobile-header-page">{current?.shortLabel || ''}</span>
        <BackwaterThemeToggle compact />
        <button
          type="button"
          className="btn-icon"
          onClick={() => (user ? onNavigate('settings') : openSignIn('signin'))}
          aria-label={user ? 'Account settings' : 'Sign in'}
          title={user ? 'Signed in — view Settings' : 'Sign in with Google or phone'}
        >
          {user ? <User size={16} color="var(--accent-green)" /> : <LogIn size={16} />}
        </button>
      </div>
    </header>
  );
}

export function MobileBottomNav({ activePage, onNavigate }) {
  const items = NAV_ITEMS.filter((i) => BOTTOM_NAV_KEYS.includes(i.key));
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
      {items.map(({ key, shortLabel, icon: Icon }) => (
        <button
          type="button"
          key={key}
          className={`mobile-bottom-item ${activePage === key ? 'active' : ''}`}
          onClick={() => onNavigate(key)}
          aria-current={activePage === key ? 'page' : undefined}
        >
          <Icon size={19} aria-hidden="true" />
          <span>{shortLabel}</span>
        </button>
      ))}
    </nav>
  );
}
