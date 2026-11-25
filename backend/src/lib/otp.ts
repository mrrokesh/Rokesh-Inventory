// One-time email codes for sign-in, sign-up and password reset, through Rokesh Cloud Notifications.
// The service generates, emails and checks the code (6 digits, valid 5 minutes); this app never stores it.
import { builtinMail } from './mailer.js';
import { HttpError, badRequest } from './errors.js';

export type OtpPurpose = 'login' | 'signup' | 'password_reset';

export const otpEnabled = () => !!builtinMail();

const appName = () => process.env.ROKESH_NOTIFY_APP_NAME || 'Rokesh Inventory';

async function call(path: string, body: any) {
  const b = builtinMail();
  if (!b) throw badRequest('Email codes are not available on this server.');
  let res;
  try {
    res = await fetch(`${b.url}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${b.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    console.error(`Email service unreachable (${b.url}${path}):`, err?.cause?.code || err?.cause?.message || err?.message);
    throw new HttpError(503, 'Could not reach the email service. Please try again in a minute.');
  }
  const data: any = await res.json().catch(() => ({}));
  if (res.status === 429) throw new HttpError(429, 'Please wait a few seconds before asking for another code.');
  if (!res.ok) throw new HttpError(res.status >= 500 ? 503 : 400, data?.error?.message || 'The email service could not send the code.');
  return data;
}

/** Email a fresh code to this address. */
export async function sendOtp(to: string, purpose: OtpPurpose) {
  const b = builtinMail();
  await call('/v1/otp/send', { to, purpose, app_name: appName(), from: `${appName()} <${b?.fromEmail}>` });
}

/** True when the code is the latest one sent to this address for this purpose and has not expired. */
export async function verifyOtp(to: string, purpose: OtpPurpose, code: unknown) {
  const c = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{4,8}$/.test(c)) return false;
  const data = await call('/v1/otp/verify', { to, purpose, code: c });
  return data?.valid === true;
}
