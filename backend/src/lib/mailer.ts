// Sends email through the organization's own SMTP account (Gmail, Zoho Mail, Outlook, SES…).
import nodemailer from 'nodemailer';
import { query } from '../db.js';
import { badRequest } from './errors.js';
import { decrypt } from './secrets.js';

export const appUrl = () => (process.env.APP_URL || (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0]).replace(/\/$/, '');

export async function smtpSettings(orgId) {
  const { rows } = await query('SELECT name, smtp FROM organizations WHERE id = $1', [orgId]);
  const s = rows[0]?.smtp;
  if (!s?.host) return null;
  return { ...s, org_name: rows[0].name, pass: decrypt(s.pass_enc) };
}

// ------------------------------------------------------------------ built-in sender (Rokesh Cloud Notifications)
// Used for every organization that has not connected its own SMTP account in Settings → Email.

/** The platform's Rokesh Cloud Notifications account, or null when ROKESH_NOTIFY_API_KEY is not set. */
export function builtinMail() {
  const key = (process.env.ROKESH_NOTIFY_API_KEY || '').trim();
  if (!key) return null;
  // Guard against Coolify saving a masked/truncated secret as the live value.
  if (key.includes('****') || !/^ntf_(live|test)_/.test(key) || key.length < 40) {
    console.error('ROKESH_NOTIFY_API_KEY is missing, truncated, or masked — builtin email disabled until fixed');
    return null;
  }
  return {
    key,
    url: (process.env.ROKESH_NOTIFY_API_URL || 'https://notifications.rokeshcloud.com').replace(/\/$/, ''),
    fromEmail: process.env.ROKESH_NOTIFY_FROM_EMAIL || 'noreply@notifications.rokeshcloud.com',
  };
}

/** Which sender this organization uses: its own SMTP account, the built-in service, or none. */
export async function emailProvider(orgId) {
  if (await smtpSettings(orgId)) return 'smtp';
  return builtinMail() ? 'builtin' : null;
}

export async function isEmailConfigured(orgId) {
  return !!(await emailProvider(orgId));
}

const addrList = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim()).filter(Boolean);
// A display name safe inside `Name <email>`.
const displayName = (s) => String(s || '').replace(/[<>"\r\n,;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

async function sendBuiltin(orgId, b, { to, cc, subject, html, text, replyTo, attachments }) {
  const { rows: [org] } = await query(
    `SELECT o.name,
            (SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id
              WHERE u.org_id = o.id AND r.is_admin AND u.status = 'active' ORDER BY u.id LIMIT 1) AS admin_email
       FROM organizations o WHERE o.id = $1`,
    [orgId],
  );
  const name = displayName(org?.name) || 'Rokesh Inventory';
  const body: any = {
    from: `${name} <${b.fromEmail}>`,
    to: [...addrList(to), ...addrList(cc)],   // the service has no CC field; copied recipients are added to "to"
    subject,
  };
  if (html) body.html = html;
  if (text || !html) body.text = text || '';
  const reply = replyTo || org?.admin_email;
  if (reply) body.reply_to = reply;
  if (attachments?.length) {
    body.attachments = attachments.map((a) => ({
      filename: a.filename,
      content_type: a.contentType || 'application/octet-stream',
      content: Buffer.isBuffer(a.content) ? a.content.toString('base64') : Buffer.from(String(a.content ?? ''), 'utf8').toString('base64'),
    }));
  }
  let res;
  try {
    res = await fetch(`${b.url}/v1/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${b.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    console.error(`Email service unreachable (${b.url}/v1/send):`, err?.cause?.code || err?.cause?.message || err?.message);
    throw badRequest(`Could not reach the email service: ${err?.cause?.code || err.message}`);
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw badRequest(`The email service rejected the message: ${data?.error?.message || `HTTP ${res.status}`}`);
  return data;
}

/** Send one email. Throws a friendly error when no sender is set up or the message is rejected. */
export async function sendMail(orgId: any, opts: any) {
  const { to, cc, subject, html, text, replyTo, attachments } = opts || {};
  const s = await smtpSettings(orgId);
  if (!s) {
    const b = builtinMail();
    if (b) return sendBuiltin(orgId, b, { to, cc, subject, html, text, replyTo, attachments });
    throw badRequest('Email is not set up yet. An administrator can add the email account in Settings → Email.');
  }
  const transport = nodemailer.createTransport({
    host: s.host, port: Number(s.port) || 587, secure: !!s.secure,
    auth: s.user ? { user: s.user, pass: s.pass || '' } : undefined,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
  });
  try {
    return await transport.sendMail({
      from: { name: s.from_name || s.org_name, address: s.from_email || s.user },
      to, cc: cc || undefined, subject, html, text, replyTo: replyTo || undefined, attachments: attachments || undefined,
    });
  } catch (err) {
    throw badRequest(`The email server rejected the message: ${err.message}`);
  }
}

export async function logEmail(orgId: any, opts: any = {}) {
  const { entityType, entityId, to, subject, status, error, userId } = opts;
  await query(
    'INSERT INTO email_log (org_id, entity_type, entity_id, to_addr, subject, status, error, sent_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [orgId, entityType || null, entityId || null, Array.isArray(to) ? to.join(', ') : to, subject, status, error || null, userId || null],
  );
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc };

/** A simple, email-client-safe HTML wrapper. */
export function emailLayout({ orgName, title, intro, bodyHtml, button }: any) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f8;font-family:Segoe UI,Arial,sans-serif;color:#21263c">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
  <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:10px;border:1px solid #e3e6ec">
    <tr><td style="padding:22px 28px;border-bottom:1px solid #e3e6ec;font-size:18px;font-weight:600">${esc(orgName)}</td></tr>
    <tr><td style="padding:24px 28px;font-size:14px;line-height:1.6">
      ${title ? `<h2 style="margin:0 0 12px;font-size:18px">${esc(title)}</h2>` : ''}
      ${intro ? `<p style="margin:0 0 16px;white-space:pre-line">${esc(intro)}</p>` : ''}
      ${button ? `<p style="margin:20px 0"><a href="${esc(button.url)}" style="background:#408dfb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;display:inline-block;font-weight:600">${esc(button.label)}</a></p>` : ''}
      ${bodyHtml || ''}
    </td></tr>
    <tr><td style="padding:14px 28px;border-top:1px solid #e3e6ec;font-size:12px;color:#8a91a3">Sent by ${esc(orgName)}</td></tr>
  </table></td></tr></table></body></html>`;
}
