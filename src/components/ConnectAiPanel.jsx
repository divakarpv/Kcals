import { useState, useEffect } from 'react';
import {
  KeyRound, CheckCircle, AlertCircle, Eye, EyeOff, RefreshCw, Unplug, ShieldCheck, Info
} from 'lucide-react';
import {
  BYOK_PROVIDERS,
  BYOK_PROVIDER_LIST,
  COMPATIBLE_BASE_URL_ALLOWLIST,
} from '../data/aiProvidersCatalog';
import { useByokAi } from '../data/byokAi';
import { useToast } from './Toast';

export default function ConnectAiPanel({ compact = false, onConnected }) {
  const {
    connection,
    isConnected,
    testConnection,
    connectProvider,
    switchModel,
    replaceApiKey,
    disconnect,
  } = useByokAi();
  const toast = useToast();

  const initialProvider = connection.provider || 'gemini';
  const [provider, setProvider] = useState(initialProvider);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(connection.baseUrl || COMPATIBLE_BASE_URL_ALLOWLIST[0].url);
  const [model, setModel] = useState(connection.model || BYOK_PROVIDERS[initialProvider].defaultModel);
  const [customModel, setCustomModel] = useState('');
  const [useCustomModel, setUseCustomModel] = useState(false);

  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [testFeedback, setTestFeedback] = useState(null);
  const [replaceKeyInput, setReplaceKeyInput] = useState('');
  const [showReplaceKey, setShowReplaceKey] = useState(false);

  useEffect(() => {
    if (isConnected && connection.provider) {
      setProvider(connection.provider);
      const list = BYOK_PROVIDERS[connection.provider]?.models || [];
      const inPreset = list.some((m) => m.id === connection.model);
      if (inPreset) {
        setModel(connection.model);
        setUseCustomModel(false);
      } else if (connection.model) {
        setUseCustomModel(true);
        setCustomModel(connection.model);
      }
      if (connection.baseUrl) setBaseUrl(connection.baseUrl);
    }
  }, [isConnected, connection.provider, connection.model, connection.baseUrl]);

  const providerMeta = BYOK_PROVIDERS[provider] || BYOK_PROVIDERS.gemini;
  const effectiveModel = (useCustomModel ? customModel : model).trim();

  const handleProviderPick = (nextId) => {
    setProvider(nextId);
    const meta = BYOK_PROVIDERS[nextId];
    setModel(meta.defaultModel);
    setUseCustomModel(false);
    setCustomModel('');
    setTestFeedback(null);
    if (nextId === 'openai_compatible' && !baseUrl) {
      setBaseUrl(COMPATIBLE_BASE_URL_ALLOWLIST[0].url);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestFeedback(null);
    try {
      const canReuse = !apiKey.trim() && isConnected && connection.provider === provider;
      const res = await testConnection({
        provider,
        apiKey: apiKey.trim(),
        model: effectiveModel,
        baseUrl: provider === 'openai_compatible' ? baseUrl : null,
        useExistingSession: canReuse,
      });
      setTestFeedback({
        ok: true,
        text: `Verified ${res.providerLabel} (${res.model}) — connection ready.`,
      });
    } catch (e) {
      setTestFeedback({
        ok: false,
        text: e.message || 'Connection test failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async (e) => {
    e.preventDefault();
    setConnecting(true);
    setTestFeedback(null);
    try {
      const res = await connectProvider({
        provider,
        apiKey: apiKey.trim(),
        model: effectiveModel,
        baseUrl: provider === 'openai_compatible' ? baseUrl : null,
        verify: true,
      });
      // Immediately wipe raw key from form state after session starts
      setApiKey('');
      setShowKey(false);
      toast(`Connected ${res.providerLabel} (${res.model}) for this session`, 'success');
      onConnected?.(res);
    } catch (e2) {
      setTestFeedback({
        ok: false,
        text: e2.message || 'Could not connect provider.',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleQuickModelSwitch = async (nextModel) => {
    if (!nextModel) return;
    setTestFeedback(null);
    try {
      await switchModel(nextModel);
      toast(`Switched model to ${nextModel}`, 'success');
    } catch (e) {
      setTestFeedback({ ok: false, text: e.message || 'Could not switch model.' });
    }
  };

  const handleReplaceKeySubmit = async (e) => {
    e.preventDefault();
    if (!replaceKeyInput.trim()) return;
    setConnecting(true);
    setTestFeedback(null);
    try {
      await testConnection({
        provider: connection.provider,
        apiKey: replaceKeyInput.trim(),
        model: connection.model,
        baseUrl: connection.baseUrl,
      });
      await replaceApiKey(replaceKeyInput.trim());
      setReplaceKeyInput('');
      setShowReplaceKey(false);
      toast(`Replaced API key for ${connection.providerLabel}`, 'success');
    } catch (err) {
      setTestFeedback({ ok: false, text: err.message || 'Could not verify replacement key.' });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnect();
    setApiKey('');
    setReplaceKeyInput('');
    setTestFeedback(null);
    toast('AI Coach session disconnected and key cleared', 'info');
  };

  return (
    <div className={compact ? 'card card-sm' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Billing & Subscription Notice */}
      <div style={{ padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)', fontSize: 12, color: 'var(--text-secondary)', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <Info size={15} color="var(--accent-saffron)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Bring your own API key:</strong> Usage is billed to your own provider API account. A consumer chat subscription (ChatGPT Plus, Claude Pro, Gemini Advanced) is usually separate from developer API access.
        </div>
      </div>

      {/* Connected Session Summary */}
      {isConnected && (
        <div style={{ padding: '12px 14px', background: 'var(--accent-soft)', border: '1px solid rgba(34, 197, 94, 0.35)', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle size={15} color="var(--accent-green)" aria-hidden="true" />
                Connected: {connection.providerLabel} · {connection.model}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Key: {connection.keyHint} (session-only)
                {connection.baseUrl ? ` · ${connection.baseUrl}` : ''}
                {connection.expiresAt ? ` · Expires ${new Date(connection.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReplaceKey((s) => !s)}>
                <KeyRound size={13} aria-hidden="true" /> {showReplaceKey ? 'Cancel' : 'Replace Key'}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDisconnect}>
                <Unplug size={13} aria-hidden="true" /> Disconnect
              </button>
            </div>
          </div>

          {/* Quick model switch on connected provider */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="byok-quick-model" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Active model:
            </label>
            <select
              id="byok-quick-model"
              className="form-select"
              style={{ minHeight: 36, padding: '4px 10px', fontSize: 13, width: 'auto', minWidth: 210 }}
              value={BYOK_PROVIDERS[connection.provider]?.models.some((m) => m.id === connection.model) ? connection.model : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') handleQuickModelSwitch(e.target.value);
              }}
            >
              {(BYOK_PROVIDERS[connection.provider]?.models || []).map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
              {!(BYOK_PROVIDERS[connection.provider]?.models || []).some((m) => m.id === connection.model) && (
                <option value="__custom__">{connection.model} (custom)</option>
              )}
            </select>
          </div>

          {showReplaceKey && (
            <form onSubmit={handleReplaceKeySubmit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--glass-border)' }}>
              <input
                type="password"
                autoComplete="off"
                className="form-input"
                style={{ flex: 1, minWidth: 180, minHeight: 38 }}
                placeholder={`New ${connection.providerLabel} API key`}
                aria-label="Replacement API key"
                value={replaceKeyInput}
                onChange={(e) => setReplaceKeyInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={connecting || !replaceKeyInput.trim()}>
                {connecting ? 'Updating...' : 'Verify & Replace'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Provider Selector & Connect Form */}
      <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div className="form-label" style={{ marginBottom: 6 }}>
            {isConnected ? 'Switch to another provider' : '1. Choose AI provider'}
          </div>
          <div className="grid-2" style={{ gap: 8 }}>
            {BYOK_PROVIDER_LIST.map((p) => {
              const active = provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleProviderPick(p.id)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: active ? 'var(--accent-soft)' : 'var(--bg-700)',
                    border: `1px solid ${active ? 'var(--accent-green)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, color: active ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                    {p.label}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    {p.needsBaseUrl ? 'Allowlisted HTTPS hosts' : p.endpointLabel.replace('https://', '')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Base URL shown ONLY for OpenAI-compatible */}
        {providerMeta.needsBaseUrl && (
          <div className="form-group">
            <label htmlFor="byok-base-url" className="form-label">Supported HTTPS Base URL (Allowlisted)</label>
            <select
              id="byok-base-url"
              className="form-select"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            >
              {COMPATIBLE_BASE_URL_ALLOWLIST.map((entry) => (
                <option key={entry.url} value={entry.url}>
                  {entry.label} — {entry.url}
                </option>
              ))}
            </select>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Only verified public HTTPS endpoints are enabled until private-network &amp; redirect filtering is active for arbitrary URLs.
            </span>
          </div>
        )}

        <div className="grid-2" style={{ gap: 10 }}>
          {/* Masked API Key Field */}
          <div className="form-group">
            <label htmlFor="byok-api-key" className="form-label">{providerMeta.label} API Key</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="byok-api-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck="false"
                className="form-input"
                style={{ paddingRight: 44 }}
                placeholder={providerMeta.keyPlaceholder}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                style={{ position: 'absolute', right: 2, minWidth: 40, minHeight: 40 }}
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {/* Model Field */}
          <div className="form-group">
            <label htmlFor="byok-model" className="form-label">Model</label>
            <select
              id="byok-model"
              className="form-select"
              value={useCustomModel ? '__custom__' : model}
              onChange={(e) => {
                if (e.target.value === '__custom__') {
                  setUseCustomModel(true);
                  setCustomModel('');
                } else {
                  setUseCustomModel(false);
                  setModel(e.target.value);
                }
              }}
            >
              {providerMeta.models.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
              <option value="__custom__">Enter custom model ID...</option>
            </select>
            {useCustomModel && (
              <input
                aria-label="Custom model ID"
                className="form-input"
                style={{ marginTop: 6 }}
                placeholder="e.g. gpt-4.1 or gemini-2.5-pro"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
              />
            )}
          </div>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldCheck size={14} color="var(--accent-green)" aria-hidden="true" />
          Session-only storage: keys are never written to browser localStorage, URLs, logs, or API responses, and clear automatically on disconnect, sign-out, account switch, or 2h expiry.
        </div>

        {testFeedback && (
          <div
            role="status"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              background: testFeedback.ok ? 'var(--accent-soft)' : 'rgba(248, 113, 113, 0.12)',
              border: `1px solid ${testFeedback.ok ? 'rgba(34, 197, 94, 0.35)' : 'rgba(248, 113, 113, 0.35)'}`,
              color: testFeedback.ok ? 'var(--accent-green)' : 'var(--danger-text)',
              fontSize: 12,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
            }}
          >
            {testFeedback.ok
              ? <CheckCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              : <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
            <span>{testFeedback.text}</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleTest}
            disabled={testing || connecting || (!apiKey.trim() && !(isConnected && connection.provider === provider))}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {testing ? 'Testing...' : 'Test connection'}
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={connecting || testing || !apiKey.trim() || !effectiveModel}
          >
            <KeyRound size={14} aria-hidden="true" />
            {connecting ? 'Connecting...' : 'Connect for this session'}
          </button>
        </div>
      </form>
    </div>
  );
}
