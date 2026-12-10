import 'dotenv/config';
import path from 'node:path';

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name} (see backend/.env.example)`);
  return value;
}

/** Reject Coolify-masked / truncated secrets before the process starts serving traffic. */
function requireDatabaseUrl() {
  const value = required('DATABASE_URL').trim();
  if (value.includes('****') || value === '********') {
    throw new Error('DATABASE_URL looks masked/truncated — re-enter the full production secret in Coolify (do not save ****)');
  }
  if (!/^postgres(ql)?:\/\//i.test(value) || value.length < 40) {
    throw new Error('DATABASE_URL must be a full postgres URL (length >= 40). Production env may have been wiped.');
  }
  return value;
}

function requireNotifyApiKey() {
  const raw = (process.env.ROKESH_NOTIFY_API_KEY || '').trim();
  // Required in production so signup/OTP cannot silently break after a Coolify secret wipe.
  const requireKey = (process.env.NODE_ENV || 'production') === 'production'
    || process.env.REQUIRE_ROKESH_NOTIFY === '1';
  if (!raw) {
    if (requireKey) {
      throw new Error('Missing ROKESH_NOTIFY_API_KEY (required in production for OTP/email)');
    }
    return '';
  }
  if (raw.includes('****') || raw === '********') {
    throw new Error('ROKESH_NOTIFY_API_KEY looks masked/truncated — paste the full ntf_live_… key into Coolify production');
  }
  if (!/^ntf_(live|test)_/.test(raw) || raw.length < 40) {
    throw new Error('ROKESH_NOTIFY_API_KEY must start with ntf_live_/ntf_test_ and be at least 40 characters');
  }
  return raw;
}

const signupMode = (process.env.SIGNUP_MODE || 'invite_only').toLowerCase();
if (!['open', 'invite_only', 'closed'].includes(signupMode)) {
  throw new Error('SIGNUP_MODE must be open, invite_only, or closed');
}

export const config = {
  databaseUrl: requireDatabaseUrl(),
  rokeshNotifyApiKey: requireNotifyApiKey(),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  port: Number(process.env.PORT || 4000),
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || 'uploads'),
  /** open = public self-serve (trial); invite_only/closed = only platform creates orgs */
  signupMode: signupMode as 'open' | 'invite_only' | 'closed',
  platformAdminEmail: process.env.PLATFORM_ADMIN_EMAIL || '',
  platformAdminPassword: process.env.PLATFORM_ADMIN_PASSWORD || '',
  platformAdminName: process.env.PLATFORM_ADMIN_NAME || 'Platform Admin',
  trialDays: Number(process.env.TRIAL_DAYS || 14),
  supportEmail: process.env.SUPPORT_EMAIL || 'support@rokesh.com',
  /** Platform SaaS billing (charges your clients) — separate from per-org invoice Razorpay */
  platformRazorpayKeyId: process.env.PLATFORM_RAZORPAY_KEY_ID || '',
  platformRazorpayKeySecret: process.env.PLATFORM_RAZORPAY_KEY_SECRET || '',
  platformRazorpayWebhookSecret: process.env.PLATFORM_RAZORPAY_WEBHOOK_SECRET || '',
};
