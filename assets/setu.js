// Sthapna Setu front end. Each page sets <body data-setu="...">; this file fills it in.
(function () {
  var S = window.SETU, API = '/api/services?setu=1';
  var page = document.body.getAttribute('data-setu');
  if (!S || !page) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function qs(k) { return new URLSearchParams(location.search).get(k) || ''; }
  function date(d) { if (!d) return ''; var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function money(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
  function svc(k) { var s = S.service(k); return s ? s.name : k; }
  function area(state, city) { return state === '*' ? 'All India' : (city ? esc(city) + ', ' : '') + esc(state); }
  function stars(r) { var n = Math.round(Number(r) || 0), s = ''; for (var i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return '<span class="stars setu-stars" aria-label="' + r + ' out of 5">' + s + '</span>'; }
  function get(params) { return fetch(API + '&' + new URLSearchParams(params)).then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); }); }
  function post(action, body) {
    var b = Object.assign({ action: action }, body);
    return fetch(API + '&action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
      .then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); })
      .catch(function () { return { error: 'Could not reach SthapnaCorp. Please check your connection and try again.' }; });
  }
  var demoShown = false;
  function demo(j, extra) {
    if (!j || !j.demo || demoShown) return;
    demoShown = true;
    var d = document.createElement('div');
    d.className = 'setu-demo';
    d.innerHTML = '<div class="wrap"><strong>Preview with sample data.</strong> The providers, quotes and ratings here are examples. Nothing you enter is saved or sent.' + (extra || '') + '</div>';
    var main = document.querySelector('main'); main.insertBefore(d, main.firstChild);
  }
  function msg(el, text, ok) { el.textContent = text || ''; el.className = 'form-msg' + (text ? (ok ? ' ok' : ' err') : ''); }
  function opts(list, sel, first) {
    return (first ? '<option value="">' + first + '</option>' : '') + list.map(function (o) {
      var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o;
      return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }
  var SVC_OPTS = S.SERVICES.map(function (s) { return [s.key, s.name]; });

  // ----- Finder: hub and service pages -----
  function finder() {
    var f = $('#setu-find'); if (!f) return;
    var preset = f.getAttribute('data-service') || qs('s');
    f.service.innerHTML = opts(SVC_OPTS, preset, 'Choose a registration or licence');
    f.state.innerHTML = opts(S.STATES, qs('st') || f.getAttribute('data-state') || '', 'Choose your state');
    if (qs('c') || f.getAttribute('data-city')) f.city.value = qs('c') || f.getAttribute('data-city');
    function hint() {
      var s = S.service(f.service.value), h = $('#setu-level');
      if (!h) return;
      h.textContent = !s ? '' : s.level === 'india' ? 'Done online: a provider anywhere in India can handle it. Your state still decides where you register.' :
        s.level === 'state' ? 'Run by your state: we show providers checked for your state.' : 'Issued by your city or local body: we show providers checked for your city.';
      f.city.required = !!(s && s.level === 'city');
    }
    f.service.addEventListener('change', hint); hint();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var out = $('#setu-results'), m = f.querySelector('.form-msg');
      if (!f.service.value) return msg(m, 'Choose a registration or licence.');
      if (!f.state.value) return msg(m, 'Choose your state.');
      var s = S.service(f.service.value);
      if (s.level === 'city' && !f.city.value.trim()) return msg(m, 'Enter your city; a trade licence is issued city by city.');
      msg(m, '');
      out.innerHTML = '<p class="muted">Finding checked providers…</p>';
      var p = { action: 'list', service: f.service.value, state: f.state.value, city: f.city.value.trim() };
      history.replaceState(null, '', location.pathname + '?s=' + encodeURIComponent(p.service) + '&st=' + encodeURIComponent(p.state) + (p.city ? '&c=' + encodeURIComponent(p.city) : '') + '#results');
      get(p).then(function (j) {
        demo(j);
        if (j.error) { out.innerHTML = '<p class="err-text">' + esc(j.error) + '</p>'; return; }
        var where = s.level === 'city' ? esc(p.city) : esc(p.state);
        if (!j.providers.length) {
          out.innerHTML = '<div class="panel setu-empty"><h3>Tell us what you need for ' + esc(s.name) + ' in ' + where + '</h3>' +
            '<p>We are still checking providers for this area. Leave your name and number and SthapnaCorp will call you within one working day to connect you with a checked provider near you, or to help you ourselves.</p>' +
            '<form class="setu-ask" novalidate aria-label="Ask for help with ' + esc(s.name) + '"><div class="quick-row">' +
            '<input class="input" name="name" required maxlength="100" placeholder="Your name" autocomplete="name" aria-label="Your name">' +
            '<input class="input" name="mobile" type="tel" required maxlength="20" placeholder="Mobile number" autocomplete="tel" aria-label="Mobile number">' +
            '<button class="btn btn-gold" type="submit">Call me back</button></div>' +
            '<div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>' +
            '<p class="small muted">Mon to Sat, 10 am to 7 pm. We use your number only to help with this request.</p><div class="form-msg" role="status"></div></form>' +
            '<p class="small"><a href="/setu/join">Run a registration or licence business? Apply to be listed</a></p></div>';
          askForm(out.querySelector('form.setu-ask'), s, p);
          return;
        }
        out.innerHTML = '<p class="setu-count">' + j.providers.length + ' checked provider' + (j.providers.length > 1 ? 's' : '') + ' for ' + esc(s.name) + ' in ' + where + '. <a href="/setu/how-ranking">How we order this list</a></p>' +
          j.providers.map(function (x) { return card(x, p); }).join('');
      });
    });
    if (preset && qs('st')) f.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  // ----- Invite providers: shown on the hub and every licence or state page -----
  function providerOffer() {
    var anchor = $('.benefits'); if (!anchor || $('#setu-offer')) return;
    var sec = anchor.closest('section') || anchor;
    var free = new Date() < new Date('2027-04-01T00:00:00+05:30');
    var preset = ($('#setu-find') && $('#setu-find').getAttribute('data-service')) || '';
    var what = preset ? 'Do you do ' + svc(preset) + ' work?' : 'Do you handle registrations and licences for businesses?';
    var band = document.createElement('section');
    band.className = 'section setu-offer'; band.id = 'setu-offer';
    band.innerHTML = '<div class="wrap"><div class="panel setu-offer-in"><div>' +
      '<h2>' + what + ' List your business on Sthapna Setu</h2>' +
      '<p>' + (free ? '<strong>Free to join, and no fee on jobs for your first 3 months</strong> if you apply by 31 March 2027. ' : '<strong>Free to join.</strong> ') +
      'Customers near you ask for written quotes, and they pay you directly. We check every provider before listing.</p></div>' +
      '<a class="btn btn-gold" href="/setu/join">' + (free ? 'List my business free' : 'List my business') + '</a></div></div>';
    sec.parentNode.insertBefore(band, sec.nextSibling);
  }

  // ----- Written quote first: works today, with or without a listed provider -----
  function quoteFirst() {
    var finder = $('#setu-find'); if (!finder || $('#quote')) return;
    var preset = finder.getAttribute('data-service') || qs('s'), st = qs('st') || finder.getAttribute('data-state') || '';
    var box = document.createElement('div');
    box.className = 'panel setu-qf'; box.id = 'quote';
    box.innerHTML = '<h2>Get a written quote in one working day</h2>' +
      '<p>Tell us what you need and where. We call you within one working day (Mon to Sat, 10 am to 7 pm) with a written quote, from the SthapnaCorp team or a checked provider near you. No obligation: nothing is payable until you accept.</p>' +
      '<form novalidate aria-label="Ask for a written quote"><div class="setu-fields2">' +
      '<div class="field"><label for="q-svc">Registration or licence</label><select class="input" id="q-svc" name="service">' + opts(SVC_OPTS.concat([['not-sure', 'Not sure, help me choose']]), preset, 'Choose') + '</select></div>' +
      '<div class="field"><label for="q-state">Your state</label><select class="input" id="q-state" name="state">' + opts(S.STATES, st, 'Choose your state') + '</select></div>' +
      '<div class="field"><label for="q-city">City or town</label><input class="input" id="q-city" name="city" maxlength="60" autocomplete="address-level2"></div>' +
      '<div class="field"><label for="q-name">Your name</label><input class="input" id="q-name" name="name" maxlength="100" autocomplete="name" required></div>' +
      '<div class="field"><label for="q-mobile">Mobile or WhatsApp number</label><input class="input" id="q-mobile" name="mobile" type="tel" maxlength="20" autocomplete="tel" required></div>' +
      '<div class="field setu-qf-go"><button class="btn btn-gold" type="submit">Get my written quote</button></div></div>' +
      '<div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>' +
      '<p class="small muted">We use your number only for this request, and never ask for passwords or OTPs.</p><div class="form-msg" role="status"></div></form>';
    finder.parentNode.insertBefore(box, finder);
    var or = document.createElement('h2');
    or.className = 'setu-or'; or.textContent = 'Or look for a checked provider yourself';
    finder.parentNode.insertBefore(or, finder);
    var f = box.querySelector('form');
    if (qs('c') || finder.getAttribute('data-city')) f.city.value = qs('c') || finder.getAttribute('data-city');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button');
      var key = f.service.value, name = f.name.value.trim(), mobile = f.mobile.value.trim(), city = f.city.value.trim();
      if (!key) return msg(m, 'Choose the registration or licence, or "Not sure".');
      if (!f.state.value) return msg(m, 'Choose your state.');
      if (!name) return msg(m, 'Please enter your name.');
      if (mobile.replace(/\D/g, '').length < 10) return msg(m, 'Please enter a 10-digit mobile number.');
      var label = key === 'not-sure' ? 'help choosing licences' : svc(key), place = (city ? city + ', ' : '') + f.state.value;
      var utm = {}; try { utm = JSON.parse(sessionStorage.getItem('sc_utm') || '{}'); } catch (x) { /* storage blocked */ }
      btn.disabled = true; msg(m, 'Sending…', true);
      fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: name, mobile: mobile, website: f.website.value, service: 'Sthapna Setu: ' + (key === 'not-sure' ? 'not sure which licence' : svc(key)),
        message: 'Written quote wanted for ' + label + ' in ' + place + '.', page: location.pathname, utm: utm
      }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || '');
          if (window.SCCount) window.SCCount('form_sent', 'setu quote: ' + key);
          msg(m, 'Thanks, ' + name.split(' ')[0] + '. We will call you on ' + mobile + ' within one working day about ' + label + ' in ' + place + '.' + (res.j.demo ? ' (Preview: nothing was saved or sent.)' : ''), true);
          f.name.value = ''; f.mobile.value = '';
        })
        .catch(function (err) { msg(m, (err && err.message ? err.message + ' ' : '') + 'Your request did not go through. Please call +91 86861 45656 or WhatsApp us.'); })
        .then(function () { btn.disabled = false; });
    });
    if (location.hash === '#quote') box.scrollIntoView();
  }
  // When no checked provider covers an area yet, keep the request: it goes to SthapnaCorp's enquiries.
  function askForm(f, s, p) {
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button');
      var name = f.name.value.trim(), mobile = f.mobile.value.trim();
      if (!name) return msg(m, 'Please enter your name.');
      if (mobile.replace(/\D/g, '').length < 10) return msg(m, 'Please enter a 10-digit mobile number.');
      var place = (p.city ? p.city + ', ' : '') + p.state;
      btn.disabled = true;
      fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: name, mobile: mobile, website: f.website.value, service: 'Sthapna Setu: ' + s.name,
        message: 'Needs ' + s.name + ' in ' + place + '. No checked provider listed there yet.', page: location.pathname
      }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || '');
          msg(m, 'Thanks, ' + name.split(' ')[0] + '. We will call you on ' + mobile + ' within one working day about ' + s.name + ' in ' + place + '.', true);
          f.reset();
        })
        .catch(function (err) { msg(m, (err && err.message ? err.message + ' ' : '') + 'Your request did not go through. Please call +91 86861 45656 or email sthapnacorp@gmail.com.'); })
        .then(function () { btn.disabled = false; });
    });
  }
  function card(x, p) {
    var link = '/setu/provider?p=' + encodeURIComponent(x.slug) + '&s=' + encodeURIComponent(p.service) + '&st=' + encodeURIComponent(p.state) + (p.city ? '&c=' + encodeURIComponent(p.city) : '');
    return '<article class="setu-card"><div class="setu-card-main"><h3><a href="' + link + '">' + esc(x.business_name) + '</a></h3>' +
      '<div class="setu-meta">' + esc(x.city) + ', ' + esc(x.state) + ' · Checked by SthapnaCorp on ' + date(x.checked_on) + '</div>' +
      '<div class="setu-rate">' + (x.ratings ? stars(x.rating) + ' <strong>' + Number(x.rating).toFixed(1) + '</strong> from ' + x.ratings + ' rating' + (x.ratings > 1 ? 's' : '') : '<span class="pill cool">New: no ratings yet</span>') +
      ' · ' + x.done + ' job' + (x.done === 1 ? '' : 's') + ' finished</div>' + (x.about ? '<p>' + esc(x.about) + '</p>' : '') + '</div>' +
      '<div class="setu-card-cta"><a class="btn btn-navy" href="' + link + '#quote">Ask for a quote</a><a class="small" href="' + link + '">Profile and reviews</a></div></article>';
  }

  // ----- Provider profile and the quote request form -----
  function profile() {
    var box = $('#setu-profile'), slug = qs('p');
    if (!slug) { box.innerHTML = '<p>Choose a provider from <a href="/setu">Sthapna Setu</a>.</p>'; return; }
    get({ action: 'provider', slug: slug }).then(function (j) {
      demo(j);
      if (j.error) { box.innerHTML = '<p class="err-text">' + esc(j.error) + ' <a href="/setu">Back to Sthapna Setu</a></p>'; return; }
      var p = j.provider;
      document.title = p.business_name + ' | Sthapna Setu | SthapnaCorp';
      $('#setu-name').textContent = p.business_name;
      var cov = p.coverage.map(function (c) { return '<li>' + esc(svc(c.service)) + ': ' + area(c.state, c.city) + '</li>'; }).join('');
      var rev = p.reviews.length ? p.reviews.map(function (r) {
        return '<div class="setu-review">' + stars(r.rating) + ' <span class="muted small">' + esc(r.name) + ' · ' + esc(svc(r.service)) + ' · ' + date(r.at) + '</span>' +
          (r.review ? '<p>' + esc(r.review) + '</p>' : '') + (r.reply ? '<p class="setu-reply"><strong>Reply from the provider:</strong> ' + esc(r.reply) + '</p>' : '') + '</div>';
      }).join('') : '<p class="muted">No ratings yet. Ratings come only from customers whose job through Sthapna Setu is finished.</p>';
      box.innerHTML = '<div class="setu-prof"><div>' +
        '<div class="setu-rate big">' + (p.ratings ? stars(p.rating) + ' <strong>' + Number(p.rating).toFixed(1) + '</strong> from ' + p.ratings + ' rating' + (p.ratings > 1 ? 's' : '') : '<span class="pill cool">New: no ratings yet</span>') + ' · ' + p.done + ' finished through Sthapna Setu</div>' +
        (p.about ? '<p>' + esc(p.about) + '</p>' : '') +
        '<h2 class="setu-h">What they handle</h2><ul class="setu-cov">' + cov + '</ul>' +
        '<h2 class="setu-h">Ratings</h2>' + rev + '</div>' +
        '<aside class="panel setu-seller"><h3>Provider details</h3><dl>' +
        '<dt>Business</dt><dd>' + esc(p.business_name) + '</dd><dt>Address</dt><dd>' + esc(p.address || '') + '</dd>' +
        '<dt>Customer care</dt><dd>' + esc(p.customer_care || '') + '</dd><dt>GST</dt><dd>' + (p.gstin ? esc(p.gstin) : 'Not GST registered') + '</dd>' +
        '<dt>Checked by SthapnaCorp</dt><dd>' + date(p.checked_on) + '</dd></dl>' +
        '<p class="small muted">This provider is an independent business, not a CA, CS, CMA or advocate. Your agreement and payment are with them. SthapnaCorp checks providers, passes on requests and handles <a href="/setu/complaints">complaints</a>.</p></aside></div>';
      quoteForm(p);
    });
  }
  function quoteForm(p) {
    var f = $('#setu-ask'); if (!f) return;
    var mine = [];
    p.coverage.forEach(function (c) { if (mine.indexOf(c.service) === -1) mine.push(c.service); });
    f.service.innerHTML = opts(mine.map(function (k) { return [k, svc(k)]; }), qs('s'), mine.length > 1 ? 'Choose' : '');
    f.state.innerHTML = opts(S.STATES, qs('st') || p.state, 'Choose your state');
    f.city.value = qs('c') || '';
    f.hidden = false;
    $('#setu-ask-to').textContent = p.business_name;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button');
      var body = { slug: p.slug, service: f.service.value, state: f.state.value, city: f.city.value, name: f.name.value, mobile: f.mobile.value, email: f.email.value,
        details: f.details.value, consent: f.consent.checked, website: f.website.value };
      btn.disabled = true; msg(m, 'Sending…', true);
      post('request', body).then(function (j) {
        btn.disabled = false;
        if (j.error) return msg(m, j.error);
        if (j.token) location.href = '/setu/request?t=' + encodeURIComponent(j.token) + '&new=1';
        else msg(m, 'Sent.', true);
      });
    });
  }

  // ----- The customer's request page -----
  var STEPS = [['new', 'Request sent'], ['quoted', 'Quote received'], ['accepted', 'Quote accepted'], ['delivered', 'Work delivered'], ['done', 'Finished']];
  function requestPage() {
    var box = $('#setu-req'), t = qs('t');
    if (!t) { box.innerHTML = '<p>Please open this page from the link in your email.</p>'; return; }
    get({ action: 'req', t: t }).then(function (j) {
      demo(j, ' See each stage: <a href="?t=demo-new">sent</a> · <a href="?t=demo-quoted">quoted</a> · <a href="?t=demo-accepted">accepted</a> · <a href="?t=demo-delivered">delivered</a> · <a href="?t=demo-done">finished</a>.');
      if (j.error) { box.innerHTML = '<p class="err-text">' + esc(j.error) + '</p>'; return; }
      var r = j.request, p = r.provider, q = r.quote, at = -1;
      STEPS.forEach(function (s, i) { if (s[0] === r.status) at = i; });
      var steps = at < 0 ? '<p><span class="pill cool">' + esc(r.label) + '</span></p>' : '<ol class="setu-steps">' + STEPS.map(function (s, i) { return '<li class="' + (i < at ? 'done' : i === at ? 'now' : '') + '">' + s[1] + '</li>'; }).join('') + '</ol>';
      var quote = q ? '<div class="panel setu-quote"><h3>Written quote from ' + esc(p.business_name) + '</h3><table class="setu-qt"><tbody>' +
        '<tr><td>Service fee</td><td>' + money(q.fee) + '</td></tr>' + (q.gst_pct ? '<tr><td>GST at ' + q.gst_pct + '% on the service fee</td><td>' + money(q.gst) + '</td></tr>' : '<tr><td>GST</td><td>Not charged (provider not GST registered)</td></tr>') +
        (q.govt_fee ? '<tr><td>Government fee, paid at cost</td><td>' + money(q.govt_fee) + '</td></tr>' : '') + '<tr class="tot"><td>Total you pay the provider</td><td>' + money(q.total) + '</td></tr></tbody></table>' +
        '<p><strong>Time:</strong> ' + esc(q.days) + '<br><strong>Includes:</strong> ' + esc(q.includes) + (q.excludes ? '<br><strong>Not included:</strong> ' + esc(q.excludes) : '') + '<br><strong>Quote valid until:</strong> ' + date(q.valid_until) + '</p></div>' : '';
      var act = '';
      if (r.status === 'new') act = '<p>' + esc(p.business_name) + ' will send you a written quote by email. Nothing is agreed until you accept it.</p><button class="btn btn-line" data-act="cancel">Withdraw this request</button>';
      if (r.status === 'quoted') act = '<p>If you accept, ' + esc(p.business_name) + ' gets your contact details and starts. You pay them directly and they give you the bill.</p>' +
        '<button class="btn btn-navy btn-lg" data-act="accept">Accept the quote</button> <button class="btn btn-line" data-act="decline">Decline</button>';
      if (r.status === 'accepted') act = '<p>You accepted on ' + date(r.accepted_at) + '. ' + esc(p.business_name) + ' will contact you. Customer care: ' + esc(p.customer_care || '') + '.</p><button class="btn btn-line" data-act="confirm">The work is finished</button>';
      if (r.status === 'delivered') act = '<p>' + esc(p.business_name) + ' says the work is done. Please confirm once you have what you need.</p><button class="btn btn-navy" data-act="confirm">Yes, it is finished</button>';
      if (r.status === 'done') act = r.rating ? '<p>You rated this job ' + stars(r.rating) + (r.rating_status === 'held' ? ' (we are reviewing this rating before it is shown)' : '') + '. Thank you.</p>' + (r.rating >= 4 && r.rating_status !== 'held' ? '<p class="setu-greview">Glad it went well. A short Google review helps other businesses find Sthapna Setu. <a class="btn btn-gold btn-sm" href="https://g.page/r/CeqE5ELs1IReEBM/review" target="_blank" rel="noopener">Review us on Google</a></p>' : '') :
        '<form class="panel setu-rateform" id="setu-rate"><h3>How did ' + esc(p.business_name) + ' do?</h3><div class="setu-pick">' + [1, 2, 3, 4, 5].map(function (n) { return '<label><input type="radio" name="rating" value="' + n + '"> ' + n + ' ★</label>'; }).join('') + '</div>' +
        '<div class="field"><label for="r-text">A few words for other customers (optional)</label><textarea class="input" id="r-text" name="review" rows="3" maxlength="1000"></textarea></div><button class="btn btn-navy" type="submit">Post my rating</button><div class="form-msg" role="status"></div></form>';
      box.innerHTML = '<div class="setu-reqhead"><div><span class="muted small">Reference ' + esc(r.ref) + '</span><h2 class="setu-h">' + esc(svc(r.service)) + ' · ' + esc(r.city ? r.city + ', ' : '') + esc(r.state) + '</h2></div><span class="pill cool">' + esc(r.label) + '</span></div>' +
        steps + quote + '<div class="setu-act">' + act + '<div class="form-msg" role="status" id="setu-act-msg"></div></div>' +
        '<p class="small muted">Something wrong? <a href="/setu/complaints?ref=' + encodeURIComponent(r.ref) + '">Raise a complaint</a>; you get a ticket number at once.</p>';
      box.querySelectorAll('[data-act]').forEach(function (b) {
        b.addEventListener('click', function () {
          var a = b.getAttribute('data-act'), body = { t: t };
          if (a === 'decline') { var why = prompt('Optional: tell the provider why (for example, price or timing).'); if (why === null) return; body.reason = why; }
          if (a === 'cancel' && !confirm('Withdraw this request?')) return;
          b.disabled = true;
          post(a, body).then(function (x) { if (x.error) { b.disabled = false; return msg($('#setu-act-msg'), x.error); } if (x.demo) return msg($('#setu-act-msg'), 'Preview: this would be saved, and the provider told.', true); location.reload(); });
        });
      });
      var rf = $('#setu-rate');
      if (rf) rf.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = rf.querySelector('input[name=rating]:checked'), m = rf.querySelector('.form-msg');
        if (!v) return msg(m, 'Choose 1 to 5 stars.');
        post('rate', { t: t, rating: Number(v.value), review: rf.review.value }).then(function (x) { if (x.error) return msg(m, x.error); if (x.demo) return msg(m, 'Preview: your rating would be posted.', true); location.reload(); });
      });
      if (qs('new')) { var n = document.createElement('p'); n.className = 'callout'; n.textContent = 'Your request has gone to ' + p.business_name + '. We have emailed you this page’s link so you can come back to it.'; box.insertBefore(n, box.firstChild); }
    });
  }

  // ----- The provider's page -----
  function partnerPage() {
    var box = $('#setu-partner'), k = qs('k');
    if (!k) { linkForm(box); return; }
    get({ action: 'pjobs', k: k }).then(function (j) {
      demo(j);
      if (j.error) { box.innerHTML = '<p class="err-text">' + esc(j.error) + '</p>'; return; }
      var head = '<p><strong>' + esc(j.business_name) + '</strong>' + (j.status === 'paused' ? ' · <span class="pill warm">Paused: not shown to customers</span>' : '') + '</p>';
      var jobs = j.jobs.length ? j.jobs.map(function (x) { return job(x, j); }).join('') : '<p class="muted">No requests yet. We email you, with a link to this page, when a customer asks you for a quote.</p>';
      box.innerHTML = head + feePanel(j) + jobs;
      box.querySelectorAll('form[data-ref]').forEach(function (f) {
        var ref = f.getAttribute('data-ref'), act = f.getAttribute('data-act');
        if (act === 'quote') {
          var upd = function () { var fee = Number(f.fee.value) || 0, g = Number(f.govt_fee.value) || 0, gst = j.gst_registered ? Math.round(fee * 18) / 100 : 0; f.querySelector('.q-total').textContent = 'Customer pays you ' + money(fee + g + gst) + (gst ? ' (includes GST ' + money(gst) + ')' : ''); };
          f.addEventListener('input', upd); upd();
        }
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var m = f.querySelector('.form-msg'), body = { k: k, ref: ref };
          Array.prototype.forEach.call(f.elements, function (el) { if (el.name) body[el.name] = el.value; });
          post(act, body).then(function (x) { if (x.error) return msg(m, x.error); if (x.demo) return msg(m, 'Preview: this would be saved and the customer emailed.', true); location.reload(); });
        });
      });
      box.querySelectorAll('button[data-pdecline]').forEach(function (b) {
        b.addEventListener('click', function () {
          var why = prompt('Tell us why you cannot take this up (the customer is told you cannot take it).'); if (why === null) return;
          post('pdecline', { k: k, ref: b.getAttribute('data-pdecline'), reason: why }).then(function (x) { if (x.error) return alert(x.error); if (x.demo) return alert('Preview: this would be saved.'); location.reload(); });
        });
      });
    });
  }
  function job(x, j) {
    var h = '<div class="panel setu-job"><div class="setu-reqhead"><div><span class="muted small">' + esc(x.ref) + ' · ' + date(x.created_at) + '</span><h3>' + esc(svc(x.service)) + ' · ' + esc(x.city ? x.city + ', ' : '') + esc(x.state) + '</h3></div><span class="pill cool">' + esc(x.status) + '</span></div>' +
      '<p><strong>' + esc(x.name) + '</strong>' + (x.mobile ? ' · ' + esc(x.mobile) + ' · ' + esc(x.email) : ' · contact details show once the customer accepts your quote') + '</p>' + (x.details ? '<p>' + esc(x.details) + '</p>' : '');
    if (x.quote) h += '<p class="small">Your quote: ' + money(x.quote.total) + ' in total, ' + esc(x.quote.days) + '</p>';
    if (x.status === 'new' || x.status === 'quoted') {
      h += '<form data-ref="' + esc(x.ref) + '" data-act="quote" class="setu-qform"><h4>' + (x.status === 'quoted' ? 'Change your quote' : 'Send your written quote') + '</h4><div class="row2">' +
        '<div class="field"><label>Your service fee (₹)</label><input class="input" name="fee" type="number" min="1" step="1" required value="' + (x.quote ? x.quote.fee : '') + '"></div>' +
        '<div class="field"><label>Government fee at cost (₹, 0 if none)</label><input class="input" name="govt_fee" type="number" min="0" step="1" value="' + (x.quote ? x.quote.govt_fee : 0) + '"></div></div>' +
        '<div class="field"><label>How long it will take</label><input class="input" name="days" maxlength="60" required placeholder="For example, 7 to 10 working days" value="' + esc(x.quote ? x.quote.days : '') + '"></div>' +
        '<div class="field"><label>What your fee includes</label><textarea class="input" name="includes" rows="2" maxlength="600" required>' + esc(x.quote ? x.quote.includes : '') + '</textarea></div>' +
        '<div class="field"><label>Not included (optional)</label><input class="input" name="excludes" maxlength="400" value="' + esc(x.quote ? x.quote.excludes : '') + '"></div>' +
        '<p class="small q-total"></p><p class="small muted">' + (j.gst_registered ? 'GST at 18% on your service fee is added to the quote, as you are GST registered.' : 'No GST is added, as you are not GST registered with us.') + '</p>' +
        '<button class="btn btn-navy" type="submit">Send quote</button> <button class="btn btn-line" type="button" data-pdecline="' + esc(x.ref) + '">I cannot take this up</button><div class="form-msg" role="status"></div></form>';
    }
    if (x.status === 'accepted') h += '<form data-ref="' + esc(x.ref) + '" data-act="pdone"><input type="hidden" name="note" value=""><button class="btn btn-navy" type="submit">Mark the work delivered</button><div class="form-msg" role="status"></div></form>';
    if (x.review && !x.reply) h += '<p>' + stars(x.rating) + ' ' + esc(x.review) + '</p><form data-ref="' + esc(x.ref) + '" data-act="reply"><div class="field"><label>Reply once, in public</label><textarea class="input" name="reply" rows="2" maxlength="600"></textarea></div><button class="btn btn-line" type="submit">Post reply</button><div class="form-msg" role="status"></div></form>';
    if (x.fee_due != null) h += '<p class="small muted">SthapnaCorp fee for this job: ' + (Number(x.fee_due) ? money(x.fee_due) + (x.fee_paid_at ? ' · paid ' + date(x.fee_paid_at) : ' · due on your monthly statement') : 'none (free period)') + '</p>';
    return h + '</div>';
  }

  // Fees in one place: the free period, the fee per accepted quote, what is due, how to pay, and what is paid.
  function feePanel(j) {
    var f = j.fees || { due: 0, paid: 0, paid_jobs: [] }, fee = money(j.fee_per_job != null ? j.fee_per_job : 199);
    var h = '<div class="panel setu-fees"><h3>Your SthapnaCorp fee</h3>';
    if (j.free_until) h += '<p><span class="pill cool">Free period</span> No fee on quotes accepted up to <strong>' + date(j.free_until) + '</strong>. After that, ' + fee + ', plus GST where applicable, for each accepted quote.</p>';
    else h += '<p>' + fee + ', plus GST where applicable, for each quote a customer accepts. No fee to stay listed, and none for requests you do not win.</p>';
    h += '<div class="setu-fee-nums"><div><span class="muted small">Due now</span><strong>' + money(f.due) + '</strong></div><div><span class="muted small">Paid so far</span><strong>' + money(f.paid) + '</strong></div></div>';
    h += '<p class="small">How to pay: we email you a statement each month with the fees for quotes accepted that month and how to pay. Pay within 15 days of the statement. If a customer cancels an accepted job before any work starts and you tell us within 7 days, we waive the fee for that job. See the <a href="/setu/terms#providers">provider terms</a>.</p>';
    if (f.paid_jobs && f.paid_jobs.length) h += '<details><summary class="small">Fees we have received (' + f.paid_jobs.length + ')</summary><ul class="small">' + f.paid_jobs.map(function (x) { return '<li>' + esc(x.ref) + ' · ' + esc(svc(x.service)) + ' · ' + money(x.amount) + ' · received ' + date(x.paid_at) + '</li>'; }).join('') + '</ul><p class="small muted">This is a record of payments received, not a tax invoice.</p></details>';
    return h + '</div>';
  }

  // No private link in the address: email it again, or, for an application still being checked, where it stands.
  function linkForm(box) {
    box.innerHTML = '<form class="panel" id="setu-plink" novalidate><h2 class="setu-h">Get your link by email</h2>' +
      '<p>Enter the email you applied with. If you are listed, we email you the private link to your requests. If your application is still being checked, we email you where it stands.</p>' +
      '<div class="field"><label for="pl-email">Email</label><input class="input" id="pl-email" name="email" type="email" autocomplete="email" required></div>' +
      '<input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">' +
      '<button class="btn btn-navy" type="submit">Email me</button><div class="form-msg" role="status"></div>' +
      '<p class="small muted" style="margin-top:12px">Not on Sthapna Setu yet? <a href="/setu/join">Apply to be listed</a>.</p></form>';
    var f = $('#setu-plink');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button');
      btn.disabled = true; msg(m, 'Sending…', true);
      post('plink', { email: f.email.value, website: f.website.value }).then(function (j) {
        btn.disabled = false;
        if (j.error) return msg(m, j.error);
        msg(m, j.demo ? 'Preview: nothing was sent.' : 'If this email is on Sthapna Setu, we have sent you an email. Please check your inbox and spam folder in a few minutes.', true);
      });
    });
  }

  // ----- Join -----
  function joinPage() {
    var f = $('#setu-join'); if (!f) return;
    var offer = $('#setu-free-offer');
    if (offer && new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10) > '2027-03-31') offer.remove();
    f.state.innerHTML = opts(S.STATES, '', 'Choose');
    var rows = $('#setu-areas');
    function addRow() {
      var d = document.createElement('div'); d.className = 'setu-area';
      d.innerHTML = '<select class="input" data-k="service" aria-label="Service">' + opts(SVC_OPTS, '', 'Service') + '</select>' +
        '<select class="input" data-k="state" aria-label="State">' + opts([['*', 'All India (online services)']].concat(S.STATES.map(function (s) { return [s, s]; })), '', 'State') + '</select>' +
        '<input class="input" data-k="city" placeholder="City (trade licence)" aria-label="City" maxlength="60"><button type="button" class="linkish" aria-label="Remove">Remove</button>';
      d.querySelector('button').addEventListener('click', function () { if (rows.children.length > 1) d.remove(); });
      rows.appendChild(d);
    }
    addRow();
    $('#setu-add-area').addEventListener('click', addRow);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button[type=submit]');
      var req = Array.prototype.map.call(rows.children, function (d) { return { service: d.querySelector('[data-k=service]').value, state: d.querySelector('[data-k=state]').value, city: d.querySelector('[data-k=city]').value }; })
        .filter(function (x) { return x.service && x.state; });
      for (var i = 0; i < req.length; i++) {
        var s = S.service(req[i].service);
        if (req[i].state === '*' && s.level !== 'india') return msg(m, s.name + ' is handled state by state. Choose a state for it.');
      }
      var body = { business_name: f.business_name.value, contact_name: f.contact_name.value, email: f.email.value, mobile: f.mobile.value, customer_care: f.customer_care.value,
        address: f.address.value, city: f.city.value, state: f.state.value, gstin: f.gstin.value, about: f.about.value, requested: req,
        not_member: f.not_member.checked, agree: f.agree.checked, website: f.website.value };
      btn.disabled = true; msg(m, 'Sending…', true);
      post('join', body).then(function (j) {
        btn.disabled = false; demo(j);
        if (j.error) return msg(m, j.error);
        f.innerHTML = '<h2 class="setu-h">Thank you. Your application is in.</h2>' +
          '<ol class="setu-next"><li><strong>We contact you</strong> to arrange the checks, usually within a few working days.</li><li><strong>Keep these ready:</strong> PAN and a photo ID, your business details, the numbers of three past customers and a sample certificate or two.</li><li><strong>A short test job</strong> and the provider agreement.</li><li><strong>You are listed</strong> once every check is done, and we email you your private requests link.</li></ol>' +
          (j.free_months ? '<p class="callout">As an early provider, you pay no SthapnaCorp fee on accepted quotes for your first ' + j.free_months + ' months from the day you are listed.</p>' : '') +
          '<p class="small">To see where your application stands, use <a href="/setu/partner">Get your link by email</a> with the same email address.</p>' + (j.demo ? '<p class="small muted">Preview: nothing was saved or sent.</p>' : '');
      });
    });
  }

  // ----- Complaints -----
  function complaintsPage() {
    var f = $('#setu-complain'); if (!f) return;
    if (qs('ref')) f.ref.value = qs('ref');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button');
      btn.disabled = true; msg(m, 'Sending…', true);
      post('complain', { name: f.name.value, email: f.email.value, mobile: f.mobile.value, ref: f.ref.value, text: f.text.value, website: f.website.value }).then(function (j) {
        btn.disabled = false; demo(j);
        if (j.error) return msg(m, j.error);
        f.innerHTML = '<h2 class="setu-h">Your ticket number is ' + esc(j.ticket) + '</h2><p>Our grievance officer will acknowledge your complaint within 48 hours and resolve it within one month. Please quote the ticket number if you write to us.</p>' + (j.demo ? '<p class="small muted">Preview: nothing was saved or sent.</p>' : '');
      });
    });
  }

  // ----- Licence finder: what a business usually needs, and one request for all of it -----
  var NO_PT = ['Delhi', 'Uttar Pradesh', 'Rajasthan', 'Haryana'];
  var PACK = [
    { key: 'shops-establishments', acts: ['place'], why: 'Every shop, office or godown registers (or gives intimation) under the state shops Act.' },
    { key: 'trade-licence', acts: ['place'], why: 'Issued by your city or local body for the premises.' },
    { key: 'gst-registration', acts: ['goods'], why: 'Above the turnover limit, when selling goods across states, or on online marketplaces.' },
    { key: 'professional-tax', acts: ['staff'], why: 'Employers deduct it from salaries in states that levy it.' },
    { key: 'epf-esic-registration', acts: ['staff'], why: 'EPF from 20 employees and ESIC from 10, or earlier by choice.' },
    { key: 'labour-licences', acts: ['factory', 'build'], why: 'Contract labour licence, building workers (BOCW) registration, or registration under the new labour codes.' },
    { key: 'fssai-registration', acts: ['food'], why: 'Basic registration, state licence or central licence, by turnover.' },
    { key: 'iec-registration', acts: ['trade'], why: 'Needed to import or export, and updated every year.' },
    { key: 'drug-licence', acts: ['medicine'], why: 'Retail or wholesale licence from the state drugs control department.' },
    { key: 'pollution-consent', acts: ['factory'], why: 'Consent to establish and consent to operate from the state pollution board.' },
    { key: 'fire-noc', acts: ['factory', 'building'], why: 'Buildings above the height or size your state sets, and places with many visitors.' },
    { key: 'peso-licence', acts: ['fuel'], why: 'Storing petroleum, gas cylinders or explosives above the set quantities.' },
    { key: 'agri-input-licence', acts: ['agri'], why: 'Each of seeds, fertilisers and pesticides needs its own dealer licence from the state agriculture department.' },
    { key: 'legal-metrology', acts: ['packed'], why: 'Packers and importers of pre-packed goods register; dealers and repairers of weighing scales need a licence.' },
    { key: 'epr-registration', acts: ['packed'], why: 'Producers, importers and brand owners of plastic packaging, electronics or batteries register on the CPCB portal.' },
    { key: 'rcmc-registration', acts: ['trade'], why: 'Exporters claiming Foreign Trade Policy benefits need membership of the council for their product.' },
    { key: 'factory-licence', acts: ['factory'], why: 'Factories above the worker count your state sets need plan approval and a licence from the factories department.' },
    { key: 'clinical-establishment', acts: ['clinic'], why: 'Clinics, labs, diagnostic centres and nursing homes register with the state or district health authority.' },
  ];
  function packPage() {
    var f = $('#setu-pack'); if (!f) return;
    var list = $('#pack-list'), unticked = {};
    f.elements.state.innerHTML = opts(S.STATES, qs('st'), 'Choose your state');
    if (qs('c')) f.elements.city.value = qs('c');
    function draw() {
      var acts = [].slice.call(f.querySelectorAll('input[name=act]:checked')).map(function (i) { return i.value; });
      var st = f.elements.state.value;
      var rows = PACK.filter(function (p) {
        if (p.key === 'professional-tax' && NO_PT.indexOf(st) !== -1) return false;
        if (p.key === 'shops-establishments' && st === 'Delhi') return false;
        return p.acts.some(function (a) { return acts.indexOf(a) !== -1; });
      });
      list.innerHTML = rows.length ? rows.map(function (p) {
        var sv = S.service(p.key), href = '/setu/' + p.key + (st ? '?st=' + encodeURIComponent(st) : '');
        return '<li><label class="pack-item"><input type="checkbox" name="lic" value="' + p.key + '"' + (unticked[p.key] ? '' : ' checked') + '>' +
          '<span><strong>' + esc(sv.name) + '</strong> <a class="small" href="' + href + '">About it</a><span class="why">' + esc(p.why) + '</span></span></label></li>';
      }).join('') : '<li class="muted">Tick what your business does above to see the list.</li>';
      [].forEach.call(list.querySelectorAll('input[name=lic]'), function (i) {
        i.addEventListener('change', function () { unticked[i.value] = !i.checked; });
      });
      var h = $('#pack-hint');
      var notes = [];
      if (st === 'Delhi' && acts.indexOf('place') !== -1) notes.push('Delhi is not issuing new shop registrations, so that is left out.');
      if (st && NO_PT.indexOf(st) !== -1 && acts.indexOf('staff') !== -1) notes.push(st + ' does not levy professional tax, so it is left out.');
      if (h) h.textContent = notes.concat(['Untick any you already have.']).join(' ');
    }
    [].forEach.call(f.querySelectorAll('input[name=act]'), function (i) { i.addEventListener('change', draw); });
    f.elements.state.addEventListener('change', draw);
    draw();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button[type=submit]');
      var lic = [].slice.call(f.querySelectorAll('input[name=lic]:checked')).map(function (i) { return S.service(i.value).name; });
      var name = f.elements.name.value.trim(), mobile = f.elements.mobile.value.trim(), email = f.elements.email.value.trim();
      if (!lic.length) return msg(m, 'Tick at least one licence.');
      if (!f.elements.state.value) return msg(m, 'Choose your state.');
      if (!name) return msg(m, 'Please enter your name.');
      if (mobile.replace(/\D/g, '').length < 10) return msg(m, 'Please enter a 10-digit mobile number.');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg(m, 'Please check the email address.');
      var place = (f.elements.city.value.trim() ? f.elements.city.value.trim() + ', ' : '') + f.elements.state.value;
      var acts = [].slice.call(f.querySelectorAll('input[name=act]:checked')).map(function (i) { return i.parentNode.textContent.trim(); });
      btn.disabled = true; msg(m, 'Sending…', true);
      fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        name: name, mobile: mobile, email: email, website: f.elements.website.value, service: 'Sthapna Setu: licence pack (' + lic.length + ')',
        message: 'Licence finder request for ' + place + '.\nLicences: ' + lic.join('; ') + '.\nBusiness: ' + acts.join('; ') + '.', page: location.pathname
      }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || '');
          f.innerHTML = '<h2 class="setu-h" style="margin-top:0">Thanks, ' + esc(name.split(' ')[0]) + '. Your request is in.</h2>' +
            '<p>We will call you on ' + esc(mobile) + ' within one working day (Mon to Sat, 10 am to 7 pm) about ' + lic.length + ' licence' + (lic.length > 1 ? 's' : '') + ' in ' + esc(place) + ': ' + esc(lic.join(', ')) + '.</p>' +
            '<p>Want a reminder before any of them expires? <a href="/setu/renewal-reminders">Set a free renewal reminder</a>.</p>' +
            (res.j.demo ? '<p class="small muted">Preview: nothing was saved or sent.</p>' : '');
        })
        .catch(function (err) { btn.disabled = false; msg(m, (err && err.message ? err.message + ' ' : '') + 'Your request did not go through. Please call +91 86861 45656 or email sthapnacorp@gmail.com.'); });
    });
  }

  // ----- Free licence renewal reminders -----
  function remindPage() {
    var f = $('#setu-remind'); if (!f) return;
    f.elements.licence.innerHTML = opts(SVC_OPTS.concat([['other', 'Another licence']]), qs('s'), 'Choose the licence');
    f.elements.state.innerHTML = opts(S.STATES, qs('st'), 'Choose your state');
    var now = new Date(Date.now() + 5.5 * 3600e3), min = now.toISOString().slice(0, 10);
    f.elements.expires.min = min;
    function other() { var w = $('#r-label-wrap'); w.hidden = f.elements.licence.value !== 'other'; f.elements.label.required = !w.hidden; }
    f.elements.licence.addEventListener('change', other); other();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = f.querySelector('.form-msg'), btn = f.querySelector('button[type=submit]');
      if (!f.elements.licence.value) return msg(m, 'Choose the licence.');
      if (f.elements.licence.value === 'other' && !f.elements.label.value.trim()) return msg(m, 'Please say which licence this is.');
      if (!f.elements.expires.value) return msg(m, 'Please enter the date your licence expires.');
      if (f.elements.expires.value < min) return msg(m, 'That date has passed. If your licence has already expired, ask for help with the renewal instead.');
      if (!f.elements.name.value.trim()) return msg(m, 'Please enter your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.elements.email.value.trim())) return msg(m, 'Please check the email address.');
      btn.disabled = true; msg(m, 'Saving…', true);
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        kind: 'licence', licence: f.elements.licence.value, label: f.elements.label.value, expires: f.elements.expires.value, state: f.elements.state.value, city: f.elements.city.value,
        name: f.elements.name.value, email: f.elements.email.value, mobile: f.elements.mobile.value, website: f.elements.website.value
      }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          btn.disabled = false;
          if (!res.ok) return msg(m, res.j.error || 'Something went wrong. Please try again.');
          var label = f.elements.licence.value === 'other' ? f.elements.label.value.trim() : S.service(f.elements.licence.value).name;
          var d = new Date(f.elements.expires.value + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
          msg(m, 'Done. We will email ' + f.elements.email.value.trim() + ' 60, 30 and 7 days before your ' + label + ' expires on ' + d + '.' + (res.j.demo ? ' (Preview: nothing was saved.)' : ' You can add another licence now.'), true);
          f.elements.licence.value = ''; f.elements.label.value = ''; f.elements.expires.value = ''; other();
        })
        .catch(function () { btn.disabled = false; msg(m, 'Your reminder did not go through. Please try again, or email sthapnacorp@gmail.com.'); });
    });
  }

  if (page === 'hub' || page === 'service') { quoteFirst(); finder(); providerOffer(); }
  if (page === 'provider') profile();
  if (page === 'request') requestPage();
  if (page === 'partner') partnerPage();
  if (page === 'join') joinPage();
  if (page === 'complaints') complaintsPage();
  if (page === 'pack') packPage();
  if (page === 'remind') remindPage();
})();
