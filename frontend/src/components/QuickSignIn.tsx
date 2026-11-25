// "Continue with Google" and "Sign in with fingerprint, face or device lock" for the sign-in and sign-up pages.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { api } from '@/api/client';
import { useAuth } from '@/auth';

declare global {
  interface Window { google?: any }
}

let gsiLoading: Promise<void> | null = null;
/** Load Google Identity Services once. */
function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiLoading) {
    gsiLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gsiLoading = null; reject(new Error('Could not load Google sign-in')); };
      document.head.appendChild(s);
    });
  }
  return gsiLoading;
}

/** Google's own button. Existing users are signed in; new emails go to the sign-up form with the email already confirmed. */
export function GoogleButton({ clientId, text = 'continue_with', onError }: any) {
  const ref = useRef<HTMLDivElement>(null);
  const { startSession } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    let cancelled = false;
    loadGsi().then(() => {
      if (cancelled || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        callback: async ({ credential }) => {
          try {
            const r = await api.post('/auth/google', { credential });
            if (r.signup) { navigate('/signup', { state: { google: r } }); return; }
            startSession(r);
            navigate('/');
          } catch (err) { onError?.(err); }
        },
      });
      const width = Math.min(400, Math.max(220, ref.current.offsetWidth || 320));
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', text, shape: 'rectangular', width, logo_alignment: 'center' });
    }).catch((err) => onError?.(err));
    return () => { cancelled = true; };
  }, [clientId, text]);
  return <div ref={ref} className="google-btn" />;
}

/** Sign in with a passkey saved on this device (fingerprint, face, PIN or screen lock). */
export function PasskeyButton({ onError }: any) {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!browserSupportsWebAuthn()) return null;
  const go = async () => {
    setBusy(true); onError?.(null);
    try {
      const { options, token } = await api.post('/auth/passkey/login/options', {});
      let response;
      try {
        response = await startAuthentication({ optionsJSON: options });
      } catch (err) {
        // The person closed the fingerprint / face prompt: not an error worth showing.
        if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
        throw new Error('This device could not use a passkey. Sign in with your password instead.');
      }
      startSession(await api.post('/auth/passkey/login/verify', { token, response }));
      navigate('/');
    } catch (err) { onError?.(err); } finally { setBusy(false); }
  };
  return (
    <button type="button" className="btn passkey-btn" disabled={busy} onClick={go}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M12 11v3a7 7 0 0 1-1 3.6M8.2 9.3A4 4 0 0 1 16 11v1.5M5.7 13.5A6.5 6.5 0 0 1 12 4.5a6.5 6.5 0 0 1 6.4 5.3M18.5 14.5a12 12 0 0 1-.9 3.6M8.5 19.5a9 9 0 0 0 .9-2M15 18.8c.3-.6.5-1.3.6-2" />
      </svg>
      {busy ? 'Waiting for your device…' : 'Sign in with fingerprint, face or device lock'}
    </button>
  );
}

/** The quick sign-in options with an "or" divider; renders nothing when none are available. */
export function QuickSignIn({ googleClientId, passkey = true, googleText, onError }: any) {
  const showPasskey = passkey && browserSupportsWebAuthn();
  if (!googleClientId && !showPasskey) return null;
  return (
    <div className="stack quick-signin">
      <div className="or-divider"><span>or</span></div>
      {googleClientId && <GoogleButton clientId={googleClientId} text={googleText} onError={onError} />}
      {showPasskey && <PasskeyButton onError={onError} />}
    </div>
  );
}
