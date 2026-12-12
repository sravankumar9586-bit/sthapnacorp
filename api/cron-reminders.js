const { query } = require('./_lib/db');
const mail = require('./_lib/mail');
const { isAdmin, safeEqual } = require('./_lib/auth');
const { loadOverrides } = require('./_lib/overrides');
const { runWatch } = require('./_lib/watch');
const { reassignStale } = require('./_lib/market');
const D = require('../assets/deadlines.js');

const SITE = process.env.SITE_URL || 'https://www.sthapnacorp.com';

// Pick the tightest reminder window the deadline has entered, e.g. leads [30,7,1] and 5 days left → 7.
function dueWindow(lead, daysLeft) {
  const fits = lead.filter((l) => daysLeft <= l).sort((a, b) => a - b);
  return fits.length ? fits[0] : null;
}

function waText(items) {
  return encodeURIComponent('Hi SthapnaCorp, please handle these for us: ' + items.map((i) => `${i.e.form} (due ${D.fmt(i.e.date)})`).join(', '));
}

module.exports = async function (req, res) {
  const cronOk = process.env.CRON_SECRET && safeEqual(req.headers.authorization, `Bearer ${process.env.CRON_SECRET}`);
  if (!cronOk && !isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  if (!mail.configured()) return res.status(500).json({ error: 'SMTP is not configured' });

  // 1. Check MCA, CBDT, CBIC and news for new extensions and tell the owner what to review.
  let watched = 0;
  try {
    const fresh = await runWatch();
    watched = fresh.length;
    if (fresh.length) {
      const e = mail.esc;
      await mail.send({
        to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
        subject: `Possible due-date extension${fresh.length === 1 ? '' : 's'} found (${fresh.length}) — please review`,
        html: mail.layout('New announcements to review', `
          <p>The daily check found these announcements that may change a due date. Open the admin panel → <strong>Due dates &amp; extensions</strong> to apply or dismiss them. Nothing changes on the website until you approve.</p>
          <ul>${fresh.map((f) => `<li><a href="${e(f.url)}">${e(f.title)}</a><br><span style="font-size:13px;color:#7E786F">${e(f.source_name)}</span></li>`).join('')}</ul>
          <p><a href="${SITE}/admin">Open admin panel</a></p>`),
      }).catch((err) => console.error('watch digest failed:', err.message));
    }
  } catch (err) { console.error('watch failed:', err.message); }

  // Orders a professional did not accept in time go back to SthapnaCorp.
  await reassignStale().catch((err) => console.error('stale orders failed:', err.message));

  // Follow-up agent: nobody should wait on us. Every enquiry, order or expert application that has not been
  // touched is listed for the owner each morning, oldest first, with one-tap call and WhatsApp links.
  await followUpDigest().catch((err) => console.error('follow-up digest failed:', err.message));

  // 2. Apply approved extensions before working out reminders.
  await loadOverrides();

  const today = D.todayIST();
  const horizon = D.addDays(today, 31);
  const subs = (await query('SELECT id, name, email, token, profile FROM subscribers WHERE active = TRUE')).rows;
  let emails = 0;
  let failures = 0;
  const digest = [];

  for (const s of subs) {
    const items = [];
    for (const e of D.generate(s.profile, today, horizon)) {
      const daysLeft = D.daysBetween(today, e.date);
      if (daysLeft < 0) continue;
      const w = dueWindow(e.lead, daysLeft);
      if (w == null) continue;
      const claimed = await query(
        'INSERT INTO reminder_log (subscriber_id, event_key, lead_days) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING event_key',
        [s.id, e.key, w]
      );
      if (claimed.rows.length) items.push({ e, daysLeft, w });
    }
    if (!items.length) continue;

    const e = mail.esc;
    const rows = items.map((i) => `<tr>
      <td style="padding:8px 12px 8px 0;white-space:nowrap;vertical-align:top"><strong>${D.fmt(i.e.date)}</strong><br><span style="font-size:13px;color:${i.daysLeft <= 7 ? '#9B1C1C' : '#A35A00'}">${i.daysLeft === 0 ? 'due today' : i.daysLeft === 1 ? 'tomorrow' : i.daysLeft + ' days left'}</span></td>
      <td style="padding:8px 0;vertical-align:top"><strong>${e(i.e.form)}</strong> — ${e(i.e.title)}${i.e.extension ? `<br><span style="font-size:13px;color:#1F6B3A">Extended from ${D.fmt(i.e.originalDate)}${i.e.extension.source_url ? ` · <a href="${e(i.e.extension.source_url)}" style="color:#1F6B3A">official notice</a>` : ''}</span>` : ''}${i.e.note ? `<br><span style="font-size:13px;color:#7E786F">${e(i.e.note)}</span>` : ''}</td></tr>`).join('');
    const soonest = Math.min(...items.map((i) => i.daysLeft));
    const subject = items.length === 1
      ? `${items[0].e.form} due ${D.fmt(items[0].e.date)} (${soonest === 0 ? 'today' : soonest + ' day' + (soonest === 1 ? '' : 's')})`
      : `${items.length} compliance deadlines coming up — first in ${soonest} day${soonest === 1 ? '' : 's'}`;
    try {
      await mail.send({
        to: s.email,
        subject,
        html: mail.layout('Upcoming due dates', `
          <p>Hi ${e(String(s.name).split(' ')[0])}, these deadlines are coming up for your ${s.profile.entity === 'llp' ? 'LLP' : 'company'}:</p>
          <table cellpadding="0" cellspacing="0" style="font-size:15px;width:100%">${rows}</table>
          <p style="margin-top:18px"><a href="https://wa.me/918686145656?text=${waText(items)}" style="display:inline-block;background:#1FA855;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Ask us to file these</a></p>
          <p>Or reply to this email for a written quote.</p>
          <p style="font-size:13px;color:#7E786F">Due dates include extensions announced by MCA, CBDT and CBIC up to today; we check official sources daily. <a href="${SITE}/api/subscribe?unsubscribe=${s.token}" style="color:#7E786F">Unsubscribe</a></p>`),
      });
      emails++;
      digest.push(`${s.name} <${s.email}>: ${items.map((i) => i.e.form + ' ' + D.fmt(i.e.date)).join(', ')}`);
    } catch (err) {
      failures++;
      console.error('reminder failed for', s.id, err.message);
      for (const i of items) await query('DELETE FROM reminder_log WHERE subscriber_id=$1 AND event_key=$2 AND lead_days=$3', [s.id, i.e.key, i.w]);
    }
  }

  // Free licence renewal reminders: 60, 30 and 7 days before the expiry date the person gave.
  const licence = await licenceReminders(today).catch((err) => { console.error('licence reminders failed:', err.message); return { sent: [], failed: 0 }; });
  emails += licence.sent.length; failures += licence.failed;
  for (const l of licence.sent) digest.push(`Licence renewal: ${l}`);

  if (digest.length) {
    await mail.send({
      to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
      subject: `Reminders sent today: ${digest.length} — follow up for work`,
      html: mail.layout('Reminders sent today', `<p>These subscribers were reminded today. Each one is a chance to offer the filing:</p><ul>${digest.map((d) => `<li>${mail.esc(d)}</li>`).join('')}</ul>`),
    }).catch((err) => console.error('digest failed:', err.message));
  }

  return res.status(200).json({ ok: true, subscribers: subs.length, emails, failures, announcements: watched, date: D.iso(today) });
};

async function licenceReminders(today) {
  const out = { sent: [], failed: 0 };
  if (process.env.VERCEL_ENV !== 'production') return out;
  const t = D.iso(today);
  const rows = (await query(`SELECT id, name, email, licence, label, state, city, expires_on::text AS exp, token, sent_days,
      (expires_on - $1::date) AS days FROM licence_reminders WHERE active AND expires_on >= $1::date AND expires_on <= $1::date + 60`, [t])).rows;
  const e = mail.esc;
  for (const r of rows) {
    const w = dueWindow([60, 30, 7], r.days);
    if (w == null || (r.sent_days || []).includes(w)) continue;
    // Just above the next reminder (say 31 days left): wait for it rather than send two emails on consecutive days.
    const next = [30, 7].filter((l) => l < w).sort((a, b) => b - a)[0];
    if (next != null && r.days - next <= 3) continue;
    const claimed = await query('UPDATE licence_reminders SET sent_days = array_append(sent_days, $2) WHERE id = $1 AND NOT ($2 = ANY(sent_days)) RETURNING id', [r.id, w]);
    if (!claimed.rows.length) continue;
    const when = new Date(r.exp + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const qs = [r.state ? 'st=' + encodeURIComponent(r.state) : '', r.city ? 'c=' + encodeURIComponent(r.city) : ''].filter(Boolean).join('&');
    const link = r.licence !== 'other' ? `${SITE}/setu/${r.licence}${qs ? '?' + qs : ''}#results` : `${SITE}/setu`;
    try {
      await mail.send({
        to: r.email,
        subject: `${r.label} expires on ${when} (${r.days} day${r.days === 1 ? '' : 's'})`,
        html: mail.layout('Time to renew', `
          <p>Hi ${e(String(r.name).split(' ')[0])}, your <strong>${e(r.label)}</strong>${r.state ? ' in ' + e(r.city ? r.city + ', ' + r.state : r.state) : ''} expires on <strong>${when}</strong>, ${r.days} day${r.days === 1 ? '' : 's'} from today.</p>
          <p>Renewing early avoids late fees and keeps your business covered.</p>
          <p style="margin-top:18px"><a href="${link}" style="display:inline-block;background:#0D1B3E;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Get quotes for the renewal</a></p>
          <p style="font-size:13px;color:#7E786F">You asked for this reminder on sthapnacorp.com. <a href="${SITE}/api/subscribe?lunsub=${r.token}" style="color:#7E786F">Stop this reminder</a></p>`),
      });
      out.sent.push(`${r.name} <${r.email}>: ${r.label} expires ${when}`);
    } catch (err) {
      out.failed++;
      console.error('licence reminder failed for', r.id, err.message);
      await query('UPDATE licence_reminders SET sent_days = array_remove(sent_days, $2) WHERE id = $1', [r.id, w]);
    }
  }
  return out;
}

function waLink(mobile) {
  const d = String(mobile || '').replace(/\D/g, '');
  return 'https://wa.me/' + (d.length === 10 ? '91' + d : d);
}

function ageText(ts) {
  const h = Math.floor((Date.now() - new Date(ts).getTime()) / 3600000);
  return h < 48 ? h + ' hours' : Math.floor(h / 24) + ' days';
}

async function followUpDigest() {
  const leads = (await query(
    "SELECT id, created_at, name, mobile, email, company, service, message, page, utm FROM leads WHERE status = 'new' AND created_at < NOW() - INTERVAL '2 hours' ORDER BY created_at"
  )).rows;
  const orders = (await query(
    "SELECT id, ref, created_at, name, mobile, service, city, status FROM orders WHERE status IN ('new','unassigned') AND created_at < NOW() - INTERVAL '2 hours' ORDER BY created_at"
  )).rows;
  const experts = (await query(
    "SELECT id, created_at, name, qualification, city FROM providers WHERE status = 'pending' ORDER BY created_at"
  )).rows;
  // Sthapna Setu: applications to check, requests a provider has not quoted in a day, open complaints.
  // Also sends early providers their reminder a week before the free period ends.
  const setu = require('./_lib/setu-api');
  await setu.freeReminders().catch((err) => console.error('setu free reminders failed:', err.message));
  const su = (await setu.digest().catch((err) => { console.error('setu digest failed:', err.message); return null; })) || { pending: [], unquoted: [], complaints: [] };
  const setuCount = su.pending.length + su.unquoted.length + su.complaints.length;
  if (!leads.length && !orders.length && !experts.length && !setuCount) return;

  const e = mail.esc;
  const source = (u) => {
    const v = u && typeof u === 'object' ? [u.utm_source, u.utm_medium].filter(Boolean).join(' / ') : '';
    return v ? ' · from ' + e(v) : '';
  };
  const leadRows = leads.map((l) => `<li style="margin-bottom:10px"><strong>${e(l.name)}</strong>${l.company ? ' · ' + e(l.company) : ''} — ${e(l.service || 'General enquiry')}<br>
    <span style="font-size:13px;color:#9B1C1C">waiting ${ageText(l.created_at)}</span><span style="font-size:13px;color:#7E786F">${source(l.utm)}${l.page ? ' · page ' + e(l.page) : ''}</span><br>
    <a href="tel:${e(l.mobile)}">Call ${e(l.mobile)}</a> · <a href="${waLink(l.mobile)}">WhatsApp</a>${l.email ? ' · ' + e(l.email) : ''}
    ${l.message ? `<br><span style="font-size:14px">${e(String(l.message).slice(0, 300))}</span>` : ''}</li>`).join('');
  const orderRows = orders.map((o) => `<li style="margin-bottom:10px"><strong>${e(o.ref || '#' + o.id)}</strong> · ${e(o.name)} — ${e(o.service)} (${e(o.city || '')})<br>
    <span style="font-size:13px;color:#9B1C1C">not taken yet (assign an expert or handle it in-house), waiting ${ageText(o.created_at)}</span> · <a href="tel:${e(o.mobile)}">Call</a> · <a href="${waLink(o.mobile)}">WhatsApp</a></li>`).join('');
  const expertRows = experts.map((p) => `<li>${e(p.name)} · ${e(p.qualification || '')} · ${e(p.city || '')} <span style="font-size:13px;color:#7E786F">(applied ${ageText(p.created_at)} ago)</span></li>`).join('');

  const day = 86400000;
  const fmtDay = (t) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const setuRows = [
    ...su.pending.map((p) => `<li>Application: <strong>${e(p.business_name)}</strong> · ${e(p.city)}, ${e(p.state)} <span style="font-size:13px;color:#7E786F">(applied ${ageText(p.created_at)} ago)</span></li>`),
    ...su.unquoted.map((r) => `<li>No quote yet: <strong>${e(r.ref)}</strong> · ${e(r.service_name)} in ${e(r.city || '')}${r.city ? ', ' : ''}${e(r.state)} · ${e(r.business_name)} <span style="font-size:13px;color:#9B1C1C">(waiting ${ageText(r.created_at)})</span></li>`),
    ...su.complaints.map((c) => {
      const t0 = new Date(c.created_at).getTime();
      const due = c.ack_at ? `resolve by ${fmtDay(t0 + 30 * day)}` : `acknowledge by ${fmtDay(t0 + 2 * day)}`;
      return `<li>Complaint <strong>${e(c.ticket)}</strong> from ${e(c.name)} <span style="font-size:13px;color:#9B1C1C">(${due})</span></li>`;
    }),
  ].join('');

  const parts = [];
  if (leads.length) parts.push(`${leads.length} enquir${leads.length === 1 ? 'y' : 'ies'}`);
  if (orders.length) parts.push(`${orders.length} order${orders.length === 1 ? '' : 's'} without an expert`);
  if (experts.length) parts.push(`${experts.length} expert${experts.length === 1 ? '' : 's'} awaiting approval`);
  if (setuCount) parts.push(`${setuCount} Sthapna Setu item${setuCount === 1 ? '' : 's'}`);

  await mail.send({
    to: mail.alertTo(),
    subject: `Waiting on you: ${parts.join(', ')}`,
    html: mail.layout('Follow up today', `
      ${leads.length ? `<h2 style="font-size:17px;margin:0 0 8px">Clients waiting for a call back</h2><p style="font-size:14px;color:#7E786F;margin:0 0 10px">Call them, then mark each one contacted in the admin panel so it drops off this list.</p><ul style="padding-left:18px">${leadRows}</ul>` : ''}
      ${orders.length ? `<h2 style="font-size:17px;margin:18px 0 8px">Orders with no expert</h2><ul style="padding-left:18px">${orderRows}</ul>` : ''}
      ${experts.length ? `<h2 style="font-size:17px;margin:18px 0 8px">Experts awaiting approval</h2><p style="font-size:14px;color:#7E786F;margin:0 0 10px">The sign-up email promised a decision within two working days. Orders can only be routed to approved experts.</p><ul style="padding-left:18px">${expertRows}</ul>` : ''}
      ${setuCount ? `<h2 style="font-size:17px;margin:18px 0 8px">Sthapna Setu</h2><ul style="padding-left:18px">${setuRows}</ul>` : ''}
      <p><a href="${SITE}/admin">Open admin panel</a></p>`),
  });
}
