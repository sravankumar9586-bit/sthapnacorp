const crypto = require('crypto');
const { query } = require('./_lib/db');
const mail = require('./_lib/mail');
const { isAdmin } = require('./_lib/auth');
const { loadOverrides } = require('./_lib/overrides');
const D = require('../assets/deadlines.js');

const SITE = process.env.SITE_URL || 'https://www.sthapnacorp.com';

function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function cleanDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; }

function cleanProfile(p) {
  p = p || {};
  return {
    entity: ['pvt', 'opc', 'llp'].includes(p.entity) ? p.entity : 'pvt',
    incDate: cleanDate(p.incDate),
    agmDate: cleanDate(p.agmDate),
    gst: !!p.gst, tds: !!p.tds, msme: !!p.msme, taxAudit: !!p.taxAudit,
  };
}

function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — SthapnaCorp</title>
<link rel="stylesheet" href="/assets/site.css"></head><body><main class="section"><div class="wrap narrow"><h1>${title}</h1><p class="lede" style="margin-top:12px">${body}</p>
<p style="margin-top:20px"><a class="btn btn-navy" href="/">Back to SthapnaCorp</a></p></div></main></body></html>`;
}

// Free licence renewal reminders (Sthapna Setu). Saved only on the production deployment, because
// previews share the production database and the table is created there.
const SETU = require('../assets/setu-data.js');
const LIVE = process.env.VERCEL_ENV === 'production';

async function licenceSignup(b, res) {
  if (b.website) return res.status(200).json({ ok: true });
  const name = clean(b.name, 100);
  const email = clean(b.email, 160).toLowerCase();
  if (!name) return res.status(400).json({ error: 'Please enter your name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please check the email address.' });
  const svc = SETU.service(String(b.licence || ''));
  const licence = svc ? svc.key : 'other';
  const label = svc ? svc.name : clean(b.label, 80);
  if (!label) return res.status(400).json({ error: 'Please say which licence this is.' });
  const state = SETU.stateOk(b.state) ? b.state : '';
  const city = clean(b.city, 60);
  const expires = cleanDate(b.expires);
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const max = new Date(Date.now() + (5.5 * 3600e3) + 10 * 366 * 86400e3).toISOString().slice(0, 10);
  if (!expires) return res.status(400).json({ error: 'Please enter the date your licence expires.' });
  if (expires < today) return res.status(400).json({ error: 'That date has passed. If your licence has already expired, ask for help with the renewal instead.' });
  if (expires > max) return res.status(400).json({ error: 'Please enter an expiry date within the next 10 years.' });
  if (!LIVE) return res.status(200).json({ ok: true, demo: true });

  const count = await query('SELECT COUNT(*)::int AS n FROM licence_reminders WHERE email = $1 AND active', [email]);
  if (count.rows[0].n >= 20) return res.status(400).json({ error: 'This email already has 20 reminders. Email sthapnacorp@gmail.com and we will help.' });
  const same = await query('SELECT id, token FROM licence_reminders WHERE email = $1 AND label = $2 AND expires_on = $3', [email, label, expires]);
  let token;
  if (same.rows.length) {
    token = same.rows[0].token;
    await query('UPDATE licence_reminders SET name = $2, mobile = $3, state = $4, city = $5, active = TRUE WHERE id = $1', [same.rows[0].id, name, clean(b.mobile, 20) || null, state || null, city || null]);
  } else {
    token = crypto.randomBytes(18).toString('hex');
    await query(`INSERT INTO licence_reminders (name, email, mobile, licence, label, state, city, expires_on, token)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [name, email, clean(b.mobile, 20) || null, licence, label, state || null, city || null, expires, token]);
  }
  if (mail.configured() && !same.rows.length) {
    const e = mail.esc;
    const when = new Date(expires + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    await mail.send({
      to: email,
      subject: `Renewal reminder set: ${label}, expires ${when}`,
      html: mail.layout('Your renewal reminder is set', `
        <p>Hi ${e(name.split(' ')[0])}, we will email you 60, 30 and 7 days before your <strong>${e(label)}</strong>${state ? ' in ' + e(city ? city + ', ' + state : state) : ''} expires on <strong>${when}</strong>.</p>
        <p>When it is time, you can get written quotes for the renewal from checked providers on Sthapna Setu.</p>
        <p style="font-size:13px;color:#7E786F">You asked for this reminder on sthapnacorp.com. <a href="${SITE}/api/subscribe?lunsub=${token}" style="color:#7E786F">Stop this reminder</a></p>`),
    }).catch((err) => console.error('licence reminder confirmation failed:', err.message));
  }
  return res.status(200).json({ ok: true });
}

module.exports = async function (req, res) {
  try {
    if (req.method === 'GET' && req.query.lunsub) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (!LIVE) return res.status(200).send(page('Preview', 'This is a preview, so nothing was changed.'));
      const r = await query('UPDATE licence_reminders SET active = FALSE WHERE token = $1 RETURNING label', [String(req.query.lunsub)]);
      if (!r.rows.length) return res.status(404).send(page('Link not recognised', 'This link is not valid. Email sthapnacorp@gmail.com and we will stop the reminder.'));
      return res.status(200).send(page('Reminder stopped', `We will not send any more reminders about your ${mail.esc(r.rows[0].label)}.`));
    }
    if (req.method === 'POST' && req.body && req.body.kind === 'licence') return await licenceSignup(req.body, res);
    if (req.method === 'GET' && req.query.kind === 'licence') {
      if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
      if (!LIVE) return res.status(200).json([]);
      const r = await query('SELECT id, created_at, name, email, mobile, label, state, city, expires_on::text AS expires_on, active, sent_days FROM licence_reminders ORDER BY expires_on LIMIT 2000');
      return res.status(200).json(r.rows);
    }

    if (req.method === 'GET' && req.query.unsubscribe) {
      const r = await query('UPDATE subscribers SET active = FALSE, updated_at = NOW() WHERE token = $1 RETURNING email', [String(req.query.unsubscribe)]);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (!r.rows.length) return res.status(404).send(page('Link not recognised', 'This unsubscribe link is not valid. Email sthapnacorp@gmail.com and we will remove you.'));
      return res.status(200).send(page('You are unsubscribed', `${mail.esc(r.rows[0].email)} will not receive any more deadline reminders.`));
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      if (b.website) return res.status(200).json({ ok: true });
      const name = clean(b.name, 100);
      const email = clean(b.email, 160).toLowerCase();
      if (!name) return res.status(400).json({ error: 'Please enter your name.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please check the email address.' });
      const profile = cleanProfile(b.profile);
      const token = crypto.randomBytes(18).toString('hex');
      let r, sendMail;
      try {
        const prev = await query("SELECT updated_at > NOW() - INTERVAL '10 minutes' AS recent FROM subscribers WHERE email = $1", [email]);
        sendMail = mail.configured() && !(prev.rows[0] && prev.rows[0].recent);
        r = await query(
          `INSERT INTO subscribers (name, email, mobile, company, profile, token)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, mobile = EXCLUDED.mobile, company = EXCLUDED.company,
             profile = EXCLUDED.profile, active = TRUE, updated_at = NOW()
           RETURNING token`,
          [name, email, clean(b.mobile, 20) || null, clean(b.company, 160) || null, JSON.stringify(profile), token]
        );
      } catch (err) {
        // Database unavailable: pass the request to the owner by email so the contact is not lost.
        console.error('subscriber not saved to database:', err.message);
        if (!mail.configured()) throw err;
        await mail.send({
          to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
          subject: `Reminder sign-up NOT saved (database down): ${name}`,
          html: mail.layout('Reminder sign-up not saved', `<p style="background:#F8E9E9;color:#9B1C1C;padding:10px;border-radius:6px">The database is unavailable, so this person will not get automatic reminders until they sign up again. Contact them directly.</p>
            <p>${mail.esc(name)} · ${mail.esc(email)} · ${mail.esc(b.mobile || '—')} · ${mail.esc(b.company || '—')}</p><p>Entity: ${profile.entity.toUpperCase()}</p>`),
        });
        return res.status(200).json({ ok: true, queued: true });
      }

      if (sendMail) {
        await loadOverrides().catch((err) => console.error('overrides not loaded:', err.message));
        const today = D.todayIST();
        const upcoming = D.generate(profile, today, D.addDays(today, 120)).slice(0, 8);
        const rows = upcoming.map((e) => `<tr><td style="padding:6px 10px 6px 0;white-space:nowrap">${D.fmt(e.date)}</td><td style="padding:6px 0"><strong>${mail.esc(e.form)}</strong> — ${mail.esc(e.title)}${e.extension ? ` <span style="color:#1F6B3A">(extended from ${D.fmt(e.originalDate)})</span>` : ''}</td></tr>`).join('');
        const unsub = `${SITE}/api/subscribe?unsubscribe=${r.rows[0].token}`;
        const jobs = [
          mail.send({
            to: email,
            subject: 'Your compliance reminders are set up — SthapnaCorp',
            html: mail.layout('Your reminders are set up', `
              <p>Hi ${mail.esc(name.split(' ')[0])}, we will email you 30, 7 and 1 day before each of your due dates. Here is what is coming up:</p>
              <table cellpadding="0" cellspacing="0" style="font-size:15px">${rows || '<tr><td>No deadlines in the next four months.</td></tr>'}</table>
              <p>Want us to file these for you? Reply to this email or <a href="https://wa.me/918686145656">message us on WhatsApp</a> for a written quote.</p>
              <p style="font-size:13px;color:#7E786F">Dates include extensions announced so far; we check MCA, CBDT and CBIC daily and will tell you if a date moves. <a href="${unsub}" style="color:#7E786F">Unsubscribe</a></p>`),
          }),
          mail.send({
            to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
            subject: `New reminder subscriber: ${name} (${profile.entity.toUpperCase()})`,
            html: mail.layout('New reminder subscriber', `<p>${mail.esc(name)} · ${mail.esc(email)} · ${mail.esc(b.mobile || '—')} · ${mail.esc(b.company || '—')}</p><p>Entity: ${profile.entity.toUpperCase()} · GST ${profile.gst ? 'yes' : 'no'} · TDS ${profile.tds ? 'yes' : 'no'} · MSME-1 ${profile.msme ? 'yes' : 'no'}</p>`),
          }),
        ];
        const results = await Promise.allSettled(jobs);
        results.filter((x) => x.status === 'rejected').forEach((x) => console.error('subscribe mail failed:', x.reason && x.reason.message));
      }
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'GET') {
      if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
      const r = await query('SELECT id, created_at, name, email, mobile, company, profile, active FROM subscribers ORDER BY created_at DESC LIMIT 2000');
      return res.status(200).json(r.rows);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('subscribe error:', err.message);
    return res.status(500).json({ error: 'Server error.' });
  }
};
