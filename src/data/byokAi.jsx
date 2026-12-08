import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  connectAiCoachSession,
  disconnectAiCoachSession,
  testAiCoachConnection,
  updateAiCoachSession,
} from './api';
import { useAuth } from './auth';

const ByokAiCtx = createContext(null);

const DISCONNECTED_STATE = {
  connected: false,
  provider: null,
  providerLabel: '',
  model: '',
  baseUrl: null,
  keyHint: '',
  expiresAt: null,
};

export function ByokAiProvider({ children }) {
  const { user, token: authToken } = useAuth();
  const scopeUid = user?.uid || 'guest';

  // Session token & connection metadata live ONLY in memory (never localStorage/sessionStorage/URL)
  const [coachToken, setCoachToken] = useState(null);
  const [connection, setConnection] = useState(DISCONNECTED_STATE);

  const sessionRef = useRef({ coachToken: null, authToken: null, scopeUid: 'guest' });
  sessionRef.current = { coachToken, authToken, scopeUid };

  // Isolate BYOK sessions across account switches and sign-out
  const prevScopeRef = useRef({ scopeUid, authToken, coachToken });
  useEffect(() => {
    const prev = prevScopeRef.current;
    if (prev.scopeUid !== scopeUid) {
      if (prev.coachToken) {
        disconnectAiCoachSession({ coachToken: prev.coachToken, authToken: prev.authToken });
      }
      setCoachToken(null);
      setConnection(DISCONNECTED_STATE);
    }
    prevScopeRef.current = { scopeUid, authToken, coachToken };
  }, [scopeUid, authToken, coachToken]);

  // Clear local connection state automatically on session expiry
  useEffect(() => {
    if (!connection.connected || !connection.expiresAt) return undefined;
    const msLeft = new Date(connection.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      setCoachToken(null);
      setConnection(DISCONNECTED_STATE);
      return undefined;
    }
    const timer = setTimeout(() => {
      setCoachToken(null);
      setConnection(DISCONNECTED_STATE);
    }, msLeft);
    return () => clearTimeout(timer);
  }, [connection.connected, connection.expiresAt]);

  const testConnection = useCallback(async ({ provider, apiKey, model, baseUrl, useExistingSession = false }) => {
    return await testAiCoachConnection({
      provider,
      apiKey,
      model,
      baseUrl,
      coachToken: sessionRef.current.coachToken,
      authToken: sessionRef.current.authToken,
      useExistingSession,
    });
  }, []);

  const connectProvider = useCallback(async ({ provider, apiKey, model, baseUrl, verify = true }) => {
    const oldToken = sessionRef.current.coachToken;
    const res = await connectAiCoachSession({
      provider,
      apiKey,
      model,
      baseUrl,
      authToken: sessionRef.current.authToken,
      verify,
    });
    if (oldToken && oldToken !== res.sessionToken) {
      disconnectAiCoachSession({ coachToken: oldToken, authToken: sessionRef.current.authToken });
    }
    setCoachToken(res.sessionToken);
    setConnection({
      connected: true,
      provider: res.provider,
      providerLabel: res.providerLabel,
      model: res.model,
      baseUrl: res.baseUrl || null,
      keyHint: res.keyHint || '••••',
      expiresAt: res.expiresAt || null,
    });
    return res;
  }, []);

  const switchModel = useCallback(async (nextModel) => {
    const activeToken = sessionRef.current.coachToken;
    if (!activeToken) throw new Error('Connect an AI provider first.');
    const meta = await updateAiCoachSession({
      coachToken: activeToken,
      authToken: sessionRef.current.authToken,
      model: nextModel,
    });
    setConnection((prev) => ({
      ...prev,
      model: meta.model,
      keyHint: meta.keyHint || prev.keyHint,
    }));
    return meta;
  }, []);

  const replaceApiKey = useCallback(async (nextApiKey) => {
    const activeToken = sessionRef.current.coachToken;
    if (!activeToken) throw new Error('Connect an AI provider first.');
    const meta = await updateAiCoachSession({
      coachToken: activeToken,
      authToken: sessionRef.current.authToken,
      apiKey: nextApiKey,
    });
    setConnection((prev) => ({
      ...prev,
      keyHint: meta.keyHint || prev.keyHint,
    }));
    return meta;
  }, []);

  const disconnect = useCallback(async () => {
    const activeToken = sessionRef.current.coachToken;
    setCoachToken(null);
    setConnection(DISCONNECTED_STATE);
    if (activeToken) {
      await disconnectAiCoachSession({
        coachToken: activeToken,
        authToken: sessionRef.current.authToken,
      });
    }
  }, []);

  const handleSessionError = useCallback((err) => {
    if (err?.status === 401 || err?.status === 403) {
      setCoachToken(null);
      setConnection(DISCONNECTED_STATE);
    }
  }, []);

  return (
    <ByokAiCtx.Provider
      value={{
        coachToken,
        connection,
        isConnected: Boolean(coachToken && connection.connected),
        testConnection,
        connectProvider,
        switchModel,
        replaceApiKey,
        disconnect,
        handleSessionError,
      }}
    >
      {children}
    </ByokAiCtx.Provider>
  );
}

export const useByokAi = () => useContext(ByokAiCtx);
