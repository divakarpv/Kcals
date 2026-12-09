import { useState } from 'react';
import { Shield, Trash2, FileText, ArrowLeft, CheckCircle, AlertCircle, Mail } from 'lucide-react';
import { submitPublicDeletionRequest } from '../data/api';
import { useAuth } from '../data/auth';

export function PrivacyPolicyPage({ onBack, onOpenDelete, supportEmail = 'support@caloriekerala.app' }) {
  return (
    <div className="page" style={{ maxWidth: 780 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={22} color="var(--accent-green)" aria-hidden="true" /> Privacy Policy
          </h1>
          <p className="page-subtitle">Last updated: December 6, 2026 · Kcals Nutrition Tracker</p>
        </div>
        {onBack && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden="true" /> Back to App
          </button>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 14, lineHeight: 1.6 }}>
        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>1. What stays on your device</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            When using Guest / Local mode without signing in, your food diary, goals, weight entries, steps, saved meals, favorites, and preferences are stored only in your browser or Android WebView storage (<code>localStorage</code>) on your device and are never uploaded automatically.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>2. What syncs when you sign in</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            If you sign in with Google or Phone OTP via Firebase Authentication, Kcals stores your account identifier (email/phone) and synced diary data (food logs, meal plans, weight log, steps, goals, and saved meals) on our encrypted HTTPS server database so you can access your data across devices.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>3. What goes to AI providers</h2>
          <ul style={{ paddingLeft: 18, color: 'var(--text-secondary)', listStyle: 'disc' }}>
            <li><strong>BYOK AI Coach:</strong> Uses only the API key and provider you connect for your active session (Gemini, OpenAI, Anthropic, or allowlisted OpenAI-compatible hosts). Minimized nutrition/goal context is shared only when you enable the context toggle. API keys are held in server-sealed session tokens and never written to browser storage or server logs.</li>
            <li><strong>Photo Scan:</strong> Disabled on public deployments unless enabled with upload limits and clear consent. When enabled and confirmed, only the single meal image you pick is forwarded for estimation and is not stored permanently.</li>
          </ul>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>4. Error logs, feedback &amp; data retention</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Server error logs exclude food diary contents, meal photos, and API keys. Optional feedback submissions store only the category, message, optional reply email, and optional version/platform metadata you preview before sending.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>5. Export, deletion &amp; backups</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            You can export a full JSON backup or CSV diary anytime in Settings. Deleting your account removes live server account data immediately and clears local account caches on the current device. Encrypted disaster-recovery database backups expire automatically within 30 days.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {onOpenDelete && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenDelete}>
                <Trash2 size={14} aria-hidden="true" /> Request Account Deletion
              </button>
            )}
            <a href={`mailto:${supportEmail}`} className="btn btn-secondary btn-sm">
              <Mail size={14} aria-hidden="true" /> Contact {supportEmail}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}

export function TermsPage({ onBack, supportEmail = 'support@caloriekerala.app' }) {
  return (
    <div className="page" style={{ maxWidth: 780 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={22} color="var(--accent-green)" aria-hidden="true" /> Terms of Use
          </h1>
          <p className="page-subtitle">Kcals Nutrition &amp; Fitness Tracker</p>
        </div>
        {onBack && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden="true" /> Back to App
          </button>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 14, lineHeight: 1.6 }}>
        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>1. Informational Wellness Tool</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Kcals is provided for general nutrition tracking, calorie awareness, and personal meal planning. It is not medical advice, diagnosis, or clinical treatment. Consult a qualified doctor or registered dietitian before starting restrictive diets or managing medical conditions.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>2. Nutrition &amp; Adaptive Estimates</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Food values combine Indian Food Composition Tables (IFCT 2017 / NIN Hyderabad), USDA FoodData Central (CC0 1.0 Public Domain), Canadian Nutrient File (Health Canada, Open Government Licence – Canada), Open Food Facts (ODbL), user entries, and documented homemade recipe estimates. Actual calories and macros vary by recipe, oil, and preparation.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>3. Bring-Your-Own-Key (BYOK) AI Coach</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            When you connect your own AI provider API key, usage and billing occur directly under your account with that third-party AI provider in accordance with their terms.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>4. Contact</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Questions or support requests: <a href={`mailto:${supportEmail}`} style={{ color: 'var(--accent-green)', textDecoration: 'underline' }}>{supportEmail}</a>
          </p>
        </section>
      </div>
    </div>
  );
}

export function DeleteAccountPublicPage({ onBack, onOpenInAppSettings, supportEmail = 'support@caloriekerala.app' }) {
  const { user, authConfig } = useAuth();
  const [contact, setContact] = useState(user?.email || user?.phoneNumber || '');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  const email = authConfig?.supportEmail || supportEmail;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const res = await submitPublicDeletionRequest({ contact, note, website });
      setSubmitted(res);
    } catch (err) {
      setError(err.message || 'Could not submit request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page" style={{ maxWidth: 700 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trash2 size={22} color="var(--danger-text)" aria-hidden="true" /> Delete Account &amp; Data
          </h1>
          <p className="page-subtitle">Public deletion path for web &amp; Google Play compliance</p>
        </div>
        {onBack && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden="true" /> Back to App
          </button>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 14 }}>
        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          You can permanently delete your Kcals account in two ways:
        </p>
        <ul style={{ paddingLeft: 18, color: 'var(--text-secondary)', listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li><strong>Instant In-App Deletion:</strong> Sign in and open <em>Settings → Where Your Data Is Saved → Delete Account Permanently</em>. Live database records delete immediately.</li>
          <li><strong>Public Web Deletion Request:</strong> Even if you already uninstalled the app, submit your account email or phone below. Verified requests are processed within <strong>72 hours</strong>, and encrypted backups expire automatically within <strong>30 days</strong>.</li>
        </ul>

        {user && onOpenInAppSettings && (
          <div style={{ padding: 12, background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>You are currently signed in as <strong>{user.email || user.phoneNumber}</strong>.</span>
            <button type="button" className="btn btn-danger btn-sm" onClick={onOpenInAppSettings}>
              Open Instant Deletion in Settings
            </button>
          </div>
        )}

        {submitted ? (
          <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--accent-kerala-glow)', border: '1px solid rgba(34,197,94,0.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--accent-green)' }}>
              <CheckCircle size={18} aria-hidden="true" /> Deletion request logged
            </div>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Reference ID: <code>{submitted.requestId}</code> · Live account removal completes within 72 hours after ownership verification; rolling backups purge within {submitted.estimatedCompletionDays || 30} days.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-group">
              <label htmlFor="del-contact" className="form-label">Account Email or Phone Number *</label>
              <input
                id="del-contact"
                className="form-input"
                required
                placeholder="Email or +919876543210"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="del-note" className="form-label">Optional note</label>
              <textarea
                id="del-note"
                className="form-input"
                rows={2}
                placeholder="Optional verification details"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }} aria-hidden="true">
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>

            {error && (
              <div role="alert" style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(220,38,38,0.12)', color: 'var(--danger-text)', fontSize: 12, display: 'flex', gap: 6 }}>
                <AlertCircle size={15} aria-hidden="true" /> <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <a href={`mailto:${email}?subject=${encodeURIComponent('Kcals Account Deletion Request')}`} style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'underline' }}>
                Or email {email}
              </a>
              <button type="submit" className="btn btn-danger" disabled={busy || !contact.trim()}>
                {busy ? 'Submitting...' : 'Submit Deletion Request'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
