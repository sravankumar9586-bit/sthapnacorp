const crypto = require('crypto');

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Admin stays signed in on a device for 30 days with an HttpOnly cookie: the expiry time signed with
// a key made from ADMIN_PASSWORD, so changing the password signs every device out. The password
// itself is never stored in the browser.
const ADMIN_COOKIE = 'sc_admin';
const ADMIN_DAYS = 30;
function sign(exp, pass) { return crypto.createHmac('sha256', 'sc-admin:' + pass).update(String(exp)).digest('base64url'); }
function readCookie(req) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + ADMIN_COOKIE + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}
function cookieOk(req, pass) {
  const [exp, sig] = readCookie(req).split('.');
  return !!exp && !!sig && Number(exp) > Date.now() && safeEqual(sig, sign(exp, pass));
}
function setAdminCookie(req, res, on) {
  const pass = process.env.ADMIN_PASSWORD;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(String(req.headers.host || ''));
  const exp = Date.now() + ADMIN_DAYS * 86400000;
  const value = on && pass ? `${exp}.${sign(exp, pass)}` : '';
  res.setHeader('Set-Cookie', `${ADMIN_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${on ? ADMIN_DAYS * 86400 : 0}${local ? '' : '; Secure'}`);
}

// Admin endpoints are closed unless ADMIN_PASSWORD is set in the Vercel environment.
function isAdmin(req) {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return false;
  // The cookie counts only on requests the admin page makes (it adds x-admin-session), so the public
  // site behaves normally for the owner while signed in, and other sites cannot use the cookie.
  return safeEqual(req.headers['x-admin-password'], pass) || (req.headers['x-admin-session'] === '1' && cookieOk(req, pass));
}

module.exports = { isAdmin, safeEqual, setAdminCookie };
