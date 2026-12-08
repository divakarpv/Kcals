import { useState, useEffect, useRef } from 'react';
import {
  X, Smartphone, Mail, ShieldAlert, ArrowLeft, RefreshCw,
  CheckCircle, Download, AlertCircle
} from 'lucide-react';
import { useAuth } from '../data/auth';
import { getGuestLocalImportPreview } from '../data/storage';
import { useToast } from './Toast';

const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+65', label: 'Singapore (+65)' },
];

export default function AuthModal() {
  const {
    authConfig,
    user,
    showAuthModal,
    setShowAuthModal,
    authModalMode,
    showImportModal,
    dismissImportModal,
    signInWithGoogle,
    startPhoneVerification,
    verifyPhoneCode,
    importLocalDiary,
  } = useAuth();

  const [step, setStep] = useState('choose'); // 'choose' | 'google-dev' | 'phone-enter' | 'phone-otp'
  const [devEmail, setDevEmail] = useState('arjun@gmail.com');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [devHintCode, setDevHintCode] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [includeGoals, setIncludeGoals] = useState(true);
  const otpInputRef = useRef(null);
  const toast = useToast();

  const isLinkMode = authModalMode === 'link' && Boolean(user);

  useEffect(() => {
    if (showAuthModal) {
      setStep('choose');
      setError('');
      setOtp('');
      setChallengeId('');
      setDevHintCode('');
    }
  }, [showAuthModal, authModalMode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'phone-otp') {
      setTimeout(() => otpInputRef.current?.focus(), 60);
    }
  }, [step]);

  const handleGoogleContinue = async (opts = {}) => {
    setError('');
    if (authConfig.devMockActive && !opts.confirmedEmail) {
      setStep('google-dev');
      return;
    }
    setBusy(true);
    try {
      const signed = await signInWithGoogle({
        email: opts.confirmedEmail || devEmail,
        simulateCancel: opts.simulateCancel,
        linkToCurrent: isLinkMode,
      });
      toast(
        isLinkMode
          ? `Linked Google (${signed.email || 'account'})`
          : `Signed in as ${signed.email || signed.name}`,
        'success'
      );
      setShowAuthModal(false);
    } catch (e) {
      setError(e.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async ({ simulateFailure = false, simulateExpired = false } = {}) => {
    setError('');
    setBusy(true);
    try {
      const res = await startPhoneVerification({
        countryCode,
        phoneNumber,
        simulateFailure,
        simulateExpired,
        linkToCurrent: isLinkMode,
      });
      setChallengeId(res.challengeId);
      setDevHintCode(res.devHintCode || '');
      setCooldown(res.cooldownSeconds || 30);
      setOtp('');
      setStep('phone-otp');
      toast(`Verification code sent to ${res.phone}`, 'info');
    } catch (e) {
      setError(e.message || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    if (!otp.trim() || busy) return;
    setError('');
    setBusy(true);
    try {
      const signed = await verifyPhoneCode({
        challengeId,
        code: otp.trim(),
        linkToCurrent: isLinkMode,
      });
      toast(
        isLinkMode
          ? `Linked phone ${signed.phoneNumber || ''}`
          : `Signed in with ${signed.phoneNumber || 'phone'}`,
        'success'
      );
      setShowAuthModal(false);
    } catch (e2) {
      setError(e2.message || 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpPaste = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (digits) {
      e.preventDefault();
      setOtp(digits);
    }
  };

  const handleConfirmImport = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await importLocalDiary({ includeGoalsAndProfile: includeGoals });
      if (res.importedCount === 0 && res.skippedDuplicates > 0) {
        toast(`Already synced (${res.skippedDuplicates} duplicate item(s) skipped)`, 'info');
      } else {
        toast(`Imported ${res.importedCount} item(s) into your account`, 'success');
      }
    } catch (e) {
      setError(e.message || 'Import failed. Local data kept safe.');
    } finally {
      setBusy(false);
    }
  };

  const importPreview = showImportModal ? getGuestLocalImportPreview() : null;

  return (
    <>
      {showAuthModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={() => setShowAuthModal(false)}
        >
          <div className="modal ck-step-enter" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="auth-modal-title" className="modal-title" style={{ marginBottom: 0 }}>
                {isLinkMode ? 'Link Another Sign-In Method' : 'Sign in to Kcals'}
              </h2>
              <button type="button" className="btn-icon" onClick={() => setShowAuthModal(false)} aria-label="Close sign-in modal">
                <X size={18} />
              </button>
            </div>

            {/* Clear Production Unavailable state when Firebase isn't configured in production */}
            {authConfig.checked && !authConfig.authAvailable && (
              <div
                role="status"
                style={{
                  padding: '12px 14px',
                  marginBottom: 14,
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(220, 38, 38, 0.1)',
                  border: '1px solid rgba(220, 38, 38, 0.3)',
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, color: 'var(--danger-text)' }}>
                  <ShieldAlert size={16} aria-hidden="true" /> Cloud Sign-In Unavailable
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                  {authConfig.unavailableReason || 'Account sign-in is temporarily unavailable in this deployment.'}
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  Your diary, food search, meal planner, and exports continue working locally on this device.
                </p>
              </div>
            )}

            {/* Obvious dev setup warning when Firebase isn't configured in dev */}
            {authConfig.devMockActive && (
              <div
                style={{
                  padding: '10px 12px',
                  marginBottom: 14,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-saffron-glow)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  fontSize: 12,
                  color: 'var(--text-primary)',
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <ShieldAlert size={16} color="var(--accent-saffron)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                  <div>
                    <strong>Development Mock Auth active:</strong> Firebase credentials are not configured ({authConfig.missingVars?.join(', ') || 'VITE_FIREBASE_*'}). Server still enforces bearer tokens and account isolation locally.
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  marginBottom: 12,
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(220, 38, 38, 0.12)',
                  border: '1px solid rgba(220, 38, 38, 0.35)',
                  color: 'var(--danger-text)',
                  fontSize: 13,
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {step === 'choose' && (
              <div className="ck-step-enter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  {isLinkMode
                    ? 'Verify another sign-in method while signed in so your diary remains under one account.'
                    : 'Keep your diary isolated to your account, or continue using your local diary without signing in.'}
                </p>

                {(!authConfig.checked || authConfig.authAvailable) && (!isLinkMode || !user?.linkedMethods?.includes('google')) && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => handleGoogleContinue()}
                    disabled={busy}
                  >
                    <Mail size={17} aria-hidden="true" /> Continue with Google
                  </button>
                )}

                {(!authConfig.checked || authConfig.authAvailable) && (!isLinkMode || !user?.linkedMethods?.includes('phone')) && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => { setError(''); setStep('phone-enter'); }}
                    disabled={busy}
                  >
                    <Smartphone size={17} aria-hidden="true" /> Continue with phone
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: 4 }}
                  onClick={() => setShowAuthModal(false)}
                >
                  Cancel · Keep using local diary
                </button>
              </div>
            )}

            {step === 'google-dev' && (
              <form
                className="ck-step-enter"
                onSubmit={(e) => { e.preventDefault(); handleGoogleContinue({ confirmedEmail: devEmail }); }}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div className="form-group">
                  <label htmlFor="dev-google-email" className="form-label">Google account email (dev preview)</label>
                  <input
                    id="dev-google-email"
                    type="email"
                    required
                    className="form-input"
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                    autoFocus
                  />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy}>
                    {busy ? 'Signing in...' : 'Continue with Google'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleGoogleContinue({ confirmedEmail: devEmail, simulateCancel: true })}
                    disabled={busy}
                  >
                    Cancel Sign-In
                  </button>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep('choose')}>
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
              </form>
            )}

            {step === 'phone-enter' && (
              <form
                className="ck-step-enter"
                onSubmit={(e) => { e.preventDefault(); handleSendOtp(); }}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div className="form-group">
                  <label htmlFor="auth-country-code" className="form-label">Country code</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select
                      aria-label="Country preset"
                      className="form-select"
                      style={{ width: 150 }}
                      value={COUNTRY_CODES.some((c) => c.code === countryCode) ? countryCode : 'custom'}
                      onChange={(e) => {
                        if (e.target.value !== 'custom') setCountryCode(e.target.value);
                      }}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                      <option value="custom">Custom</option>
                    </select>
                    <input
                      id="auth-country-code"
                      aria-label="Editable country calling code"
                      className="form-input"
                      style={{ width: 88, textAlign: 'center', fontWeight: 700 }}
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="auth-phone-number" className="form-label">Mobile number</label>
                  <input
                    id="auth-phone-number"
                    type="tel"
                    inputMode="tel"
                    required
                    className="form-input"
                    placeholder="9876543210"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    autoFocus
                  />
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    We&apos;ll send a 6-digit SMS verification code.
                  </span>
                </div>

                <button type="submit" className="btn btn-primary" disabled={busy || !phoneNumber.trim()}>
                  {busy ? 'Sending code...' : 'Send Verification Code'}
                </button>

                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep('choose')}>
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
              </form>
            )}

            {step === 'phone-otp' && (
              <form className="ck-step-enter" onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Enter the 6-digit code sent to <strong>{countryCode} {phoneNumber}</strong>
                </div>

                {devHintCode && (
                  <div style={{ padding: '8px 10px', background: 'var(--bg-700)', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-secondary)' }}>
                    Dev SMS test code: <strong style={{ color: 'var(--accent-green)' }}>{devHintCode}</strong> (paste or type below)
                  </div>
                )}

                <div className="form-group">
                  <label htmlFor="auth-otp-input" className="form-label">Verification code</label>
                  <input
                    ref={otpInputRef}
                    id="auth-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    className="form-input"
                    style={{ textAlign: 'center', fontSize: 20, letterSpacing: 6, fontWeight: 700 }}
                    placeholder="••••••"
                    value={otp}
                    onPaste={handleOtpPaste}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>

                <button type="submit" className="btn btn-primary" disabled={busy || otp.length < 6}>
                  {busy ? 'Verifying...' : 'Verify & Continue'}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => { setError(''); setStep('phone-enter'); }}
                  >
                    Change number
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={cooldown > 0 || busy}
                    onClick={() => handleSendOtp()}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Local Diary Import Modal after signing in */}
      {showImportModal && user && importPreview && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-diary-title"
          onClick={dismissImportModal}
        >
          <div className="modal ck-step-enter" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="import-diary-title" className="modal-title" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Download size={18} color="var(--accent-green)" aria-hidden="true" />
                Import Local Diary?
              </h2>
              <button type="button" className="btn-icon" onClick={dismissImportModal} aria-label="Close import dialog">
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              This device has local data. Preview what will transfer into <strong>{user.email || user.phoneNumber}</strong> (duplicate imports are automatically prevented, and local data is preserved if import fails):
            </p>

            <div style={{ padding: 12, background: 'var(--bg-700)', borderRadius: 'var(--radius-md)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              <div>• Food diary entries: <strong>{importPreview.foodCount}</strong></div>
              <div>• Weight log entries: <strong>{importPreview.weightCount}</strong></div>
              <div>• Saved repeat meals: <strong>{importPreview.savedMealCount}</strong></div>
              <div>• Meal planner entries: <strong>{importPreview.mealPlanCount}</strong></div>
              <div>• Favorites: <strong>{importPreview.favoriteCount}</strong></div>
              <div>• Saved goals &amp; profile: <strong>{importPreview.hasGoals ? 'Yes' : 'No'}</strong></div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeGoals}
                onChange={(e) => setIncludeGoals(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: 'var(--accent-green)' }}
              />
              Also import my local calorie/macro goals and profile
            </label>

            {error && (
              <div role="alert" style={{ padding: 10, marginBottom: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(220,38,38,0.12)', color: 'var(--danger-text)', fontSize: 12 }}>
                {error}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={dismissImportModal}>
                Keep Separate
              </button>
              <button type="button" className="btn btn-primary" onClick={handleConfirmImport} disabled={busy}>
                <CheckCircle size={16} aria-hidden="true" />
                {busy ? 'Importing...' : 'Import to Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
