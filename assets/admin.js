/* SthapnaCorp admin panel. One page; every list is built from the admin API. */
'use strict';

// ── basics ──
const DEMO = /[?&]demo=1\b/.test(location.search) && !/(^|\.)sthapnacorp\.com$/.test(location.hostname);
let ADMIN_PASS = '';
const S = { leads: [], orders: [], setu: null, pros: [], cats: [], dues: null, apps: [], subs: null, lic: null, services: null, health: null, catalogue: null };
const $ = (id) => document.getElementById(id);
const DAY = 86400000;
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const IST = 'Asia/Kolkata';
function dmy(d) { if (!d) return ''; const s = String(d); const only = /^\d{4}-\d{2}-\d{2}$/.test(s); const t = only ? new Date(s + 'T00:00:00Z') : new Date(s); return t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: only ? 'UTC' : IST }); }
function when(d) { if (!d) return ''; return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: IST }); }
function ago(t) { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); if (m < 60) return m + ' min'; const h = Math.round(m / 60); if (h < 48) return h + ' hour' + (h === 1 ? '' : 's'); const d = Math.round(h / 24); return d + ' day' + (d === 1 ? '' : 's'); }
const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
function digits(m) { return String(m || '').replace(/\D/g, ''); }
function waLink(m) { const d = digits(m); return 'https://wa.me/' + (d.length === 10 ? '91' + d : d); }
function contactBtns(m, email) {
  if (!m && !email) return '';
  return (m ? `<a class="btn btn-sm" href="tel:${esc(digits(m))}">Call</a><a class="btn btn-sm btn-wa" href="${esc(waLink(m))}" target="_blank" rel="noopener">WhatsApp</a>` : '') +
    (email ? `<a class="btn btn-sm" href="mailto:${esc(email)}">Email</a>` : '');
}
function srcLabel(utm, page) {
  utm = utm || {};
  if (utm.ref) return 'partner ' + utm.ref;
  if (utm.gclid || utm.utm_medium === 'ads' || utm.utm_medium === 'cpc') return 'Google Ads';
  if (utm.utm_source) return utm.utm_source + (utm.utm_medium ? ' / ' + utm.utm_medium : '');
  if (page) return String(page);
  return 'website';
}
let toastTimer;
function toast(msg, err) { const t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, err ? 6000 : 3500); }
function fail(e) { toast(e && e.message ? e.message : String(e), true); }

async function api(url, method, body) {
  if (DEMO) return demoApi(url, method || 'GET', body);
  const h = { 'x-admin-session': '1' };
  if (ADMIN_PASS) h['x-admin-password'] = ADMIN_PASS;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(url, { method: method || 'GET', headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (r.status === 401) { showLogin(); throw new Error('Please sign in again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong (HTTP ' + r.status + ').');
  return j;
}
function demoApi(url, method) {
  const D = window.ADMIN_DEMO || {};
  if (method !== 'GET') { toast('Preview only: nothing was saved or sent.'); return Promise.resolve({ ok: true, demo: true, link: '(preview)', found: 0, notified: 0, emails: 0, subscribers: 0 }); }
  const u = new URL(url, location.origin);
  const p = u.pathname, q = u.searchParams;
  let out = null;
  if (p === '/api/status') out = D.status;
  else if (p === '/api/leads' && q.get('events')) out = { ready: true, kinds: [{ kind: 'whatsapp', d7: 6, d30: 19 }, { kind: 'call', d7: 2, d30: 7 }, { kind: 'quote_click', d7: 9, d30: 31 }, { kind: 'form_sent', d7: 1, d30: 4 }], pages: [{ page: '/', n: 22 }, { page: '/setu/shops-establishments', n: 9 }, { page: '/setu/gst-registration', n: 7 }] };
  else if (p === '/api/leads') out = D.leads;
  else if (p === '/api/orders') out = q.get('id') ? (D.chat && D.chat[q.get('id')]) || { events: [], messages: [], files: [] } : D.orders;
  else if (p === '/api/services' && q.get('setu')) out = D.setu;
  else if (p === '/api/services') out = D.services;
  else if (p === '/api/providers') out = D.providers;
  else if (p === '/api/updates') out = D.dues;
  else if (p === '/api/applications') out = D.apps;
  else if (p === '/api/subscribe') out = q.get('kind') === 'licence' ? D.lic : D.subs;
  return Promise.resolve(JSON.parse(JSON.stringify(out == null ? [] : out)));
}

// ── sign in ──
function showLogin() {
  $('app').hidden = true; $('login').hidden = false; closeSheet();
  setTimeout(() => $('admin-pass').focus(), 50);
}
async function doLogin() {
  const err = $('login-err'); err.hidden = true;
  ADMIN_PASS = $('admin-pass').value;
  let r;
  try { r = await fetch('/api/status', { headers: { 'x-admin-password': ADMIN_PASS, 'x-admin-session': '1', 'x-admin-remember': $('admin-remember').checked ? '1' : '0' } }); }
  catch (e) { err.textContent = 'Could not reach the website. Check the internet connection and try again.'; err.hidden = false; return; }
  if (r.status === 200) return enterApp(await r.json().catch(() => null));
  ADMIN_PASS = '';
  err.textContent = r.status === 401 ? 'That password did not work. Please try again.' : 'The website had a problem (HTTP ' + r.status + '). Check ADMIN_PASSWORD in Vercel.';
  err.hidden = false; $('admin-pass').value = ''; $('admin-pass').focus();
}
function doLogout() {
  ADMIN_PASS = '';
  if (!DEMO) fetch('/api/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {});
  $('admin-pass').value = '';
  showLogin();
}
function enterApp(health) {
  $('login').hidden = true; $('app').hidden = false;
  $('demo-banner').hidden = !DEMO;
  S.health = health; showHealth();
  route();
  refreshAll();
}

// ── navigation ──
const VIEWS = ['home', 'leads', 'orders', 'setu', 'reminders', 'dues', 'services', 'experts', 'apps', 'more'];
const MORE_VIEWS = ['reminders', 'dues', 'services', 'experts', 'apps', 'more'];
function go(v) { if (location.hash.slice(1) === v) route(); else location.hash = v; }
function route() {
  let v = location.hash.slice(1); if (!VIEWS.includes(v)) v = 'home';
  document.querySelectorAll('[data-v]').forEach((s) => { s.hidden = s.id !== 'v-' + v; });
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  document.querySelectorAll('.bottom button').forEach((b) => b.classList.toggle('on', b.dataset.view === v || (b.dataset.view === 'more' && MORE_VIEWS.includes(v))));
  closeSheet();
  window.scrollTo(0, 0);
  loadView(v);
}
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b && b.tagName === 'BUTTON') go(b.dataset.view); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

function loadView(v) {
  const on = (p) => p.catch(fail);
  if (v === 'home') renderHome();
  if (v === 'leads') { renderLeads(); loadCatalogue().catch(() => {}); }
  if (v === 'orders') renderOrders();
  if (v === 'setu') renderSetu();
  if (v === 'reminders') on(loadReminders());
  if (v === 'dues') on(loadDues());
  if (v === 'services') on(loadServices());
  if (v === 'experts') on(loadPros());
  if (v === 'apps') on(loadApps());
  if (v === 'more') on(loadMore());
}
function currentView() { const v = location.hash.slice(1); return VIEWS.includes(v) ? v : 'home'; }

async function refreshAll() {
  const res = await Promise.allSettled([
    api('/api/leads').then((j) => { S.leads = j || []; }),
    api('/api/orders').then((j) => { S.orders = j || []; }),
    api('/api/services?setu=1&action=admin').then((j) => { S.setu = j; }),
    api('/api/updates').then((j) => { S.dues = j; }),
    api('/api/status').then((j) => { S.health = j; showHealth(); }),
    api('/api/leads?events=1').then((j) => { S.events = j; }),
    api('/api/providers').then((j) => { S.pros = j.providers || []; S.cats = j.categories || []; }),
  ]);
  const bad = res.filter((r) => r.status === 'rejected');
  if (bad.length && $('app').hidden === false) toast('Some lists could not load: ' + bad[0].reason.message, true);
  $('last-refresh').textContent = 'Updated ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST });
  updateCounts();
  loadView(currentView());
}

function showHealth() {
  const h = S.health, box = $('health-bad');
  if (!h || DEMO) { box.hidden = true; return; }
  const rows = [];
  if (h.database && !h.database.ok) rows.push('<b>The database is not working.</b> New enquiries are emailed to you instead of saved here. ' + esc(h.database.hint || ""));
  if (h.email && !h.email.ok) rows.push('<b>Email is not working.</b> You will not get alerts for new enquiries, and clients will not get quote or update emails. ' + esc(h.email.hint || ''));
  box.innerHTML = rows.join('<br>'); box.hidden = !rows.length;
}

// ── what needs the owner ──
function leadKind(l) {
  const s = String(l.service || '');
  if (/^Sthapna Setu: licence pack/i.test(s)) return ['Licence finder', 'blue'];
  if (/^Sthapna Setu:/i.test(s)) return ['Setu call-back', 'gold'];
  return ['Website enquiry', ''];
}
const ORDER_WORDS = {
  new: 'New request', unassigned: 'New request', assigned: 'Offered to an expert', accepted: 'Quote to send', quoted: 'Quote sent, waiting for payment',
  approved: 'Client accepted, collect payment', paid: 'Paid, work to start', in_progress: 'Work in progress', completed: 'Completed', cancelled: 'Cancelled',
};
function orderPill(o) {
  const w = ORDER_WORDS[o.status] || o.status;
  const tone = ['new', 'unassigned', 'accepted', 'approved', 'paid'].includes(o.status) ? 'gold' : o.status === 'completed' ? 'green' : o.status === 'cancelled' ? '' : 'blue';
  return `<span class="pill ${tone}">${esc(w)}</span>`;
}
function docsToCheck(o) { return ((o.work && o.work.checklist && o.work.checklist.items) || []).filter((d) => d.state === 'uploaded').length; }
// The one next step SthapnaCorp owes on an order, or null when it is waiting on someone else.
function orderNext(o) {
  const st = o.status;
  if (st === 'new' || st === 'unassigned') return { text: 'New request. Handle it as the SthapnaCorp team and send a quote.', btn: 'take' };
  if (o.in_house) {
    if (st === 'accepted') return { text: 'Send the quote.', btn: 'work' };
    if (st === 'approved') return { text: 'The client accepted ' + inr(o.money && o.money.total) + '. Collect the payment, then mark it received.', btn: 'paid' };
    if (st === 'paid') return { text: 'Payment received. Start the work and post the first step.', btn: 'work' };
    if (st === 'in_progress') {
      const n = docsToCheck(o);
      if (n) return { text: n + ' document' + (n > 1 ? 's' : '') + ' uploaded by the client to check.', btn: 'work' };
      if (o.eta && o.eta < todayIso()) return { text: 'The expected date (' + dmy(o.eta) + ') has passed. Post an update or a new date.', btn: 'work', late: true };
    }
    return null;
  }
  if (st === 'approved') return { text: 'The client accepted ' + inr(o.money && o.money.total) + '. Collect the payment, then mark it received.', btn: 'paid' };
  if (st === 'completed' && o.payment_status === 'paid' && o.payout_status !== 'paid' && o.provider_id) return { text: 'Pay ' + inr(o.money && o.money.expert_earning) + ' to ' + (o.provider_name || 'the expert') + '.', btn: 'open' };
  return null;
}
function setuNeeds() {
  const s = S.setu; if (!s || s.demo && !DEMO) return [];
  const out = [];
  (s.providers || []).filter((p) => p.status === 'pending').forEach((p) => out.push({ kind: 'app', p, at: p.created_at }));
  (s.requests || []).filter((r) => r.status === 'new' && Date.now() - new Date(r.created_at).getTime() > DAY).forEach((r) => out.push({ kind: 'noquote', r, at: r.created_at }));
  (s.complaints || []).filter((c) => c.status === 'open').forEach((c) => out.push({ kind: 'complaint', c, at: c.created_at }));
  return out;
}
const newLeads = () => S.leads.filter((l) => l.status === 'new').sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const ordersForMe = () => S.orders.filter((o) => orderNext(o)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const freshAnnouncements = () => ((S.dues && S.dues.items) || []).filter((i) => i.status === 'new');
function updateCounts() {
  const c = { leads: newLeads().length, orders: ordersForMe().length, setu: setuNeeds().length, dues: freshAnnouncements().length };
  c.home = c.leads + c.orders + c.setu + c.dues;
  document.querySelectorAll('[data-count]').forEach((el) => { const n = c[el.dataset.count]; el.textContent = n ? String(n) : ''; });
  document.title = (c.home ? '(' + c.home + ') ' : '') + 'SthapnaCorp Admin';
}

function renderHome() {
  const leads = newLeads(), orders = ordersForMe(), setu = setuNeeds(), ann = freshAnnouncements();
  const comps = setu.filter((x) => x.kind === 'complaint').length;
  const tile = (n, label, view) => `<button class="tile${n ? ' hot' : ''}" onclick="go('${view}')"><b>${n}</b><span>${label}</span></button>`;
  $('home-tiles').innerHTML = tile(leads.length, 'Enquiries to call', 'leads') + tile(orders.length, 'Orders to act on', 'orders') +
    tile(setu.length - comps, 'Setu items to check', 'setu') + tile(comps, 'Open complaints', 'setu');
  const groups = [];
  if (leads.length) groups.push(['Clients to call back', leads.map(leadCard).join('')]);
  if (orders.length) groups.push(['Orders', orders.map(orderCard).join('')]);
  if (setu.length) groups.push(['Sthapna Setu', setu.map(setuNeedCard).join('')]);
  if (ann.length) groups.push(['Due date announcements', `<div class="card alert"><h3>${ann.length} new announcement${ann.length > 1 ? 's' : ''} from MCA, CBDT or GST</h3><div class="sub">If one extends a due date, save it so the website shows the new date.</div><div class="acts"><button class="btn btn-sm btn-primary" onclick="go('dues')">Review</button></div></div>`]);
  $('home-body').innerHTML = groups.length
    ? groups.map((g) => `<div class="group"><h2>${g[0]}</h2><div class="list">${g[1]}</div></div>`).join('')
    : '<div class="empty good">Nothing is waiting on you right now.</div>' + homeRecent();
  renderClicks();
}
// Clicks on WhatsApp, call and quote buttons, and forms sent, counted by the website itself.
function renderClicks() {
  const box = $('home-clicks'), ev = S.events;
  if (!box) return;
  if (!ev || !ev.ready) { box.hidden = true; return; }
  const by = {}; (ev.kinds || []).forEach((k) => { by[k.kind] = k; });
  const row = (k, label) => { const x = by[k] || { d7: 0, d30: 0 }; return `<tr><td>${label}</td><td>${x.d7}</td><td>${x.d30}</td></tr>`; };
  const pages = (ev.pages || []).map((p) => `<li>${esc(p.page)} <span class="muted">${p.n}</span></li>`).join('');
  box.innerHTML = `<h2>Enquiry clicks on the website</h2><div class="card"><table class="clicks"><thead><tr><th></th><th>7 days</th><th>30 days</th></tr></thead><tbody>` +
    row('quote_click', 'Get a quote buttons') + row('whatsapp', 'WhatsApp') + row('call', 'Call') + row('form_sent', 'Forms sent') +
    `</tbody></table>` + (pages ? `<div class="sub" style="margin-top:10px">Pages with the most clicks (30 days)</div><ul class="small clicks-pages">${pages}</ul>` : '') +
    `<div class="sub">Counts include your own clicks on the live site. Forms sent also appear under Enquiries or Orders.</div></div>`;
  box.hidden = false;
}
function homeRecent() {
  const live = S.orders.filter((o) => ['quoted', 'in_progress', 'assigned'].includes(o.status)).length;
  const listed = S.setu ? (S.setu.providers || []).filter((p) => p.status === 'listed').length : 0;
  return `<p class="small muted" style="margin-top:12px;text-align:center">${live} order${live === 1 ? '' : 's'} waiting on clients or in progress · ${listed} Setu provider${listed === 1 ? '' : 's'} listed · ${S.leads.length} enquir${S.leads.length === 1 ? 'y' : 'ies'} in all</p>`;
}

// ── enquiries ──
let LEADF = null, LEADQ = '';
const LEAD_STATUS = { new: 'New, to call', contacted: 'Called', quoted: 'Quote shared', won: 'Won', lost: 'Lost' };
function leadCard(l) {
  const [kind, tone] = leadKind(l);
  const converted = /Converted to order/.test(l.notes || '');
  const late = l.status === 'new' && Date.now() - new Date(l.created_at).getTime() > DAY;
  return `<div class="card${l.status === 'new' ? (late ? ' late' : ' alert') : ''}">
    <div class="card-top"><div><h3>${esc(l.name)}${l.company ? ' <span class="muted small">· ' + esc(l.company) + '</span>' : ''}</h3>
      <span class="sub">${esc(String(l.service || 'General enquiry').replace(/^Sthapna Setu: /, ''))}</span></div><span class="pill ${tone}">${kind}</span></div>
    ${l.message ? `<div class="msg">${esc(String(l.message).slice(0, 400))}</div>` : ''}
    <div class="meta${late ? ' late' : ''}">${l.status === 'new' ? 'Waiting ' + ago(l.created_at) : esc(LEAD_STATUS[l.status] || l.status) + ' · received ' + dmy(l.created_at)}${converted ? ' · order created' : ''}</div>
    <div class="acts">${contactBtns(l.mobile, l.email)}
      ${l.status === 'new' ? `<button class="btn btn-sm" onclick="patchLead(${Number(l.id)},{status:'contacted'})">Mark called</button>` : ''}
      <button class="btn btn-sm" onclick="openLead(${Number(l.id)})">Open</button></div></div>`;
}
function renderLeads() {
  const all = S.leads;
  const groups = { new: (l) => l.status === 'new', follow: (l) => ['contacted', 'quoted'].includes(l.status), won: (l) => l.status === 'won', lost: (l) => l.status === 'lost', all: () => true };
  if (!LEADF) LEADF = all.some(groups.new) ? 'new' : 'all';
  const names = { new: 'New', follow: 'Follow up', won: 'Won', lost: 'Lost', all: 'All' };
  $('lead-chips').innerHTML = Object.keys(groups).map((k) => `<button class="chip${LEADF === k ? ' on' : ''}" onclick="LEADF='${k}';renderLeads()">${names[k]} (${all.filter(groups[k]).length})</button>`).join('');
  const q = LEADQ.trim().toLowerCase();
  const rows = all.filter(groups[LEADF]).filter((l) => !q || [l.name, l.mobile, l.email, l.company, l.service, l.message].join(' ').toLowerCase().includes(q));
  $('lead-list').innerHTML = rows.length ? rows.map(leadCard).join('') : `<div class="empty">${all.length ? 'No enquiries here.' : 'No enquiries yet. They appear here as soon as someone fills a form on the website.'}</div>`;
}
async function patchLead(id, body) {
  try {
    const j = await api('/api/leads?id=' + id, 'PATCH', body);
    if (j && j.demo) return;
    const l = S.leads.find((x) => x.id === id); if (l && !DEMO) Object.assign(l, body);
    if (body.status) toast('Saved.');
    updateCounts(); if (!$('sheet').hidden && body.status) openLead(id); loadView(currentView());
  } catch (e) { fail(e); }
}
async function loadCatalogue() {
  if (S.catalogue) return S.catalogue;
  const txt = await fetch('/assets/catalogue.js').then((r) => r.text());
  S.catalogue = JSON.parse(txt.match(/var CATS = (\[.*?\]);\n/s)[1]);
  return S.catalogue;
}
function guessSlug(service) {
  const s = String(service || '').replace(/^Sthapna Setu:\s*/i, '').toLowerCase();
  if (!s || !S.catalogue) return '';
  let best = '', score = 0;
  const words = s.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  S.catalogue.forEach((c) => c.services.forEach((x) => {
    const n = x.name.toLowerCase(); if (n === s) { best = x.slug; score = 99; }
    const sc = words.filter((w) => n.includes(w)).length; if (sc > score) { score = sc; best = x.slug; }
  }));
  return score ? best : '';
}
async function openLead(id) {
  const l = S.leads.find((x) => x.id === id); if (!l) return;
  await loadCatalogue().catch(() => {});
  const converted = /Converted to order/.test(l.notes || '');
  const [kind] = leadKind(l);
  const pick = guessSlug(l.service);
  const opts = (S.catalogue || []).map((c) => `<optgroup label="${esc(c.name)}">` + c.services.map((s) => `<option value="${esc(s.slug)}"${s.slug === pick ? ' selected' : ''}>${esc(s.name)}</option>`).join('') + '</optgroup>').join('');
  const utm = l.utm && Object.keys(l.utm).length ? Object.entries(l.utm).map(([k, v]) => esc(k.replace('utm_', '')) + ': ' + esc(v)).join(', ') : '';
  openSheet(l.name, kind + ' · received ' + when(l.created_at), `
    <div class="box"><dl class="kv">
      <dt>Phone</dt><dd>${esc(l.mobile || '—')}</dd><dt>Email</dt><dd>${esc(l.email || '—')}</dd>
      ${l.company ? `<dt>Business</dt><dd>${esc(l.company)}</dd>` : ''}
      <dt>Asked about</dt><dd>${esc(l.service || 'General enquiry')}</dd>
      ${l.message ? `<dt>Message</dt><dd style="white-space:pre-wrap">${esc(l.message)}</dd>` : ''}
      <dt>Came from</dt><dd>${esc(srcLabel(l.utm, l.page))}${utm ? ' · ' + utm : ''}</dd></dl>
      <div class="row">${contactBtns(l.mobile, l.email)}</div></div>
    <div class="box"><h4>Where it stands</h4>
      <select class="input" onchange="patchLead(${Number(l.id)},{status:this.value})">${Object.entries(LEAD_STATUS).map(([k, v]) => `<option value="${k}"${l.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <label class="field">Private notes<textarea class="input" id="lead-notes">${esc(l.notes || '')}</textarea></label>
      <div><button class="btn btn-sm" onclick="patchLead(${Number(l.id)},{notes:$('lead-notes').value}).then(()=>toast('Notes saved.'))">Save notes</button></div></div>
    ${converted ? '<div class="box"><h4>Order created</h4><p class="small muted">This enquiry is already an order. Find it under Orders.</p><div><button class="btn btn-sm" onclick="go(\'orders\')">Go to Orders</button></div></div>' : `
    <div class="box"><h4>Turn it into an order</h4>
      <p class="hint">When the client wants to go ahead, make an order. The SthapnaCorp team handles it: the client gets an email with their request page, where they see your quote, pay, share documents and follow each step.</p>
      <label class="field">Service<select class="input" id="lo-svc"><option value="">Choose…</option>${opts}</select></label>
      <label class="field">City<input class="input" id="lo-city" placeholder="e.g. Pune"></label>
      <label class="field">Anything to add to the request (optional)<textarea class="input" id="lo-details"></textarea></label>
      <div><button class="btn btn-primary" onclick="leadToOrder(${Number(l.id)})">Make the order</button></div></div>`}`);
}
async function leadToOrder(id) {
  const svc = $('lo-svc').value;
  if (!svc) return toast('Choose the service the client wants.', true);
  try {
    const j = await api('/api/orders', 'POST', { action: 'from_lead', lead_id: id, service_slug: svc, city: $('lo-city').value, details: $('lo-details').value, in_house: true });
    if (j.demo) return;
    toast('Order ' + j.ref + ' made. The client has been emailed their request page.');
    await refreshAll();
    if (j.id) openOrder(j.id);
  } catch (e) { fail(e); }
}
function exportCSV(name, headers, rows) {
  if (!rows.length) return toast('Nothing to download yet.');
  const csv = [headers, ...rows].map((r) => r.map((v) => '"' + (v == null ? '' : String(v)).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'sthapnacorp_' + name + '_' + todayIso() + '.csv'; a.click();
}
function exportLeadsCSV() { exportCSV('enquiries', ['Received', 'Name', 'Mobile', 'Email', 'Business', 'Asked about', 'Message', 'Came from', 'Status', 'Notes'], S.leads.map((l) => [dmy(l.created_at), l.name, l.mobile, l.email, l.company, l.service, l.message, srcLabel(l.utm, l.page), LEAD_STATUS[l.status] || l.status, l.notes])); }

// ── orders ──
let ORDERF = null, ORDERQ = '';
function orderCard(o) {
  const nx = orderNext(o);
  const btn = !nx ? '' : nx.btn === 'take' ? `<button class="btn btn-sm btn-primary" onclick="takeInHouse(${Number(o.id)})">Handle it in-house</button>`
    : nx.btn === 'paid' ? `<button class="btn btn-sm btn-primary" onclick="openOrder(${Number(o.id)},'pay')">Mark payment received</button>`
      : `<button class="btn btn-sm btn-primary" onclick="openOrder(${Number(o.id)})">Work on it</button>`;
  const money = o.quote_amount != null ? inr(o.money ? o.money.total : o.quote_amount) + (o.payment_status === 'paid' ? ' · paid' : ' · not paid yet') : 'No quote yet';
  return `<div class="card${nx ? (nx.late ? ' late' : ' alert') : ''}">
    <div class="card-top"><div><h3>${esc(o.service)}</h3><span class="sub">${esc(o.name)}${o.company ? ' · ' + esc(o.company) : ''} · ${esc(o.city || '')}</span></div>${orderPill(o)}</div>
    <div class="meta"><span class="mono">${esc(o.ref || '')}</span> · ${money}${o.eta ? ' · expected ' + dmy(o.eta) : ''} · placed ${dmy(o.created_at)}${o.message_count ? ' · ' + o.message_count + ' message' + (o.message_count > 1 ? 's' : '') : ''}</div>
    ${nx ? `<div class="msg">${esc(nx.text)}</div>` : ''}
    <div class="acts">${btn}${contactBtns(o.mobile)}${(!nx || nx.btn !== 'work') ? `<button class="btn btn-sm" onclick="openOrder(${Number(o.id)})">Open</button>` : ''}</div></div>`;
}
function renderOrders() {
  const all = S.orders;
  const groups = {
    me: (o) => !!orderNext(o), client: (o) => ['quoted', 'assigned'].includes(o.status) && !orderNext(o),
    work: (o) => ['paid', 'in_progress'].includes(o.status) && !orderNext(o), done: (o) => o.status === 'completed', cancelled: (o) => o.status === 'cancelled', all: () => true,
  };
  if (!ORDERF) ORDERF = all.some(groups.me) ? 'me' : 'all';
  const names = { me: 'Needs you', client: 'Waiting on client', work: 'In progress', done: 'Completed', cancelled: 'Cancelled', all: 'All' };
  $('order-chips').innerHTML = Object.keys(groups).map((k) => `<button class="chip${ORDERF === k ? ' on' : ''}" onclick="ORDERF='${k}';renderOrders()">${names[k]} (${all.filter(groups[k]).length})</button>`).join('');
  const q = ORDERQ.trim().toLowerCase();
  const rows = all.filter(groups[ORDERF]).filter((o) => !q || [o.ref, o.name, o.mobile, o.email, o.company, o.service, o.city].join(' ').toLowerCase().includes(q));
  $('order-list').innerHTML = rows.length ? rows.map(orderCard).join('') : `<div class="empty">${all.length ? 'No orders here.' : 'No orders yet. They appear when a client places a request on the website, or when you turn an enquiry into an order.'}</div>`;
}
async function takeInHouse(id) {
  if (!confirm('Handle this request as the SthapnaCorp team? The client is emailed that you are on it, and sees "SthapnaCorp team" with no personal name.')) return;
  try { const j = await api('/api/orders', 'POST', { action: 'take', order_id: id }); if (j.demo) return; toast('Done. Now send the quote.'); await reloadOrders(); openOrder(id); } catch (e) { fail(e); reloadOrders(); }
}
async function reloadOrders() { S.orders = await api('/api/orders'); updateCounts(); if (currentView() === 'orders') renderOrders(); if (currentView() === 'home') renderHome(); }
async function orderAct(id, body, msg) {
  try {
    const j = await api('/api/orders', 'POST', Object.assign({ order_id: id }, body));
    if (j.demo) return true;
    if (msg) toast(msg);
    await reloadOrders(); if (!$('sheet').hidden) openOrder(id);
    return true;
  } catch (e) { fail(e); return false; }
}
function openOrder(id, focus) {
  const o = S.orders.find((x) => x.id === id); if (!o) return;
  const pre = ['new', 'unassigned', 'assigned'].includes(o.status);
  const unpaid = o.payment_status !== 'paid';
  const closed = ['completed', 'cancelled'].includes(o.status);
  const w = o.work || { steps: [], checklist: { items: [] } };
  const nx = orderNext(o);
  const parts = [];
  if (nx) parts.push(`<div class="banner info" style="margin:0">${esc(nx.text)}</div>`);
  parts.push(`<div class="box"><dl class="kv">
      <dt>Client</dt><dd>${esc(o.name)}${o.company ? ' · ' + esc(o.company) : ''}</dd>
      <dt>Phone</dt><dd>${esc(o.mobile || '—')}</dd><dt>Email</dt><dd>${esc(o.email || '—')}</dd>
      <dt>City</dt><dd>${esc(o.city || '—')}</dd>
      ${o.details ? `<dt>Requirement</dt><dd style="white-space:pre-wrap">${esc(o.details)}</dd>` : ''}
      <dt>Handled by</dt><dd>${o.in_house ? 'SthapnaCorp team' : o.provider_name ? esc(o.provider_name) + ' (expert)' : 'Not yet'}</dd>
      <dt>Came from</dt><dd>${esc(srcLabel(o.utm, o.page))}</dd>
      ${o.rating ? `<dt>Client rating</dt><dd>${Number(o.rating)} of 5${o.review ? ' · ' + esc(o.review) : ''}</dd>` : ''}
    </dl><div class="row">${contactBtns(o.mobile, o.email)}<a class="btn btn-sm" href="/my?t=${esc(o.token)}" target="_blank" rel="noopener">Client's request page</a></div></div>`);
  if (pre) {
    const experts = S.pros.filter((p) => p.status === 'approved');
    parts.push(`<div class="box"><h4>Start this request</h4><p class="hint">The SthapnaCorp team handles it: you send the quote, the client pays, and you post each step until the final documents.</p>
      <div><button class="btn btn-primary" onclick="takeInHouse(${Number(o.id)})">Handle it in-house</button></div>
      ${o.status === 'assigned' ? `<p class="hint">Offered to ${esc(o.provider_name || 'an expert')}, who has not accepted yet.</p>` : ''}
      ${experts.length ? `<details><summary>Offer it to an approved expert instead</summary><div><select class="input" id="o-pro"><option value="auto">Best match</option>${experts.map((p) => `<option value="${Number(p.id)}">${esc(p.name)} (${esc(p.city)})</option>`).join('')}</select>
        <div><button class="btn btn-sm" onclick="orderAct(${Number(o.id)},{action:'assign',provider_id:$('o-pro').value==='auto'?null:Number($('o-pro').value)},'Offered.')">Offer it</button></div></div></details>` : ''}</div>`);
  }
  if (o.in_house && unpaid && ['accepted', 'quoted', 'approved'].includes(o.status)) {
    parts.push(`<div class="box"${focus === 'quote' ? ' id="focus"' : ''}><h4>${o.quote_amount != null ? 'Change the quote' : 'Send the quote'}</h4>
      <div class="grid2"><label class="field">Total fee (₹)<input class="input" id="w-amt" type="number" min="1" inputmode="numeric" value="${o.quote_amount != null ? Number(o.quote_amount) : ''}"></label>
      ${w.tracking ? `<label class="field">Expected completion<input class="input" id="w-qeta" type="date" min="${todayIso()}" value="${esc(o.eta || '')}"></label>` : ''}</div>
      <label class="field">Note for the client (what is included, government fees at actuals)<textarea class="input" id="w-note">${esc(o.quote_note || '')}</textarea></label>
      <div><button class="btn btn-primary" onclick="workQuote(${Number(o.id)})">Send quote to client</button></div>
      <p class="hint">The client sees one SthapnaCorp fee on their request page and gets an email.</p></div>`);
  }
  if (unpaid && o.quote_amount != null && o.status !== 'cancelled') {
    parts.push(`<div class="box"${focus === 'pay' ? ' id="focus"' : ''}><h4>Payment</h4><p class="small">${inr(o.money ? o.money.total : o.quote_amount)} · ${o.status === 'approved' ? 'the client accepted the quote' : 'waiting for the client'}</p>
      <label class="field">UPI or bank reference (optional)<input class="input" id="w-ref" placeholder="e.g. UTR number"></label>
      <div><button class="btn ${o.status === 'approved' ? 'btn-primary' : ''}" onclick="markPaid(${Number(o.id)})">Mark payment received</button></div>
      <p class="hint">The client gets a payment receipt on their request page.</p></div>`);
  }
  if (!o.in_house && !pre && unpaid && !closed) {
    parts.push(`<div class="box"><h4>Expert's fee</h4><p class="hint">For orders an expert handles: their professional fee. SthapnaCorp's fee is added on top for the client.</p>
      <div class="row"><input class="input" id="w-price" type="number" min="1" style="max-width:160px" value="${o.quote_amount != null ? Number(o.quote_amount) : ''}"><button class="btn btn-sm" onclick="orderAct(${Number(o.id)},{action:'price',amount:$('w-price').value},'Price saved.')">Save</button></div></div>`);
  }
  if (o.in_house && !closed && !pre) {
    const steps = (w.steps || []);
    const doneIdx = steps.findIndex((s) => s.k === w.milestone);
    parts.push(`<div class="box"${focus === 'update' ? ' id="focus"' : ''}><h4>Post an update</h4>
      ${w.tracking && steps.length ? `<div class="steps">${steps.map((s, i) => `<div class="${i <= doneIdx ? 'done' : i === doneIdx + 1 ? 'now' : ''}"><i></i>${esc(s.label)}</div>`).join('')}</div>` : ''}
      ${unpaid ? '<p class="hint">You can start or complete the work once the payment is marked received. Messages and dates can go any time.</p>' : ''}
      <div class="grid2">
        <label class="field">Status<select class="input" id="w-status"><option value="">No change</option>${o.status !== 'in_progress' ? '<option value="in_progress">Work in progress</option>' : ''}<option value="completed">Completed</option></select></label>
        ${w.tracking && steps.length ? `<label class="field">Step done<select class="input" id="w-step"><option value="">No change</option>${steps.map((s) => `<option value="${esc(s.k)}"${s.k === w.milestone ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>` : ''}
        ${w.tracking ? `<label class="field">Expected completion<input class="input" id="w-eta" type="date" min="${todayIso()}" value="${esc(o.eta || '')}"></label>` : ''}
      </div>
      <label class="field">Message to the client (optional)<textarea class="input" id="w-msg"></textarea></label>
      <div><button class="btn btn-primary" onclick="workUpdate(${Number(o.id)})">Post update</button></div>
      <p class="hint">The client gets an email and sees it on their request page. Before you mark it completed, upload the final documents below and tick "Final document".</p></div>`);
  }
  if (o.in_house && w.tracking && (w.checklist.items || []).length) {
    parts.push(`<div class="box"><h4>Documents from the client (${Number(w.checklist.done || 0)} of ${Number(w.checklist.total || 0)})</h4>${w.checklist.items.map((d) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small">${esc(d.label)}${d.files ? ` <span class="pill green">${Number(d.files)} uploaded</span>` : ''}</span>
      <select class="input" style="max-width:190px;min-height:34px;font-size:13px" onchange="orderAct(${Number(o.id)},{action:'ih_doc',key:'${esc(d.k)}',state:this.value},'Saved.')"><option value="missing"${d.state === 'missing' || d.state === 'uploaded' ? ' selected' : ''}>${d.state === 'uploaded' ? 'Uploaded, to check' : 'Still needed'}</option><option value="received"${d.state === 'received' ? ' selected' : ''}>Received and checked</option><option value="na"${d.state === 'na' ? ' selected' : ''}>Not needed</option></select></div>`).join('')}</div>`);
  }
  if (o.status === 'completed' && o.payment_status === 'paid' && !o.in_house && o.provider_id) {
    parts.push(`<div class="box"><h4>Expert payout</h4>${o.payout_status === 'paid' ? '<p class="small">Paid out.</p>' : `<p class="small">${inr(o.money && o.money.expert_earning)} to ${esc(o.provider_name || 'the expert')}</p><div><button class="btn btn-sm" onclick="if(confirm('Mark the expert as paid?'))orderAct(${Number(o.id)},{action:'payout'},'Marked paid out.')">Mark expert paid</button></div>`}</div>`);
  }
  parts.push(`<div class="box" id="chat-box"><h4>Messages and files</h4><p class="small muted">Loading…</p></div>`);
  parts.push(`<div class="box"><label class="field">Private notes (only you see these)<textarea class="input" id="o-notes">${esc(o.admin_notes || '')}</textarea></label><div><button class="btn btn-sm" onclick="orderAct(${Number(o.id)},{action:'notes',notes:$('o-notes').value},'Notes saved.')">Save notes</button></div></div>`);
  if (!closed) parts.push(`<details class="box"><summary>Cancel this order</summary><div><label class="field">Note for the client (optional)<input class="input" id="o-cancel"></label><div><button class="btn btn-sm btn-danger" onclick="if(confirm('Cancel this order?'))orderAct(${Number(o.id)},{action:'cancel',message:$('o-cancel').value},'Order cancelled.')">Cancel order</button></div></div></details>`);
  openSheet(o.service, (o.ref || '') + ' · ' + (ORDER_WORDS[o.status] || o.status), parts.join(''));
  const f = $('focus'); if (f) f.scrollIntoView({ block: 'start' });
  loadChat(o.id);
}
async function loadChat(id) {
  let j;
  try { j = await api('/api/orders?id=' + id); } catch (e) { const b = $('chat-box'); if (b) b.innerHTML = '<h4>Messages and files</h4><p class="small muted">Could not load: ' + esc(e.message) + '</p>'; return; }
  const box = $('chat-box'); if (!box) return;
  const who = { client: 'Client', expert: 'Expert', admin: 'SthapnaCorp' };
  const by = { client: 'client', expert: 'expert', admin: 'SthapnaCorp' };
  box.innerHTML = `<h4>Messages and files</h4>
    <div class="chat">${j.messages.length ? j.messages.map((m) => `<div class="bubble ${m.sender === 'admin' ? 'admin' : m.sender === 'client' ? 'client' : ''}"><small>${who[m.sender] || esc(m.sender)} · ${when(m.at)}</small>${esc(m.body)}</div>`).join('') : '<p class="small muted">No messages yet.</p>'}</div>
    <textarea class="input" id="chat-msg" placeholder="Message the client as SthapnaCorp"></textarea>
    <div><button class="btn btn-sm btn-primary" onclick="sendMsg(${Number(id)})">Send message</button></div>
    <div>${j.files.length ? j.files.map((f) => `<div class="small"><button class="link" onclick="getFile(${Number(f.id)},this.dataset.n)" data-n="${esc(f.name)}">${esc(f.name)}</button> <span class="muted">· ${Math.max(1, Math.round(f.size / 1024))} KB · from ${by[f.uploaded_by] || esc(f.uploaded_by)} · ${dmy(f.at)}</span></div>`).join('') : '<p class="small muted">No files yet.</p>'}</div>
    <div class="row"><input type="file" id="up-file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" class="small"><label class="small row" style="gap:6px"><input type="checkbox" id="up-final"> Final document for the client</label><button class="btn btn-sm" onclick="upload(${Number(id)})">Upload</button></div>
    <details><summary>History</summary><div>${j.events.map((e) => `<div class="small"><span class="muted">${when(e.at)}</span> ${e.public ? '' : '(private) '}${esc(e.message || e.kind)}</div>`).join('')}</div></details>`;
}
async function workQuote(id) {
  const eta = $('w-qeta');
  await orderAct(id, { action: 'ih_quote', amount: $('w-amt').value, note: $('w-note').value, eta: eta ? eta.value : '' }, 'Quote sent. The client has been emailed.');
}
async function workUpdate(id) {
  const g = (k) => { const el = $(k); return el ? el.value : ''; };
  if (g('w-status') === 'completed' && !confirm('Mark this order completed? The client is emailed and asked to rate the service.')) return;
  await orderAct(id, { action: 'ih_update', status: g('w-status'), milestone: g('w-step'), eta: g('w-eta'), message: g('w-msg') }, 'Update posted. The client has been emailed.');
}
async function markPaid(id) {
  const ref = $('w-ref') ? $('w-ref').value : '';
  if (!confirm('Mark the payment as received?')) return;
  await orderAct(id, { action: 'mark_paid', ref }, 'Payment marked received.');
}
async function sendMsg(id) {
  const body = $('chat-msg').value.trim(); if (!body) return;
  try { const j = await api('/api/orders', 'POST', { action: 'message', order_id: id, body }); if (j.demo) return; toast('Message sent.'); loadChat(id); } catch (e) { fail(e); }
}
async function upload(id) {
  const f = $('up-file').files[0]; if (!f) return toast('Choose a file first.', true);
  if (f.size > 3 * 1024 * 1024) return toast('Files must be under 3 MB.', true);
  const data = await new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = bad; fr.readAsDataURL(f); });
  try { const j = await api('/api/files', 'POST', { order_id: id, name: f.name, mime: f.type || 'application/octet-stream', data, is_final: $('up-final').checked }); if (j.demo) return; toast('Uploaded.'); loadChat(id); } catch (e) { fail(e); }
}
async function getFile(id, name) {
  if (DEMO) return toast('Preview only: no file to download.');
  const r = await fetch('/api/files?id=' + id, { headers: Object.assign({ 'x-admin-session': '1' }, ADMIN_PASS ? { 'x-admin-password': ADMIN_PASS } : {}) });
  if (!r.ok) return toast('Could not download the file.', true);
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = name || 'file'; a.click();
}
function exportOrdersCSV() { exportCSV('orders', ['Ref', 'Placed', 'Service', 'City', 'Client', 'Mobile', 'Email', 'Business', 'Status', 'Quote', 'Paid', 'Expected', 'Notes'], S.orders.map((o) => [o.ref, dmy(o.created_at), o.service, o.city, o.name, o.mobile, o.email, o.company, ORDER_WORDS[o.status] || o.status, o.quote_amount, o.payment_status === 'paid' ? 'yes' : 'no', o.eta, o.admin_notes])); }

// ── Sthapna Setu ──
let SETUSEG = null;
const setuSvc = (k) => ((S.setu && (S.setu.services || []).find((s) => s[0] === k)) || [k, k])[1];
const setuArea = (st, c) => st === '*' ? 'All India' : (c ? c + ', ' : '') + st;
const SETU_REQ = { new: 'Waiting for the quote', quoted: 'Quote sent', accepted: 'Quote accepted', declined: 'Client declined', delivered: 'Provider says done', done: 'Finished', cancelled: 'Closed' };
const SETU_P = { pending: ['To check', 'gold'], listed: ['Listed', 'green'], paused: ['Paused', ''], rejected: ['Rejected', 'red'] };
function setuNeedCard(x) {
  if (x.kind === 'app') { const p = x.p; return `<div class="card alert"><div class="card-top"><div><h3>${esc(p.business_name)}</h3><span class="sub">Wants to be listed · ${esc(p.city)}, ${esc(p.state)}</span></div><span class="pill gold">Application</span></div><div class="meta">Applied ${ago(p.created_at)} ago. Run the checks, then list them.</div><div class="acts"><button class="btn btn-sm btn-primary" onclick="openProvider(${Number(p.id)})">Check and list</button>${contactBtns(p.mobile)}</div></div>`; }
  if (x.kind === 'noquote') { const r = x.r; return `<div class="card late"><div class="card-top"><div><h3>No quote yet: ${esc(setuSvc(r.service))}</h3><span class="sub">${esc(r.business_name)} has not quoted ${esc(r.name)}</span></div><span class="pill red">${esc(r.ref)}</span></div><div class="meta late">Waiting ${ago(r.created_at)}. Nudge the provider.</div><div class="acts"><button class="btn btn-sm" onclick="SETUSEG='req';go('setu')">Open requests</button></div></div>`; }
  const c = x.c, t0 = new Date(c.created_at).getTime(), due = c.ack_at ? t0 + 30 * DAY : t0 + 2 * DAY, late = Date.now() > due;
  return `<div class="card ${late ? 'late' : 'alert'}"><div class="card-top"><div><h3>Complaint from ${esc(c.name)}</h3><span class="sub">${esc(String(c.text || '').slice(0, 140))}</span></div><span class="pill red">${esc(c.ticket)}</span></div>
    <div class="meta${late ? ' late' : ''}">${c.ack_at ? 'Resolve by ' + dmy(due) : 'Acknowledge by ' + when(due)}</div>
    <div class="acts">${c.ack_at ? '' : `<button class="btn btn-sm btn-primary" onclick="setuAct('c_ack',{id:${Number(c.id)}},'Marked acknowledged.')">Mark acknowledged</button>`}<button class="btn btn-sm" onclick="resolveComplaint(${Number(c.id)})">Resolve</button>${contactBtns(c.mobile, c.email)}</div></div>`;
}
function renderSetu() {
  const s = S.setu;
  if (!s) { $('setu-body').innerHTML = '<p class="muted">Loading…</p>'; return; }
  const P = s.providers || [], R = s.requests || [], C = s.complaints || [];
  const segs = { apps: ['Applications', P.filter((p) => p.status === 'pending')], listed: ['Listed', P.filter((p) => p.status === 'listed')], req: ['Quote requests', R], comp: ['Complaints', C], other: ['Paused or rejected', P.filter((p) => ['paused', 'rejected'].includes(p.status))] };
  if (!SETUSEG) SETUSEG = segs.apps[1].length ? 'apps' : C.some((c) => c.status === 'open') ? 'comp' : 'listed';
  const flag = { apps: segs.apps[1].length, comp: C.filter((c) => c.status === 'open').length, req: R.filter((r) => r.status === 'new' && Date.now() - new Date(r.created_at).getTime() > DAY).length };
  $('setu-seg').innerHTML = Object.keys(segs).map((k) => `<button class="${SETUSEG === k ? 'on' : ''}" onclick="SETUSEG='${k}';renderSetu()">${segs[k][0]}${flag[k] ? `<span class="count">${flag[k]}</span>` : ` <span class="muted">${segs[k][1].length}</span>`}</button>`).join('');
  let html = '';
  if (s.demo && !DEMO) html += '<div class="banner info">Sthapna Setu shows sample data on previews. The live site shows real applications.</div>';
  const list = segs[SETUSEG][1];
  if (SETUSEG === 'apps' || SETUSEG === 'listed' || SETUSEG === 'other') {
    html += list.length ? `<div class="list">${list.map(providerCard).join('')}</div>` : `<div class="empty">${SETUSEG === 'apps' ? 'No applications waiting. Providers apply on the "List your business on Sthapna Setu" page. Anyone who applies by 31 March 2027 pays no fee for their first 3 months.' : 'None.'}</div>`;
  } else if (SETUSEG === 'req') {
    html += list.length ? `<div class="list">${list.map(requestCard).join('')}</div>` : '<div class="empty">No quote requests yet. Clients ask listed providers for quotes from each licence page.</div>';
  } else {
    html += list.length ? `<div class="list">${list.map(complaintCard).join('')}</div>` : '<div class="empty">No complaints.</div>';
  }
  $('setu-body').innerHTML = html;
}
function providerCard(p) {
  const [w, tone] = SETU_P[p.status] || [p.status, ''];
  const asked = (p.requested || []).map((c) => setuSvc(c.service) + ' (' + setuArea(c.state, c.city) + ')').join(', ');
  const cov = (p.coverage || []).length;
  return `<div class="card${p.status === 'pending' ? ' alert' : ''}"><div class="card-top"><div><h3>${esc(p.business_name)}</h3><span class="sub">${esc(p.contact_name)} · ${esc(p.city)}, ${esc(p.state)}</span></div><span class="pill ${tone}">${w}</span></div>
    <div class="meta">${p.status === 'pending' ? 'Applied ' + dmy(p.created_at) + (asked ? ' · asked for ' + esc(asked) : '') : 'Listed for ' + cov + ' licence area' + (cov === 1 ? '' : 's') + (p.free_until ? ' · no fee until ' + dmy(p.free_until) : '') + (Number(p.fees_open) ? ' · fees not yet paid ' + inr(p.fees_open) : '')}</div>
    <div class="acts"><button class="btn btn-sm ${p.status === 'pending' ? 'btn-primary' : ''}" onclick="openProvider(${Number(p.id)})">${p.status === 'pending' ? 'Check and list' : 'Open'}</button>${contactBtns(p.mobile, p.email)}</div></div>`;
}
function requestCard(r) {
  const late = r.status === 'new' && Date.now() - new Date(r.created_at).getTime() > DAY;
  const fee = r.fee_due == null ? '' : Number(r.fee_due) ? (r.fee_paid_at ? 'Fee ' + inr(r.fee_due) + ' received' : 'Fee ' + inr(r.fee_due) + ' to collect') : 'No fee (free period)';
  return `<div class="card${late ? ' late' : ''}"><div class="card-top"><div><h3>${esc(setuSvc(r.service))}</h3><span class="sub">${esc(r.name)} · ${esc(setuArea(r.state, r.city))} · provider ${esc(r.business_name)}</span></div><span class="pill ${r.status === 'done' ? 'green' : late ? 'red' : 'blue'}">${esc(SETU_REQ[r.status] || r.status)}</span></div>
    <div class="meta"><span class="mono">${esc(r.ref)}</span> · ${dmy(r.created_at)}${r.quote && r.quote.total ? ' · quote ' + inr(r.quote.total) : ''}${fee ? ' · ' + fee : ''}${late ? ' · waiting ' + ago(r.created_at) : ''}</div>
    ${r.rating ? `<div class="msg">Rated ${Number(r.rating)} of 5${r.review ? ': ' + esc(r.review) : ''}${r.rating_status === 'held' ? ' (hidden from the profile)' : ''}</div>` : ''}
    <div class="acts">${r.fee_due != null && Number(r.fee_due) && !r.fee_paid_at ? `<button class="btn btn-sm btn-primary" onclick="if(confirm('Mark this fee received? The provider is emailed an acknowledgement (not a tax invoice).'))setuAct('r_feepaid',{id:${Number(r.id)}},'Fee marked received.')">Mark fee received</button>` : ''}
      ${r.rating ? (r.rating_status === 'held' ? `<button class="btn btn-sm" onclick="setuAct('r_show',{id:${Number(r.id)}},'Rating shown.')">Show rating</button>` : `<button class="btn btn-sm" onclick="setuAct('r_hold',{id:${Number(r.id)}},'Rating hidden.')">Hide rating</button>`) : ''}</div></div>`;
}
function complaintCard(c) {
  const t0 = new Date(c.created_at).getTime(), ackBy = t0 + 2 * DAY, resBy = t0 + 30 * DAY, open = c.status === 'open';
  const late = open && Date.now() > (c.ack_at ? resBy : ackBy);
  return `<div class="card${open ? (late ? ' late' : ' alert') : ''}"><div class="card-top"><div><h3>${esc(c.name)}</h3><span class="sub">${esc(c.email || '')} ${esc(c.mobile || '')}${c.request_ref || c.ref ? ' · ' + esc(c.request_ref || c.ref) : ''}</span></div><span class="pill ${open ? 'red' : 'green'}">${open ? 'Open' : 'Resolved'} · ${esc(c.ticket)}</span></div>
    <div class="msg">${esc(c.text)}</div>${c.resolution ? `<div class="msg">Resolved: ${esc(c.resolution)}</div>` : ''}
    <div class="meta${late ? ' late' : ''}">Received ${when(c.created_at)} · ${c.ack_at ? 'acknowledged ' + dmy(c.ack_at) : 'acknowledge by ' + when(ackBy)} · ${c.resolved_at ? 'resolved ' + dmy(c.resolved_at) : 'resolve by ' + dmy(resBy)}</div>
    ${open ? `<div class="acts">${c.ack_at ? '' : `<button class="btn btn-sm btn-primary" onclick="setuAct('c_ack',{id:${Number(c.id)}},'Marked acknowledged.')">Mark acknowledged</button>`}<button class="btn btn-sm" onclick="resolveComplaint(${Number(c.id)})">Resolve</button>${contactBtns(c.mobile, c.email)}</div>` : ''}</div>`;
}
function resolveComplaint(id) {
  openSheet('Resolve complaint', 'Kept on record for the grievance log', `<div class="box"><label class="field">How was it resolved?<textarea class="input" id="c-res"></textarea></label><div><button class="btn btn-primary" onclick="if($('c-res').value.trim())setuAct('c_resolve',{id:${Number(id)},resolution:$('c-res').value}).then(ok=>{if(ok)closeSheet()})">Mark resolved</button></div></div>`);
}
function openProvider(id) {
  const s = S.setu, p = (s.providers || []).find((x) => x.id === id); if (!p) return;
  const [w] = SETU_P[p.status] || [p.status];
  const checks = (s.checks || []).map((c) => `<label><input type="checkbox"${p.checks && p.checks[c.key] ? ' checked' : ''} onchange="setuAct('check',{id:${Number(p.id)},key:'${esc(c.key)}',value:this.checked},'Saved.',true)"> ${esc(c.name)}</label>`).join('');
  const done = (s.checks || []).filter((c) => p.checks && p.checks[c.key]).length;
  const cov = (p.coverage || []).map((c) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small">${esc(setuSvc(c.service))}: ${esc(setuArea(c.state, c.city))}</span><button class="link small" onclick="setuAct('cover_remove',{id:${Number(p.id)},service:this.dataset.s,state:this.dataset.st,city:this.dataset.c},'Removed.',true)" data-s="${esc(c.service)}" data-st="${esc(c.state)}" data-c="${esc(c.city || '')}">Remove</button></div>`).join('') || '<p class="small muted">Not listed for any licence yet. Add what you have checked.</p>';
  const asked = (p.requested || []).map((c) => esc(setuSvc(c.service)) + ': ' + esc(setuArea(c.state, c.city))).join('<br>');
  const svcOpts = (s.services || []).map((x) => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('');
  const stOpts = '<option value="*">All India (online services)</option>' + (s.states || []).map((x) => `<option${x === p.state ? ' selected' : ''}>${esc(x)}</option>`).join('');
  openSheet(p.business_name, w + ' · applied ' + dmy(p.created_at), `
    <div class="box"><dl class="kv"><dt>Contact</dt><dd>${esc(p.contact_name)}</dd><dt>Phone</dt><dd>${esc(p.mobile)}</dd><dt>Email</dt><dd>${esc(p.email)}</dd>
      <dt>Based in</dt><dd>${esc(p.city)}, ${esc(p.state)}</dd>${p.gstin ? `<dt>GSTIN</dt><dd class="mono">${esc(p.gstin)}</dd>` : ''}
      ${asked ? `<dt>Asked to be listed for</dt><dd>${asked}</dd>` : ''}${p.about ? `<dt>About</dt><dd>${esc(p.about)}</dd>` : ''}
      ${p.checked_on ? `<dt>Last checked</dt><dd>${dmy(p.checked_on)}</dd>` : ''}</dl>
      <div class="row">${contactBtns(p.mobile, p.email)}${p.slug && p.status === 'listed' ? `<a class="btn btn-sm" href="/setu/provider?p=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Public profile</a>` : ''}</div></div>
    <div class="box"><h4>Checks (${done} of ${(s.checks || []).length})</h4><div class="checks">${checks}</div></div>
    <div class="box"><h4>Listed for</h4>${cov}
      <div class="grid2"><select class="input" id="sc-s">${svcOpts}</select><select class="input" id="sc-st">${stOpts}</select><input class="input" id="sc-c" placeholder="City (for trade licence)"></div>
      <div><button class="btn btn-sm" onclick="setuAct('cover_add',{id:${Number(p.id)},service:$('sc-s').value,state:$('sc-st').value,city:$('sc-c').value},'Added.',true)">Add</button></div></div>
    <div class="box"><h4>Profile and fee</h4>
      <label class="field">Customer care number shown on the profile<input class="input" id="sp-care" value="${esc(p.customer_care || '')}"></label>
      <label class="field">Business address shown on the profile<textarea class="input" id="sp-addr" rows="2">${esc(p.address || '')}</textarea></label>
      <div class="grid2"><label class="field">Fee per accepted quote (₹, standard 199)<input class="input" id="sp-fee" type="number" min="0" value="${p.fee_per_job == null ? '' : esc(p.fee_per_job)}"></label>
      <label class="field">No fee until<input class="input" id="sp-free" type="date" value="${esc(p.free_until || '')}"></label></div>
      <p class="hint">Providers who apply by 31 March 2027 get 3 months with no fee, set by itself when you list them. GST is added where applicable.</p>
      <label class="field">Private notes<textarea class="input" id="sp-notes" rows="2">${esc(p.admin_notes || '')}</textarea></label>
      ${Number(p.fees_open) ? `<p class="small">Fees not yet paid: <b>${inr(p.fees_open)}</b></p>` : ''}
      <div><button class="btn btn-sm" onclick="setuAct('update',{id:${Number(p.id)},customer_care:$('sp-care').value,address:$('sp-addr').value,fee_per_job:$('sp-fee').value,free_until:$('sp-free').value,admin_notes:$('sp-notes').value},'Saved.',true)">Save</button></div></div>
    <div class="box"><h4>Listing</h4><div class="row">
      ${p.status !== 'listed' ? `<button class="btn btn-primary" onclick="listProvider(${Number(p.id)})">List on Sthapna Setu</button>` : ''}
      ${p.status === 'listed' ? `<button class="btn btn-sm" onclick="setuAct('checked_now',{id:${Number(p.id)}},'Marked rechecked today.',true)">Rechecked today</button><button class="btn btn-sm" onclick="setuAct('newkey',{id:${Number(p.id)}},'key',true)">New private link</button><button class="btn btn-sm" onclick="if(confirm('Pause this listing? Clients stop seeing them.'))setuAct('pause',{id:${Number(p.id)}},'Paused.',true)">Pause</button>` : ''}
      ${p.status === 'pending' ? `<button class="btn btn-sm btn-danger" onclick="if(confirm('Reject this application?'))setuAct('reject',{id:${Number(p.id)}},'Rejected.',true)">Reject</button>` : ''}</div>
      ${p.status !== 'listed' ? '<p class="hint">Listing makes their profile live and emails them their private link for quote requests.</p>' : ''}</div>`);
}
async function listProvider(id) {
  const p = S.setu.providers.find((x) => x.id === id);
  if (!(p.coverage || []).length && !confirm('They are not listed for any licence yet, so no client can find them. List anyway?')) return;
  if (!confirm('List ' + p.business_name + ' on Sthapna Setu? Their profile goes live and they are emailed their private link.')) return;
  await setuAct('list', { id }, 'list', true);
}
async function setuAct(action, body, msg, reopen) {
  try {
    const j = await api('/api/services?setu=1&action=' + action, 'POST', Object.assign({ action }, body));
    if (j.demo) return true;
    if (msg === 'list') alert('Listed. Their profile is live and they have been emailed their private requests link:\n' + j.link);
    else if (msg === 'key') alert('New private requests link (the old one stops working). Send it to the provider:\n' + j.link);
    else if (msg) toast(msg);
    S.setu = await api('/api/services?setu=1&action=admin');
    updateCounts();
    if (reopen && body.id && !$('sheet').hidden) openProvider(body.id);
    if (currentView() === 'setu') renderSetu(); if (currentView() === 'home') renderHome();
    return true;
  } catch (e) { fail(e); return false; }
}
function exportSetuCSV() { const P = (S.setu && S.setu.providers) || []; exportCSV('setu_providers', ['Applied', 'Business', 'Contact', 'Mobile', 'Email', 'City', 'State', 'GSTIN', 'Status', 'No fee until', 'Fees not paid', 'Notes'], P.map((p) => [dmy(p.created_at), p.business_name, p.contact_name, p.mobile, p.email, p.city, p.state, p.gstin, p.status, p.free_until, p.fees_open, p.admin_notes])); }

// ── reminders ──
let REMSEG = 'lic';
function remSeg(k) { REMSEG = k; document.querySelectorAll('#rem-seg button').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); renderReminders(); }
async function loadReminders() {
  const [lic, subs] = await Promise.all([api('/api/subscribe?kind=licence'), api('/api/subscribe')]);
  S.lic = lic || []; S.subs = subs || []; renderReminders();
}
function renderReminders() {
  const box = $('rem-list');
  if (REMSEG === 'lic') {
    const rows = (S.lic || []).slice().sort((a, b) => String(a.expires_on).localeCompare(String(b.expires_on)));
    box.innerHTML = rows.length ? rows.map((x) => { const days = Math.round((new Date(x.expires_on + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / DAY);
      return `<div class="card${x.active && days <= 30 && days >= 0 ? ' alert' : ''}"><div class="card-top"><div><h3>${esc(x.label)}</h3><span class="sub">${esc(x.name)}${x.city || x.state ? ' · ' + esc([x.city, x.state].filter(Boolean).join(', ')) : ''}</span></div><span class="pill ${!x.active ? '' : days < 0 ? 'red' : days <= 30 ? 'gold' : 'blue'}">${!x.active ? 'Stopped' : days < 0 ? 'Expired' : 'Expires ' + dmy(x.expires_on)}</span></div>
      <div class="meta">${x.active && days >= 0 ? days + ' days left · ' : ''}reminders sent: ${esc((x.sent_days || []).map((d) => d + ' days before').join(', ') || 'none yet')}</div>
      <div class="acts">${contactBtns(x.mobile, x.email)}</div></div>`; }).join('') : '<div class="empty">No licence renewal reminders yet. People sign up on each licence page.</div>';
  } else {
    const ent = { pvt: 'Private Limited', llp: 'LLP', opc: 'OPC' };
    const rows = S.subs || [];
    box.innerHTML = rows.length ? rows.map((s) => { const p = s.profile || {}; const also = ['gst', 'tds', 'msme', 'taxAudit'].filter((k) => p[k]).map((k) => ({ gst: 'GST', tds: 'TDS', msme: 'MSME-1', taxAudit: 'Tax audit' })[k]).join(', ');
      return `<div class="card"><div class="card-top"><div><h3>${esc(s.name)}</h3><span class="sub">${esc(s.company || '')}${ent[p.entity] ? ' · ' + ent[p.entity] : ''}${also ? ' · ' + esc(also) : ''}</span></div><span class="pill ${s.active ? 'green' : ''}">${s.active ? 'Active' : 'Unsubscribed'}</span></div>
      <div class="meta">Signed up ${dmy(s.created_at)}</div><div class="acts">${contactBtns(s.mobile, s.email)}</div></div>`; }).join('') : '<div class="empty">No filing reminder sign-ups yet.</div>';
  }
}
async function runReminders() {
  if (!confirm('Send every reminder that is due today now? The site also does this by itself each morning.')) return;
  if (DEMO) return toast('Preview only: nothing was sent.');
  try { const r = await fetch('/api/cron-reminders', { method: 'POST', headers: Object.assign({ 'x-admin-session': '1' }, ADMIN_PASS ? { 'x-admin-password': ADMIN_PASS } : {}) }); const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); toast(`Done: ${j.emails || 0} reminder email(s) sent.`); } catch (e) { fail(e); }
}

// ── due dates and extensions ──
function fyLabel(y) { return y ? 'FY ' + (y - 1) + '-' + String(y).slice(2) : ''; }
async function loadDues() { S.dues = await api('/api/updates'); updateCounts(); renderDues(); }
function renderDues() {
  const d = S.dues || { forms: [], overrides: [], items: [], sources: [] };
  const f = $('ovr-form'), fs = f.elements.form_key;
  if (!fs.options.length) fs.innerHTML = '<option value="">Choose…</option>' + d.forms.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
  const fy = f.elements.fy_end;
  if (!fy.options.length) { const now = new Date(), end = now.getFullYear() - (now.getMonth() < 3 ? 1 : 0); let o = '<option value="">None (use the original due date)</option>'; for (let y = end + 1; y >= end - 3; y--) o += `<option value="${y}"${y === end ? ' selected' : ''}>${fyLabel(y)}</option>`; fy.innerHTML = o; }
  const fresh = d.items.filter((i) => i.status === 'new'), older = d.items.filter((i) => i.status !== 'new');
  const item = (i, fresh) => `<div class="card${fresh ? ' alert' : ''}"><h3 style="font-size:15px"><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a></h3><div class="meta">${esc(i.source_name)} · ${dmy(i.published_at || i.found_at)}${fresh ? '' : ' · ' + ({ applied: 'Applied', dismissed: 'Not relevant', archived: 'Listed before checking started' }[i.status] || esc(i.status))}</div>
    <div class="acts"><button class="btn btn-sm${fresh ? ' btn-primary' : ''}" onclick="useItem(${Number(i.id)})">Make an extension</button>${fresh ? `<button class="btn btn-sm" onclick="duesAct({action:'dismiss',item_id:${Number(i.id)}})">Not relevant</button>` : ''}</div></div>`;
  $('watch-list').innerHTML = fresh.length ? fresh.map((i) => item(i, true)).join('') : '<div class="empty">Nothing new to review.</div>';
  $('watch-old-count').textContent = older.length;
  $('watch-old').innerHTML = older.map((i) => item(i, false)).join('');
  const label = Object.fromEntries(d.forms);
  const act = d.overrides.filter((o) => o.active);
  $('ovr-list').innerHTML = act.length ? act.map((o) => `<div class="card"><div class="card-top"><div><h3>${esc(label[o.form_key] || o.form_key)}</h3><span class="sub">${o.fy_end ? fyLabel(o.fy_end) : 'Was due ' + dmy(o.original_due)} · ${o.kind === 'fee_waiver' ? 'fee waived until' : 'now due'} <b>${dmy(o.new_due)}</b></span></div><span class="pill green">In force</span></div>
    ${o.note ? `<div class="meta">${esc(o.note)}</div>` : ''}<div class="meta">${o.source_url ? `<a href="${esc(o.source_url)}" target="_blank" rel="noopener">${esc(o.source_title || 'Official source')}</a>` : 'No source link'}${o.notified_at ? ' · subscribers emailed ' + dmy(o.notified_at) : ''}</div>
    <div class="acts"><button class="btn btn-sm btn-danger" onclick="if(confirm('Remove this extension? The website goes back to the regular due date.'))duesAct({action:'deactivate',override_id:${Number(o.id)}})">Remove</button></div></div>`).join('') : '<div class="empty">No extensions in force. The website shows the regular due dates.</div>';
  $('src-list').innerHTML = d.sources.map((s) => `<div class="card"><div class="card-top"><div><h3 style="font-size:15px"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></h3><span class="sub small">${s.checked_at ? 'Checked ' + when(s.checked_at) : 'Not checked yet'}${s.ok ? ' · ' + Number(s.scanned) + ' items read, ' + Number(s.matched) + ' about due dates' : ''}</span></div>${s.ok === null || s.ok === undefined ? '' : s.ok ? '<span class="pill green">Working</span>' : '<span class="pill red">Could not read</span>'}</div>${s.ok === false && s.error ? `<div class="meta">${esc(s.error)}</div>` : ''}</div>`).join('');
}
async function duesAct(body) { try { const j = await api('/api/updates', 'POST', body); if (j.demo) return j; await loadDues(); return j; } catch (e) { fail(e); return null; } }
async function checkSources() {
  const b = $('watch-btn'), t = b.textContent; b.disabled = true; b.textContent = 'Checking… (up to a minute)';
  const j = await duesAct({ action: 'check' }); b.disabled = false; b.textContent = t;
  if (j && !j.demo) toast(j.found ? j.found + ' new announcement(s) to review.' : 'Checked. Nothing new since the last check.');
}
function useItem(id) {
  const i = S.dues.items.find((x) => x.id === id); if (!i) return;
  const s = i.suggestion || {}, f = $('ovr-form').elements;
  resetOverrideForm(); f.item_id.value = id;
  if (s.form_key) f.form_key.value = s.form_key;
  if (s.fy_end && [...f.fy_end.options].some((o) => o.value === String(s.fy_end))) f.fy_end.value = String(s.fy_end);
  if (s.new_due) f.new_due.value = s.new_due;
  if (s.kind) f.kind.value = s.kind;
  f.source_url.value = i.url; f.source_title.value = String(i.title).slice(0, 300);
  $('ovr-form-h').scrollIntoView({ behavior: 'smooth' });
  toast('Filled from the announcement. Open the source, confirm the form, year and new date, then save.');
}
function resetOverrideForm() { const f = $('ovr-form'), fy = f.elements.fy_end.value; f.reset(); f.elements.item_id.value = ''; f.elements.fy_end.value = fy; }
async function saveOverride(ev) {
  ev.preventDefault();
  const f = ev.target.elements;
  const body = { action: 'create', item_id: f.item_id.value || null, form_key: f.form_key.value, fy_end: f.fy_end.value || null, original_due: f.original_due.value || null,
    new_due: f.new_due.value, kind: f.kind.value, note: f.note.value, source_url: f.source_url.value, source_title: f.source_title.value, notify: f.notify.checked };
  // Annual filings match by year; monthly and quarterly ones by their original due date.
  if (!['aoc4', 'mgt7', 'agm', 'dpt3', 'itr6', 'itr5', '3cd', 'form11', 'form8', 'gstr9'].includes(body.form_key)) body.fy_end = null;
  const j = await duesAct(body);
  if (j && !j.demo) { resetOverrideForm(); toast('Saved. The website now shows the new date.' + (body.notify ? ' ' + (j.notified || 0) + ' subscriber(s) emailed.' : '')); }
}

// ── services list ──
async function loadServices() {
  const [cats, j] = await Promise.all([loadCatalogue(), api('/api/services')]);
  const st = (j && j.settings) || {};
  $('svc-list').innerHTML = cats.map((c) => `<div class="svc-cat"><h3>${esc(c.name)}</h3>${c.services.map((s) => { const v = st[s.slug] || {};
    return `<div class="svc-row" data-slug="${esc(s.slug)}"><span class="nm">${esc(s.name)}</span>
      <input class="input" data-f="turnaround" placeholder="Turnaround, e.g. 7 to 10 days" value="${esc(v.turnaround || '')}">
      <input class="input" data-f="note" placeholder="Note, e.g. government fee at actuals" value="${esc(v.note || '')}">
      <label class="small row" style="gap:6px;flex-wrap:nowrap"><input type="checkbox" data-f="active"${v.active === false ? '' : ' checked'}> Shown</label></div>`; }).join('')}</div>`).join('');
}
document.addEventListener('change', async (ev) => {
  const row = ev.target.closest && ev.target.closest('.svc-row[data-slug]'); if (!row) return;
  const g = (f) => row.querySelector('[data-f="' + f + '"]');
  try {
    // Price is always sent empty: prices stay off the website and every request is quoted.
    await api('/api/services', 'POST', { slug: row.dataset.slug, price: '', turnaround: g('turnaround').value, note: g('note').value, active: g('active').checked });
    row.classList.add('saved'); setTimeout(() => row.classList.remove('saved'), 900);
  } catch (e) { fail(e); }
});

// ── Expert Network sign-ups ──
async function loadPros() {
  const j = await api('/api/providers'); S.pros = j.providers || []; S.cats = j.categories || [];
  const cat = Object.fromEntries(S.cats);
  $('pro-list').innerHTML = S.pros.length ? S.pros.map((p) => `<div class="card"><div class="card-top"><div><h3>${esc(p.name)}</h3><span class="sub">${esc(p.qualification || '')}${p.firm ? ' · ' + esc(p.firm) : ''} · ${esc(p.city || '')}</span></div><span class="pill ${p.status === 'approved' ? 'green' : p.status === 'pending' ? '' : 'red'}">${p.status === 'approved' ? 'Approved' : p.status === 'pending' ? 'Signed up' : 'Suspended'}</span></div>
    <div class="meta">Signed up ${dmy(p.created_at)}${(p.categories || []).length ? ' · ' + esc(p.categories.map((c) => cat[c] || c).join(', ')) : ''}</div>
    <details><summary>More</summary><div>${p.about ? `<p class="small">${esc(p.about)}</p>` : ''}<div class="row">${contactBtns(p.mobile, p.email)}</div>
      <label class="field">Private notes<textarea class="input" id="pn-${Number(p.id)}">${esc(p.admin_notes || '')}</textarea></label>
      <div class="row"><button class="btn btn-sm" onclick="proAct({action:'update',provider_id:${Number(p.id)},admin_notes:$('pn-${Number(p.id)}').value},'Notes saved.')">Save notes</button>
      ${p.status === 'approved' ? `<button class="btn btn-sm btn-danger" onclick="if(confirm('Suspend? Any order waiting for them goes back to you.'))proAct({action:'suspend',provider_id:${Number(p.id)}},'Suspended.')">Suspend</button>` : `<button class="btn btn-sm" onclick="if(confirm('Approve? Confirm you have verified their membership. You can then offer them orders.'))proAct({action:'approve',provider_id:${Number(p.id)}},'Approved.')">Approve</button>`}</div></div></details></div>`).join('')
    : '<div class="empty">No sign-ups.</div>';
}
async function proAct(body, msg) { try { const j = await api('/api/providers', 'POST', body); if (j.demo) return; toast(msg); loadPros(); } catch (e) { fail(e); } }

// ── old applications ──
const APP_STATUS = { name_pending: 'Name pending', name_approved: 'Name approved', details_received: 'Details received', spice_filed: 'SPICe+ filed', roc_review: 'ROC review', coi_issued: 'Certificate issued' };
async function loadApps() {
  S.apps = (await api('/api/applications')) || [];
  const ent = { pvt: 'Private Limited', llp: 'LLP', opc: 'OPC' };
  $('app-list').innerHTML = S.apps.length ? S.apps.map((a) => `<div class="card"><div class="card-top"><div><h3>${esc(a.name_option1 || 'Application')}</h3><span class="sub">${esc(a.applicant_name || '')} · ${ent[a.entity_type] || ''}</span></div><span class="pill ${a.payment_status === 'paid' ? 'green' : ''}">${a.payment_status === 'paid' ? 'Paid' : 'Not paid'}</span></div>
    <div class="meta">Applied ${dmy(a.created_at)} · ${esc(APP_STATUS[a.filing_status] || 'Name pending')}</div>
    <details><summary>Details</summary><div><dl class="kv"><dt>Email</dt><dd>${esc(a.applicant_email || '—')}</dd><dt>Mobile</dt><dd>${esc(a.applicant_mobile || '—')}</dd><dt>Second name</dt><dd>${esc(a.name_option2 || '—')}</dd><dt>Main object</dt><dd>${esc(a.main_object_1 || '—')}</dd><dt>Payment ID</dt><dd class="mono">${esc(a.razorpay_id || '—')}</dd></dl>
      <label class="field">Stage<select class="input" onchange="appPatch('${esc(a.id)}',{filing_status:this.value})">${Object.entries(APP_STATUS).map(([k, v]) => `<option value="${k}"${(a.filing_status || 'name_pending') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="field">Private notes<textarea class="input" data-app="${esc(a.id)}">${esc(a.admin_notes || '')}</textarea></label>
      <div><button class="btn btn-sm" onclick="appPatch('${esc(a.id)}',{admin_notes:document.querySelector('[data-app=&quot;${esc(a.id)}&quot;]').value})">Save notes</button></div></div></details></div>`).join('')
    : '<div class="empty">No old applications.</div>';
}
async function appPatch(id, body) { try { const j = await api('/api/applications?id=' + encodeURIComponent(id), 'PATCH', body); if (j && j.demo) return; toast('Saved.'); } catch (e) { fail(e); } }
async function exportAppsCSV() { try { if (!S.apps.length) S.apps = (await api('/api/applications')) || []; } catch (e) { return fail(e); } exportCSV('applications', ['Applied', 'Applicant', 'Email', 'Mobile', 'Entity', 'Name 1', 'Name 2', 'Paid', 'Payment ID', 'Stage', 'Notes'], S.apps.map((a) => [dmy(a.created_at), a.applicant_name, a.applicant_email, a.applicant_mobile, a.entity_type, a.name_option1, a.name_option2, a.payment_status, a.razorpay_id, APP_STATUS[a.filing_status] || '', a.admin_notes])); }

// ── more ──
async function loadMore() {
  const h = S.health;
  if (DEMO) { $('health-card').innerHTML = '<span class="muted">Not checked on the preview.</span>'; return; }
  if (!h) { $('health-card').innerHTML = '<span class="muted">Could not check.</span>'; return; }
  const line = (ok, good, bad) => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="pill ${ok ? 'green' : 'red'}">${ok ? 'Working' : 'Problem'}</span><span class="small">${ok ? good : bad}</span></div>`;
  $('health-card').innerHTML = `<div style="display:grid;gap:8px">${line(h.database && h.database.ok, 'Database: enquiries and orders are saved here.', 'Database: ' + esc((h.database && (h.database.hint || h.database.error)) || 'not working'))}${line(h.email && h.email.ok, 'Email: you get alerts and clients get their emails.', 'Email: ' + esc((h.email && (h.email.hint || h.email.error)) || 'not working'))}</div>`;
}

// ── side panel ──
function openSheet(title, sub, html) { $('sheet-title').textContent = title; $('sheet-sub').textContent = sub || ''; $('sheet-body').innerHTML = html; $('sheet').hidden = false; document.body.style.overflow = 'hidden'; $('sheet-body').scrollTop = 0; }
function closeSheet() { $('sheet').hidden = true; document.body.style.overflow = ''; }

// ── start ──
(async function start() {
  if (DEMO) {
    if (!window.ADMIN_DEMO) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/assets/admin-demo.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); setTimeout(ok, 8000); });
    return enterApp(null);
  }
  try {
    const r = await fetch('/api/status', { headers: { 'x-admin-session': '1' } });
    if (r.status === 200) return enterApp(await r.json());
  } catch (e) { /* fall through to sign in */ }
  showLogin();
})();
