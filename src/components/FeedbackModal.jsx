import { useState, useEffect } from 'react';
import { X, MessageSquare, CheckCircle, AlertCircle, RefreshCw, Mail, Eye, EyeOff } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { submitFeedback } from '../data/api';
import { useAuth } from '../data/auth';
import { resolveEffectiveTheme } from '../data/theme';
import { useToast } from './Toast';
import FoodThumbnail from './FoodThumbnail';

export const FEEDBACK_CATEGORIES = [
  { key: 'feature', label: 'Suggest a feature' },
  { key: 'bug', label: 'Report a bug' },
  { key: 'incorrect_food', label: 'Report incorrect food' },
];

export function getAppVersionLabel() {
  return import.meta.env.VITE_APP_VERSION || '1.0.0';
}

export function getSafePlatformSummary() {
  if (typeof navigator === 'undefined') return 'Unknown platform';
  if (Capacitor.isNativePlatform()) {
    return `Android Capacitor (${Capacitor.getPlatform()})`;
  }
  const plat = navigator.userAgentData?.platform || navigator.platform || 'Web';
  return `Web (${plat})`;
}

export default function FeedbackModal({
  open = true,
  initialCategory = 'feature',
  initialFood = null,
  supportEmail = 'support@caloriekerala.app',
  onSubmitted,
  onClose,
}) {
  const { token, authConfig } = useAuth();
  const [category, setCategory] = useState(initialCategory);
  const [message, setMessage] = useState('');
  const [replyEmail, setReplyEmail] = useState('');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(initialCategory === 'bug');
  const [showPreview, setShowPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory || 'feature');
    setIncludeDiagnostics(initialCategory === 'bug');
    setError('');
    setReceipt(null);
  }, [open, initialCategory, initialFood?.id, initialFood?.foodId, initialFood?.name]);

  if (!open) return null;

  const resolvedSupportEmail = authConfig?.supportEmail || supportEmail || 'support@caloriekerala.app';
  const bugContext = {
    appVersion: getAppVersionLabel(),
    platform: getSafePlatformSummary(),
    theme: resolveEffectiveTheme(),
    screen: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
  };

  const showDiagnostics = category === 'bug' || includeDiagnostics;

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return;
    setError('');

    const cleanMsg = message.trim();
    if (cleanMsg.length < 8) {
      setError('Please describe your feedback in at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFeedback({
        category,
        message: cleanMsg,
        replyEmail: replyEmail.trim(),
        foodId: category === 'incorrect_food' && initialFood ? (initialFood.foodId || initialFood.id || null) : null,
        foodName: category === 'incorrect_food' && initialFood ? initialFood.name : null,
        foodSource: category === 'incorrect_food' && initialFood ? (initialFood.sourceLabel || initialFood.source || null) : null,
        context: showDiagnostics ? bugContext : null,
        includeDiagnostics: showDiagnostics,
        website: websiteHoneypot,
        authToken: token,
      });

      onSubmitted?.({
        food: initialFood,
        category,
        message: cleanMsg,
        submission: res.submission,
      });
      setReceipt(res.submission);
      toast('Feedback sent — thank you!', 'success');
    } catch (err) {
      // Preserve draft so user can retry or email support
      setError(err.message || 'Could not submit feedback right now. Your draft is preserved.');
    } finally {
      setSubmitting(false);
    }
  };

  const mailtoSubject = encodeURIComponent(
    `[Kcals Feedback · ${category}]${initialFood?.name ? ` ${initialFood.name}` : ''}`
  );
  const mailtoBody = encodeURIComponent(
    `${message.trim()}\n\n---\nVersion: ${bugContext.appVersion}\nPlatform: ${bugContext.platform}`
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title" onClick={onClose}>
      <div className="modal ck-step-enter" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 id="feedback-modal-title" className="modal-title" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MessageSquare size={18} color="var(--accent-green)" aria-hidden="true" />
            Send Feedback
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close feedback modal">
            <X size={18} />
          </button>
        </div>

        {receipt ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--accent-kerala-glow)', border: '1px solid rgba(34, 197, 94, 0.35)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--accent-green)' }}>
                <CheckCircle size={18} aria-hidden="true" /> Feedback received
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-primary)', marginTop: 6 }}>
                Reference ID: <code>{receipt.id}</code> · Status: <strong>{receipt.status}</strong>
              </p>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                Thank you for helping improve Kcals.
              </p>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setMessage('');
                  setReceipt(null);
                }}
              >
                Send Another
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {initialFood && category === 'incorrect_food' && (
              <div style={{ padding: '10px 12px', background: 'var(--bg-700)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 10 }}>
                <FoodThumbnail food={initialFood} size={44} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{initialFood.name}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 2 }}>
                    Source: {initialFood.sourceLabel || initialFood.source || 'Local database'} · Base: {initialFood.calories ?? 'Unknown'} kcal
                  </div>
                </div>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="feedback-category" className="form-label">Category *</label>
              <select
                id="feedback-category"
                className="form-select"
                value={category}
                onChange={(e) => {
                  const next = e.target.value;
                  setCategory(next);
                  setIncludeDiagnostics(next === 'bug');
                }}
              >
                {FEEDBACK_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="feedback-message" className="form-label">Message *</label>
              <textarea
                id="feedback-message"
                className="form-input"
                rows={4}
                required
                minLength={8}
                maxLength={2000}
                placeholder={
                  category === 'incorrect_food'
                    ? 'Tell us what needs fixing (e.g. calories per piece, portion weight, or Malayalam name)...'
                    : category === 'bug'
                      ? 'What happened and what steps led up to it?'
                      : 'What feature or Kerala dish would make Kcals more helpful?'
                }
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                style={{ resize: 'vertical', minHeight: 92 }}
              />
            </div>

            <div className="form-group">
              <label htmlFor="feedback-email" className="form-label">Reply email (optional)</label>
              <input
                id="feedback-email"
                type="email"
                className="form-input"
                placeholder="you@example.com (only if you want a reply)"
                value={replyEmail}
                onChange={(e) => setReplyEmail(e.target.value)}
              />
            </div>

            {/* Honeypot anti-spam field kept hidden from human users */}
            <div style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }} aria-hidden="true">
              <label htmlFor="feedback-website">Leave blank</label>
              <input
                id="feedback-website"
                tabIndex={-1}
                autoComplete="off"
                value={websiteHoneypot}
                onChange={(e) => setWebsiteHoneypot(e.target.value)}
              />
            </div>

            {/* Explicit Diagnostics & Privacy Disclosure */}
            <div style={{ padding: '10px 12px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={showDiagnostics}
                    onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: 'var(--accent-green)' }}
                  />
                  Include app version &amp; platform {category === 'bug' ? '(recommended for bugs)' : '(optional)'}
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ minHeight: 30, padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setShowPreview((p) => !p)}
                >
                  {showPreview ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
                  {showPreview ? 'Hide preview' : 'Preview context'}
                </button>
              </div>
              <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>
                Diary entries, photos, weight logs, and API keys are never included automatically.
              </div>
              {showPreview && (
                <pre style={{ marginTop: 8, padding: 8, background: 'var(--bg-800)', borderRadius: 6, fontSize: 11, overflowX: 'auto', color: 'var(--text-secondary)' }}>
                  {JSON.stringify(
                    showDiagnostics
                      ? { category, ...bugContext, ...(category === 'incorrect_food' && initialFood ? { foodName: initialFood.name, foodId: initialFood.foodId || initialFood.id } : {}) }
                      : { category, diagnostics: 'excluded' },
                    null,
                    2
                  )}
                </pre>
              )}
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(220, 38, 38, 0.12)',
                  border: '1px solid rgba(220, 38, 38, 0.35)',
                  color: 'var(--danger-text)',
                  fontSize: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleSubmit} disabled={submitting}>
                    <RefreshCw size={13} aria-hidden="true" /> Retry Send
                  </button>
                  <a
                    href={`mailto:${resolvedSupportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
                    className="btn btn-secondary btn-sm"
                  >
                    <Mail size={13} aria-hidden="true" /> Email {resolvedSupportEmail}
                  </a>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
              <a
                href={`mailto:${resolvedSupportEmail}?subject=${mailtoSubject}`}
                style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'underline' }}
              >
                Support: {resolvedSupportEmail}
              </a>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting || !message.trim()}>
                  {submitting ? 'Sending...' : 'Send Feedback'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
