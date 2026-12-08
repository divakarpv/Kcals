import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { resolveApiUrl } from './api';
import {
  clearActiveAccountScope,
  clearOfflineAccountDeviceData,
  getGuestLocalImportPayload,
  getGuestLocalImportPreview,
  getOfflineAccountCache,
  getOfflineSyncMeta,
  saveOfflineSyncMeta,
  setActiveAccountScope,
} from './storage';

const DEV_TOKEN_KEY = 'ct_dev_session_token';
const AuthCtx = createContext(null);

function getFirebaseClientEnv() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

let firebaseModulesPromise = null;
async function loadFirebaseAuth() {
  const cfg = getFirebaseClientEnv();
  if (!cfg) return null;
  if (!firebaseModulesPromise) {
    firebaseModulesPromise = Promise.all([import('firebase/app'), import('firebase/auth')]).then(
      ([appMod, authMod]) => {
        const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(cfg);
        return {
          auth: authMod.getAuth(app),
          ...authMod,
        };
      }
    );
  }
  return await firebaseModulesPromise;
}

function makeMutationId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function AuthProvider({ children }) {
  const [authConfig, setAuthConfig] = useState({
    checked: false,
    provider: 'dev-mock',
    firebaseConfigured: false,
    missingVars: [],
    devMockActive: true,
    authAvailable: true,
    production: false,
    enabledMethods: ['google', 'phone'],
    unavailableReason: null,
    supportEmail: 'support@caloriekerala.app',
  });
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState('local'); // 'local' | 'syncing' | 'synced' | 'pending' | 'error'
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('signin'); // 'signin' | 'link'

  const phoneConfirmationRef = useRef(null);
  const recaptchaRef = useRef(null);
  const tokenRef = useRef(null);
  const userRef = useRef(null);
  const revisionRef = useRef(1);
  const syncInFlightRef = useRef(false);

  tokenRef.current = token;
  userRef.current = user;

  const pushMutationToServer = useCallback(async ({ uid, bearerToken, mutation }) => {
    const res = await fetch(resolveApiUrl('/api/account/data'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        data: mutation.data,
        baseRevision: mutation.baseRevision,
        clientMutationId: mutation.mutationId,
        deletedIds: mutation.deletedIds || null,
      }),
    });
    if (res.status === 401 || res.status === 403) {
      throw Object.assign(new Error('Session expired or unauthorized. Please sign in again.'), { status: res.status });
    }
    if (!res.ok) {
      throw Object.assign(new Error(`Sync failed (${res.status}).`), { status: res.status });
    }
    const payload = await res.json();
    revisionRef.current = payload.revision || revisionRef.current + 1;
    saveOfflineSyncMeta(uid, {
      revision: revisionRef.current,
      pendingMutation: null,
      lastSyncAt: payload.updatedAt || new Date().toISOString(),
      user: userRef.current,
    });
    setLastSyncAt(payload.updatedAt || new Date().toISOString());
    return payload;
  }, []);

  const syncAccountToServer = useCallback(
    async (data, deletedIds = null) => {
      const activeToken = tokenRef.current;
      const uid = userRef.current?.uid;
      if (!activeToken || !uid) return;

      const existingMeta = getOfflineSyncMeta(uid);
      const mutation = {
        mutationId: existingMeta?.pendingMutation?.mutationId || makeMutationId(),
        baseRevision: existingMeta?.pendingMutation?.baseRevision ?? revisionRef.current,
        data,
        deletedIds: deletedIds || existingMeta?.pendingMutation?.deletedIds || null,
        queuedAt: new Date().toISOString(),
      };

      saveOfflineSyncMeta(uid, {
        revision: revisionRef.current,
        pendingMutation: mutation,
        lastSyncAt: existingMeta?.lastSyncAt || null,
        user: userRef.current,
      });

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('pending');
        return;
      }

      if (syncInFlightRef.current) {
        setSyncStatus('pending');
        return;
      }

      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      try {
        const result = await pushMutationToServer({ uid, bearerToken: activeToken, mutation });
        if (result.conflictMerged && result.data) {
          setActiveAccountScope(uid, result.data, syncAccountToServer, { revision: result.revision });
        }
        setSyncStatus('synced');
      } catch (e) {
        setSyncStatus(e?.status === 401 || e?.status === 403 ? 'error' : 'pending');
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [pushMutationToServer]
  );

  const flushPendingSync = useCallback(async () => {
    const activeToken = tokenRef.current;
    const uid = userRef.current?.uid;
    if (!activeToken || !uid || syncInFlightRef.current) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('pending');
      return false;
    }

    const meta = getOfflineSyncMeta(uid);
    if (!meta?.pendingMutation) return true;

    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      const result = await pushMutationToServer({
        uid,
        bearerToken: activeToken,
        mutation: meta.pendingMutation,
      });
      if (result.data) {
        setActiveAccountScope(uid, result.data, syncAccountToServer, { revision: result.revision });
      }
      setSyncStatus('synced');
      return true;
    } catch {
      setSyncStatus('pending');
      return false;
    } finally {
      syncInFlightRef.current = false;
    }
  }, [pushMutationToServer, syncAccountToServer]);

  const hydrateAccountSession = useCallback(
    async (bearerToken, baseUserInfo = null) => {
      const dataRes = await fetch(resolveApiUrl('/api/account/data'), {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!dataRes.ok) {
        throw Object.assign(new Error('Could not restore account session.'), { status: dataRes.status });
      }
      const payload = await dataRes.json();

      const sessRes = await fetch(resolveApiUrl('/api/account/session'), {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      const sessData = sessRes.ok ? await sessRes.json() : {};
      const resolvedUser = sessData.user || baseUserInfo || { uid: payload.uid };

      tokenRef.current = bearerToken;
      userRef.current = resolvedUser;
      revisionRef.current = Number(payload.revision) || 1;
      setToken(bearerToken);
      setUser(resolvedUser);

      // If this device queued offline edits while previously signed into the same UID, flush cleanly before replacing local view
      const existingMeta = getOfflineSyncMeta(payload.uid);
      if (existingMeta?.pendingMutation) {
        setSyncStatus('syncing');
        try {
          const flushed = await pushMutationToServer({
            uid: payload.uid,
            bearerToken,
            mutation: existingMeta.pendingMutation,
          });
          setActiveAccountScope(payload.uid, flushed.data, syncAccountToServer, { revision: flushed.revision });
          setSyncStatus('synced');
        } catch {
          const cached = getOfflineAccountCache(payload.uid);
          setActiveAccountScope(payload.uid, cached?.data || payload.data, syncAccountToServer, {
            revision: payload.revision,
            deletedIds: existingMeta.pendingMutation.deletedIds,
          });
          setSyncStatus('pending');
        }
      } else {
        setActiveAccountScope(payload.uid, payload.data, syncAccountToServer, { revision: payload.revision });
        saveOfflineSyncMeta(payload.uid, {
          revision: payload.revision || 1,
          pendingMutation: null,
          lastSyncAt: payload.updatedAt || new Date().toISOString(),
          user: resolvedUser,
        });
        setLastSyncAt(payload.updatedAt || new Date().toISOString());
        setSyncStatus('synced');
      }

      const preview = getGuestLocalImportPreview();
      let handled = false;
      try {
        handled = localStorage.getItem(`ct_import_handled_${payload.uid}`) === '1';
      } catch {
        handled = false;
      }
      if (preview.hasAny && !handled) {
        setShowImportModal(true);
      }

      return resolvedUser;
    },
    [pushMutationToServer, syncAccountToServer]
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushPendingSync();
    };
    const onOffline = () => {
      setIsOnline(false);
      if (userRef.current?.uid) {
        const meta = getOfflineSyncMeta(userRef.current.uid);
        if (meta?.pendingMutation) setSyncStatus('pending');
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushPendingSync]);

  // Boot auth provider config & restore persisted session cleanly across refreshes (including offline cached session)
  useEffect(() => {
    let unsubscribeFirebase = null;

    (async () => {
      try {
        const cfgRes = await fetch(resolveApiUrl('/api/auth/config'));
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setAuthConfig({ checked: true, ...cfg });
        } else {
          setAuthConfig((c) => ({ ...c, checked: true }));
        }
      } catch {
        setAuthConfig((c) => ({ ...c, checked: true }));
      }

      const fb = await loadFirebaseAuth().catch(() => null);
      if (fb) {
        await fb.getRedirectResult(fb.auth).catch(() => null);
        unsubscribeFirebase = fb.onAuthStateChanged(fb.auth, async (fbUser) => {
          if (fbUser) {
            try {
              const idToken = await fbUser.getIdToken();
              await hydrateAccountSession(idToken, {
                uid: fbUser.uid,
                email: fbUser.email,
                phoneNumber: fbUser.phoneNumber,
                name: fbUser.displayName || fbUser.email || fbUser.phoneNumber,
                linkedMethods: fbUser.providerData.map((p) => (p.providerId.includes('phone') ? 'phone' : 'google')),
                isDevMock: false,
              });
            } catch (e) {
              const cached = getOfflineAccountCache(fbUser.uid);
              const meta = getOfflineSyncMeta(fbUser.uid);
              if (cached?.data && e?.status !== 401 && e?.status !== 403) {
                const offlineUser = meta?.user || { uid: fbUser.uid, email: fbUser.email, phoneNumber: fbUser.phoneNumber };
                setUser(offlineUser);
                setActiveAccountScope(fbUser.uid, cached.data, syncAccountToServer, { revision: cached.revision || 1 });
                setSyncStatus('pending');
              } else {
                clearActiveAccountScope();
                setUser(null);
                setToken(null);
                setSyncStatus('local');
              }
            }
          } else {
            clearActiveAccountScope();
            setUser(null);
            setToken(null);
            setSyncStatus('local');
          }
          setLoading(false);
        });
        return;
      }

      const savedDevToken = localStorage.getItem(DEV_TOKEN_KEY);
      if (savedDevToken) {
        try {
          await hydrateAccountSession(savedDevToken);
        } catch (err) {
          const decoded = (() => {
            try {
              return JSON.parse(atob(savedDevToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            } catch {
              return null;
            }
          })();
          const cached = decoded?.uid ? getOfflineAccountCache(decoded.uid) : null;
          const meta = decoded?.uid ? getOfflineSyncMeta(decoded.uid) : null;
          if (cached?.data && err?.status !== 401 && err?.status !== 403) {
            tokenRef.current = savedDevToken;
            setToken(savedDevToken);
            setUser(meta?.user || { uid: decoded.uid, email: decoded.email, phoneNumber: decoded.phoneNumber, isDevMock: true });
            revisionRef.current = cached.revision || 1;
            setActiveAccountScope(decoded.uid, cached.data, syncAccountToServer, { revision: cached.revision || 1 });
            setSyncStatus('pending');
          } else {
            localStorage.removeItem(DEV_TOKEN_KEY);
            clearActiveAccountScope();
            setUser(null);
            setToken(null);
            setSyncStatus('local');
          }
        }
      } else {
        clearActiveAccountScope();
        setSyncStatus('local');
      }
      setLoading(false);
    })();

    return () => {
      unsubscribeFirebase?.();
    };
  }, [hydrateAccountSession, syncAccountToServer]);

  const signInWithGoogle = async ({ email, name, simulateCancel = false, linkToCurrent = false } = {}) => {
    if (simulateCancel) {
      throw new Error('Google sign-in was cancelled. You can continue using your local diary or try again.');
    }
    if (authConfig.checked && !authConfig.authAvailable) {
      throw new Error(authConfig.unavailableReason || 'Sign-in is currently unavailable in this environment.');
    }

    const fb = await loadFirebaseAuth();
    if (fb) {
      if (Capacitor.isNativePlatform()) {
        throw new Error(
          'Native Android Google Sign-In requires Firebase SHA-1 fingerprint & @capacitor-firebase/authentication (see docs/PLAY_STORE_RELEASE.md). Phone OTP or Web sign-in works with Firebase Web config.'
        );
      }
      const provider = new fb.GoogleAuthProvider();
      try {
        const cred = linkToCurrent && fb.auth.currentUser
          ? await fb.linkWithPopup(fb.auth.currentUser, provider)
          : await fb.signInWithPopup(fb.auth, provider);
        const idToken = await cred.user.getIdToken();
        if (linkToCurrent) {
          await fetch(resolveApiUrl('/api/account/link-method'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ method: 'google', email: cred.user.email }),
          });
        }
        return await hydrateAccountSession(idToken);
      } catch (e) {
        if (e?.code === 'auth/popup-blocked' && !linkToCurrent) {
          await fb.signInWithRedirect(fb.auth, provider);
          return null;
        }
        if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') {
          throw new Error('Google sign-in was cancelled.');
        }
        throw new Error(e?.message || 'Google sign-in failed.');
      }
    }

    if (!authConfig.devMockActive) {
      throw new Error(authConfig.unavailableReason || 'Google sign-in is not available in production without Firebase config.');
    }

    if (linkToCurrent && tokenRef.current) {
      const res = await fetch(resolveApiUrl('/api/account/link-method'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenRef.current}` },
        body: JSON.stringify({ method: 'google', email: email || 'user@gmail.com' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not link Google account.');
      setUser(data.user);
      return data.user;
    }

    const res = await fetch(resolveApiUrl('/api/auth/dev-google'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');

    localStorage.setItem(DEV_TOKEN_KEY, data.token);
    return await hydrateAccountSession(data.token, data.user);
  };

  const startPhoneVerification = async ({
    countryCode = '+91',
    phoneNumber,
    recaptchaContainerId = 'ck-recaptcha-container',
    simulateFailure = false,
    simulateExpired = false,
    linkToCurrent = false,
  }) => {
    if (authConfig.checked && !authConfig.authAvailable) {
      throw new Error(authConfig.unavailableReason || 'Phone sign-in is unavailable in this environment.');
    }

    const fb = await loadFirebaseAuth();
    const cc = String(countryCode || '+91').trim();
    const fullPhone = `${cc.startsWith('+') ? cc : `+${cc}`}${String(phoneNumber || '').replace(/\D/g, '')}`;

    if (fb) {
      try {
        if (!recaptchaRef.current) {
          recaptchaRef.current = new fb.RecaptchaVerifier(fb.auth, recaptchaContainerId, { size: 'invisible' });
        }
        const confirmation = linkToCurrent && fb.auth.currentUser
          ? await fb.linkWithPhoneNumber(fb.auth.currentUser, fullPhone, recaptchaRef.current)
          : await fb.signInWithPhoneNumber(fb.auth, fullPhone, recaptchaRef.current);
        phoneConfirmationRef.current = confirmation;
        return { phone: fullPhone, cooldownSeconds: 30, challengeId: 'firebase' };
      } catch (e) {
        recaptchaRef.current?.clear?.();
        recaptchaRef.current = null;
        throw new Error(e?.message || 'Could not send SMS verification code.');
      }
    }

    if (!authConfig.devMockActive) {
      throw new Error(authConfig.unavailableReason || 'SMS verification is unavailable in production without Firebase config.');
    }

    const res = await fetch(resolveApiUrl('/api/auth/dev-phone-start'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ countryCode, phoneNumber, simulateFailure, simulateExpired }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'SMS delivery failed.');
    return data;
  };

  const verifyPhoneCode = async ({ challengeId, code, linkToCurrent = false }) => {
    const fb = await loadFirebaseAuth();
    if (fb && phoneConfirmationRef.current) {
      try {
        const cred = await phoneConfirmationRef.current.confirm(code);
        const idToken = await cred.user.getIdToken();
        if (linkToCurrent) {
          await fetch(resolveApiUrl('/api/account/link-method'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ method: 'phone', phoneNumber: cred.user.phoneNumber }),
          });
        }
        return await hydrateAccountSession(idToken);
      } catch (e) {
        if (e?.code === 'auth/code-expired') {
          throw new Error('Verification code expired. Please resend a new code.');
        }
        if (e?.code === 'auth/invalid-verification-code') {
          throw new Error('Invalid verification code. Check the 6 digits and try again.');
        }
        throw new Error(e?.message || 'Phone verification failed.');
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (linkToCurrent && tokenRef.current) {
      headers.Authorization = `Bearer ${tokenRef.current}`;
    }

    const res = await fetch(resolveApiUrl('/api/auth/dev-phone-verify'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ challengeId, code, linkToSignedInUser: linkToCurrent }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification failed.');

    if (linkToCurrent) {
      setUser(data.user);
      return data.user;
    }

    localStorage.setItem(DEV_TOKEN_KEY, data.token);
    return await hydrateAccountSession(data.token, data.user);
  };

  const signOut = async ({ keepPendingWarning = false } = {}) => {
    const currentUid = userRef.current?.uid || null;
    if (!keepPendingWarning) {
      const meta = currentUid ? getOfflineSyncMeta(currentUid) : null;
      if (!meta?.pendingMutation) {
        clearOfflineAccountDeviceData(currentUid);
      }
    }
    const fb = await loadFirebaseAuth().catch(() => null);
    if (fb) {
      await fb.signOut(fb.auth).catch(() => {});
    }
    localStorage.removeItem(DEV_TOKEN_KEY);
    tokenRef.current = null;
    userRef.current = null;
    clearActiveAccountScope({ purgeOfflineCacheForUid: currentUid });
    setToken(null);
    setUser(null);
    setLastSyncAt(null);
    setShowImportModal(false);
    setSyncStatus('local');
  };

  const deleteAccount = async ({ reason = '' } = {}) => {
    const activeToken = tokenRef.current;
    const currentUid = userRef.current?.uid;
    if (!activeToken || !currentUid) {
      throw new Error('Sign in before deleting an account.');
    }

    const res = await fetch(resolveApiUrl('/api/account/data'), {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeToken}`,
      },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Could not delete server account data.');
    }

    let firebaseUserDeleted = false;
    let firebaseRequiresRecentLogin = false;
    const fb = await loadFirebaseAuth().catch(() => null);
    if (fb?.auth?.currentUser) {
      try {
        await fb.auth.currentUser.delete();
        firebaseUserDeleted = true;
      } catch (e) {
        if (e?.code === 'auth/requires-recent-login') {
          firebaseRequiresRecentLogin = true;
        }
        await fb.signOut(fb.auth).catch(() => {});
      }
    }

    localStorage.removeItem(DEV_TOKEN_KEY);
    clearOfflineAccountDeviceData(currentUid);
    tokenRef.current = null;
    userRef.current = null;
    clearActiveAccountScope({ purgeOfflineCacheForUid: currentUid });
    setToken(null);
    setUser(null);
    setLastSyncAt(null);
    setShowImportModal(false);
    setSyncStatus('local');

    return {
      ...data,
      firebaseUserDeleted,
      firebaseRequiresRecentLogin,
    };
  };

  const importLocalDiary = async ({ includeGoalsAndProfile = true } = {}) => {
    const activeToken = tokenRef.current;
    if (!activeToken) throw new Error('Sign in before importing local diary data.');
    const payload = getGuestLocalImportPayload();
    const res = await fetch(resolveApiUrl('/api/account/import'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeToken}`,
      },
      body: JSON.stringify({ ...payload, includeGoalsAndProfile }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Import failed. Your local diary was preserved.');
    }
    revisionRef.current = data.revision || revisionRef.current;
    setActiveAccountScope(user.uid, data.data, syncAccountToServer, { revision: revisionRef.current });
    try {
      localStorage.setItem(`ct_import_handled_${user.uid}`, '1');
    } catch {
      // Ignore storage error
    }
    setShowImportModal(false);
    return data;
  };

  const dismissImportModal = () => {
    if (user?.uid) {
      try {
        localStorage.setItem(`ct_import_handled_${user.uid}`, '1');
      } catch {
        // Ignore storage error
      }
    }
    setShowImportModal(false);
  };

  const openSignIn = (mode = 'signin') => {
    setAuthModalMode(mode);
    setShowAuthModal(true);
  };

  return (
    <AuthCtx.Provider
      value={{
        authConfig,
        user,
        token,
        loading,
        syncStatus,
        lastSyncAt,
        isOnline,
        showAuthModal,
        setShowAuthModal,
        authModalMode,
        openSignIn,
        showImportModal,
        setShowImportModal,
        dismissImportModal,
        signInWithGoogle,
        startPhoneVerification,
        verifyPhoneCode,
        signOut,
        deleteAccount,
        syncNow: flushPendingSync,
        importLocalDiary,
      }}
    >
      {children}
      <div id="ck-recaptcha-container" />
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
