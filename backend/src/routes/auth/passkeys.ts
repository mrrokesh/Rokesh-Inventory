// Faster ways to sign in: passkeys (fingerprint, face or device lock through WebAuthn) and Google.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { query } from '../../db.js';
import { authenticate } from '../../middleware/auth.js';
import { HttpError, badRequest } from '../../lib/errors.js';
import { audit } from '../../lib/audit.js';
import { config } from '../../config.js';

const RP_NAME = 'Rokesh Inventory';

/** Short-lived signed token that carries a WebAuthn challenge (or a verified Google email) between two calls. */
export function signChallenge(sub, purpose, extra = {}, expiresIn: any = '5m') {
  return jwt.sign({ sub: String(sub), purpose, ...extra }, config.jwtSecret, { expiresIn });
}
export function readChallenge(token, purpose): any {
  try {
    const p: any = jwt.verify(String(token || ''), config.jwtSecret);
    return p.purpose === purpose ? p : null;
  } catch {
    return null;
  }
}

/** A passkey belongs to the site it was made on, so use the browser's origin (only if it is one of ours). */
function webauthnSite(req) {
  const origin = String(req.get('origin') || '').replace(/\/$/, '');
  const allowed = [...config.corsOrigin, process.env.APP_URL || ''].map((s) => s.replace(/\/$/, '')).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return { origin, rpID: new URL(origin).hostname };
}

const NOT_HERE = 'Fingerprint and face sign-in are not available from this address.';

/**
 * Routes mounted under /auth. `finish(userId, res)` issues the normal session once the user is identified,
 * and runs the same account checks as password sign-in.
 */
export function passkeyRoutes(finish: (userId: any, res: any) => Promise<any>) {
  const r = Router();

  // ---------------------------------------------------------------- sign in with a passkey (public)
  r.post('/passkey/login/options', async (req, res) => {
    const site = webauthnSite(req);
    if (!site) throw badRequest(NOT_HERE);
    const options = await generateAuthenticationOptions({ rpID: site.rpID, userVerification: 'required', timeout: 120000 });
    res.json({ options, token: signChallenge('passkey', 'passkey-login', { challenge: options.challenge }) });
  });

  r.post('/passkey/login/verify', async (req, res) => {
    const site = webauthnSite(req);
    const ch = readChallenge(req.body?.token, 'passkey-login');
    const response = req.body?.response;
    if (!site || !ch || !response?.id) throw badRequest('That sign-in expired. Please try again.');
    const { rows: [row] } = await query('SELECT * FROM user_passkeys WHERE id = $1', [response.id]);
    if (!row) throw new HttpError(401, 'This passkey is not registered on your account any more. Sign in with your password.');
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response, expectedChallenge: ch.challenge, expectedOrigin: site.origin, expectedRPID: site.rpID, requireUserVerification: true,
        credential: { id: row.id, publicKey: new Uint8Array(row.public_key), counter: Number(row.counter), transports: row.transports },
      });
    } catch {
      throw new HttpError(401, 'Fingerprint or face sign-in failed. Sign in with your password instead.');
    }
    if (!verification.verified) throw new HttpError(401, 'Fingerprint or face sign-in failed. Sign in with your password instead.');
    await query('UPDATE user_passkeys SET counter = $2, last_used_at = now() WHERE id = $1', [row.id, verification.authenticationInfo.newCounter]);
    return finish(row.user_id, res);
  });

  // ---------------------------------------------------------------- manage my passkeys (signed in)
  r.get('/passkeys', authenticate, async (req, res) => {
    const { rows } = await query('SELECT id, label, created_at, last_used_at FROM user_passkeys WHERE user_id = $1 ORDER BY created_at', [req.user.id]);
    res.json(rows);
  });

  r.post('/passkeys/options', authenticate, async (req, res) => {
    const site = webauthnSite(req);
    if (!site) throw badRequest(NOT_HERE);
    const { rows: [me] } = await query('SELECT id, name, email, password_hash FROM users WHERE id = $1', [req.user.id]);
    // Adding a passkey is a sensitive change: confirm the password when the account has one.
    if (me.password_hash && !(await bcrypt.compare(String(req.body?.password || ''), me.password_hash))) {
      throw badRequest('Enter your current password to add a passkey.');
    }
    const { rows: existing } = await query('SELECT id, transports FROM user_passkeys WHERE user_id = $1', [me.id]);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME, rpID: site.rpID, userName: me.email, userDisplayName: me.name,
      userID: new TextEncoder().encode(String(me.id)), attestationType: 'none', timeout: 120000,
      excludeCredentials: existing.map((c) => ({ id: c.id, transports: c.transports })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    res.json({ options, token: signChallenge(me.id, 'passkey-register', { challenge: options.challenge }) });
  });

  r.post('/passkeys/verify', authenticate, async (req, res) => {
    const site = webauthnSite(req);
    const ch = readChallenge(req.body?.token, 'passkey-register');
    if (!site || !ch || ch.sub !== String(req.user.id)) throw badRequest('That setup expired. Please try again.');
    let v;
    try {
      v = await verifyRegistrationResponse({
        response: req.body?.response, expectedChallenge: ch.challenge, expectedOrigin: site.origin, expectedRPID: site.rpID, requireUserVerification: true,
      });
    } catch {
      throw badRequest('Passkey setup failed. Please try again.');
    }
    if (!v.verified || !v.registrationInfo) throw badRequest('Passkey setup failed. Please try again.');
    const { credential } = v.registrationInfo;
    const label = String(req.body?.label || '').trim().slice(0, 60) || 'This device';
    await query('INSERT INTO user_passkeys (id, user_id, public_key, counter, transports, label) VALUES ($1, $2, $3, $4, $5, $6)',
      [credential.id, req.user.id, Buffer.from(credential.publicKey), credential.counter, credential.transports || [], label]);
    await audit({ query }, req, 'create', 'passkey', null, `Passkey "${label}" added`);
    res.status(201).json({ id: credential.id, label });
  });

  r.delete('/passkeys/:id', authenticate, async (req, res) => {
    const { rowCount } = await query('DELETE FROM user_passkeys WHERE id = $1 AND user_id = $2', [String(req.params.id), req.user.id]);
    if (rowCount) await audit({ query }, req, 'delete', 'passkey', null, 'Passkey removed');
    res.json({ removed: rowCount > 0 });
  });

  // ---------------------------------------------------------------- Google sign-in (public)
  // The browser gets an ID token from Google Identity Services; we check it with Google and match the email.
  r.post('/google', async (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) throw badRequest('Google sign-in is not set up on this server.');
    const credential = String(req.body?.credential || '');
    if (!credential) throw badRequest('Google sign-in was cancelled.');
    let info: any;
    try {
      const r2 = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(15000) });
      info = r2.ok ? await r2.json() : null;
    } catch {
      throw new HttpError(503, 'Could not reach Google. Please try again.');
    }
    const validIssuer = info && ['accounts.google.com', 'https://accounts.google.com'].includes(info.iss);
    if (!info || info.aud !== clientId || !validIssuer || Number(info.exp) * 1000 < Date.now()) {
      throw new HttpError(401, 'Google sign-in failed. Please try again.');
    }
    if (info.email_verified !== true && info.email_verified !== 'true') throw new HttpError(401, 'Your Google email address is not verified.');
    const mail = String(info.email || '').toLowerCase();
    const { rows: [user] } = await query('SELECT id, google_sub FROM users WHERE google_sub = $1 OR lower(email) = $2 ORDER BY (google_sub = $1) DESC NULLS LAST LIMIT 1', [info.sub, mail]);
    if (user) {
      if (!user.google_sub) await query('UPDATE users SET google_sub = $2 WHERE id = $1 AND google_sub IS NULL', [user.id, info.sub]);
      return finish(user.id, res);
    }
    // No account yet: hand back a short-lived proof of the verified email so the sign-up form can skip the email code.
    if (config.signupMode !== 'open') throw new HttpError(404, 'No account uses this Google email. Ask your administrator to invite you.');
    res.json({
      signup: true, email: mail, name: info.name || '',
      google_token: signChallenge(mail, 'google-signup', { gsub: info.sub }, '30m'),
    });
  });

  return r;
}
