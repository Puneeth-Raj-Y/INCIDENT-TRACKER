import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { requestOtp, verifyOtp } from '../api/auth.js';
import { consumeSessionExpired } from '../auth/tokenStore.js';
import ErrorMessage from '../components/ErrorMessage.jsx';

const OTP_TTL_SECONDS = 120; // cosmetic mirror of the server's OTP_TTL_SECONDS
const RESEND_COOLDOWN_SECONDS = 30;

function formatClock(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// Two-step OTP login:
//   Step 1: loginId + "Send OTP"  -> server issues a 6-digit code
//   Step 2: OTP entry with a COSMETIC 2:00 countdown (the server is the
//           authority — it enforces the real expiry), Verify, and Resend
//           respecting the server's 30s cooldown.
// In dev mode (server returns devOtp) the code is shown in a clearly
// labelled hint — a stand-in for email/SMS delivery.
export default function LoginPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loginId, setLoginId] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState(null);

  const [otpSecondsLeft, setOtpSecondsLeft] = useState(OTP_TTL_SECONDS);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);

  const [error, setError] = useState(null);
  const [fieldError, setFieldError] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const timerRef = useRef(null);

  // E4: if we arrived here because a protected call got a 401 (session
  // expired), the interceptor/App validation flagged it — show the notice
  // once, then clear it so a plain visit to /login doesn't repeat it.
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  useEffect(() => {
    if (consumeSessionExpired()) {
      setSessionExpiredNotice(true);
    }
  }, []);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  // Drives both countdowns while on step 2; cleaned up on unmount / step change.
  useEffect(() => {
    if (step !== 2) return undefined;

    timerRef.current = setInterval(() => {
      setOtpSecondsLeft((prev) => Math.max(0, prev - 1));
      setResendSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return stopTimer;
  }, [step]);

  const otpExpired = step === 2 && otpSecondsLeft <= 0;
  const resendDisabled = sending || resendSecondsLeft > 0;

  async function handleSendOtp(event) {
    if (event) event.preventDefault();
    const normalized = loginId.trim().toLowerCase();

    if (!normalized) {
      setFieldError('Login ID is required');
      return;
    }
    setFieldError('');
    setError(null);
    setSending(true);
    try {
      const data = await requestOtp({ loginId: normalized });
      setDevOtp(data && data.devOtp ? data.devOtp : null);
      setOtp('');
      setOtpSecondsLeft(OTP_TTL_SECONDS);
      setResendSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setStep(2);
    } catch (err) {
      setError(err);
    } finally {
      setSending(false);
    }
  }

  async function handleVerify(event) {
    event.preventDefault();

    const code = otp.trim();
    if (!code) {
      setFieldError('Enter the 6-digit code');
      return;
    }
    if (code.length !== 6) {
      setFieldError('The code is 6 digits');
      return;
    }

    setFieldError('');
    setError(null);
    setVerifying(true);
    try {
      // verifyOtp stores the JWT (see api/auth.js) on success.
      await verifyOtp({ loginId: loginId.trim().toLowerCase(), otp: code });
      stopTimer();
      navigate('/');
    } catch (err) {
      // Wrong OTP / attempts left / locked / expired / backend-down — all
      // shown verbatim from the server via ErrorMessage.
      setError(err);
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">Log in</h1>

      {sessionExpiredNotice && (
        <div className="error-banner" role="alert">
          Session expired, please log in again.
        </div>
      )}

      {error && <ErrorMessage error={error} />}

      {step === 1 ? (
        <form onSubmit={handleSendOtp} noValidate>
          <div className="field" style={{ marginBottom: 14, maxWidth: 360 }}>
            <label htmlFor="login-id">Login ID *</label>
            <input
              id="login-id"
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="e.g. alice01"
              autoComplete="username"
            />
            {fieldError && <div className="form-error">{fieldError}</div>}
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={sending}>
              {sending ? 'Sending…' : 'Send OTP'}
            </button>
          </div>

          <p style={{ marginTop: 18 }}>
            No account yet? <Link to="/register">Register</Link>
          </p>
        </form>
      ) : (
        <form onSubmit={handleVerify} noValidate>
          <p>
            We sent a 6-digit code for <strong>{loginId.trim().toLowerCase()}</strong>.
          </p>

          {devOtp && (
            <div className="dev-otp-hint" role="note">
              Development mode — no email is configured, so the code is shown
              here instead of being emailed: <strong>{devOtp}</strong>
            </div>
          )}

          <div className="field" style={{ marginBottom: 10, maxWidth: 360 }}>
            <label htmlFor="otp-code">One-time code *</label>
            <input
              id="otp-code"
              className="otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
            />
            {fieldError && <div className="form-error">{fieldError}</div>}
          </div>

          <div className="countdown" aria-live="polite">
            {otpExpired ? (
              <span>OTP expired, request a new one.</span>
            ) : (
              <span>Code expires in {formatClock(otpSecondsLeft)}</span>
            )}
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={verifying || otpExpired}
            >
              {verifying ? 'Verifying…' : 'Verify'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleSendOtp}
              disabled={resendDisabled}
            >
              {resendSecondsLeft > 0
                ? `Resend code (${formatClock(resendSecondsLeft)})`
                : 'Resend code'}
            </button>
          </div>

          <p style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                stopTimer();
                setStep(1);
                setError(null);
                setFieldError('');
                setDevOtp(null);
              }}
            >
              Use a different login ID
            </button>
          </p>
        </form>
      )}
    </div>
  );
}
