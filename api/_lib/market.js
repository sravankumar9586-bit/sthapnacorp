// Marketplace core: matching orders to experts, order history, payments config and notification emails.
// SthapnaCorp owns the customer: experts see the requirement and talk to the customer only through
// the order chat. The customer pays SthapnaCorp the expert's professional fee plus SthapnaCorp's own,
// separately shown platform fee.
const crypto = require('crypto');
const { query } = require('./db');
const mail = require('./mail');

const SITE = process.env.SITE_URL || 'https://www.sthapnacorp.com';
const OWNER = () => process.env.NOTIFY_EMAIL || process.env.SMTP_USER;
const ACCEPT_HOURS = 12; // an expert who has not accepted by then loses the order
const OPEN = ['assigned', 'accepted', 'quoted', 'approved', 'paid', 'in_progress'];
const WORKING = ['accepted', 'quoted', 'approved', 'paid', 'in_progress'];
const SUPPORT_PHONE = '+91 86861 45656';
const PLATFORM_FEE_PCT = Number(process.env.PLATFORM_FEE_PCT || 15);
const PLATFORM_FEE_MIN = Number(process.env.PLATFORM_FEE_MIN || 199);
// Assignment is manual by default: new requests wait in admin with suggested experts, and SthapnaCorp
// chooses who gets each one. Set AUTO_ASSIGN=on to offer requests to the best match automatically.
const AUTO_ASSIGN = /^(1|on|true|yes)$/i.test(process.env.AUTO_ASSIGN || '');

// What the customer sees. Reassignments between experts stay invisible to them.
const STATUS_LABEL = {
  new: 'Finding your expert', unassigned: 'Finding your expert', assigned: 'Finding your expert',
  accepted: 'Expert is preparing your quote', quoted: 'Quote ready for you', approved: 'Waiting for payment',
  paid: 'Paid · work starting', in_progress: 'Work in progress', completed: 'Completed', cancelled: 'Cancelled',
};

function token() { return crypto.randomBytes(24).toString('base64url'); }
function hash(t) { return crypto.createHash('sha256').update(String(t)).digest('hex'); }
function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
// Contact details typed into chats, quotes or requirements are hidden, so customer and expert stay on the platform.
const CONTACT_RES = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me)\/\S*/gi,
  /(?:\+?91[\s-]?)?(?:\(?0\)?[\s-]?)?[6-9](?:[\s-]?\d){9}\b/g,
  /\b0\d{2,4}[\s-]\d{6,8}\b/g,
];
function maskContact(text) {
  let out = String(text == null ? '' : text);
  for (const re of CONTACT_RES) out = out.replace(re, '[contact hidden: please use the SthapnaCorp chat]');
  return out;
}
// Services that need someone on the ground (local licences); everything else is done online.
const LOCAL_CATEGORIES = new Set(['telangana']);
function normCity(c) { return clean(c, 80).toLowerCase().replace(/[^a-z]/g, '').replace(/^secunderabad$|^cyberabad$/, 'hyderabad'); }
function rupees(n) { return '₹' + Number(n).toLocaleString('en-IN'); }
function firstName(n) { return String(n || '').trim().split(/\s+/)[0]; }
function shortName(n) { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0) + '.' : p[0]; }

function payments() {
  const id = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET;
  return { online: !!(id && secret), key_id: id && secret ? id : null };
}

function cookie(req, name) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(req, res, name, value, maxAge) {
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(String(req.headers.host || ''));
  const prev = res.getHeader('Set-Cookie');
  const c = `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${local ? '' : '; Secure'}`;
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}

async function addEvent(orderId, actor, kind, message, isPublic) {
  await query('INSERT INTO order_events (order_id, actor, kind, message, public) VALUES ($1,$2,$3,$4,$5)',
    [orderId, actor, kind, message || null, isPublic !== false]);
}

function safeSend(msg) {
  if (!mail.configured() || !msg.to) return Promise.resolve();
  return mail.send(msg).catch((err) => console.error('mail failed:', msg.subject, err.message));
}

function orderUrl(o) { return `${SITE}/my?t=${o.token}`; }

// Public face of an expert: short name, qualification, city, rating. No firm or contact details.
async function expertCard(providerId) {
  if (!providerId) return null;
  const r = await query(
    `SELECT p.name, p.qualification, p.city,
       (SELECT ROUND(AVG(rating)::numeric, 1) FROM orders WHERE provider_id = p.id AND rating IS NOT NULL) AS rating,
       (SELECT COUNT(*)::int FROM orders WHERE provider_id = p.id AND rating IS NOT NULL) AS ratings,
       (SELECT COUNT(*)::int FROM orders WHERE provider_id = p.id AND status = 'completed') AS completed
     FROM providers p WHERE p.id = $1`, [providerId]);
  const p = r.rows[0];
  return p ? { name: shortName(p.name), qualification: p.qualification, city: p.city, rating: p.rating ? Number(p.rating) : null, ratings: p.ratings, completed: p.completed } : null;
}

// Best expert for an order: online, offers the category, has room, has not declined it;
// same city first, then the lightest current load, then the better rating, then whoever waited longest.
async function rankProviders(o) {
  const r = await query(
    `SELECT p.*, (SELECT COUNT(*)::int FROM orders x WHERE x.provider_id = p.id AND x.status = ANY($3)) AS open_count,
            (SELECT AVG(rating) FROM orders x WHERE x.provider_id = p.id AND x.rating IS NOT NULL) AS avg_rating
     FROM providers p
     WHERE p.status = 'approved' AND p.available AND $1 = ANY(p.categories) AND NOT (p.id = ANY($2::int[]))`,
    [o.category, o.declined_by || [], OPEN]
  );
  const city = normCity(o.city);
  const fits = r.rows.filter((p) => p.open_count < p.capacity && (normCity(p.city) === city || p.remote_ok));
  // Local work goes to a same-city expert first. Online work prefers an expert from another city, so the
  // customer and expert are less likely to meet and continue off the platform; same-city is the fallback.
  const local = LOCAL_CATEGORIES.has(o.category);
  const same = (p) => (normCity(p.city) === city ? 1 : 0);
  fits.sort((a, b) =>
    (local ? same(b) - same(a) : same(a) - same(b)) ||
    a.open_count - b.open_count ||
    (Number(b.avg_rating) || 4) - (Number(a.avg_rating) || 4) ||
    (a.last_assigned_at ? new Date(a.last_assigned_at).getTime() : 0) - (b.last_assigned_at ? new Date(b.last_assigned_at).getTime() : 0) ||
    a.id - b.id);
  return fits;
}
async function pickProvider(o) { return (await rankProviders(o))[0] || null; }
// Up to n experts SthapnaCorp might offer the request to, best first (for the admin panel and emails).
async function suggestExperts(o, n) {
  return (await rankProviders(o)).slice(0, n || 3).map((p) => ({ id: p.id, name: p.name, qualification: p.qualification, city: p.city, open_count: p.open_count }));
}

async function assignTo(o, p, actor) {
  await query("UPDATE orders SET provider_id = $1, status = 'assigned', assigned_at = NOW(), accepted_at = NULL, commission_pct = $3 WHERE id = $2",
    [p.id, o.id, PLATFORM_FEE_PCT]);
  await query('UPDATE providers SET last_assigned_at = NOW() WHERE id = $1', [p.id]);
  await addEvent(o.id, actor, 'assigned', `Offered to ${p.name} (${p.qualification})`, false);
  const e = mail.esc;
  await safeSend({
    to: p.email,
    subject: `New job ${o.ref}: ${o.service}${o.city ? ' · ' + o.city : ''} — accept within ${ACCEPT_HOURS} hours`,
    html: mail.layout('New job for you', `
      <p>Hi ${e(firstName(p.name))}, a new SthapnaCorp job matches your work.</p>
      <p style="background:#E8EDF5;padding:12px;border-radius:6px"><strong>${e(o.service)}</strong><br>
      City: ${e(o.city || '—')}<br>${o.company ? 'Business: ' + e(o.company) + '<br>' : ''}
      ${o.quote_amount != null ? 'Your professional fee (fixed): ' + rupees(o.quote_amount) + '<br>' : ''}
      ${o.details ? 'Requirement: ' + e(o.details) : ''}</p>
      <p>Accept it within ${ACCEPT_HOURS} hours, or decline it if you cannot take it on.</p>
      <p><a href="${SITE}/provider" style="display:inline-block;background:#0D1B3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open my jobs</a></p>`),
  });
}

// Manual mode (default): the request waits for SthapnaCorp, and the owner is emailed the suggested experts.
// Automatic mode, or the admin's "offer to best match" ('admin-auto'): offered to the best match straight away.
// opts.notify = false skips the owner email when the caller already sends one.
async function allocate(orderId, actor, opts) {
  opts = opts || {};
  const o = (await query('SELECT * FROM orders WHERE id = $1', [orderId])).rows[0];
  if (!o || !['new', 'unassigned', 'assigned'].includes(o.status)) return null;
  const manual = !AUTO_ASSIGN && actor !== 'admin-auto';
  const p = manual ? null : await pickProvider(o);
  if (p) { await assignTo(o, p, actor === 'admin-auto' ? 'admin' : actor || 'system'); return p; }
  if (o.status !== 'unassigned') {
    await query("UPDATE orders SET status = 'unassigned', provider_id = NULL, assigned_at = NULL WHERE id = $1", [o.id]);
    await addEvent(o.id, 'system', 'unassigned', manual ? 'Waiting for SthapnaCorp to choose an expert' : 'No available expert matched; owner alerted', false);
    if (opts.notify !== false) {
      const top = await suggestExperts(o, 3);
      await safeSend({
        to: mail.alertTo(),
        subject: `Request ${o.ref} needs an expert: ${o.service}`,
        html: mail.layout('Choose an expert', `
          <p><strong>${mail.esc(o.service)}</strong>${o.city ? ' · ' + mail.esc(o.city) : ''} is waiting for you to choose an expert.</p>
          ${suggestHtml(top)}
          <p><a href="${SITE}/admin">Open admin panel</a></p>`),
      });
    }
  }
  return null;
}
function suggestHtml(top) {
  return top.length
    ? '<p>Suggested (work type, city, workload, rating):</p><ol>' + top.map((x) => `<li>${mail.esc(x.name)} · ${mail.esc(x.qualification)} · ${mail.esc(x.city)} · ${x.open_count} open</li>`).join('') + '</ol>'
    : '<p>No approved, online expert covers this work yet. Approve one who does, or handle it yourself.</p>';
}

// Orders an expert sat on past the acceptance window go back to SthapnaCorp (or, in automatic mode, to the next match).
async function reassignStale() {
  const r = await query(
    `UPDATE orders SET declined_by = array_append(declined_by, provider_id), status = 'new'
     WHERE status = 'assigned' AND assigned_at < NOW() - ($1 || ' hours')::interval RETURNING id`,
    [String(ACCEPT_HOURS)]
  );
  for (const row of r.rows) {
    await addEvent(row.id, 'system', 'expired', 'Not accepted in time', false);
    await allocate(row.id, 'system');
  }
  return r.rows.length;
}

async function clientEmail(o, subject, title, bodyHtml) {
  if (!o.email) return;
  await safeSend({
    to: o.email, replyTo: OWNER(), subject, html: mail.layout(title, bodyHtml + `
      <p><a href="${orderUrl(o)}" style="display:inline-block;background:#0D1B3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open request ${mail.esc(o.ref)}</a></p>
      <p style="font-size:13px;color:#7E786F">Questions? Reply to this email or WhatsApp ${SUPPORT_PHONE} quoting ${mail.esc(o.ref)}.</p>`),
  });
}

// Message in the order chat, with an email to whoever did not write it.
async function postMessage(o, sender, body) {
  if (sender !== 'admin') {
    const masked = maskContact(body);
    if (masked !== body) await addEvent(o.id, sender, 'contact_hidden', `Contact details hidden in a ${sender} message`, false);
    body = masked;
  }
  const r = await query('INSERT INTO order_messages (order_id, sender, body) VALUES ($1,$2,$3) RETURNING id, at, sender, body', [o.id, sender, body]);
  const e = mail.esc;
  const quote = `<p style="background:#F2EEE6;padding:12px;border-radius:6px;white-space:pre-wrap">${e(body)}</p>`;
  if (sender !== 'client') {
    await clientEmail(o, `New message on request ${o.ref}`, sender === 'admin' ? 'Message from SthapnaCorp' : 'Message from your expert', quote + '<p>Reply from your request page.</p>');
  }
  if (sender !== 'expert' && o.provider_id && WORKING.concat('completed').includes(o.status)) {
    const p = (await query('SELECT name, email FROM providers WHERE id = $1', [o.provider_id])).rows[0];
    if (p) await safeSend({ to: p.email, subject: `Message on job ${o.ref} from ${sender === 'admin' ? 'SthapnaCorp' : 'the customer'}`, html: mail.layout('New message', quote + `<p><a href="${SITE}/provider">Reply from your jobs page</a></p>`) });
  }
  if (sender !== 'admin') await safeSend({ to: OWNER(), subject: `[${o.ref}] ${sender} wrote: ${body.slice(0, 60)}`, html: mail.layout('Order chat', quote + `<p><a href="${SITE}/admin">Open admin panel</a></p>`) });
  return r.rows[0];
}

// Payment received (online or marked by admin): the expert can start.
async function markPaid(o, ref, actor) {
  await query(`UPDATE orders SET payment_status = 'paid', paid_at = NOW(), payment_ref = $1,
               status = CASE WHEN status IN ('quoted','approved','accepted') THEN 'paid' ELSE status END WHERE id = $2`, [ref || null, o.id]);
  const m = payout(o);
  await addEvent(o.id, actor, 'paid', `Payment of ${rupees(m.total)} received. Your expert will start now.`);
  await clientEmail(o, `Payment received for request ${o.ref}`, 'Payment received', `<p>Thank you. We have received ${rupees(m.total)} for <strong>${mail.esc(o.service)}</strong>. Your expert will start work and keep you updated on your request page.</p>`);
  if (o.provider_id) {
    const p = (await query('SELECT name, email FROM providers WHERE id = $1', [o.provider_id])).rows[0];
    if (p) await safeSend({ to: p.email, subject: `Paid: start job ${o.ref} (${o.service})`, html: mail.layout('Customer has paid', `<p>The customer has paid for <strong>${mail.esc(o.service)}</strong>. Please start the work and post updates on your jobs page.</p><p><a href="${SITE}/provider">Open my jobs</a></p>`) });
  }
  await safeSend({ to: OWNER(), subject: `Payment received: ${o.ref} ${rupees(m.total)}`, html: mail.layout('Payment received', `<p>${mail.esc(o.service)} · ${mail.esc(o.name)} · ${rupees(m.total)} (expert fee ${rupees(m.price)} + platform fee ${rupees(m.platform_fee)}) · ref ${mail.esc(ref || actor)}</p>`) });
}

// SthapnaCorp's platform fee is charged on top of the expert's professional fee and shown separately.
function platformFee(fee, pct) {
  const f = Number(fee || 0);
  if (!f) return 0;
  return Math.max(PLATFORM_FEE_MIN, Math.round(f * (pct == null ? PLATFORM_FEE_PCT : Number(pct)) / 100));
}
// An order SthapnaCorp handles itself: taken in-house from admin (no expert, commission marked 0).
// The client pays one SthapnaCorp fee, with no separate platform fee, and there is nobody to pay out.
function inHouse(o) {
  return !!o && !o.provider_id && o.commission_pct != null && Number(o.commission_pct) === 0 && !['new', 'unassigned', 'assigned'].includes(o.status);
}
const IN_HOUSE_NAME = 'SthapnaCorp team';
function payout(o) {
  const price = Number(o.quote_amount || 0);
  if (inHouse(o)) return { price, pct: 0, platform_fee: 0, total: price, expert_earning: 0, in_house: true };
  const pct = o.commission_pct == null ? PLATFORM_FEE_PCT : Number(o.commission_pct);
  const fee = platformFee(price, pct);
  return { price, pct, platform_fee: fee, total: price + fee, expert_earning: price };
}

module.exports = {
  ACCEPT_HOURS, OPEN, WORKING, STATUS_LABEL, SITE, OWNER, SUPPORT_PHONE,
  token, hash, clean, rupees, firstName, shortName, payments, cookie, setCookie,
  inHouse, IN_HOUSE_NAME, addEvent, allocate, assignTo, suggestExperts, suggestHtml, AUTO_ASSIGN, reassignStale, clientEmail, safeSend, orderUrl, expertCard, postMessage, markPaid, payout, platformFee, maskContact, PLATFORM_FEE_PCT, PLATFORM_FEE_MIN,
};
