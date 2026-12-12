// Sthapna Setu: checked, non-professional providers for registrations and licences, listed by
// service, state and city, with ratings from finished jobs. Customers ask a provider for a written
// quote, accept or decline it, and pay the provider directly. SthapnaCorp charges the provider a fixed
// fee for each accepted quote. No prices appear on listing pages: the full price, with GST, appears
// only in the customer's written quote.
//
// Preview deployments share the production database, so anything that is not the production
// deployment runs Setu on sample data: it reads and writes nothing and sends no email.
const crypto = require('crypto');
const S = require('../../assets/setu-data.js');
const DEMO = require('./setu-demo');
// Standard fee per accepted quote (rupees, before GST). Can be changed for one provider in the admin tab.
const STD_FEE = 199;
// Early providers: anyone who applies on or before this date pays no fee on accepted quotes for
// FREE_MONTHS months from the day they are listed.
const FREE_JOIN_BY = '2027-03-31';
const FREE_MONTHS = 3;
const { isAdmin } = require('./auth');

const LIVE = process.env.VERCEL_ENV === 'production' || process.env.SETU_DB === '1';
const SITE = process.env.SITE_URL || 'https://www.sthapnacorp.com';
const SUPPORT = '+91 86861 45656';

let db, mail, ready;
function deps() {
  if (!db) { db = require('./db'); mail = require('./mail'); }
}
async function q(text, params) {
  deps();
  if (!ready) ready = db.query(require('./setu-schema')).catch((e) => { ready = null; throw e; });
  await ready;
  return db.query(text, params);
}
function send(msg) {
  deps();
  if (!mail.configured() || !msg.to) return Promise.resolve();
  return mail.send(msg).catch((err) => console.error('setu mail failed:', msg.subject, err.message));
}
const OWNER = () => process.env.NOTIFY_EMAIL || process.env.SMTP_USER;
// Alerts to SthapnaCorp go to the site inbox and the owner's own alert address.
const ALERTS = () => { deps(); return mail.alertTo(); };
// Today's date in India, as YYYY-MM-DD.
const todayIST = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const FREE_SQL = `to_char(p.fee_free_until, 'YYYY-MM-DD') AS free_until`;
function isFree(freeUntil) { return !!freeUntil && String(freeUntil).slice(0, 10) >= todayIST(); }
function niceDay(iso) { return new Date(String(iso).slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
function portalLink(key) { return `${SITE}/setu/partner?k=${key}`; }
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const layout = (t, b) => { deps(); return mail.layout(t, b); };

function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function digits(v) { return String(v || '').replace(/\D/g, '').slice(-10); }
function token() { return crypto.randomBytes(24).toString('base64url'); }
function code(n) { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const b = crypto.randomBytes(n); for (let i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'provider'; }
function svcName(k) { const s = S.service(k); return s ? s.name : k; }
function money(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const STATUS_LABEL = {
  new: 'Waiting for the provider\'s quote', quoted: 'Quote ready for you', accepted: 'Quote accepted, work in progress',
  declined: 'You declined the quote', delivered: 'Provider says the work is done', done: 'Finished', cancelled: 'Closed',
};

// Where a provider can be found: an all-India service matches any state; a city service needs the city.
function coverageSql(svc, state, city, p) {
  const level = svc.level;
  p.push(svc.key, state);
  let sql = `c.service = $${p.length - 1} AND (c.state = $${p.length} OR c.state = '*')`;
  if (level === 'city') { p.push(city.toLowerCase()); sql += ` AND lower(c.city) = $${p.length}`; }
  return sql;
}

const STATS = `
  (SELECT ROUND(AVG(r.rating)::numeric, 1) FROM setu_requests r WHERE r.provider_id = p.id AND r.rating_status = 'shown') AS rating,
  (SELECT COUNT(*)::int FROM setu_requests r WHERE r.provider_id = p.id AND r.rating_status = 'shown') AS ratings,
  (SELECT COUNT(*)::int FROM setu_requests r WHERE r.provider_id = p.id AND r.status = 'done') AS done`;

// Public list, ranked the same way for everyone: average rating once a provider has three or more,
// then finished jobs, then the most recent check. No provider can pay to rank higher.
async function list(b) {
  const svc = S.service(b.service);
  const state = clean(b.state, 60), city = clean(b.city, 60);
  if (!svc) return { status: 400, body: { error: 'Choose a service.' } };
  if (!S.stateOk(state)) return { status: 400, body: { error: 'Choose your state.' } };
  if (svc.level === 'city' && !city) return { status: 400, body: { error: 'Enter your city.' } };
  if (!LIVE) {
    const rows = DEMO.PROVIDERS.filter((p) => p.coverage.some((c) => c[0] === svc.key && (c[1] === state || c[1] === '*') && (svc.level !== 'city' || c[2].toLowerCase() === city.toLowerCase())));
    return { body: { demo: true, providers: rows.map(pub) } };
  }
  const p = [];
  const where = coverageSql(svc, state, city, p);
  const r = await q(`SELECT * FROM (SELECT p.id, p.slug, p.business_name, p.city, p.state, p.about, p.checked_on, ${STATS}
      FROM setu_providers p WHERE p.status = 'listed' AND EXISTS (SELECT 1 FROM setu_coverage c WHERE c.provider_id = p.id AND c.active AND ${where})) x
    ORDER BY (CASE WHEN ratings >= 3 THEN rating END) DESC NULLS LAST, done DESC, checked_on DESC NULLS LAST, id`, p);
  return { body: { providers: r.rows.map(pub) } };
}
function pub(p) {
  return { slug: p.slug, business_name: p.business_name, city: p.city, state: p.state, about: p.about, checked_on: p.checked_on,
    rating: p.ratings >= 1 && p.rating != null ? Number(p.rating) : null, ratings: p.ratings || 0, done: p.done || 0 };
}

async function provider(b) {
  const slug = clean(b.slug, 80);
  if (!LIVE) {
    const p = DEMO.PROVIDERS.find((x) => x.slug === slug);
    if (!p) return { status: 404, body: { error: 'This provider is not listed.' } };
    return { body: { demo: true, provider: { ...pub(p), address: p.address, customer_care: p.customer_care, gstin: p.gstin || null,
      coverage: p.coverage.map((c) => ({ service: c[0], state: c[1], city: c[2] })), reviews: DEMO.REVIEWS[p.id] || [] } } };
  }
  const p = (await q(`SELECT p.*, ${STATS} FROM setu_providers p WHERE p.slug = $1 AND p.status = 'listed'`, [slug])).rows[0];
  if (!p) return { status: 404, body: { error: 'This provider is not listed.' } };
  const cov = (await q('SELECT service, state, city FROM setu_coverage WHERE provider_id = $1 AND active ORDER BY service, state, city', [p.id])).rows;
  const rev = (await q(`SELECT rating, review, rated_at AS at, service, provider_reply AS reply, name FROM setu_requests
    WHERE provider_id = $1 AND rating_status = 'shown' ORDER BY rated_at DESC LIMIT 30`, [p.id])).rows
    .map((x) => ({ ...x, name: shortName(x.name) }));
  return { body: { provider: { ...pub(p), address: p.address, customer_care: p.customer_care, gstin: p.gstin || null, coverage: cov, reviews: rev } } };
}
function shortName(n) { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0) + '.' : p[0]; }

// A business that wants to be listed. Nothing is public until every check is done.
async function join(b) {
  if (b.website) return { body: { ok: true } };
  const p = {
    business_name: clean(b.business_name, 160), contact_name: clean(b.contact_name, 100), email: clean(b.email, 160).toLowerCase(),
    mobile: clean(b.mobile, 20), customer_care: clean(b.customer_care, 20), address: clean(b.address, 400),
    city: clean(b.city, 60), state: clean(b.state, 60), gstin: clean(b.gstin, 15).toUpperCase(), about: clean(b.about, 1500),
  };
  const req = (Array.isArray(b.requested) ? b.requested : []).slice(0, 40).map((x) => ({
    service: clean(x && x.service, 40), state: clean(x && x.state, 60), city: clean(x && x.city, 60) }))
    .filter((x) => S.service(x.service) && (x.state === '*' ? S.service(x.service).level === 'india' : S.stateOk(x.state)));
  if (!p.business_name) return { status: 400, body: { error: 'Enter your business name.' } };
  if (!p.contact_name) return { status: 400, body: { error: 'Enter the name of the person we should speak to.' } };
  if (!EMAIL_RE.test(p.email)) return { status: 400, body: { error: 'Enter a valid email.' } };
  if (digits(p.mobile).length < 10) return { status: 400, body: { error: 'Enter a 10-digit mobile number.' } };
  if (!p.city || !S.stateOk(p.state)) return { status: 400, body: { error: 'Enter your city and choose your state.' } };
  if (p.gstin && !GSTIN_RE.test(p.gstin)) return { status: 400, body: { error: 'That GSTIN does not look right. Leave it blank if you do not have one.' } };
  if (!req.length) return { status: 400, body: { error: 'Add at least one service and state you handle.' } };
  if (req.some((x) => S.service(x.service).level === 'city' && !x.city)) return { status: 400, body: { error: 'For a trade licence, enter the city as well.' } };
  if (b.not_member !== true) return { status: 400, body: { error: 'Sthapna Setu lists only providers who are not practising CAs, CSs, CMAs or advocates. Members can join the SthapnaCorp Expert Network instead.' } };
  if (b.agree !== true) return { status: 400, body: { error: 'Please read and accept the Sthapna Setu provider terms.' } };
  if (!LIVE) return { body: { ok: true, demo: true, free_months: todayIST() <= FREE_JOIN_BY ? FREE_MONTHS : 0 } };
  const exists = (await q('SELECT id FROM setu_providers WHERE email = $1', [p.email])).rows[0];
  if (exists) return { status: 409, body: { error: 'This email has already applied. We will be in touch.' } };
  await q(`INSERT INTO setu_providers (business_name, contact_name, email, mobile, customer_care, address, city, state, gstin, about, requested, terms_accepted_at, utm)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),$12)`,
    [p.business_name, p.contact_name, p.email, p.mobile, p.customer_care || null, p.address || null, p.city, p.state, p.gstin || null, p.about || null,
      JSON.stringify(req), JSON.stringify(b.utm && typeof b.utm === 'object' ? b.utm : {})]);
  const list = req.map((x) => `${esc(svcName(x.service))}: ${x.state === '*' ? 'all India' : esc(x.state)}${x.city ? ', ' + esc(x.city) : ''}`).join('<br>');
  await Promise.all([
    send({ to: p.email, replyTo: OWNER(), subject: 'Your application to Sthapna Setu',
      html: layout('Application received', `<p>Hi ${esc(p.contact_name.split(' ')[0])}, thank you for applying to be listed on Sthapna Setu.</p>
        <p>Before we list anyone we check identity, the business, three past customers and a test job, and we sign a provider agreement. We will contact you to arrange these, usually within a few working days. Keep your ID, business registration and the contact numbers of three past customers ready.</p>
        ${todayIST() <= FREE_JOIN_BY ? `<p>As an early provider, you pay no SthapnaCorp fee on accepted quotes for your first ${FREE_MONTHS} months from the day you are listed.</p>` : ''}
        <p>You can see where your application stands at any time: <a href="${SITE}/setu/partner">${SITE.replace(/^https?:\/\//, '')}/setu/partner</a>, using this email address.</p>
        <p>You applied for:<br>${list}</p>`) }),
    send({ to: ALERTS(), replyTo: p.email, subject: `Setu application: ${p.business_name} (${p.city}, ${p.state})`,
      html: layout('New Sthapna Setu application', `<p><strong>${esc(p.business_name)}</strong> · ${esc(p.contact_name)}<br>${esc(p.city)}, ${esc(p.state)}<br>${esc(p.email)} · ${esc(p.mobile)}${p.gstin ? '<br>GSTIN ' + esc(p.gstin) : ''}</p>
        <p>${list}</p><p>${esc(p.about)}</p><p>Run the checks in the <a href="${SITE}/admin">admin panel</a>, Sthapna Setu tab.</p>`) }),
  ]);
  return { body: { ok: true, free_months: todayIST() <= FREE_JOIN_BY ? FREE_MONTHS : 0 } };
}

// A customer asks one listed provider for a written quote.
async function request(b) {
  if (b.website) return { body: { ok: true } };
  const svc = S.service(b.service);
  const r = { slug: clean(b.slug, 80), state: clean(b.state, 60), city: clean(b.city, 60), name: clean(b.name, 100),
    mobile: clean(b.mobile, 20), email: clean(b.email, 160).toLowerCase(), details: clean(b.details, 2000) };
  if (!svc) return { status: 400, body: { error: 'Choose a service.' } };
  if (!S.stateOk(r.state)) return { status: 400, body: { error: 'Choose your state.' } };
  if (!r.city) return { status: 400, body: { error: 'Enter your city.' } };
  if (!r.name) return { status: 400, body: { error: 'Enter your name.' } };
  if (digits(r.mobile).length < 10) return { status: 400, body: { error: 'Enter a 10-digit mobile number.' } };
  if (!EMAIL_RE.test(r.email)) return { status: 400, body: { error: 'Enter your email so we can send you the quote.' } };
  if (b.consent !== true) return { status: 400, body: { error: 'Please agree that we can share your request with this provider.' } };
  if (!LIVE) return { body: { ok: true, demo: true, ref: 'SETU-DEMO1', token: 'demo-new' } };
  const p = (await q(`SELECT p.* FROM setu_providers p WHERE p.slug = $1 AND p.status = 'listed'`, [r.slug])).rows[0];
  if (!p) return { status: 404, body: { error: 'This provider is not listed any more. Please choose another.' } };
  const params = [p.id];
  const cov = (await q(`SELECT 1 FROM setu_coverage c WHERE c.provider_id = $1 AND c.active AND ${coverageSql(svc, r.state, r.city, params)}`, params)).rows[0];
  if (!cov) return { status: 400, body: { error: 'This provider does not handle that service in your area. Please choose another.' } };
  const recent = (await q(`SELECT COUNT(*)::int AS n FROM setu_requests WHERE right(regexp_replace(mobile, '\\D', '', 'g'), 10) = $1 AND created_at > NOW() - INTERVAL '1 day'`, [digits(r.mobile)])).rows[0].n;
  if (recent >= 5) return { status: 429, body: { error: 'You have sent several requests today. Please wait for the quotes, or call us on ' + SUPPORT + '.' } };
  let ref, t = token(), row;
  for (let i = 0; i < 5 && !row; i++) {
    ref = 'SETU-' + code(6);
    row = (await q(`INSERT INTO setu_requests (ref, token, service, state, city, provider_id, name, mobile, email, details)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (ref) DO NOTHING RETURNING id`,
      [ref, t, svc.key, r.state, r.city, p.id, r.name, r.mobile, r.email, r.details || null])).rows[0];
  }
  if (!row) throw new Error('could not make a reference');
  await event(row.id, 'customer', 'requested');
  const where = `${esc(r.city)}, ${esc(r.state)}`;
  await Promise.all([
    send({ to: r.email, replyTo: OWNER(), subject: `Your quote request ${ref}: ${svc.name}`,
      html: layout('Quote requested', `<p>Hi ${esc(r.name.split(' ')[0])}, we have sent your request for <strong>${esc(svc.name)}</strong> to ${esc(p.business_name)}.</p>
        <p>They will send you a written quote with the full price, including GST. You can accept or decline it; nothing is agreed until you accept.</p>
        <p><a href="${SITE}/setu/request?t=${t}">See your request</a> · Reference ${ref}</p>`) }),
    send({ to: p.email, replyTo: OWNER(), subject: `New Setu request ${ref}: ${svc.name} in ${r.city}`,
      html: layout('New quote request', `<p>${esc(r.name)} in ${where} has asked you for a quote for <strong>${esc(svc.name)}</strong>.</p><p>${esc(r.details)}</p>
        <p><a href="${portalLink(p.portal_key)}" style="display:inline-block;background:#0D1B3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Send your quote</a></p>
        <p>The customer's contact details show once they accept your quote. Keep this link private; it opens your Sthapna Setu page.</p>`) }),
  ]);
  return { body: { ok: true, ref, token: t } };
}

async function event(id, actor, kind, note) {
  return q('INSERT INTO setu_events (request_id, actor, kind, note) VALUES ($1,$2,$3,$4)', [id, actor, kind, note || null]);
}

// ----- The customer's own request page (by the private link in their email) -----
async function byToken(t) {
  return (await q(`SELECT r.*, p.business_name, p.slug, p.city AS p_city, p.state AS p_state, p.address AS p_address, p.customer_care AS p_care,
      p.gstin AS p_gstin, p.email AS p_email, p.mobile AS p_mobile, p.fee_per_job, p.portal_key AS p_key, ${FREE_SQL} FROM setu_requests r JOIN setu_providers p ON p.id = r.provider_id WHERE r.token = $1`, [t])).rows[0];
}
function customerView(r) {
  return { ref: r.ref, service: r.service, state: r.state, city: r.city, name: r.name, details: r.details, status: r.status, label: STATUS_LABEL[r.status],
    created_at: r.created_at, quote: r.quote, quoted_at: r.quoted_at, accepted_at: r.accepted_at, delivered_at: r.delivered_at, done_at: r.done_at,
    rating: r.rating, review: r.review, rating_status: r.rating_status,
    provider: { business_name: r.business_name, slug: r.slug, city: r.p_city, state: r.p_state, address: r.p_address, customer_care: r.p_care, gstin: r.p_gstin } };
}

async function customer(action, b) {
  const t = clean(b.t, 80);
  if (!t) return { status: 400, body: { error: 'This link is incomplete. Please open it again from your email.' } };
  if (!LIVE) {
    const view = DEMO.request(t);
    if (action === 'req') return { body: { demo: true, request: { ...view, label: STATUS_LABEL[view.status] } } };
    return { body: { ok: true, demo: true } };
  }
  const r = await byToken(t);
  if (!r) return { status: 404, body: { error: 'We could not find this request. Please open the link from your email again.' } };
  if (action === 'req') return { body: { request: customerView(r) } };
  const sname = svcName(r.service);
  if (action === 'accept') {
    if (r.status !== 'quoted') return { status: 409, body: { error: 'There is no quote waiting for you on this request.' } };
    const free = isFree(r.free_until);
    await q(`UPDATE setu_requests SET status = 'accepted', accepted_at = NOW(), fee_due = $2 WHERE id = $1`, [r.id, free ? 0 : (r.fee_per_job != null ? r.fee_per_job : STD_FEE)]);
    await event(r.id, 'customer', 'accepted');
    await Promise.all([
      send({ to: r.p_email, replyTo: OWNER(), subject: `Quote accepted: ${r.ref} (${sname})`,
        html: layout('Your quote was accepted', `<p>${esc(r.name)} accepted your quote of <strong>${money(r.quote && r.quote.total)}</strong> for ${esc(sname)}.</p>
          <p>Contact: ${esc(r.name)} · ${esc(r.mobile)} · ${esc(r.email)}<br>${esc(r.city)}, ${esc(r.state)}</p>
          <p>The customer pays you directly. Please give them a proper bill, and mark the job delivered on your Sthapna Setu page when the work is done.</p>
          <p>${free ? `No SthapnaCorp fee on this job: you are in your free period until ${niceDay(r.free_until)}.` : `SthapnaCorp fee for this job: ${money(r.fee_per_job != null ? r.fee_per_job : STD_FEE)}, plus GST where applicable, shown on your monthly statement.`}</p>
          <p><a href="${portalLink(r.p_key)}">Open your Sthapna Setu page</a></p>`) }),
      send({ to: r.email, replyTo: OWNER(), subject: `You accepted the quote: ${r.ref}`,
        html: layout('Quote accepted', `<p>${esc(r.business_name)} has your contact details now and will get in touch to start. You pay them directly, as set out in the quote, and they give you the bill.</p>
          <p>${esc(r.business_name)}: ${esc(r.p_care || '')}${r.p_address ? '<br>' + esc(r.p_address) : ''}</p><p><a href="${SITE}/setu/request?t=${t}">Your request</a></p>`) }),
    ]);
    return { body: { ok: true } };
  }
  if (action === 'decline') {
    if (r.status !== 'quoted') return { status: 409, body: { error: 'There is no quote waiting for you on this request.' } };
    await q(`UPDATE setu_requests SET status = 'declined', declined_at = NOW() WHERE id = $1`, [r.id]);
    await event(r.id, 'customer', 'declined', clean(b.reason, 300));
    await send({ to: r.p_email, subject: `Quote declined: ${r.ref}`, html: layout('Quote declined', `<p>${esc(r.name)} declined your quote for ${esc(sname)}.${b.reason ? ' Reason given: ' + esc(clean(b.reason, 300)) : ''}</p>`) });
    return { body: { ok: true } };
  }
  if (action === 'cancel') {
    if (!['new', 'quoted'].includes(r.status)) return { status: 409, body: { error: 'This request can no longer be withdrawn here. Please call us on ' + SUPPORT + '.' } };
    await q(`UPDATE setu_requests SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1`, [r.id]);
    await event(r.id, 'customer', 'cancelled');
    await send({ to: r.p_email, subject: `Request withdrawn: ${r.ref}`, html: layout('Request withdrawn', `<p>${esc(r.name)} withdrew the request for ${esc(sname)}. No action is needed.</p>`) });
    return { body: { ok: true } };
  }
  if (action === 'confirm') {
    if (!['accepted', 'delivered'].includes(r.status)) return { status: 409, body: { error: 'You can confirm once the work has started.' } };
    await q(`UPDATE setu_requests SET status = 'done', done_at = NOW() WHERE id = $1`, [r.id]);
    await event(r.id, 'customer', 'done');
    return { body: { ok: true } };
  }
  if (action === 'rate') {
    const n = Math.round(Number(b.rating));
    if (r.status !== 'done') return { status: 409, body: { error: 'You can rate once you have confirmed the work is finished.' } };
    if (r.rating) return { status: 409, body: { error: 'You have already rated this job.' } };
    if (!(n >= 1 && n <= 5)) return { status: 400, body: { error: 'Choose 1 to 5 stars.' } };
    // A rating is held back from the profile if it comes from the provider's own number or email,
    // or if the same mobile number has already rated this provider.
    const own = digits(r.mobile) === digits(r.p_mobile) || digits(r.mobile) === digits(r.p_care) || (r.email && r.email === r.p_email);
    const twice = (await q(`SELECT 1 FROM setu_requests WHERE provider_id = $1 AND id <> $2 AND rating IS NOT NULL
      AND right(regexp_replace(mobile, '\\D', '', 'g'), 10) = $3`, [r.provider_id, r.id, digits(r.mobile)])).rows[0];
    const status = own || twice ? 'held' : 'shown';
    await q(`UPDATE setu_requests SET rating = $2, review = $3, rated_at = NOW(), rating_status = $4 WHERE id = $1`, [r.id, n, clean(b.review, 1000) || null, status]);
    await event(r.id, 'customer', 'rated', String(n) + (status === 'held' ? ' (held for review)' : ''));
    return { body: { ok: true } };
  }
  return { status: 400, body: { error: 'Unknown action' } };
}

// What a provider sees about each check while their application is open.
const CHECK_FOR_PROVIDER = {
  identity: 'Identity check (PAN, photo ID and a short video call)', business: 'Business check (GSTIN if any, office address)',
  track_record: 'Three past customers and sample certificates', not_member: 'Confirmation that you are not a CA, CS, CMA or advocate',
  test_job: 'A test job', agreement: 'Provider agreement signed',
};

// Lost the link, or want to know where an application stands: we email it to the address on file.
// The answer is the same whether or not the email is known, so nobody can probe who has applied.
async function plink(b) {
  const email = clean(b.email, 160).toLowerCase();
  const done = { body: { ok: true } };
  if (!EMAIL_RE.test(email)) return { status: 400, body: { error: 'Enter the email you applied with.' } };
  if (b.website) return done;
  if (!LIVE) return { body: { ok: true, demo: true } };
  const p = (await q(`SELECT * FROM setu_providers WHERE email = $1 AND (link_sent_at IS NULL OR link_sent_at < NOW() - INTERVAL '10 minutes')`, [email])).rows[0];
  if (!p) return done;
  const first = esc(p.contact_name.split(' ')[0]);
  if (['listed', 'paused'].includes(p.status) && p.portal_key) {
    await q('UPDATE setu_providers SET link_sent_at = NOW() WHERE id = $1', [p.id]);
    await send({ to: p.email, replyTo: OWNER(), subject: 'Your Sthapna Setu link',
      html: layout('Your Sthapna Setu page', `<p>Hi ${first}, here is the private link to ${esc(p.business_name)}'s requests on Sthapna Setu.</p>
        <p><a href="${portalLink(p.portal_key)}" style="display:inline-block;background:#0D1B3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open my requests</a></p>
        <p style="font-size:13px;color:#7E786F">Keep it private. If you did not ask for this, ignore this email.</p>`) });
  } else if (p.status === 'pending') {
    await q('UPDATE setu_providers SET link_sent_at = NOW() WHERE id = $1', [p.id]);
    const ck = p.checks || {};
    const row = (c) => `<li>${ck[c.key] ? '✓' : '○'} ${esc(CHECK_FOR_PROVIDER[c.key] || c.name)}${ck[c.key] ? ' (done)' : ''}</li>`;
    const left = S.CHECKS.filter((c) => !ck[c.key]).length;
    await send({ to: p.email, replyTo: OWNER(), subject: 'Where your Sthapna Setu application stands',
      html: layout('Your application', `<p>Hi ${first}, here is where ${esc(p.business_name)}'s application stands.</p>
        <ul style="list-style:none;padding-left:0">${S.CHECKS.map(row).join('')}</ul>
        <p>${left ? `${left} check${left > 1 ? 's are' : ' is'} still to do. We will contact you to arrange ${left > 1 ? 'them' : 'it'}. You can also reply to this email.` : 'Every check is done. We will list you shortly and email you your private requests link.'}</p>`) });
  }
  return done;
}

// ----- The provider's page (by the private link sent when they were listed) -----
async function partner(action, b) {
  if (action === 'plink') return plink(b);
  const k = clean(b.k, 80);
  if (!k) return { status: 401, body: { error: 'Please open your Sthapna Setu page from the link in your email.' } };
  if (!LIVE) {
    if (action === 'pjobs') return { body: { demo: true, free_until: new Date(Date.now() + 80 * 86400000).toISOString().slice(0, 10), fees: { due: 0, paid: 0, paid_jobs: [] }, ...DEMO.PARTNER } };
    return { body: { ok: true, demo: true } };
  }
  const p = (await q(`SELECT * FROM setu_providers WHERE portal_key = $1 AND status IN ('listed', 'paused')`, [k])).rows[0];
  if (!p) return { status: 401, body: { error: 'This link is not active. Please call us on ' + SUPPORT + '.' } };
  if (action === 'pjobs') {
    const r = await q(`SELECT * FROM setu_requests WHERE provider_id = $1 ORDER BY (status IN ('new','accepted','delivered')) DESC, created_at DESC LIMIT 200`, [p.id]);
    const jobs = r.rows.map((x) => {
      const show = ['accepted', 'delivered', 'done'].includes(x.status);
      return { ref: x.ref, service: x.service, state: x.state, city: x.city, status: x.status, created_at: x.created_at, name: x.name, details: x.details,
        mobile: show ? x.mobile : null, email: show ? x.email : null, quote: x.quote, fee_due: x.fee_due, fee_paid_at: x.fee_paid_at,
        rating: x.rating_status === 'shown' ? x.rating : null, review: x.rating_status === 'shown' ? x.review : null, reply: x.provider_reply };
    });
    const freeUntil = (await q(`SELECT ${FREE_SQL} FROM setu_providers p WHERE p.id = $1`, [p.id])).rows[0].free_until;
    const owed = r.rows.filter((x) => x.fee_due != null && Number(x.fee_due) > 0);
    const fees = {
      due: owed.filter((x) => !x.fee_paid_at).reduce((a, x) => a + Number(x.fee_due), 0),
      paid: owed.filter((x) => x.fee_paid_at).reduce((a, x) => a + Number(x.fee_due), 0),
      paid_jobs: owed.filter((x) => x.fee_paid_at).map((x) => ({ ref: x.ref, service: x.service, amount: Number(x.fee_due), paid_at: x.fee_paid_at })),
    };
    return { body: { business_name: p.business_name, status: p.status, fee_per_job: p.fee_per_job != null ? p.fee_per_job : STD_FEE, gst_registered: !!p.gstin,
      free_until: isFree(freeUntil) ? freeUntil : null, fees, jobs } };
  }
  const r = (await q('SELECT * FROM setu_requests WHERE ref = $1 AND provider_id = $2', [clean(b.ref, 20), p.id])).rows[0];
  if (!r) return { status: 404, body: { error: 'Request not found.' } };
  const sname = svcName(r.service);
  if (action === 'quote') {
    if (!['new', 'quoted'].includes(r.status)) return { status: 409, body: { error: 'This request can no longer be quoted.' } };
    const fee = Number(b.fee), govt = Number(b.govt_fee || 0);
    if (!(fee > 0 && fee <= 500000)) return { status: 400, body: { error: 'Enter your service fee in rupees.' } };
    if (!(govt >= 0 && govt <= 500000)) return { status: 400, body: { error: 'Enter the government fee in rupees, or 0.' } };
    const pct = p.gstin ? 18 : 0;
    const gst = Math.round(fee * pct) / 100;
    const days = clean(b.days, 60), includes = clean(b.includes, 600), excludes = clean(b.excludes, 400);
    if (!days || !includes) return { status: 400, body: { error: 'Say how long it will take and what the fee includes.' } };
    const valid = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const quote = { fee, govt_fee: govt, gst_pct: pct, gst, total: Math.round((fee + govt + gst) * 100) / 100, days, includes, excludes, valid_until: valid };
    await q(`UPDATE setu_requests SET status = 'quoted', quote = $2, quoted_at = NOW() WHERE id = $1`, [r.id, JSON.stringify(quote)]);
    await event(r.id, 'provider', r.status === 'quoted' ? 'requoted' : 'quoted', money(quote.total));
    await send({ to: r.email, replyTo: OWNER(), subject: `Your quote for ${sname}: ${r.ref}`,
      html: layout('Your quote is ready', `<p>${esc(p.business_name)} has sent a written quote for <strong>${esc(sname)}</strong>.</p>
        <p>Service fee ${money(fee)}${pct ? `<br>GST at ${pct}% on the service fee ${money(gst)}` : ''}${govt ? `<br>Government fee ${money(govt)}` : ''}<br><strong>Total ${money(quote.total)}</strong></p>
        <p>Time: ${esc(days)}<br>Includes: ${esc(includes)}${excludes ? '<br>Not included: ' + esc(excludes) : ''}</p>
        <p><a href="${SITE}/setu/request?t=${r.token}">Accept or decline the quote</a></p>`) });
    return { body: { ok: true } };
  }
  if (action === 'pdecline') {
    if (!['new', 'quoted'].includes(r.status)) return { status: 409, body: { error: 'This request can no longer be declined here.' } };
    await q(`UPDATE setu_requests SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1`, [r.id]);
    await event(r.id, 'provider', 'provider_declined', clean(b.reason, 300));
    await send({ to: r.email, replyTo: OWNER(), subject: `About your request ${r.ref}`,
      html: layout('The provider cannot take this up', `<p>${esc(p.business_name)} cannot take up your request for ${esc(sname)}. Please choose another provider on <a href="${SITE}/setu">Sthapna Setu</a>, or call us on ${SUPPORT}.</p>`) });
    return { body: { ok: true } };
  }
  if (action === 'pdone') {
    if (r.status !== 'accepted') return { status: 409, body: { error: 'Only accepted work can be marked delivered.' } };
    await q(`UPDATE setu_requests SET status = 'delivered', delivered_at = NOW() WHERE id = $1`, [r.id]);
    await event(r.id, 'provider', 'delivered', clean(b.note, 300));
    await send({ to: r.email, replyTo: OWNER(), subject: `Work delivered: ${r.ref}`,
      html: layout('Your provider says the work is done', `<p>${esc(p.business_name)} has marked your ${esc(sname)} as done.</p>
        <p>Please confirm on your request page once you have what you need, and rate the provider. If something is wrong, you can raise a complaint there.</p>
        <p><a href="${SITE}/setu/request?t=${r.token}">Confirm and rate</a></p>`) });
    return { body: { ok: true } };
  }
  if (action === 'reply') {
    if (r.rating_status !== 'shown' || r.provider_reply) return { status: 409, body: { error: 'You can reply once to each published review.' } };
    const text = clean(b.reply, 600);
    if (!text) return { status: 400, body: { error: 'Write your reply.' } };
    await q('UPDATE setu_requests SET provider_reply = $2, replied_at = NOW() WHERE id = $1', [r.id, text]);
    return { body: { ok: true } };
  }
  return { status: 400, body: { error: 'Unknown action' } };
}

// ----- Complaints: ticket number at once; grievance officer acknowledges in 48 hours, resolves in a month -----
async function complain(b) {
  if (b.website) return { body: { ok: true } };
  const c = { name: clean(b.name, 100), email: clean(b.email, 160).toLowerCase(), mobile: clean(b.mobile, 20), ref: clean(b.ref, 20).toUpperCase(), text: clean(b.text, 3000) };
  if (!c.name) return { status: 400, body: { error: 'Enter your name.' } };
  if (!EMAIL_RE.test(c.email) && digits(c.mobile).length < 10) return { status: 400, body: { error: 'Enter your email or mobile so we can reply.' } };
  if (c.text.length < 10) return { status: 400, body: { error: 'Tell us what went wrong.' } };
  if (!LIVE) return { body: { ok: true, demo: true, ticket: 'SETU-C-DEMO' } };
  let ticket, row;
  for (let i = 0; i < 5 && !row; i++) {
    ticket = 'SETU-C-' + code(6);
    row = (await q(`INSERT INTO setu_complaints (ticket, request_ref, name, email, mobile, text) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (ticket) DO NOTHING RETURNING id`,
      [ticket, c.ref || null, c.name, EMAIL_RE.test(c.email) ? c.email : null, c.mobile || null, c.text])).rows[0];
  }
  if (!row) throw new Error('could not make a ticket');
  await Promise.all([
    EMAIL_RE.test(c.email) ? send({ to: c.email, replyTo: OWNER(), subject: `Complaint received: ${ticket}`,
      html: layout('We have your complaint', `<p>Hi ${esc(c.name.split(' ')[0])}, your complaint has ticket number <strong>${ticket}</strong>.</p>
        <p>Our grievance officer will acknowledge it within 48 hours and resolve it within one month. Please quote the ticket number if you write to us.</p>`) }) : null,
    send({ to: ALERTS(), replyTo: EMAIL_RE.test(c.email) ? c.email : undefined, subject: `Setu complaint ${ticket}${c.ref ? ' on ' + c.ref : ''}`,
      html: layout('New Sthapna Setu complaint', `<p>${esc(c.name)} · ${esc(c.email)} · ${esc(c.mobile)}${c.ref ? '<br>Request ' + esc(c.ref) : ''}</p><p>${esc(c.text)}</p>
        <p>Acknowledge within 48 hours and resolve within one month, in the <a href="${SITE}/admin">admin panel</a>.</p>`) }),
  ]);
  return { body: { ok: true, ticket } };
}

// ----- SthapnaCorp admin -----
async function admin(action, b) {
  if (!LIVE) return action === 'admin' ? { body: { demo: true, ...DEMO.ADMIN, services: S.SERVICES.map((s) => [s.key, s.name, s.level]), states: S.STATES, checks: S.CHECKS } } : { body: { ok: true, demo: true } };
  if (action === 'admin') {
    const prov = (await q(`SELECT p.id, p.created_at, p.slug, p.business_name, p.contact_name, p.email, p.mobile, p.customer_care, p.address, p.city, p.state, p.gstin, p.about,
        p.requested, p.status, p.checks, p.checked_on, p.fee_per_job, p.admin_notes, ${FREE_SQL}, (p.portal_key IS NOT NULL) AS has_key, ${STATS},
        (SELECT COALESCE(json_agg(json_build_object('service', c.service, 'state', c.state, 'city', c.city) ORDER BY c.service), '[]') FROM setu_coverage c WHERE c.provider_id = p.id AND c.active) AS coverage,
        (SELECT COALESCE(SUM(fee_due), 0) FROM setu_requests r WHERE r.provider_id = p.id AND r.fee_due IS NOT NULL AND r.fee_paid_at IS NULL) AS fees_open
      FROM setu_providers p ORDER BY (p.status = 'pending') DESC, p.created_at DESC`)).rows;
    const reqs = (await q(`SELECT r.id, r.ref, r.created_at, r.service, r.state, r.city, r.status, r.name, r.quote, r.fee_due, r.fee_paid_at, r.rating, r.review, r.rating_status, p.business_name
      FROM setu_requests r JOIN setu_providers p ON p.id = r.provider_id ORDER BY r.created_at DESC LIMIT 300`)).rows;
    const comps = (await q('SELECT * FROM setu_complaints ORDER BY (status = \'open\') DESC, created_at DESC LIMIT 300')).rows;
    return { body: { providers: prov, requests: reqs, complaints: comps, services: S.SERVICES.map((s) => [s.key, s.name, s.level]), states: S.STATES, checks: S.CHECKS } };
  }
  if (action.startsWith('c_')) {
    const c = (await q('SELECT * FROM setu_complaints WHERE id = $1', [Number(b.id)])).rows[0];
    if (!c) return { status: 404, body: { error: 'Not found' } };
    if (action === 'c_ack') await q(`UPDATE setu_complaints SET ack_at = COALESCE(ack_at, NOW()) WHERE id = $1`, [c.id]);
    else if (action === 'c_resolve') {
      const text = clean(b.resolution, 2000);
      if (!text) return { status: 400, body: { error: 'Write how it was resolved.' } };
      await q(`UPDATE setu_complaints SET status = 'resolved', resolved_at = NOW(), ack_at = COALESCE(ack_at, NOW()), resolution = $2 WHERE id = $1`, [c.id, text]);
    } else return { status: 400, body: { error: 'Unknown action' } };
    return { body: { ok: true } };
  }
  if (action.startsWith('r_')) {
    const r = (await q('SELECT * FROM setu_requests WHERE id = $1', [Number(b.id)])).rows[0];
    if (!r) return { status: 404, body: { error: 'Not found' } };
    if (action === 'r_feepaid') {
      const hit = (await q('UPDATE setu_requests SET fee_paid_at = NOW() WHERE id = $1 AND fee_due IS NOT NULL AND fee_paid_at IS NULL RETURNING fee_due', [r.id])).rows[0];
      const p = hit && Number(hit.fee_due) > 0 ? (await q('SELECT * FROM setu_providers WHERE id = $1', [r.provider_id])).rows[0] : null;
      if (p) await send({ to: p.email, replyTo: OWNER(), subject: `Fee received: ${r.ref}`,
        html: layout('Fee received', `<p>Hi ${esc(p.contact_name.split(' ')[0])}, we have received ${money(hit.fee_due)} from ${esc(p.business_name)} as SthapnaCorp's fee for request ${esc(r.ref)} (${esc(svcName(r.service))}).</p>
          <p style="font-size:13px;color:#7E786F">This email acknowledges the payment. It is not a tax invoice.</p>${p.portal_key ? `<p><a href="${portalLink(p.portal_key)}">Your Sthapna Setu page</a> lists every fee paid.</p>` : ''}`) });
    }
    else if (action === 'r_show' || action === 'r_hold') await q('UPDATE setu_requests SET rating_status = $2 WHERE id = $1 AND rating IS NOT NULL', [r.id, action === 'r_show' ? 'shown' : 'held']);
    else return { status: 400, body: { error: 'Unknown action' } };
    await event(r.id, 'admin', action);
    return { body: { ok: true } };
  }
  const p = (await q('SELECT * FROM setu_providers WHERE id = $1', [Number(b.id)])).rows[0];
  if (!p) return { status: 404, body: { error: 'Not found' } };
  if (action === 'check') {
    const key = String(b.key || '');
    if (!S.CHECKS.some((c) => c.key === key)) return { status: 400, body: { error: 'Unknown check' } };
    const checks = { ...(p.checks || {}), [key]: !!b.value };
    await q('UPDATE setu_providers SET checks = $2 WHERE id = $1', [p.id, JSON.stringify(checks)]);
    return { body: { ok: true } };
  }
  if (action === 'update') {
    const fee = b.fee_per_job === '' || b.fee_per_job == null ? null : Number(b.fee_per_job);
    if (fee != null && !(fee >= 0 && fee <= 100000)) return { status: 400, body: { error: 'Enter the fee per accepted job in rupees.' } };
    await q('UPDATE setu_providers SET fee_per_job = $2, admin_notes = $3, customer_care = COALESCE($4, customer_care), address = COALESCE($5, address) WHERE id = $1',
      [p.id, fee, clean(b.admin_notes, 2000) || null, clean(b.customer_care, 20) || null, clean(b.address, 400) || null]);
    if (b.free_until !== undefined) {
      const fu = clean(b.free_until, 10);
      if (fu && !/^\d{4}-\d{2}-\d{2}$/.test(fu)) return { status: 400, body: { error: 'Enter the free-period end date as a date.' } };
      await q('UPDATE setu_providers SET fee_free_until = $2::date, free_reminded_at = CASE WHEN $2::date IS DISTINCT FROM fee_free_until THEN NULL ELSE free_reminded_at END WHERE id = $1', [p.id, fu || null]);
    }
    return { body: { ok: true } };
  }
  if (action === 'cover_add' || action === 'cover_remove') {
    const svc = S.service(b.service), state = clean(b.state, 60), city = clean(b.city, 60);
    if (!svc || !(state === '*' ? svc.level === 'india' : S.stateOk(state))) return { status: 400, body: { error: 'Choose a service and state.' } };
    if (svc.level === 'city' && !city) return { status: 400, body: { error: 'A trade licence needs the city.' } };
    if (action === 'cover_add') await q(`INSERT INTO setu_coverage (provider_id, service, state, city) VALUES ($1,$2,$3,$4) ON CONFLICT (provider_id, service, state, city) DO UPDATE SET active = TRUE`, [p.id, svc.key, state, svc.level === 'city' ? city : '']);
    else await q('UPDATE setu_coverage SET active = FALSE WHERE provider_id = $1 AND service = $2 AND state = $3 AND city = $4', [p.id, svc.key, state, svc.level === 'city' ? city : '']);
    return { body: { ok: true } };
  }
  if (action === 'list') {
    const missing = S.CHECKS.filter((c) => !(p.checks || {})[c.key]).map((c) => c.name);
    if (missing.length) return { status: 400, body: { error: 'Finish every check before listing: ' + missing.join('; ') } };
    if (!p.address || !p.customer_care) return { status: 400, body: { error: 'Add the business address and customer care number first; they are shown on the profile.' } };
    const cov = (await q('SELECT COUNT(*)::int AS n FROM setu_coverage WHERE provider_id = $1 AND active', [p.id])).rows[0].n;
    if (!cov) return { status: 400, body: { error: 'Add at least one service and area first.' } };
    let slug = p.slug;
    if (!slug) {
      slug = slugify(p.business_name + ' ' + p.city);
      if ((await q('SELECT 1 FROM setu_providers WHERE slug = $1 AND id <> $2', [slug, p.id])).rows[0]) slug += '-' + p.id;
    }
    const key = p.portal_key || token();
    await q(`UPDATE setu_providers SET status = 'listed', slug = $2, portal_key = $3, checked_on = COALESCE(checked_on, CURRENT_DATE) WHERE id = $1`, [p.id, slug, key]);
    // Applied by the cut-off date and never given a free period before: no fee for the first months from today.
    await q(`UPDATE setu_providers SET fee_free_until = ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + make_interval(months => $3))::date
      WHERE id = $1 AND fee_free_until IS NULL AND (created_at AT TIME ZONE 'Asia/Kolkata')::date <= $2::date`, [p.id, FREE_JOIN_BY, FREE_MONTHS]);
    const freeUntil = (await q(`SELECT ${FREE_SQL} FROM setu_providers p WHERE p.id = $1`, [p.id])).rows[0].free_until;
    const free = isFree(freeUntil);
    const link = portalLink(key);
    if (p.status !== 'listed') await send({ to: p.email, replyTo: OWNER(), subject: 'You are listed on Sthapna Setu',
      html: layout('You are listed', `<p>Hi ${esc(p.contact_name.split(' ')[0])}, ${esc(p.business_name)} is now listed on Sthapna Setu.</p>
        <p>Customers send you requests through the site. You send each one a written quote with the full price, including GST where you charge it. Once a customer accepts, you get their contact details and they pay you directly.
        ${free ? `As an early provider, you pay SthapnaCorp no fee on quotes accepted up to ${niceDay(freeUntil)}. After that, ` : ''}SthapnaCorp charges you ${money(p.fee_per_job != null ? p.fee_per_job : STD_FEE)}, plus GST where applicable, for each accepted quote, as set out in the <a href="${SITE}/setu/terms#providers">provider terms</a>. There is no fee for requests you do not win.${free ? ' We will remind you a week before your free period ends.' : ''}</p>
        <p>Lost this email? Ask for the link again at <a href="${SITE}/setu/partner">${SITE.replace(/^https?:\/\//, '')}/setu/partner</a>.</p>
        <p>Keep this link private; it opens your requests:<br><a href="${link}">${link}</a></p>`) });
    return { body: { ok: true, slug, link } };
  }
  if (action === 'checked_now') { await q('UPDATE setu_providers SET checked_on = CURRENT_DATE WHERE id = $1', [p.id]); return { body: { ok: true } }; }
  if (action === 'pause' || action === 'reject') {
    await q('UPDATE setu_providers SET status = $2 WHERE id = $1', [p.id, action === 'pause' ? 'paused' : 'rejected']);
    return { body: { ok: true } };
  }
  if (action === 'newkey') {
    const key = token();
    await q('UPDATE setu_providers SET portal_key = $2 WHERE id = $1', [p.id, key]);
    return { body: { ok: true, link: portalLink(key) } };
  }
  return { status: 400, body: { error: 'Unknown action' } };
}

const PUBLIC_GET = { list, provider };
const CUSTOMER = ['req', 'accept', 'decline', 'cancel', 'confirm', 'rate'];
const PARTNER = ['pjobs', 'quote', 'pdecline', 'pdone', 'reply', 'plink'];

async function handler(req, res) {
  try {
    const qs = req.query || {};
    const b = req.method === 'POST' ? (req.body && typeof req.body === 'object' ? req.body : {}) : qs;
    const action = String(qs.action || b.action || '');
    let out;
    if (req.method === 'GET' && PUBLIC_GET[action]) out = await PUBLIC_GET[action](qs);
    else if (action === 'join' && req.method === 'POST') out = await join(b);
    else if (action === 'request' && req.method === 'POST') out = await request(b);
    else if (action === 'complain' && req.method === 'POST') out = await complain(b);
    else if (CUSTOMER.includes(action) && (action === 'req' ? req.method === 'GET' : req.method === 'POST')) out = await customer(action, b);
    else if (PARTNER.includes(action) && (action === 'pjobs' ? req.method === 'GET' : req.method === 'POST')) out = await partner(action, b);
    else if (action === 'admin' || /^(check|update|cover_add|cover_remove|list|checked_now|pause|reject|newkey|c_ack|c_resolve|r_feepaid|r_show|r_hold)$/.test(action)) {
      if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
      if (action !== 'admin' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      out = await admin(action, b);
    } else return res.status(404).json({ error: 'Not found' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(out.status || 200).json(out.body);
  } catch (err) {
    console.error('setu error:', err.message);
    return res.status(500).json({ error: 'Server error. Please WhatsApp us on ' + SUPPORT + '.' });
  }
}
// For the daily 8 AM email (api/cron-reminders.js): what needs SthapnaCorp on Sthapna Setu, and the
// reminders a week before an early provider's free period ends. Production only.
async function digest() {
  if (!LIVE) return null;
  const [pending, unquoted, complaints] = await Promise.all([
    q(`SELECT business_name, city, state, created_at FROM setu_providers WHERE status = 'pending' ORDER BY created_at`),
    q(`SELECT r.ref, r.service, r.city, r.state, r.created_at, p.business_name FROM setu_requests r JOIN setu_providers p ON p.id = r.provider_id
       WHERE r.status = 'new' AND r.created_at < NOW() - INTERVAL '24 hours' ORDER BY r.created_at`),
    q(`SELECT ticket, name, created_at, ack_at FROM setu_complaints WHERE status = 'open' ORDER BY created_at`),
  ]);
  return { pending: pending.rows, unquoted: unquoted.rows.map((r) => ({ ...r, service_name: svcName(r.service) })), complaints: complaints.rows };
}
async function freeReminders() {
  if (!LIVE) return 0;
  const rows = (await q(`SELECT p.*, ${FREE_SQL} FROM setu_providers p WHERE p.status = 'listed' AND p.free_reminded_at IS NULL AND p.fee_free_until IS NOT NULL
    AND p.fee_free_until BETWEEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 7`)).rows;
  for (const p of rows) {
    await q('UPDATE setu_providers SET free_reminded_at = NOW() WHERE id = $1', [p.id]);
    await send({ to: p.email, replyTo: OWNER(), subject: 'Your Sthapna Setu free period ends soon',
      html: layout('Your free period ends soon', `<p>Hi ${esc(p.contact_name.split(' ')[0])}, your free period on Sthapna Setu ends on ${niceDay(p.free_until)}.</p>
        <p>From the next day, SthapnaCorp's fee of ${money(p.fee_per_job != null ? p.fee_per_job : STD_FEE)}, plus GST where applicable, applies to each quote a customer accepts, as set out in the <a href="${SITE}/setu/terms#providers">provider terms</a>. There is still no fee to stay listed and no fee for requests you do not win.</p>
        <p><a href="${portalLink(p.portal_key)}">Open your Sthapna Setu page</a></p>`) });
  }
  return rows.length;
}

module.exports = handler;
module.exports.LIVE = LIVE;
module.exports.digest = digest;
module.exports.freeReminders = freeReminders;
