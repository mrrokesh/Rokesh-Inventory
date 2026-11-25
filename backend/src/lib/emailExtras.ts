// More customer / vendor emails, matching Zoho Inventory: payment thank-you (receipt), payment advice to vendors,
// account statements, payment reminders, shipment notifications, and low-stock alerts for staff.
// Each one can be sent by hand from its record (through the normal Email dialog), and most can also go out
// automatically (Settings → Email → Automatic emails).
import { query } from '../db.js';
import { appUrl, emailLayout, esc, logEmail, sendMail } from './mailer.js';
import { badRequest, notFound } from './errors.js';

const inr = (n, cur = 'INR') => new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur || 'INR' }).format(Number(n) || 0);
const fmtDate = (d) => (d ? String(d instanceof Date ? d.toISOString() : d).slice(0, 10).split('-').reverse().join('/') : '');
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

/** The extra email kinds; `module` is the permission needed to send one by hand. */
export const EXTRA_EMAILS = {
  payment_received: { label: 'Payment Receipt', module: 'payments_received' },
  payment_made: { label: 'Payment Advice', module: 'payments_made' },
  invoice_reminder: { label: 'Payment Reminder', module: 'invoices' },
  statement: { label: 'Account Statement', module: 'customers' },
  shipment: { label: 'Shipment Notification', module: 'packages' },
};

export const EXTRA_PLACEHOLDERS = ['amount', 'mode', 'days_overdue', 'carrier', 'tracking_number', 'tracking_link', 'status', 'period'];

export function defaultExtraTemplate(kind) {
  switch (kind) {
    case 'payment_received': return {
      subject: 'Payment received – thank you ({{number}})',
      body: 'Dear {{contact_name}},\n\nThank you for your payment of {{amount}} received on {{date}} ({{mode}}).\nThe details are below.\n\nRegards,\n{{org_name}}',
    };
    case 'payment_made': return {
      subject: 'Payment advice {{number}} from {{org_name}}',
      body: 'Dear {{contact_name}},\n\nWe have paid {{amount}} on {{date}} by {{mode}}. The bills it covers are listed below.\n\nRegards,\n{{org_name}}',
    };
    case 'invoice_reminder': return {
      subject: 'Payment reminder: invoice {{number}} is {{days_overdue}} days overdue',
      body: 'Dear {{contact_name}},\n\nThis is a friendly reminder that invoice {{number}} dated {{date}} was due on {{due_date}}, and {{balance}} is still outstanding.\nPlease arrange the payment at the earliest. If you have already paid, please ignore this email.\n\nThank you,\n{{org_name}}',
    };
    case 'statement': return {
      subject: 'Account statement from {{org_name}} ({{period}})',
      body: 'Dear {{contact_name}},\n\nPlease find your account statement for {{period}} below. The balance due is {{balance}}.\n\nRegards,\n{{org_name}}',
    };
    case 'shipment': return {
      subject: 'Your order has been {{status}} – shipment {{number}}',
      body: 'Dear {{contact_name}},\n\nYour order has been {{status}}.\nCarrier: {{carrier}}\nTracking number: {{tracking_number}}\n{{tracking_link}}\n\nThank you for your business.\n{{org_name}}',
    };
    default: return { subject: '{{document}} from {{org_name}}', body: 'Dear {{contact_name}},\n\n{{org_name}}' };
  }
}

export function fillTemplate(text, values) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in values ? String(values[k] ?? '') : m));
}

const table = (head, rows) => rows.length ? `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px">
  <tr>${head.map((h, i) => `<th style="text-align:${i ? 'right' : 'left'};padding:6px 8px;border-bottom:2px solid #e3e6ec;color:#5a6276">${esc(h)}</th>`).join('')}</tr>
  ${rows.map((r) => `<tr>${r.map((c, i) => `<td style="text-align:${i ? 'right' : 'left'};padding:6px 8px;border-bottom:1px solid #eef0f4">${esc(c)}</td>`).join('')}</tr>`).join('')}
</table>` : '';

const PAYMENT_MODE_LABEL = { cash: 'cash', bank_transfer: 'bank transfer', upi: 'UPI', cheque: 'cheque', card: 'card', online_gateway: 'online payment', other: 'other' };

/**
 * Build one extra email: recipient, filled subject/message, the details block and an optional button.
 * `opts` = { from, to } (statement period).
 */
export async function buildExtraEmail(orgId, kind, id, opts: any = {}) {
  const cfg = EXTRA_EMAILS[kind];
  if (!cfg) throw badRequest('This kind of email is not available');
  const { rows: [org] } = await query('SELECT * FROM organizations WHERE id = $1', [orgId]);
  const cur0 = org.currency;
  let to = '';
  let values: any = { org_name: org.name, document: cfg.label };
  let bodyHtml = '';
  let button = null;

  if (kind === 'payment_received' || kind === 'payment_made') {
    const recv = kind === 'payment_received';
    const { rows: [p] } = await query(
      `SELECT p.*, c.display_name AS contact_name, c.email AS contact_email FROM ${recv ? 'payments_received' : 'payments_made'} p
         JOIN contacts c ON c.id = p.contact_id WHERE p.org_id = $1 AND p.id = $2`, [orgId, id]);
    if (!p) throw notFound('Payment');
    const { rows: alloc } = await query(
      recv
        ? 'SELECT d.number, d.doc_date, d.total, a.amount FROM payment_received_allocations a JOIN invoices d ON d.id = a.invoice_id WHERE a.payment_id = $1 ORDER BY d.doc_date'
        : 'SELECT d.number, d.doc_date, d.total, a.amount FROM payment_made_allocations a JOIN bills d ON d.id = a.bill_id WHERE a.payment_id = $1 ORDER BY d.doc_date',
      [p.id]);
    const cur = p.currency || cur0;
    to = p.contact_email || '';
    values = { ...values, contact_name: p.contact_name, number: p.number, amount: inr(p.amount, cur), total: inr(p.amount, cur), date: fmtDate(p.payment_date),
      mode: PAYMENT_MODE_LABEL[p.mode] || p.mode, reference: p.reference || '' };
    bodyHtml = `<div style="background:#f6f8fb;border-radius:8px;padding:14px 16px;margin:8px 0">
        <div style="font-size:12px;color:#5a6276">${recv ? 'Amount received' : 'Amount paid'}</div>
        <div style="font-size:22px;font-weight:700">${esc(inr(p.amount, cur))}</div>
        <div style="font-size:12px;color:#5a6276">${esc(p.number)} · ${esc(fmtDate(p.payment_date))} · ${esc(values.mode)}${p.reference ? ` · Ref ${esc(p.reference)}` : ''}</div>
      </div>${table([recv ? 'Invoice' : 'Bill', 'Date', 'Total', 'Paid now'], alloc.map((a) => [a.number, fmtDate(a.doc_date), inr(a.total, cur), inr(a.amount, cur)]))}
      ${Number(p.unused_amount) > 0 ? `<p style="font-size:13px;color:#5a6276">${esc(inr(p.unused_amount, cur))} is kept as ${recv ? 'credit for future invoices' : 'an advance'}.</p>` : ''}`;
  } else if (kind === 'invoice_reminder') {
    const { rows: [inv] } = await query(
      `SELECT i.*, c.display_name AS contact_name, c.email AS contact_email FROM invoices i JOIN contacts c ON c.id = i.contact_id
        WHERE i.org_id = $1 AND i.id = $2`, [orgId, id]);
    if (!inv) throw notFound('Invoice');
    if (!['sent', 'partially_paid'].includes(inv.status) || Number(inv.balance) <= 0) throw badRequest('This invoice has nothing outstanding, so there is nothing to remind about.');
    const cur = inv.currency || cur0;
    const overdue = inv.due_date ? Math.max(0, Math.floor((Date.parse(todayIso()) - Date.parse(String(inv.due_date instanceof Date ? inv.due_date.toISOString() : inv.due_date).slice(0, 10))) / 86400000)) : 0;
    to = inv.contact_email || '';
    values = { ...values, contact_name: inv.contact_name, number: inv.number, total: inr(inv.total, cur), balance: inr(inv.balance, cur), amount: inr(inv.balance, cur),
      date: fmtDate(inv.doc_date), due_date: fmtDate(inv.due_date), days_overdue: overdue, reference: inv.reference || '' };
    bodyHtml = table(['Invoice', 'Invoice date', 'Due date', 'Total', 'Balance due'], [[inv.number, fmtDate(inv.doc_date), fmtDate(inv.due_date), inr(inv.total, cur), inr(inv.balance, cur)]]);
    if (inv.payment_link_url) button = { label: `Pay ${inr(inv.balance, cur)} online`, url: inv.payment_link_url };
  } else if (kind === 'statement') {
    const { rows: [c] } = await query('SELECT * FROM contacts WHERE org_id = $1 AND id = $2', [orgId, id]);
    if (!c) throw notFound('Contact');
    const from = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.from || '')) ? opts.from : `${todayIso().slice(0, 4)}-01-01`;
    const until = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.to || '')) ? opts.to : todayIso();
    const rows = await statementRows(c, until);
    const opening = rows.filter((x) => x.date < from).reduce((s, x) => s + Number(x.debit) - Number(x.credit), 0);
    const shown = rows.filter((x) => x.date >= from);
    let bal = opening;
    const lines = [['Opening balance', fmtDate(from), '', '', inr(opening, c.currency || cur0)]].concat(shown.map((x) => {
      bal += Number(x.debit) - Number(x.credit);
      return [`${x.type} ${x.number}`, fmtDate(x.date), Number(x.debit) ? inr(x.debit, c.currency || cur0) : '', Number(x.credit) ? inr(x.credit, c.currency || cur0) : '', inr(bal, c.currency || cur0)];
    }));
    to = c.email || '';
    values = { ...values, contact_name: c.display_name, number: '', balance: inr(bal, c.currency || cur0), total: inr(bal, c.currency || cur0),
      date: fmtDate(until), period: `${fmtDate(from)} to ${fmtDate(until)}` };
    bodyHtml = `${table(['Transaction', 'Date', c.contact_type === 'vendor' ? 'Billed' : 'Charged', 'Paid / credited', 'Balance'], lines)}
      <p style="font-size:14px;font-weight:600;text-align:right;margin-top:10px">Balance due: ${esc(values.balance)}</p>`;
    if (c.portal_enabled && org.portal_slug) button = { label: 'View in portal', url: `${appUrl()}/portal/${org.portal_slug}` };
  } else if (kind === 'shipment') {
    const { rows: [s] } = await query(
      `SELECT s.*, c.display_name AS contact_name, c.email AS contact_email, so.number AS sales_order_number, cr.tracking_url
         FROM shipments s JOIN contacts c ON c.id = s.contact_id JOIN sales_orders so ON so.id = s.sales_order_id
         LEFT JOIN shipping_carriers cr ON cr.org_id = s.org_id AND lower(cr.name) = lower(s.carrier)
        WHERE s.org_id = $1 AND s.id = $2`, [orgId, id]);
    if (!s) throw notFound('Shipment');
    const link = s.tracking_url && s.tracking_number ? s.tracking_url.replace('{tracking}', encodeURIComponent(s.tracking_number)) : '';
    const status = { shipped: 'shipped', in_transit: 'dispatched and is on its way', delivered: 'delivered', returned: 'returned', failed: 'held up in delivery' }[s.status] || s.status;
    to = s.contact_email || '';
    values = { ...values, contact_name: s.contact_name, number: s.number, date: fmtDate(s.ship_date), reference: s.sales_order_number,
      carrier: s.carrier || '—', tracking_number: s.tracking_number || '—', tracking_link: link ? `Track it here: ${link}` : '', status };
    bodyHtml = table(['Shipment', 'Order', 'Shipped on', s.status === 'delivered' ? 'Delivered on' : 'Expected by'],
      [[s.number, s.sales_order_number, fmtDate(s.ship_date), fmtDate(s.status === 'delivered' ? s.delivered_date : s.estimated_delivery) || '—']]);
    if (link) button = { label: 'Track your shipment', url: link };
  }

  const { rows: [tpl] } = await query('SELECT subject, body FROM email_templates WHERE org_id = $1 AND doc_type = $2', [orgId, kind]);
  const t = tpl || defaultExtraTemplate(kind);
  return { cfg, org, to, subject: fillTemplate(t.subject, values), message: fillTemplate(t.body, values), bodyHtml, button };
}

/** Customer: invoices (+), refunds (+), credit notes and payments (−). Vendor: bills (+), vendor credits and payments (−). */
async function statementRows(c, until) {
  const sql = c.contact_type === 'vendor'
    ? `SELECT * FROM (
         SELECT doc_date AS date, 'Bill' AS type, number, total AS debit, 0 AS credit, 0 AS ord FROM bills WHERE contact_id = $1 AND status NOT IN ('draft','void')
         UNION ALL SELECT doc_date, 'Vendor credit', number, 0, total, 2 FROM vendor_credits WHERE contact_id = $1 AND status IN ('open','closed')
         UNION ALL SELECT payment_date, 'Payment', number, 0, amount, 3 FROM payments_made WHERE contact_id = $1
       ) x WHERE date <= $2 ORDER BY date, ord, number`
    : `SELECT * FROM (
         SELECT doc_date AS date, 'Invoice' AS type, number, total AS debit, 0 AS credit, 0 AS ord FROM invoices WHERE contact_id = $1 AND status NOT IN ('draft','void')
         UNION ALL SELECT r.refund_date, 'Refund', cn.number, r.amount, 0, 1 FROM credit_refunds r JOIN credit_notes cn ON cn.id = r.credit_note_id WHERE cn.contact_id = $1
         UNION ALL SELECT doc_date, 'Credit note', number, 0, total, 2 FROM credit_notes WHERE contact_id = $1 AND status IN ('open','closed')
         UNION ALL SELECT payment_date, 'Payment', number, 0, amount, 3 FROM payments_received WHERE contact_id = $1
       ) x WHERE date <= $2 ORDER BY date, ord, number`;
  const { rows } = await query(sql, [c.id, until]);
  return rows.map((x) => ({ ...x, date: String(x.date instanceof Date ? x.date.toISOString() : x.date).slice(0, 10) }));
}

/** Send a built extra email and record it in the email log. */
export async function deliverExtra(orgId, kind, id, built, { to, cc = [], subject, message, userId = null }: any) {
  const html = emailLayout({ orgName: built.org.name, intro: message, button: built.button, bodyHtml: built.bodyHtml });
  try {
    await sendMail(orgId, { to, cc, subject, html, replyTo: built.org.email || undefined });
    await logEmail(orgId, { entityType: kind, entityId: id, to, subject, status: 'sent', userId });
  } catch (err) {
    await logEmail(orgId, { entityType: kind, entityId: id, to, subject, status: 'failed', error: err.message, userId });
    throw err;
  }
}

// ------------------------------------------------------------------ automatic emails
export const AUTO_DEFAULTS = {
  payment_receipt: false,       // thank-you email when a customer payment is recorded
  payment_advice: false,        // tell the vendor when a payment to them is recorded
  shipment_updates: false,      // email the customer when an order ships and when it is delivered
  reminders: false,             // overdue invoice reminders
  reminder_days: [1, 7, 15, 30],
  low_stock: false,             // daily low-stock email to administrators
};

export async function autoSettings(orgId) {
  const { rows: [o] } = await query('SELECT email_auto FROM organizations WHERE id = $1', [orgId]);
  return { ...AUTO_DEFAULTS, ...(o?.email_auto || {}) };
}

/** Send an automatic email when the organization turned it on. Never throws: a failed email must not undo the record. */
export async function sendAutoEmail(orgId, setting, kind, id) {
  try {
    const s = await autoSettings(orgId);
    if (!s[setting]) return false;
    const built = await buildExtraEmail(orgId, kind, id);
    if (!built.to) return false;
    await deliverExtra(orgId, kind, id, built, { to: built.to, subject: built.subject, message: built.message });
    return true;
  } catch (err) {
    console.error(`Automatic ${kind} email failed:`, err.message);
    return false;
  }
}

/** Once a day: overdue reminders and low-stock alerts, for organizations that turned them on. */
async function runDaily() {
  const today = todayIso();
  const { rows: orgs } = await query(
    `SELECT id, email_auto FROM organizations
      WHERE status IN ('active','trial') AND email_auto IS NOT NULL
        AND ((email_auto->>'reminders')::boolean IS TRUE OR (email_auto->>'low_stock')::boolean IS TRUE)`);
  for (const o of orgs) {
    const s = { ...AUTO_DEFAULTS, ...(o.email_auto || {}) };
    if (s.reminders) {
      const days = (Array.isArray(s.reminder_days) ? s.reminder_days : AUTO_DEFAULTS.reminder_days).map(Number).filter((d) => d > 0 && d <= 365);
      if (days.length) {
        const { rows: due } = await query(
          `SELECT i.id FROM invoices i JOIN contacts c ON c.id = i.contact_id
            WHERE i.org_id = $1 AND i.status IN ('sent','partially_paid') AND i.balance > 0 AND c.email IS NOT NULL AND c.email <> ''
              AND i.due_date IS NOT NULL AND ($2::date - i.due_date) = ANY($3::int[])
              AND NOT EXISTS (SELECT 1 FROM email_log l WHERE l.org_id = i.org_id AND l.entity_type = 'invoice_reminder'
                              AND l.entity_id = i.id AND l.status = 'sent' AND l.created_at::date = $2::date)`,
          [o.id, today, days]);
        for (const inv of due) {
          try {
            const built = await buildExtraEmail(o.id, 'invoice_reminder', inv.id);
            await deliverExtra(o.id, 'invoice_reminder', inv.id, built, { to: built.to, subject: built.subject, message: built.message });
          } catch (err) { console.error('Reminder email failed:', err.message); }
        }
      }
    }
    if (s.low_stock) {
      const { rows: [sent] } = await query(
        "SELECT 1 FROM email_log WHERE org_id = $1 AND entity_type = 'low_stock' AND created_at::date = $2::date LIMIT 1", [o.id, today]);
      if (!sent) await sendLowStockDigest(o.id).catch((err) => console.error('Low-stock email failed:', err.message));
    }
  }
}

export async function sendLowStockDigest(orgId) {
  const { rows: items } = await query(
    `SELECT i.name, i.sku, i.unit, i.reorder_level, COALESCE(SUM(l.on_hand), 0) AS on_hand
       FROM items i LEFT JOIN stock_levels l ON l.item_id = i.id
      WHERE i.org_id = $1 AND i.status = 'active' AND i.track_inventory AND i.reorder_level > 0
      GROUP BY i.id HAVING COALESCE(SUM(l.on_hand), 0) <= i.reorder_level
      ORDER BY (COALESCE(SUM(l.on_hand), 0) - i.reorder_level), i.name LIMIT 200`, [orgId]);
  if (!items.length) return 0;
  const { rows: [org] } = await query('SELECT name FROM organizations WHERE id = $1', [orgId]);
  const { rows: admins } = await query(
    `SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id WHERE u.org_id = $1 AND u.status = 'active' AND r.is_admin`, [orgId]);
  const to = admins.map((a) => a.email).filter(Boolean);
  if (!to.length) return 0;
  const qty = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 3 });
  const subject = `${items.length} item${items.length === 1 ? '' : 's'} at or below the reorder level`;
  const html = emailLayout({
    orgName: org.name, title: 'Low stock alert',
    intro: `These items have reached their reorder level. Raise purchase orders to avoid running out.`,
    button: { label: 'Open Rokesh Inventory', url: `${appUrl()}/items` },
    bodyHtml: table(['Item', 'SKU', 'In stock', 'Reorder level'], items.map((i) => [i.name, i.sku || '—', `${qty(i.on_hand)} ${i.unit || ''}`.trim(), qty(i.reorder_level)])),
  });
  try {
    await sendMail(orgId, { to, subject, html });
    await logEmail(orgId, { entityType: 'low_stock', to, subject, status: 'sent' });
  } catch (err) {
    await logEmail(orgId, { entityType: 'low_stock', to, subject, status: 'failed', error: err.message });
    throw err;
  }
  return items.length;
}

export function startEmailAutomation() {
  const run = () => runDaily().catch((err) => console.error('Email automation:', err.message));
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, 60 * 60 * 1000).unref();   // hourly check; each email goes at most once a day
}
