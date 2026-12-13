// Placing orders (public) and running them (admin).
const { query, hasV2 } = require('./_lib/db');
const P = require('./_lib/progress');
const mail = require('./_lib/mail');
const { isAdmin } = require('./_lib/auth');
const M = require('./_lib/market');
const CU = require('./_lib/customer');
const C = require('../assets/catalogue.js');

const e = mail.esc;

// Expected completion date: a real date from today up to two years ahead (India time).
function cleanEta(v) {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s))) return null;
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const max = new Date(Date.now() + 730 * 86400000).toISOString().slice(0, 10);
  return s >= today && s <= max ? s : null;
}
function niceDate(s) { return new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }

module.exports = async function (req, res) {
  try {
    // ── place an order (public) ──
    if (req.method === 'POST' && !isAdmin(req)) {
      const b = req.body || {};
      if (b.website) return res.status(200).json({ ok: true, ref: 'SC-0000' }); // honeypot
      const svc = C.find(M.clean(b.service_slug, 120));
      const o = {
        service_slug: svc ? svc.slug : null,
        service: svc ? svc.name : M.clean(b.service, 160),
        category: svc ? svc.cat : null,
        details: M.clean(b.details, 3000),
        city: M.clean(b.city, 80),
        name: M.clean(b.name, 100),
        mobile: M.clean(b.mobile, 20),
        email: M.clean(b.email, 160).toLowerCase(),
        company: M.clean(b.company, 160),
        page: M.clean(b.page, 200),
        utm: b.utm && typeof b.utm === 'object' ? b.utm : {},
      };
      if (!o.service) return res.status(400).json({ error: 'Choose the service you need.' });
      if (!o.name) return res.status(400).json({ error: 'Please enter your name.' });
      if (o.mobile.replace(/\D/g, '').length < 10) return res.status(400).json({ error: 'Please enter a 10-digit mobile number.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) return res.status(400).json({ error: 'Please enter your email so we can send request updates.' });
      if (!o.city) o.city = 'Not specified';

      let row, newSession = false;
      try {
        const recent = await query(
          "SELECT COUNT(*)::int AS n FROM orders WHERE created_at > NOW() - INTERVAL '1 hour' AND regexp_replace(mobile, '\\D', '', 'g') = $1",
          [o.mobile.replace(/\D/g, '')]
        );
        if (recent.rows[0].n >= 5) return res.status(429).json({ error: 'We already have your requests from this number. We will be in touch shortly.' });
        // Menu price, if SthapnaCorp has fixed one for this service.
        const setting = o.service_slug ? (await query('SELECT price FROM service_settings WHERE slug = $1 AND active', [o.service_slug])).rows[0] : null;
        // Customer account: a brand-new customer is signed in straight away; an existing one only if
        // this browser is already signed in as them (so nobody can open another person's orders by typing their email).
        const signedIn = await CU.currentCustomer(req);
        let cust = (await query('SELECT * FROM customers WHERE email = $1', [o.email])).rows[0];
        if (!cust) {
          cust = (await query('INSERT INTO customers (email, name, mobile) VALUES ($1,$2,$3) RETURNING *', [o.email, o.name, o.mobile])).rows[0];
          if (!signedIn || signedIn.id !== cust.id) { await CU.startSession(req, res, cust.id); newSession = true; }
        }
        row = (await query(
          `INSERT INTO orders (token, service_slug, service, category, details, city, name, mobile, email, company, page, utm, customer_id, quote_amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
          [M.token(), o.service_slug, o.service, o.category, o.details || null, o.city, o.name, o.mobile, o.email, o.company || null, o.page || null,
            JSON.stringify(o.utm), cust.id, setting && setting.price != null ? setting.price : null]
        )).rows[0];
        row.ref = 'SC-' + String(1000 + row.id);
        await query('UPDATE orders SET ref = $1 WHERE id = $2', [row.ref, row.id]);
        await M.addEvent(row.id, 'client', 'created', 'Request submitted');
      } catch (err) {
        console.error('order not saved:', err.message);
        if (!mail.configured()) throw err;
        await mail.send({
          to: M.OWNER(), replyTo: o.email,
          subject: `ORDER NOT SAVED (database down): ${o.service} — ${o.name}`,
          html: mail.layout('Order not saved', `<p style="background:#F8E9E9;color:#9B1C1C;padding:10px;border-radius:6px">The database is unavailable, so this order was not saved or assigned. Handle it from this email.</p>
            <p><strong>${e(o.service)}</strong> · ${e(o.city)}</p><p>${e(o.name)} · ${e(o.mobile)} · ${e(o.email)} · ${e(o.company || '—')}</p><p>${e(o.details || '')}</p>`),
        });
        return res.status(200).json({ ok: true, queued: true });
      }

      await M.reassignStale().catch((err) => console.error('stale check failed:', err.message));
      const pro = await M.allocate(row.id, 'system', { notify: false }).catch((err) => { console.error('allocate failed:', err.message); return null; });
      const top = pro ? [] : await M.suggestExperts(row, 3).catch(() => []);
      const digits = o.mobile.replace(/\D/g, '');
      await Promise.all([
        M.clientEmail(row, `Request ${row.ref} received: ${o.service}`, 'We have your request', `
          <p>Hi ${e(M.firstName(o.name))}, thank you for choosing SthapnaCorp for <strong>${e(o.service)}</strong>.</p>
          <p>We are reviewing your request and will match it with an appropriate service specialist, usually within one working day. ${row.quote_amount != null ? `The price is ${M.rupees(M.payout(row).total)} (expert's fee ${M.rupees(row.quote_amount)} + SthapnaCorp platform fee ${M.rupees(M.payout(row).platform_fee)}); you pay once your expert confirms.` : 'Your expert will send you a quote on your order page; nothing is payable until you accept it.'}</p>
          <p>You can chat with your expert, share documents and follow every step on your request page.</p>`),
        M.safeSend({
          to: M.OWNER(), replyTo: o.email,
          subject: `New order ${row.ref}: ${o.service} — ${o.name}${pro ? ' → ' + pro.name : ' — choose an expert'}`,
          html: mail.layout('New order', `<p><strong>${e(o.service)}</strong> · ${e(o.city)}${row.quote_amount != null ? ' · ' + M.rupees(row.quote_amount) : ''}</p>
            <p>${e(o.name)} · <a href="https://wa.me/${digits.length === 10 ? '91' + digits : digits}">${e(o.mobile)}</a> · ${e(o.email)} · ${e(o.company || '—')}</p>
            <p>${e(o.details || '')}</p>${pro ? `<p>Offered to: <strong>${e(pro.name)}</strong></p>` : M.suggestHtml(top)}<p><a href="${M.SITE}/admin">Open admin panel</a></p>`),
        }),
      ]);
      return res.status(200).json({ ok: true, ref: row.ref, url: `/my?t=${row.token}`, signed_in: newSession });
    }

    if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });

    // ── admin ──
    if (req.method === 'GET') {
      await M.reassignStale().catch((err) => console.error('stale check failed:', err.message));
      if (req.query.id) {
        const id = Number(req.query.id);
        const [ev, msgs, files] = await Promise.all([
          query('SELECT at, actor, kind, message, public FROM order_events WHERE order_id = $1 ORDER BY at, id', [id]),
          query('SELECT id, at, sender, body FROM order_messages WHERE order_id = $1 ORDER BY at, id', [id]),
          query('SELECT id, at, uploaded_by, name, mime, size FROM order_files WHERE order_id = $1 ORDER BY at', [id]),
        ]);
        return res.status(200).json({ events: ev.rows, messages: msgs.rows, files: files.rows });
      }
      const r = await query(
        `SELECT o.*, p.name AS provider_name,
                (SELECT COUNT(*)::int FROM order_messages m WHERE m.order_id = o.id) AS message_count
         FROM orders o LEFT JOIN providers p ON p.id = o.provider_id ORDER BY o.created_at DESC LIMIT 500`
      );
      for (const o of r.rows) if (['new', 'unassigned'].includes(o.status)) o.suggested = await M.suggestExperts(o, 3).catch(() => []);
      // Orders SthapnaCorp handles itself carry what admin needs to run them: steps, documents, expected date.
      const mine = r.rows.filter((o) => M.inHouse(o));
      const v2 = mine.length ? await hasV2() : false;
      const byOrder = {};
      if (v2) {
        const f = await query('SELECT order_id, doc_key, uploaded_by FROM order_files WHERE order_id = ANY($1) AND doc_key IS NOT NULL', [mine.map((o) => o.id)]);
        f.rows.forEach((x) => { (byOrder[x.order_id] = byOrder[x.order_id] || []).push(x); });
      }
      return res.status(200).json(r.rows.map((o) => {
        const ih = M.inHouse(o);
        const out = Object.assign(o, { money: M.payout(o), in_house: ih, eta: P.isoDate(o.eta) });
        if (ih) out.work = { tracking: v2, steps: P.steps(o), milestone: o.milestone || null, checklist: P.checklist(o, byOrder[o.id] || []) };
        return out;
      }));
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      // A phone or WhatsApp enquiry becomes a real order, matched to an expert like any other.
      if (b.action === 'from_lead') {
        const lead = (await query('SELECT * FROM leads WHERE id = $1', [Number(b.lead_id)])).rows[0];
        if (!lead) return res.status(404).json({ error: 'Enquiry not found' });
        const svc = C.find(M.clean(b.service_slug, 120));
        if (!svc) return res.status(400).json({ error: 'Choose the service.' });
        const email = M.clean(lead.email, 160).toLowerCase();
        let cust = null;
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          cust = (await query('SELECT * FROM customers WHERE email = $1', [email])).rows[0]
            || (await query('INSERT INTO customers (email, name, mobile) VALUES ($1,$2,$3) RETURNING *', [email, lead.name, lead.mobile])).rows[0];
        }
        const setting = (await query('SELECT price FROM service_settings WHERE slug = $1 AND active', [svc.slug])).rows[0];
        const details = [M.clean(b.details, 3000), lead.message].filter(Boolean).join('\n');
        const row = (await query(
          `INSERT INTO orders (token, service_slug, service, category, details, city, name, mobile, email, company, page, utm, customer_id, quote_amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
          [M.token(), svc.slug, svc.name, svc.cat, details || null, M.clean(b.city, 80) || 'Not specified', lead.name, lead.mobile, email || null,
            lead.company || null, 'enquiry #' + lead.id, JSON.stringify(lead.utm || {}), cust ? cust.id : null, setting && setting.price != null ? setting.price : null]
        )).rows[0];
        row.ref = 'SC-' + String(1000 + row.id);
        await query('UPDATE orders SET ref = $1 WHERE id = $2', [row.ref, row.id]);
        await M.addEvent(row.id, 'admin', 'created', 'Request placed by SthapnaCorp on your behalf');
        await query("UPDATE leads SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END, notes = TRIM(BOTH E'\n' FROM COALESCE(notes, '') || E'\n' || $1) WHERE id = $2",
          ['Converted to order ' + row.ref, lead.id]);
        // Handled by the SthapnaCorp team straight away (the admin panel's default), or matched to an expert.
        if (b.in_house) {
          const next = row.quote_amount != null ? 'quoted' : 'accepted';
          await query('UPDATE orders SET provider_id = NULL, status = $1, accepted_at = NOW(), assigned_at = NULL, commission_pct = 0 WHERE id = $2', [next, row.id]);
          await M.addEvent(row.id, 'admin', 'status', `The ${M.IN_HOUSE_NAME} is handling your request and will share a quote here shortly.`);
          await M.clientEmail(row, `Request ${row.ref} received: ${svc.name}`, 'We have your request', `
            <p>Hi ${e(M.firstName(lead.name))}, as discussed, we have placed your request for <strong>${e(svc.name)}</strong> on SthapnaCorp.</p>
            <p>The ${M.IN_HOUSE_NAME} is handling it. You will see the quote on your request page, where you can also message us, share documents and follow every step.</p>`);
          return res.status(200).json({ ok: true, id: row.id, ref: row.ref, in_house: true });
        }
        const pro = await M.allocate(row.id, 'admin', { notify: false });
        await M.clientEmail(row, `Request ${row.ref} received: ${svc.name}`, 'We have your request', `
          <p>Hi ${e(M.firstName(lead.name))}, as discussed, we have placed your request for <strong>${e(svc.name)}</strong> on SthapnaCorp.</p>
          <p>We are matching it with an appropriate service specialist. You can chat with them, share documents, see the price and pay on your request page.</p>`);
        return res.status(200).json({ ok: true, id: row.id, ref: row.ref, assigned_to: pro ? pro.name : null });
      }
      const id = Number(b.order_id);
      const o = (await query('SELECT * FROM orders WHERE id = $1', [id])).rows[0];
      if (!o) return res.status(404).json({ error: 'Order not found' });
      if (b.action === 'assign') {
        if (!['new', 'unassigned', 'assigned'].includes(o.status)) return res.status(400).json({ error: 'An expert has already accepted this order. Cancel it or message the expert instead.' });
        if (b.provider_id) {
          const p = (await query("SELECT * FROM providers WHERE id = $1 AND status = 'approved'", [Number(b.provider_id)])).rows[0];
          if (!p) return res.status(400).json({ error: 'Choose an approved expert.' });
          if (o.provider_id && o.provider_id !== p.id) await query('UPDATE orders SET declined_by = array_append(declined_by, provider_id) WHERE id = $1', [id]);
          await M.assignTo(o, p, 'admin');
        } else {
          if (o.provider_id) await query("UPDATE orders SET declined_by = array_append(declined_by, provider_id), status = 'new', provider_id = NULL WHERE id = $1", [id]);
          await M.allocate(id, 'admin-auto');
        }
        return res.status(200).json({ ok: true });
      }
      // ── SthapnaCorp handles the order itself (no expert): take it, quote, post steps, finish ──
      if (b.action === 'take') {
        if (!['new', 'unassigned', 'assigned'].includes(o.status)) return res.status(400).json({ error: 'This order is already being handled.' });
        const next = o.quote_amount != null ? 'quoted' : 'accepted';
        await query("UPDATE orders SET provider_id = NULL, status = $1, accepted_at = NOW(), assigned_at = NULL, commission_pct = 0 WHERE id = $2", [next, id]);
        const t = Object.assign({}, o, { provider_id: null, status: next, commission_pct: 0 });
        await M.addEvent(id, 'admin', 'status', next === 'quoted'
          ? `The ${M.IN_HOUSE_NAME} is handling your request. Pay ${M.rupees(M.payout(t).total)} to start.`
          : `The ${M.IN_HOUSE_NAME} is handling your request and will share a quote here shortly.`);
        await M.clientEmail(t, `Request ${o.ref}: we are on it`, 'We are handling your request', `
          <p>Hi ${e(M.firstName(o.name))}, the ${M.IN_HOUSE_NAME} is handling your <strong>${e(o.service)}</strong> directly.</p>
          <p>${next === 'quoted' ? `Pay ${M.rupees(M.payout(t).total)} on your request page and work starts right away.` : 'We will review your requirement and send a quote on your request page. You can message us there and share documents.'}</p>`);
        return res.status(200).json({ ok: true });
      }
      if (['ih_quote', 'ih_update', 'ih_doc'].includes(b.action) && !M.inHouse(o)) return res.status(400).json({ error: 'Take this order in-house first.' });
      if (b.action === 'ih_quote') {
        if (o.payment_status === 'paid') return res.status(400).json({ error: 'The customer has already paid; the price cannot change.' });
        if (!['accepted', 'quoted', 'approved'].includes(o.status)) return res.status(400).json({ error: 'You cannot quote on this order now.' });
        const amount = Math.round(Number(b.amount));
        if (!(amount > 0 && amount < 100000000)) return res.status(400).json({ error: 'Enter the total fee in rupees.' });
        const note = M.clean(b.note, 1500);
        await query("UPDATE orders SET quote_amount = $1, quote_note = $2, status = 'quoted' WHERE id = $3", [amount, note || null, id]);
        const qEta = cleanEta(b.eta);
        if (qEta && (await hasV2())) await query('UPDATE orders SET eta = $1 WHERE id = $2', [qEta, id]);
        await M.addEvent(id, 'admin', 'quote', `Quote: ${M.rupees(amount)}${note ? ' — ' + note : ''}`);
        await M.clientEmail(o, `Quote for request ${o.ref}: ${M.rupees(amount)}`, 'Your quote is ready', `
          <p>Hi ${e(M.firstName(o.name))}, your quote for <strong>${e(o.service)}</strong> is <strong>${M.rupees(amount)}</strong>.</p>
          ${note ? `<p style="background:#F2EEE6;padding:12px;border-radius:6px;white-space:pre-wrap">${e(note)}</p>` : ''}
          ${qEta ? `<p>Expected completion: ${niceDate(qEta)}.</p>` : ''}
          <p>Accept and pay on your request page, or ask us a question there first.</p>`);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'ih_doc') {
        if (!(await hasV2())) return res.status(503).json({ error: 'The document checklist is not available yet.' });
        const next = P.cleanDocsStatus(o, String(b.key || ''), String(b.state || ''));
        if (!next) return res.status(400).json({ error: 'Unknown document.' });
        await query('UPDATE orders SET docs_status = $1 WHERE id = $2', [next, id]);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'ih_update') {
        const status = ['in_progress', 'completed'].includes(b.status) ? b.status : o.status;
        const message = M.clean(b.message, 1000);
        const v2 = await hasV2();
        const step = v2 && b.milestone ? P.steps(o).find((x) => x.k === String(b.milestone)) : null;
        const newMilestone = step && step.k !== o.milestone ? step : null;
        const eta = v2 ? cleanEta(b.eta) : null;
        const newEta = eta && eta !== P.isoDate(o.eta) ? eta : null;
        if (status !== o.status && o.payment_status !== 'paid') return res.status(400).json({ error: 'Mark the payment received before starting or completing the work.' });
        if (status === o.status && !message && !newMilestone && !newEta) return res.status(400).json({ error: 'Nothing to update.' });
        await query(`UPDATE orders SET status = $1, completed_at = CASE WHEN $1 = 'completed' THEN COALESCE(completed_at, NOW()) ELSE completed_at END WHERE id = $2`, [status, id]);
        if (newMilestone || newEta) await query('UPDATE orders SET milestone = COALESCE($1, milestone), eta = COALESCE($2::date, eta) WHERE id = $3', [newMilestone ? newMilestone.k : null, newEta, id]);
        const label = status !== o.status ? M.STATUS_LABEL[status] : '';
        const lines = [label, newMilestone ? 'Step done: ' + newMilestone.label : '', newEta ? 'Expected completion: ' + niceDate(newEta) : '', message].filter(Boolean);
        await M.addEvent(id, 'admin', 'update', lines.join(' · '));
        const head = label || (newMilestone ? newMilestone.label : '') || 'Update on your request';
        await M.clientEmail(o, `Request ${o.ref}: ${head}`, label || 'Update on your request', `
          <p>Hi ${e(M.firstName(o.name))}, there is an update on your <strong>${e(o.service)}</strong>:</p>
          <p style="background:#E8EDF5;padding:12px;border-radius:6px">${lines.map((x, i) => (i === 0 ? '<strong>' + e(x) + '</strong>' : e(x))).join('<br>')}</p>
          ${status === 'completed' ? '<p>Thank you for using SthapnaCorp. Your final documents and payment receipt are on your request page. Please rate the service there; it takes ten seconds.</p><p>Happy with the service? A short Google review helps other businesses find us: <a href="https://g.page/r/CeqE5ELs1IReEBM/review">Review SthapnaCorp on Google</a></p>' : ''}`);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'cancel') {
        await query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [id]);
        await M.addEvent(id, 'admin', 'status', M.clean(b.message, 500) || 'Order cancelled');
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'notes') {
        await query('UPDATE orders SET admin_notes = $1 WHERE id = $2', [M.clean(b.notes, 3000) || null, id]);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'price') {
        const v = Math.round(Number(b.amount));
        if (!(v > 0 && v < 100000000)) return res.status(400).json({ error: 'Enter the amount in rupees.' });
        if (o.payment_status === 'paid') return res.status(400).json({ error: 'Already paid.' });
        await query(`UPDATE orders SET quote_amount = $1, status = CASE WHEN status IN ('accepted','approved') THEN 'quoted' ELSE status END WHERE id = $2`, [v, id]);
        await M.addEvent(id, 'admin', 'quote', `Price set: ${M.rupees(v)}`);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'mark_paid') {
        if (o.payment_status === 'paid') return res.status(400).json({ error: 'Already marked paid.' });
        if (o.quote_amount == null) return res.status(400).json({ error: 'Set the price first.' });
        await M.markPaid(o, M.clean(b.ref, 120) || 'marked paid by admin', 'admin');
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'payout') {
        if (o.status !== 'completed' || o.payment_status !== 'paid') return res.status(400).json({ error: 'Pay out only completed, paid orders.' });
        if (M.inHouse(o)) return res.status(400).json({ error: 'This order was handled in-house; there is no expert to pay.' });
        await query("UPDATE orders SET payout_status = 'paid', payout_at = NOW() WHERE id = $1", [id]);
        await M.addEvent(id, 'admin', 'payout', `Expert paid ${M.rupees(M.payout(o).expert_earning)}`, false);
        return res.status(200).json({ ok: true });
      }
      if (b.action === 'message') {
        const body = M.clean(b.body, 3000);
        if (!body) return res.status(400).json({ error: 'Write a message.' });
        await M.postMessage(o, 'admin', body);
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('orders error:', err.message);
    return res.status(500).json({ error: 'Server error. Please WhatsApp us on +91 86861 45656.' });
  }
};
