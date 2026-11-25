import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/client';
import { useAuth } from '@/auth';
import { INDIAN_STATES } from '@/lib/format';
import { APP_NAME, APP_TAGLINE, LOGO_SRC } from '@/config/brand';
import { ErrorBox, Field, Input, Select, Spinner } from '@/components/ui';
import { QuickSignIn } from '@/components/QuickSignIn';

function AuthShell({ title, subtitle, children }: any) {
  return (
    <div className="auth-split grid min-h-dvh w-full max-w-[100vw] grid-cols-1 overflow-x-clip lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="auth-pane flex w-full min-w-0 items-center justify-center px-4 py-6 sm:px-7 sm:py-10">
        <div className="auth-card w-full max-w-[420px] min-w-0">
          <div className="auth-brand">
            <img src={LOGO_SRC} alt="" className="h-12 w-auto sm:h-14" />
            <div className="min-w-0">
              <div className="auth-app-name truncate">{APP_NAME}</div>
              <div className="auth-app-tag">{APP_TAGLINE}</div>
            </div>
          </div>
          <h1>{title}</h1>
          {subtitle && <p className="muted" style={{ marginTop: 0 }}>{subtitle}</p>}
          {children}
        </div>
      </div>
      <aside className="auth-hero hidden min-w-0 lg:flex">
        <img src={LOGO_SRC} alt={APP_NAME} />
        <p className="auth-hero-title">{APP_NAME}</p>
        <p className="auth-hero-tag">Stock, sales, purchasing and warehouses — in one place.</p>
      </aside>
    </div>
  );
}

/** Ask the server to email a 6-digit code. Returns the message to show. */
async function requestCode(emailAddr, purpose) {
  const r = await api.post('/auth/otp/request', { email: emailAddr, purpose });
  return r.message;
}

/** Six-digit code box: numbers only, autofills from the SMS/email suggestion on phones. */
function CodeInput({ value, onChange }: any) {
  return (
    <Input value={value} onChange={(v) => onChange(String(v).replace(/\D/g, '').slice(0, 6))} inputMode="numeric"
      autoComplete="one-time-code" placeholder="6-digit code" required minLength={6} maxLength={6} autoFocus />
  );
}

/** "Resend code" with a 30-second wait, matching the email service's cooldown. */
function ResendCode({ onResend }: any) {
  const [wait, setWait] = useState(30);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  return wait > 0
    ? <span className="small faint">Resend code in {wait}s</span>
    : <button type="button" className="btn link small" onClick={async () => { setWait(30); await onResend(); }}>Resend code</button>;
}

export function Login() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ email: '', password: '', code: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ open: false, otp: false, google: null });
  const [mode, setMode] = useState('password');      // 'password' | 'code'
  const [sent, setSent] = useState('');              // message after a code was emailed
  useEffect(() => {
    api.get('/auth/signup-status').then((r) => setStatus({ open: !!r.open, otp: !!r.otp, google: r.google_client_id || null })).catch(() => {});
  }, []);
  const switchMode = (m) => { setMode(m); setSent(''); setError(null); setF((x) => ({ ...x, password: '', code: '' })); };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (mode === 'password') startSession(await api.post('/auth/login', { email: f.email, password: f.password }));
      else if (!sent) { setSent(await requestCode(f.email, 'login')); return; }
      else startSession(await api.post('/auth/login/otp', { email: f.email, code: f.code }));
      navigate('/');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Sign in" subtitle="Sign in to access Rokesh Inventory">
      <form className="stack" onSubmit={submit}>
        <ErrorBox error={error} />
        {status.otp && (
          <div className="segmented" role="tablist" aria-label="Sign-in method">
            <button type="button" role="tab" aria-selected={mode === 'password'} className={mode === 'password' ? 'active' : ''} onClick={() => switchMode('password')}>Password</button>
            <button type="button" role="tab" aria-selected={mode === 'code'} className={mode === 'code' ? 'active' : ''} onClick={() => switchMode('code')}>Email code</button>
          </div>
        )}
        <Field label="Email"><Input type="email" autoComplete="email" required value={f.email} disabled={!!sent} onChange={(v) => setF({ ...f, email: v })} autoFocus /></Field>
        {mode === 'password' && (
          <Field label="Password"><Input type="password" autoComplete="current-password" required value={f.password} onChange={(v) => setF({ ...f, password: v })} /></Field>
        )}
        {mode === 'code' && sent && (
          <>
            <div className="info-box small">{sent}</div>
            <Field label="Code from the email"><CodeInput value={f.code} onChange={(v) => setF({ ...f, code: v })} /></Field>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn link small" onClick={() => { setSent(''); setF({ ...f, code: '' }); }}>Use a different email</button>
              <ResendCode onResend={async () => { try { setSent(await requestCode(f.email, 'login')); } catch (err) { setError(err); } }} />
            </div>
          </>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'password' ? 'Sign in' : sent ? 'Verify and sign in' : 'Email me a code'}
        </button>
        <QuickSignIn googleClientId={status.google} onError={setError} />
        {status.otp && <div className="small center"><Link to="/forgot-password">Forgot password?</Link></div>}
        {status.open && <div className="small muted center">New here? <Link to="/signup">Create an organization</Link></div>}
        <div className="small muted center"><Link to="/pricing">Pricing</Link> · <Link to="/support">Support</Link></div>
        {!status.otp && <div className="small faint center">Forgot your password? Ask your administrator for a password reset link (Settings → Users).</div>}
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ email: '', code: '', password: '' });
  const [sent, setSent] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (!sent) { setSent(await requestCode(f.email, 'reset')); return; }
      startSession(await api.post('/auth/password/reset', f));
      navigate('/');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Reset your password" subtitle={sent ? 'Enter the code from the email and choose a new password.' : 'We will email you a 6-digit code.'}>
      <form className="stack" onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="Email"><Input type="email" autoComplete="email" required value={f.email} disabled={!!sent} onChange={(v) => setF({ ...f, email: v })} autoFocus={!sent} /></Field>
        {sent && (
          <>
            <div className="info-box small">{sent}</div>
            <Field label="Code from the email"><CodeInput value={f.code} onChange={(v) => setF({ ...f, code: v })} /></Field>
            <Field label="New password" hint="At least 8 characters"><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(v) => setF({ ...f, password: v })} /></Field>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <ResendCode onResend={async () => { try { setSent(await requestCode(f.email, 'reset')); } catch (err) { setError(err); } }} />
            </div>
          </>
        )}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : sent ? 'Save password and sign in' : 'Email me a code'}</button>
        <div className="small muted center"><Link to="/login">Back to sign in</Link></div>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ organization_name: '', name: '', email: '', password: '', country: 'India', state: 'Tamil Nadu', currency: 'INR', timezone: 'Asia/Kolkata' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState(null);
  const [otp, setOtp] = useState(false);
  const [sent, setSent] = useState('');
  const [code, setCode] = useState('');
  const [googleId, setGoogleId] = useState(null);
  // Arriving from "Continue with Google" with a new email: the address is already confirmed by Google.
  const google = (useLocation().state as any)?.google || null;
  useEffect(() => {
    if (google) setF((x) => ({ ...x, email: google.email, name: x.name || google.name || '' }));
  }, [google]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => {
    api.get('/auth/signup-status').then((r) => { setAllowed(!!r.open); setOtp(!!r.otp); setGoogleId(r.google_client_id || null); }).catch(() => setAllowed(false));
  }, []);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      // With email codes on, the first press emails a code; the second creates the organization.
      if (otp && !google && !sent) { setSent(await requestCode(f.email, 'signup')); return; }
      startSession(await api.post('/auth/signup', { ...f, code, google_token: google?.google_token }));
      navigate('/');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  if (allowed === null) return <AuthShell title="Create your organization"><Spinner /></AuthShell>;
  if (!allowed) {
    return (
      <AuthShell title="Signup closed" subtitle="New organizations are created by our team.">
        <p className="muted">Public signup is disabled. Contact us for an account, or <Link to="/login">sign in</Link> if you already have one.</p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Create your organization" subtitle="You will be the administrator of this organization.">
      <form className="stack" onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="Organization name" required><Input required value={f.organization_name} onChange={set('organization_name')} autoFocus /></Field>
        <div className="grid-2">
          <Field label="Country"><Input value={f.country} onChange={set('country')} /></Field>
          <Field label="State">
            {f.country === 'India' ? <Select value={f.state} onChange={set('state')} options={INDIAN_STATES.map((s) => [s, s])} /> : <Input value={f.state} onChange={set('state')} />}
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Currency"><Input value={f.currency} maxLength={3} onChange={(v) => set('currency')(v.toUpperCase())} /></Field>
          <Field label="Time zone"><Input value={f.timezone} onChange={set('timezone')} /></Field>
        </div>
        <Field label="Your name" required><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Email" required hint={google ? 'Confirmed by Google' : undefined}><Input type="email" required autoComplete="email" value={f.email} disabled={!!sent || !!google} onChange={set('email')} /></Field>
        <Field label="Password" required hint="At least 8 characters"><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        {sent && (
          <>
            <div className="info-box small">{sent} Enter it below to confirm your email address.</div>
            <Field label="Code from the email" required><CodeInput value={code} onChange={setCode} /></Field>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn link small" onClick={() => { setSent(''); setCode(''); }}>Change email</button>
              <ResendCode onResend={async () => { try { setSent(await requestCode(f.email, 'signup')); } catch (err) { setError(err); } }} />
            </div>
          </>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Please wait…' : otp && !google && !sent ? 'Continue — verify email' : 'Create organization'}
        </button>
        {!google && <QuickSignIn googleClientId={googleId} passkey={false} googleText="signup_with" onError={setError} />}
        <div className="small muted center">Already have an account? <Link to="/login">Sign in</Link></div>
      </form>
    </AuthShell>
  );
}

export function AcceptInvite() {
  const { token } = useParams();
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [f, setF] = useState({ name: '', password: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/auth/invite/${token}`).then((d) => { setInfo(d); setF((x) => ({ ...x, name: d.name })); }).catch(setError);
  }, [token]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { startSession(await api.post(`/auth/invite/${token}`, f)); navigate('/'); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  if (!info && !error) return <AuthShell title="Accept invitation"><Spinner /></AuthShell>;
  return (
    <AuthShell title={info?.is_reset ? 'Choose a new password' : 'Accept invitation'}
      subtitle={info ? (info.is_reset ? `For ${info.email} at ${info.org_name}` : `Join ${info.org_name} as ${info.email}`) : undefined}>
      <ErrorBox error={error} />
      {info && (
        <form className="stack" onSubmit={submit}>
          <Field label="Your name"><Input value={f.name} onChange={(v) => setF({ ...f, name: v })} /></Field>
          <Field label="Choose a password" hint="At least 8 characters"><Input type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(v) => setF({ ...f, password: v })} /></Field>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : info.is_reset ? 'Save password and sign in' : 'Join organization'}</button>
        </form>
      )}
    </AuthShell>
  );
}
