// The customer's side of the app: sign in with an emailed code, see orders, chat with the expert,
// accept the quote and pay SthapnaCorp, rate the expert.
const crypto = require('crypto');
const { query, hasV2 } = require('./_lib/db');
const P = require('./_lib/progress');
const mail = require('./_lib/mail');
const M = require('./_lib/market');
const CU = require('./_lib/customer');

const e = mail.esc;
const RANK = { new: 0, unassigned: 0, assigned: 0, accepted: 1, quoted: 2, approved: 2, paid: 3, in_progress: 4, completed: 5 };

const FILE_COLS = (v2) => 'id, at, uploaded_by, name, size' + (v2 ? ', doc_key, is_final' : ', NULL AS doc_key, FALSE AS is_final');

function summary(o, files) {
  const list = P.checklist(o, files || []);
  const nx = P.next(o, list);
  const docsDue = ['paid', 'in_progress'].includes(o.status) && list.missing > 0;
  return { id: o.id, ref: o.ref, token: o.token, service: o.service, created_at: o.created_at, status: o.status,
    status_label: (M.inHouse(o) && o.status === 'accepted' ? 'Preparing your quote' : M.STATUS_LABEL[o.status]) || o.status, step: RANK[o.status], price: o.quote_amount == null ? null : M.payout(o).total, payment_status: o.payment_status,
    needs_action: (o.status === 'quoted') || (o.status === 'completed' && o.rating == null) || docsDue,
    next: nx && nx.who === 'you' ? nx.title : null, milestone_label: P.milestoneLabel(o), eta: P.isoDate(o.eta) };
}

async function detail(o) {
  const v2 = await hasV2();
  const [ev, msgs, files, expert] = await Promise.all([
    query('SELECT at, message FROM order_events WHERE order_id = $1 AND public = TRUE ORDER BY at, id', [o.id]),
    query('SELECT id, at, sender, body FROM order_messages WHERE order_id = $1 ORDER BY at, id', [o.id]),
    query(`SELECT ${FILE_COLS(v2)} FROM order_files WHERE order_id = $1 ORDER BY at`, [o.id]),
    M.inHouse(o) ? { name: M.IN_HOUSE_NAME, in_house: true } : M.WORKING.concat('completed').includes(o.status) ? M.expertCard(o.provider_id) : null,
  ]);
  const pay = M.payments();
  const unpaid = o.payment_status !== 'paid';
  const list = P.checklist(o, files.rows);
  return Object.assign(summary(o, files.rows), {
    checklist: o.status === 'cancelled' ? null : list, steps: P.steps(o), milestone: o.milestone || null,
    next_step: P.next(o, list), paid_at: o.paid_at,
    details: o.details, city: o.city, company: o.company, quote_note: o.quote_note, rating: o.rating, review: o.review,
    charges: o.quote_amount == null ? null : (({ price, platform_fee, total, in_house }) => ({ expert_fee: price, platform_fee, total, in_house: !!in_house }))(M.payout(o)),
    expert, events: ev.rows, messages: msgs.rows, files: files.rows, support_phone: M.SUPPORT_PHONE,
    payments: pay,
    can: {
      pay: o.status === 'quoted' && unpaid && pay.online,
      approve: o.status === 'quoted' && unpaid && !pay.online,
      rate: o.status === 'completed' && o.rating == null,
      cancel: unpaid && !['completed', 'cancelled'].includes(o.status),
      message: o.status !== 'cancelled',
      upload: o.status !== 'cancelled',
      upload_doc: v2 && o.status !== 'cancelled' && o.status !== 'completed',
      receipt: o.payment_status === 'paid',
    },
  });
}

// The order this request may act on: the signed-in customer's own order, or the secret link from the email.
async function findOrder(req, cust) {
  const src = req.method === 'GET' ? req.query : (req.body || {});
  if (src.t) return (await query('SELECT * FROM orders WHERE token = $1', [String(src.t)])).rows[0] || null;
  if (src.id && cust) return (await query('SELECT * FROM orders WHERE id = $1 AND customer_id = $2', [Number(src.id), cust.id])).rows[0] || null;
  return null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function cleanProfile(p) {
  const date = (v) => (DATE_RE.test(String(v || '')) && !isNaN(Date.parse(v)) ? String(v) : '');
  return {
    company: M.clean(p.company, 120),
    entity: ['pvt', 'opc', 'llp'].includes(p.entity) ? p.entity : 'pvt',
    incDate: date(p.incDate),
    agmDate: date(p.agmDate),
    cin: M.clean(p.cin, 21).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
    gst: !!p.gst, tds: !!p.tds, msme: !!p.msme, taxAudit: !!p.taxAudit,
  };
}

// A plain payment receipt the client can print or save as PDF. Not a tax invoice.
function receiptHtml(o) {
  const m = M.payout(o);
  const paid = o.paid_at ? new Date(o.paid_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
  const row = (k, v) => `<tr><td>${k}</td><td class="r">${v}</td></tr>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Payment receipt ${e(o.ref || '')} · SthapnaCorp</title>
<style>body{font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d1d1f;background:#f6f4ef;margin:0;padding:24px}
.sheet{max-width:640px;margin:0 auto;background:#fff;border:1px solid #e3ddd1;border-radius:10px;padding:32px}
.top{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-bottom:2px solid #0D1B3E;padding-bottom:16px;margin-bottom:20px}
.brand{font-weight:800;font-size:22px;color:#0D1B3E}.brand span{color:#B8892B}h1{font-size:18px;margin:0;color:#0D1B3E}
.muted{color:#6b665e;font-size:13px}table{width:100%;border-collapse:collapse;margin:16px 0}td,th{padding:8px 0;border-bottom:1px solid #eee;text-align:left;vertical-align:top}
.r{text-align:right;white-space:nowrap}tr.total td{font-weight:700;border-top:2px solid #0D1B3E;border-bottom:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.btn{display:inline-block;background:#0D1B3E;color:#fff;border:0;border-radius:6px;padding:10px 18px;font:inherit;cursor:pointer}
@media print{body{background:#fff;padding:0}.sheet{border:0}.noprint{display:none}}</style></head><body>
<div class="sheet"><div class="top"><div><div class="brand">Sthapna<span>Corp</span></div><div class="muted">www.sthapnacorp.com</div></div>
<div style="text-align:right"><h1>Payment receipt</h1><div class="muted">Request ${e(o.ref || '')}${paid ? '<br>Paid on ' + paid : ''}</div></div></div>
<div class="grid"><div><div class="muted">Received from</div><strong>${e(o.name)}</strong>${o.company ? '<br>' + e(o.company) : ''}</div>
<div><div class="muted">For</div><strong>${e(o.service)}</strong></div></div>
<table>${m.in_house ? row('Professional fee', M.rupees(m.price)) : row("Expert's professional fee", M.rupees(m.price)) + row('SthapnaCorp platform fee', M.rupees(m.platform_fee))}
<tr class="total"><td>Total received</td><td class="r">${M.rupees(m.total)}</td></tr></table>
${o.payment_ref ? `<p class="muted">Payment reference: ${e(o.payment_ref)}</p>` : ''}
<p class="muted">This receipt confirms the payment received for the request above. It is not a tax invoice. Government fees charged at actuals, if any, are not included.</p>
<p class="noprint"><button class="btn" onclick="window.print()">Print or save as PDF</button></p></div></body></html>`;
}

async function razorpay(path, body) {
  const auth = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
  const r = await fetch('https://api.razorpay.com/v1' + path, { method: 'POST', headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.description) || 'Payment gateway error');
  return j;
}

module.exports = async function (req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const b = req.body || {};

    // ── sign in with a code ──
    if (req.method === 'POST' && b.action === 'code') {
      const email = M.clean(b.email, 160).toLowerCase();
      const c = (await query('SELECT * FROM customers WHERE email = $1', [email])).rows[0];
      if (c) {
        const recent = await query("SELECT COUNT(*)::int AS n FROM customer_tokens WHERE customer_id = $1 AND kind = 'code' AND expires_at > NOW()", [c.id]);
        if (recent.rows[0].n < 3) {
          const code = String(crypto.randomInt(100000, 1000000));
          await query("INSERT INTO customer_tokens (token_hash, customer_id, kind, expires_at) VALUES ($1,$2,'code', NOW() + INTERVAL '10 minutes') ON CONFLICT (token_hash) DO UPDATE SET used = FALSE, attempts = 0, expires_at = EXCLUDED.expires_at", [M.hash(c.id + ':' + code), c.id]);
          await M.safeSend({ to: c.email, subject: `${code} is your SthapnaCorp sign-in code`, html: mail.layout('Your sign-in code', `<p>Hi ${e(M.firstName(c.name))}, enter this code to see your requests. It is valid for 10 minutes.</p><p style="font:bold 30px monospace;letter-spacing:6px;color:#0D1B3E">${code}</p><p style="font-size:13px;color:#7E786F">If you did not ask for this, ignore this email.</p>`) });
        }
      }
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'POST' && b.action === 'verify') {
      const email = M.clean(b.email, 160).toLowerCase();
      const code = String(b.code || '').replace(/\D/g, '');
      const c = (await query('SELECT id FROM customers WHERE email = $1', [email])).rows[0];
      if (c) {
        // Limit guesses: every wrong try counts against all of this customer's live codes.
        const live = await query("SELECT COALESCE(MAX(attempts),0)::int AS a FROM customer_tokens WHERE customer_id = $1 AND kind = 'code' AND expires_at > NOW() AND used = FALSE", [c.id]);
        if (live.rows[0].a < 5) {
          const hit = await query(`UPDATE customer_tokens SET used = TRUE WHERE token_hash = $1 AND customer_id = $2 AND kind = 'code' AND used = FALSE AND expires_at > NOW() RETURNING customer_id`, [M.hash(c.id + ':' + code), c.id]);
          if (hit.rows.length) { await CU.startSession(req, res, c.id); return res.status(200).json({ ok: true }); }
          await query("UPDATE customer_tokens SET attempts = attempts + 1 WHERE customer_id = $1 AND kind = 'code' AND used = FALSE", [c.id]);
        }
      }
      return res.status(400).json({ error: 'That code is not right or has expired. Request a new one.' });
    }
    if (req.method === 'POST' && b.action === 'logout') {
      await CU.endSession(req, res);
      return res.status(200).json({ ok: true });
    }

    const cust = await CU.currentCustomer(req);

    if (req.method === 'GET') {
      if (req.query.t || req.query.id) {
        const o = await findOrder(req, cust);
        if (!o) return res.status(404).json({ error: 'We could not find this request. Sign in, or use the link in your request email.' });
        if (req.query.receipt) {
          if (o.payment_status !== 'paid') return res.status(404).json({ error: 'A receipt is available once the request is paid.' });
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('X-Robots-Tag', 'noindex');
          return res.status(200).send(receiptHtml(o));
        }
        return res.status(200).json(Object.assign(await detail(o), { signed_in: !!cust && cust.id === o.customer_id }));
      }
      if (!cust) return res.status(401).json({ error: 'Please sign in.' });
      const v2 = await hasV2();
      const r = await query('SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 200', [cust.id]);
      const byOrder = {};
      if (v2 && r.rows.length) {
        const f = await query("SELECT order_id, doc_key, uploaded_by FROM order_files WHERE order_id = ANY($1) AND doc_key IS NOT NULL", [r.rows.map((o) => o.id)]);
        f.rows.forEach((x) => { (byOrder[x.order_id] = byOrder[x.order_id] || []).push(x); });
      }
      return res.status(200).json({
        me: { name: cust.name, email: cust.email, mobile: cust.mobile }, profile: v2 ? (cust.profile || null) : null, profile_ready: v2,
        orders: r.rows.map((o) => summary(o, byOrder[o.id])),
      });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (b.action === 'profile') {
      if (!cust) return res.status(401).json({ error: 'Please sign in.' });
      if (!(await hasV2())) return res.status(503).json({ error: 'Saving your company details is not available yet.' });
      const prof = cleanProfile(b.profile || {});
      await query('UPDATE customers SET profile = $1 WHERE id = $2', [prof, cust.id]);
      return res.status(200).json({ ok: true, profile: prof });
    }
    const o = await findOrder(req, cust);
    if (!o) return res.status(404).json({ error: 'Request not found.' });
    const d = await detail(o);

    if (b.action === 'message') {
      const body = M.clean(b.body, 3000);
      if (!body) return res.status(400).json({ error: 'Write a message.' });
      if (!d.can.message) return res.status(400).json({ error: 'This request is closed.' });
      await M.postMessage(o, 'client', body);
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'pay') {
      if (!d.can.pay) return res.status(400).json({ error: 'There is nothing to pay on this request right now.' });
      const rz = await razorpay('/orders', { amount: Math.round(M.payout(o).total * 100), currency: 'INR', receipt: o.ref, notes: { order: o.ref, service: o.service.slice(0, 200) } });
      await query('UPDATE orders SET rzp_order_id = $1 WHERE id = $2', [rz.id, o.id]);
      return res.status(200).json({ key_id: d.payments.key_id, rzp_order_id: rz.id, amount: rz.amount, name: o.name, email: o.email, mobile: o.mobile, description: `${o.ref} · ${o.service}` });
    }
    if (b.action === 'paid') {
      if (o.payment_status === 'paid') return res.status(200).json({ ok: true });
      const secret = process.env.RAZORPAY_KEY_SECRET;
      const expected = secret && o.rzp_order_id ? crypto.createHmac('sha256', secret).update(o.rzp_order_id + '|' + String(b.razorpay_payment_id || '')).digest('hex') : '';
      const sig = String(b.razorpay_signature || '');
      if (!expected || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
        return res.status(400).json({ error: 'We could not confirm the payment. If money was debited, WhatsApp us on ' + M.SUPPORT_PHONE + ' with your request number.' });
      }
      await M.markPaid(o, M.clean(b.razorpay_payment_id, 80), 'client');
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'approve') {
      if (!d.can.approve) return res.status(400).json({ error: 'There is no quote to accept right now.' });
      await query("UPDATE orders SET status = 'approved' WHERE id = $1", [o.id]);
      await M.addEvent(o.id, 'client', 'approved', `You accepted the quote: ${M.rupees(M.payout(o).total)} in total. SthapnaCorp will send you a payment link.`);
      await M.safeSend({ to: M.OWNER(), subject: `Collect payment: ${o.ref} ${M.rupees(M.payout(o).total)} (${o.name})`, html: mail.layout('Quote accepted — collect payment', `<p>${e(o.name)} accepted ${M.rupees(M.payout(o).total)} (expert fee ${M.rupees(o.quote_amount)} + platform fee ${M.rupees(M.payout(o).platform_fee)}) for <strong>${e(o.service)}</strong>.</p><p>Send a payment link or UPI request to ${e(o.mobile)} / ${e(o.email)}, then click <strong>Mark paid</strong> on the order in the admin panel so the expert can start.</p><p><a href="${M.SITE}/admin">Open admin panel</a></p>`) });
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'rate') {
      if (!d.can.rate) return res.status(400).json({ error: 'You can rate once the request is completed.' });
      const stars = Math.round(Number(b.stars));
      if (!(stars >= 1 && stars <= 5)) return res.status(400).json({ error: 'Choose 1 to 5 stars.' });
      await query('UPDATE orders SET rating = $1, review = $2 WHERE id = $3', [stars, M.clean(b.review, 1000) || null, o.id]);
      await M.safeSend({ to: M.OWNER(), subject: `${'★'.repeat(stars)} rating on ${o.ref}`, html: mail.layout('New rating', `<p>${stars}/5 for ${e(o.service)}.</p><p>${e(b.review || '')}</p>`) });
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'cancel') {
      if (!d.can.cancel) return res.status(400).json({ error: 'This request can no longer be cancelled here. Message us on WhatsApp.' });
      await query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [o.id]);
      await M.addEvent(o.id, 'client', 'status', 'You cancelled this request.' + (b.reason ? ' Reason: ' + M.clean(b.reason, 300) : ''));
      await M.safeSend({ to: M.OWNER(), subject: `Order ${o.ref} cancelled by customer`, html: mail.layout('Order cancelled', `<p>${e(o.name)} cancelled ${e(o.service)}. ${e(b.reason || '')}</p>`) });
      if (o.provider_id) {
        const p = (await query('SELECT email FROM providers WHERE id = $1', [o.provider_id])).rows[0];
        if (p) await M.safeSend({ to: p.email, subject: `Job ${o.ref} was cancelled by the customer`, html: mail.layout('Job cancelled', `<p>The customer cancelled <strong>${e(o.service)}</strong>. No further work is needed.</p>`) });
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (err) {
    console.error('my error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again or WhatsApp ' + M.SUPPORT_PHONE + '.' });
  }
};
