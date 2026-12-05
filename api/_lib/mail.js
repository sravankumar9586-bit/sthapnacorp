const nodemailer = require('nodemailer');

let transport;

function configured() {
  return !!(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

async function send({ to, subject, html, text, replyTo }) {
  if (!configured()) throw new Error('SMTP is not configured');
  return getTransport().sendMail({
    from: process.env.SMTP_FROM || `SthapnaCorp <${process.env.SMTP_USER}>`,
    to, subject, html, text, replyTo,
  });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function layout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#FAF8F4;font-family:Georgia,serif;color:#1C1A17">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#FAF8F4;padding:24px 0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border:1px solid #E5DFD4;border-radius:10px">
<tr><td style="background:#0D1B3E;padding:18px 24px;border-radius:10px 10px 0 0;color:#fff;font-size:20px;font-weight:bold">SthapnaCorp</td></tr>
<tr><td style="padding:24px;font-size:16px;line-height:1.6">
<h1 style="font-size:21px;color:#0D1B3E;margin:0 0 14px">${esc(title)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #E5DFD4;font-size:13px;color:#7E786F">
SthapnaCorp · India · +91 86861 45656 · <a href="https://wa.me/918686145656" style="color:#1A2F5A">WhatsApp</a>
</td></tr></table></td></tr></table></body></html>`;
}

function verify() {
  if (!configured()) return Promise.reject(new Error('SMTP is not configured'));
  return getTransport().verify();
}

// Owner alerts (new enquiries, requests waiting for an expert, the daily follow-up list) go to the
// owner inbox and, if ALERT_EMAIL is set, to that address too. Client-facing reply-to stays the owner inbox.
function alertTo() {
  const owner = process.env.NOTIFY_EMAIL || process.env.SMTP_USER;
  const extra = String(process.env.ALERT_EMAIL || '').split(',').map((x) => x.trim()).filter(Boolean);
  const all = [owner, ...extra].filter(Boolean);
  return [...new Set(all.map((x) => x.toLowerCase()))].join(', ');
}

module.exports = { configured, send, verify, esc, layout, alertTo };
