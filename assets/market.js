// Marketplace pages: ordering, the customer's "My requests" app, partner sign-up and the expert's jobs page.
(function () {
  var C = window.SCCatalogue;
  var ICONS = { register: '🏢', annual: '📅', changes: '🔁', fema: '🌐', exit: '🚪', tax: '🧾', licences: '📜', telangana: '🏛️', ip: '™️', legal: '⚖️' };
  var SUPPORT_WA = 'https://wa.me/918686145656';
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(d) { return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
  function rupees(n) { return '₹' + Number(n).toLocaleString('en-IN'); }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= Math.round(n) ? '★' : '☆'; return s; }
  function utm() { try { return JSON.parse(sessionStorage.getItem('sc_utm') || '{}'); } catch (e) { return {}; } }
  function api(url, method, body) {
    return fetch(url, { method: method || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; } return j; }); });
  }
  function msg(el, kind, text) { el.className = 'form-msg ' + kind; el.textContent = text; }
  function track(name, p) { if (window.gtag) window.gtag('event', name, p || {}); }
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (file.size > 3 * 1024 * 1024) return reject(new Error('Files must be under 3 MB. Compress the PDF or photo and try again.'));
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(',')[1]); };
      fr.onerror = function () { reject(new Error('Could not read the file.')); };
      fr.readAsDataURL(file);
    });
  }
  function upload(file, extra) {
    return readFile(file).then(function (data) {
      return api('/api/files', 'POST', Object.assign({ name: file.name, mime: file.type || 'application/octet-stream', data: data }, extra));
    });
  }
  // Chat bubbles shared by the customer and expert views.
  function chatHtml(messages, me) {
    if (!messages.length) return '<p class="muted small chat-empty">No messages yet.</p>';
    var label = { client: 'Customer', expert: 'Expert', admin: 'SthapnaCorp' };
    return messages.map(function (m) {
      return '<div class="bubble ' + (m.sender === me ? 'me' : 'them') + (m.sender === 'admin' ? ' admin' : '') + '"><div class="who">' + (m.sender === me ? 'You' : label[m.sender]) + ' · ' + when(m.at) + '</div>' + esc(m.body) + '</div>';
    }).join('');
  }
  function filesHtml(files, q, markFinal) {
    if (!files.length) return '<p class="muted small">No documents yet.</p>';
    var by = { client: 'customer', expert: 'expert', admin: 'SthapnaCorp' };
    return '<ul class="file-list">' + files.map(function (f) {
      return '<li><a href="' + (DEMO ? '#' : '/api/files?id=' + f.id + (q || '')) + '">' + esc(f.name) + '</a>' + (markFinal && f.is_final ? ' <span class="chip ok">Final</span>' : '') + '<span class="muted small"> · ' + kb(f.size) + ' · from ' + by[f.uploaded_by] + ' · ' + when(f.at) + '</span></li>';
    }).join('') + '</ul>';
  }

  function niceDate(iso) { return iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
  var DOC_STATE = { received: ['ok', 'Received'], na: ['na', 'Not needed'], uploaded: ['sent', 'Sent · being checked'], missing: ['need', 'Needed'] };
  // Is this a demo page (sample data, nothing saved)? Never on the live site.
  var DEMO = (function () { var q = new URLSearchParams(location.search).get('demo'); return q && !/(^|\.)sthapnacorp\.com$/i.test(location.hostname) ? q : null; })();

  // ── order page ──
  var orderForm = $('#order-form');
  if (orderForm && C) {
    var settings = {};
    var feeCfg = { pct: 15, min: 199 };
    var withFee = function (p) { return p + Math.max(feeCfg.min, Math.round(p * feeCfg.pct / 100)); };
    var picked = null;
    var f = orderForm.elements;
    var priceLine = function (slug) {
      var s = settings[slug] || {};
      return (s.price != null ? '<strong>' + rupees(withFee(s.price)) + '</strong> all-in' : 'Quote in 1 working day') + (s.turnaround ? ' · ' + esc(s.turnaround) : '');
    };
    var active = function (svc) { return !(settings[svc.slug] && settings[svc.slug].active === false); };
    var drawTiles = function () {
      $('#cat-tiles').innerHTML = C.CATS.map(function (c) {
        return '<button type="button" class="cat-tile" data-cat="' + c.id + '"><span class="ic">' + (ICONS[c.id] || '•') + '</span><strong>' + esc(c.name) + '</strong><small>' + esc(c.line) + '</small></button>';
      }).join('') + '<button type="button" class="cat-tile" data-other="1"><span class="ic">💬</span><strong>Something else</strong><small>Describe what you need</small></button>';
    };
    var svcRow = function (s) {
      return '<button type="button" class="svc-row" data-slug="' + s.slug + '"><span><strong>' + esc(s.name) + '</strong><small>' + esc(s.desc) + '</small></span><span class="svc-meta">' + priceLine(s.slug) + '<em>Select →</em></span></button>';
    };
    var showCat = function (id) {
      var c = C.CATS.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      $('#cat-title').textContent = c.name;
      $('#svc-list').innerHTML = c.services.filter(active).map(svcRow).join('');
      $('#cat-tiles').hidden = true; $('#cat-list').hidden = false;
      $('#cat-list').scrollIntoView({ block: 'start' });
    };
    // Registrations and licences that checked local providers also quote for on Sthapna Setu.
    var SETU_FOR = { 'gst-registration': 'gst-registration', 'pf-and-esi': 'epf-esic-registration', 'fssai-registration-and-licences': 'fssai-registration',
      'shops-and-establishments-registration': 'shops-establishments', 'professional-tax': 'professional-tax', 'professional-tax-enrolment-and-registration': 'professional-tax',
      'ghmc-trade-licence': 'trade-licence', 'import-export-code-iec': 'iec-registration', 'drug-licence': 'drug-licence',
      'labour-code-registrations': 'labour-licences', 'pollution-control-board-consents': 'pollution-consent', 'fire-noc': 'fire-noc' };
    // "Is this right for you?": who the service suits, what to pick instead, and the decision guide.
    var fitHtml = function (slug) {
      var G = window.SCGuidance, g = G && G.get(slug);
      if (!g) return '';
      var alts = g.a.filter(function (x) { return C.find(x[0]) && active(C.find(x[0])); });
      var guide = g.g && G.GUIDES[g.g];
      var setu = SETU_FOR[slug];
      return '<div class="label">Is this right for you?</div><p><strong>Best for:</strong> ' + esc(g.b) + '</p>' +
        (setu ? '<p class="fit-guide"><a href="/setu?s=' + setu + '">Prefer someone local? Get quotes from checked providers in your state on Sthapna Setu →</a></p>' : '') +
        (alts.length ? '<div class="fit-alt"><strong>Consider instead</strong><ul>' + alts.map(function (x) {
          return '<li><button type="button" class="linkish" data-slug="' + x[0] + '">' + esc(C.find(x[0]).name) + '</button> if ' + esc(x[1]) + '.</li>';
        }).join('') + '</ul></div>' : '') +
        (guide ? '<p class="fit-guide"><a href="' + guide.url + '" target="_blank" rel="noopener">Compare your options: ' + esc(guide.name) + ' →</a></p>' : '') +
        '<label class="check"><input type="checkbox" name="advise"> <span>Not sure? Tick this and your expert will confirm the right service with you before any work or payment.</span></label>';
    };
    var choose = function (slug) {
      var s = slug === 'other' ? null : C.find(slug);
      picked = s;
      f.service_slug.value = s ? s.slug : 'other';
      var st = s ? settings[s.slug] || {} : {};
      $('#svc-picked').innerHTML = s
        ? '<div><div class="label">You are requesting</div><strong>' + esc(s.name) + '</strong><p>' + esc(s.desc) + '</p><p class="price-line">' + priceLine(s.slug) + (st.note ? ' · ' + esc(st.note) : '') + '</p></div>'
        : '<div><div class="label">You are requesting</div><strong>Something else</strong><p>Describe it below and we will match the right expert.</p></div>';
      $('#svc-picked').insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-sm" id="svc-change">Change</button>');
      $('#svc-fit').innerHTML = s ? fitHtml(s.slug) : '';
      $('#svc-fit').hidden = !s;
      if (f.advise) f.advise.checked = false;
      f.details.required = !s;
      f.details.placeholder = s ? 'Anything the expert should know (optional)' : 'What do you need? e.g. "Bank asked for a net worth certificate"';
      $('#step-pick').hidden = true; $('#step-details').hidden = false;
      $('#step-details').scrollIntoView({ block: 'start' });
      track('select_item', { item_id: s ? s.slug : 'other' });
    };
    orderForm.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-cat],[data-other],[data-slug],#svc-change,#cat-back');
      if (!t) return;
      if (t.id === 'svc-change') { $('#step-pick').hidden = false; $('#step-details').hidden = true; return; }
      if (t.id === 'cat-back') { $('#cat-tiles').hidden = false; $('#cat-list').hidden = true; return; }
      if (t.hasAttribute('data-other')) return choose('other');
      if (t.hasAttribute('data-cat')) return showCat(t.getAttribute('data-cat'));
      choose(t.getAttribute('data-slug'));
    });
    var all = [];
    C.CATS.forEach(function (c) { c.services.forEach(function (s) { all.push({ s: s, hay: (s.name + ' ' + s.desc + ' ' + s.forms.join(' ') + ' ' + c.name).toLowerCase() }); }); });
    $('#svc-q').addEventListener('input', function () {
      var words = this.value.toLowerCase().split(/\s+/).filter(Boolean);
      var out = $('#svc-results');
      if (!words.length) { out.innerHTML = ''; return; }
      var hits = all.filter(function (x) { return active(x.s) && words.every(function (w) { return x.hay.indexOf(w) >= 0; }); }).slice(0, 6);
      out.innerHTML = hits.length ? hits.map(function (x) { return svcRow(x.s); }).join('') : '<p class="muted small">No match. Choose "Something else" below and describe it.</p>';
    });
    drawTiles();
    var want = new URLSearchParams(location.search).get('s');
    api('/api/services').then(function (j) { settings = j.settings || {}; if (j.platform_fee) feeCfg = j.platform_fee; }).catch(function () {}).then(function () {
      if (want && C.find(want)) choose(want);
    });
    orderForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var m = $('.form-msg', orderForm), btn = $('button[type=submit]', orderForm);
      if (!f.service_slug.value) { msg(m, 'err', 'Choose the service you need.'); return; }
      if (!picked && !f.details.value.trim()) { msg(m, 'err', 'Describe what you need.'); return; }
      btn.disabled = true;
      api('/api/orders', 'POST', {
        service_slug: picked ? picked.slug : '', service: picked ? picked.name : 'Other: ' + f.details.value.trim().slice(0, 120),
        details: (f.advise && f.advise.checked ? '[Customer is not sure this is the right service: please confirm with them first.]\n' : '') + f.details.value, city: f.city.value, name: f.name.value, mobile: f.mobile.value, email: f.email.value,
        company: f.company.value, website: f.website.value, page: location.pathname, utm: utm(),
      }).then(function (j) {
        if (window.SCCount) window.SCCount('form_sent', 'order: ' + (picked ? picked.slug : 'other'));
        track('generate_lead', { method: 'order', service: picked ? picked.slug : 'other' });
        if (j.url) { location.href = j.url + '&new=1'; return; }
        msg(m, 'ok', 'Thank you. We have your request and will contact you within one working day.');
      }).catch(function (err) {
        msg(m, 'err', err.message + ' You can also WhatsApp us on +91 86861 45656.');
      }).then(function () { btn.disabled = false; });
    });
  }

  // ── sample data for checking the design on a preview (?demo=list|new|quote|paid|done) ──
  function demoOrder(kind) {
    var day = function (n) { return new Date(Date.now() - n * 86400000).toISOString(); };
    var eta = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
    var base = { id: 1, ref: 'SC-DEMO1', token: 'demo', service: 'Private Limited Company registration', created_at: day(6), city: 'Pune', company: 'Sample Foods', details: 'Sample request for checking the page design.',
      support_phone: '+91 86861 45656', messages: [{ id: 1, at: day(5), sender: 'expert', body: 'Hello! I have started on your request. Please upload the documents in the list.' }], events: [{ at: day(6), message: 'Sample request placed.' }],
      expert: { name: 'Sample Expert', qualification: 'Company Secretary', city: 'Hyderabad', rating: 4.9, ratings: 12, completed: 30 }, payments: { online: true },
      steps: [], files: [], signed_in: true, rating: null, quote_note: null, charges: null, price: null, milestone_label: null };
    var items = [
      { k: 'pan', label: 'PAN of each director and shareholder', hint: '', state: 'received', files: 1 },
      { k: 'aadhaar', label: 'Aadhaar of each director and shareholder', hint: '', state: 'uploaded', files: 2 },
      { k: 'photo', label: 'Passport-size photo of each director', hint: '', state: 'missing', files: 0 },
      { k: 'addr', label: 'Address proof of each director', hint: 'Bank statement or utility bill under two months old', state: 'missing', files: 0 },
      { k: 'noc', label: "Owner's NOC for the office", hint: 'We can draft it for the owner to sign', state: 'na', files: 0 },
    ];
    var cl = { items: items, total: 4, done: 2, missing: 2 };
    var can = { pay: false, approve: false, rate: false, cancel: false, message: true, upload: true, upload_doc: true, receipt: false };
    if (kind === 'new') return Object.assign(base, { status: 'new', status_label: 'Finding your expert', step: 0, expert: null, messages: [], checklist: cl,
      can: Object.assign({}, can, { cancel: true }), next_step: { who: 'sthapnacorp', title: 'We are matching you with an expert', text: 'You will get an email as soon as an expert takes your request. Meanwhile you can upload the documents below to save time.' } });
    if (kind === 'quote') return Object.assign(base, { status: 'quoted', status_label: 'Quote ready for you', step: 2, price: 11500, quote_note: 'Includes name approval, drafting, SPICe+ filing, PAN and TAN. Government fees at actuals.',
      charges: { expert_fee: 10000, platform_fee: 1500, total: 11500 }, checklist: cl, can: Object.assign({}, can, { pay: true, cancel: true }),
      next_step: { who: 'you', title: 'Review your quote and pay to start', text: 'Work starts as soon as it is paid. Questions first? Message your expert below.' } });
    if (kind === 'done') return Object.assign(base, { status: 'completed', status_label: 'Completed', step: 5, price: 11500, payment_status: 'paid', checklist: null, milestone_label: 'PAN and TAN received',
      files: [{ id: 1, at: day(1), uploaded_by: 'expert', name: 'Certificate-of-Incorporation.pdf', size: 240000, is_final: true }, { id: 2, at: day(1), uploaded_by: 'expert', name: 'PAN-and-TAN-allotment.pdf', size: 120000, is_final: true },
        { id: 3, at: day(4), uploaded_by: 'client', name: 'director-pan.pdf', size: 90000, is_final: false }],
      can: Object.assign({}, can, { rate: true, upload_doc: false, receipt: true }), next_step: { who: 'you', title: 'Work completed. Rate your expert', text: 'Your final documents are below.' } });
    return Object.assign(base, { status: 'in_progress', status_label: 'Work in progress', step: 4, price: 11500, payment_status: 'paid', milestone_label: 'Name approved', checklist: cl,
      files: [{ id: 3, at: day(4), uploaded_by: 'client', name: 'director-pan.pdf', size: 90000, is_final: false }],
      can: Object.assign({}, can, { receipt: true }), next_step: { who: 'you', title: 'Upload 2 documents so your expert can continue', text: 'The list below shows what is still needed.', eta: eta } });
  }
  function demoMyApi(url, method) {
    var kind = new URLSearchParams(location.search).get('demo');
    if (method === 'POST') return Promise.reject(new Error('Sample page: nothing is saved.'));
    if (kind !== 'list') return Promise.resolve(demoOrder(kind));
    var day = function (n) { return new Date(Date.now() - n * 86400000).toISOString(); };
    return Promise.resolve({ me: { name: 'Sample Client' }, profile_ready: true,
      profile: { company: 'Sample Foods Private Limited', entity: 'pvt', incDate: '2025-08-14', cin: '', gst: true, tds: true, msme: false, taxAudit: false },
      orders: [
        { id: 1, demo: 'paid', ref: 'SC-DEMO1', service: 'Private Limited Company registration', created_at: day(6), status: 'in_progress', status_label: 'Work in progress', needs_action: true, next: 'Upload 2 documents so your expert can continue' },
        { id: 2, demo: 'quote', ref: 'SC-DEMO2', service: 'GST registration', created_at: day(2), status: 'quoted', status_label: 'Quote ready for you', needs_action: true, next: 'Review your quote and pay to start' },
        { id: 3, demo: 'done', ref: 'SC-DEMO3', service: 'Trademark application', created_at: day(40), status: 'completed', status_label: 'Completed', needs_action: false },
      ] });
  }

  function demoProApi(url, method) {
    if (method === 'POST') return Promise.reject(new Error('Sample page: nothing is saved.'));
    var o = demoOrder('paid');
    if (/order=/.test(url)) return Promise.resolve({ messages: o.messages, files: o.files.concat([{ id: 9, at: new Date().toISOString(), uploaded_by: 'expert', name: 'Name-approval.pdf', size: 80000, is_final: true }]) });
    return Promise.resolve({ me: { name: 'Sample Expert', qualification: 'Company Secretary', available: true, rating: 4.9, ratings: 12, terms_accepted: true }, earnings: { due: 10000, paid_out: 40000 }, tracking: true,
      jobs: [Object.assign({}, o, { status: 'in_progress', price: 10000, money: { expert_earning: 10000 }, customer: 'Sample', milestone: 'name', eta: o.next_step.eta, message_count: 1,
        steps: [{ k: 'docs', label: 'Documents checked' }, { k: 'name', label: 'Name approved' }, { k: 'drafts', label: 'MoA, AoA and forms ready to sign' }, { k: 'filed', label: 'SPICe+ filed with MCA' }, { k: 'coi', label: 'Certificate of incorporation issued' }, { k: 'pan', label: 'PAN and TAN received' }] }),
        Object.assign({}, demoOrder('quote'), { id: 2, ref: 'SC-DEMO2', service: 'GST registration', status: 'accepted', price: null, money: {}, customer: 'Sample', eta: null, message_count: 0 })] });
  }

  // ── customer app: My requests ──
  var myApp = $('#my-app');
  if (myApp) {
    var qs = new URLSearchParams(location.search);
    var myApi = DEMO ? demoMyApi : api;
    var myUpload = DEMO ? function () { return Promise.reject(new Error('Sample page: nothing is uploaded.')); } : upload;
    var tokenQ = qs.get('t');
    var current = null, timer = null;
    var STEPS = ['Placed', 'Expert assigned', 'Quote', 'Paid', 'In progress', 'Completed'];
    var show = function (id) { ['my-login', 'my-list', 'my-order'].forEach(function (x) { $('#' + x).hidden = x !== id; }); };
    var orderQ = function (o) { return tokenQ ? { t: tokenQ } : { id: o.id }; };
    var orderUrlQ = function () { return tokenQ ? 't=' + encodeURIComponent(tokenQ) : 'id=' + current.id; };

    var listData = null;
    var drawList = function (j) {
      listData = j;
      show('my-list');
      $('#my-hello').textContent = 'Hi ' + j.me.name.split(' ')[0];
      $('#my-orders').innerHTML = j.orders.length ? j.orders.map(function (o) {
        var sub = o.next ? '<div class="tile-next">Your turn: ' + esc(o.next) + '</div>' :
          (o.milestone_label && o.status === 'in_progress' ? '<div class="tile-next soft">Done so far: ' + esc(o.milestone_label) + (o.eta ? ' · expected ' + niceDate(o.eta) : '') + '</div>' : '');
        return '<a class="order-tile' + (o.needs_action ? ' attn' : '') + '" href="/my?id=' + o.id + (DEMO ? '&demo=' + (o.demo || 'paid') : '') + '"><div><div class="meta">' + esc(o.ref) + ' · ' + when(o.created_at) + '</div><strong>' + esc(o.service) + '</strong>' +
          '<div class="st ' + o.status + '">' + esc(o.status_label) + (o.needs_action && !o.next ? ' · action needed' : '') + '</div>' + sub + '</div><span class="go">›</span></a>';
      }).join('') : '<div class="panel" style="text-align:center"><p>No requests yet.</p><a class="btn btn-gold" href="/order">Get started</a></div>';
      drawCompany(j);
    };

    // ── My company: saved details and the due dates that follow from them ──
    var FORM_SLUG = { agm: 'general-meetings', aoc4: 'financial-statements-filing', mgt7: 'annual-return', dpt3: 'deposits-and-msme-returns', msme1: 'deposits-and-msme-returns',
      itr6: 'company-and-llp-income-tax-returns', itr5: 'company-and-llp-income-tax-returns', '3cd': 'company-and-llp-income-tax-returns', advtax: 'company-and-llp-income-tax-returns',
      form11: 'llp-annual-compliance', form8: 'llp-annual-compliance', tds: 'tds-and-tcs', gstr1: 'gst-returns', gstr3b: 'gst-returns', gstr9: 'gst-annual-return',
      bm1: 'board-meetings', aud1: 'auditor-appointment-and-resignation', inc20a: 'commencement-of-business' };
    var ENTITY = { pvt: 'Private limited company', opc: 'One person company', llp: 'LLP' };
    var editingCompany = false;
    document.addEventListener('sc:overrides', function () { if (listData && !editingCompany) drawCompany(listData); });
    var companyForm = function (p) {
      p = p || {};
      var radio = function (v) { return '<label class="opt-inline"><input type="radio" name="entity" value="' + v + '"' + ((p.entity || 'pvt') === v ? ' checked' : '') + '> ' + ENTITY[v] + '</label>'; };
      var box = function (k, t) { return '<label class="check"><input type="checkbox" name="' + k + '"' + (p[k] ? ' checked' : '') + '> <span>' + t + '</span></label>'; };
      return '<form id="company-form" class="company-form">' +
        '<div class="field"><label>Company or LLP name</label><input class="input" name="company" maxlength="120" value="' + esc(p.company || '') + '" placeholder="e.g. Acme Technologies Private Limited"></div>' +
        '<div class="field"><label>Type</label><div class="opt-row">' + radio('pvt') + radio('opc') + radio('llp') + '</div></div>' +
        '<div class="two"><div class="field"><label>Date of incorporation</label><input class="input" type="date" name="incDate" value="' + esc(p.incDate || '') + '"></div>' +
        '<div class="field"><label>CIN or LLPIN (optional)</label><input class="input" name="cin" maxlength="21" value="' + esc(p.cin || '') + '"></div></div>' +
        '<div class="field agm-f"' + ((p.entity || 'pvt') !== 'pvt' ? ' hidden' : '') + '><label>Last AGM date this year, if already held (optional)</label><input class="input" type="date" name="agmDate" value="' + esc(p.agmDate || '') + '"></div>' +
        '<div class="checks">' + box('gst', 'Registered under GST') + box('tds', 'Deducts TDS') + box('msme', 'Buys from MSME suppliers') + box('taxAudit', 'Tax audit applies') + '</div>' +
        '<div class="acts"><button class="btn btn-navy btn-sm" type="submit">Save and show due dates</button>' + (p.company ? ' <button class="btn btn-sm" type="button" id="company-cancel">Cancel</button>' : '') + '</div>' +
        '<div class="form-msg" role="status"></div></form>';
    };
    var drawCompany = function (j) {
      var box = $('#my-company');
      if (!box) { box = document.createElement('div'); box.id = 'my-company'; $('#my-orders').parentNode.appendChild(box); }
      if (!j.profile_ready) { box.innerHTML = ''; return; }
      var p = j.profile;
      var D = window.SCDeadlines;
      if (!p || !p.company || editingCompany) {
        box.innerHTML = '<div class="panel company-panel"><h3>My company</h3><p class="small muted">Save your company details once and see the filings coming up for it, with a one-tap way to get each one done.</p>' + companyForm(p) + '</div>';
        return;
      }
      var today = D.todayIST();
      var events = D.generate(p, today, D.addDays(today, 120)).slice(0, 8);
      var rows = events.map(function (ev) {
        var n = D.daysBetween(today, ev.date);
        var slug = FORM_SLUG[ev.base];
        return '<li><div class="dd"><span class="d">' + ev.date.getUTCDate() + '</span><span class="m">' + ev.date.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }) + '</span></div>' +
          '<div class="dt"><strong>' + esc(ev.form) + '</strong> ' + esc(ev.title) + '<div class="small muted">' + (n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : 'In ' + n + ' days') + '</div></div>' +
          (slug ? '<a class="btn btn-sm" href="/order?s=' + slug + '">Get this done</a>' : '') + '</li>';
      }).join('');
      box.innerHTML = '<div class="panel company-panel"><div class="company-head"><div><h3>' + esc(p.company) + '</h3><div class="small muted">' + ENTITY[p.entity] +
        (p.incDate ? ' · incorporated ' + niceDate(p.incDate) : '') + (p.cin ? ' · ' + esc(p.cin) : '') + '</div></div><button class="btn btn-sm" type="button" id="company-edit">Edit details</button></div>' +
        '<h4>Coming up in the next four months</h4>' + (rows ? '<ul class="due-list">' + rows + '</ul>' : '<p class="small muted">Nothing due in the next four months for these details.</p>') +
        '<p class="small muted">Dates follow the law and any official extension we know of. Your expert confirms them for your company.</p></div>';
    };
    var drawOrder = function (o, keepChat) {
      current = o;
      show('my-order');
      var draft = keepChat && $('#chat-input') ? $('#chat-input').value : '';
      var q = tokenQ ? '&t=' + encodeURIComponent(tokenQ) : '';
      var labels = STEPS;
      var stepHtml = o.status === 'cancelled' ? '<p class="callout">This request was cancelled.</p>' :
        '<div class="status-steps six">' + labels.map(function (s, i) { return '<div class="' + (i < o.step ? 'on' : i === o.step ? 'now' : '') + '">' + esc(s) + '</div>'; }).join('') + '</div>';
      var nx = o.next_step;
      var WHO = { you: 'Waiting on you', expert: 'With your expert', sthapnacorp: 'With SthapnaCorp', done: 'Done' };
      var nextHtml = nx ? '<div class="next-card who-' + nx.who + '"><div class="who">' + WHO[nx.who] + '</div><strong>' + esc(nx.title) + '</strong><p>' + esc(nx.text) +
        (nx.eta ? ' <span class="eta">Expected completion: ' + niceDate(nx.eta) + '</span>' : '') + '</p>' +
        (o.milestone_label && o.step === 4 && nx.who === 'you' ? '<p class="small">Done so far: ' + esc(o.milestone_label) + '</p>' : '') +
        (nx.who === 'you' && o.checklist && o.checklist.missing && ['paid', 'in_progress'].indexOf(o.status) >= 0 ? '<a class="btn btn-gold btn-sm" href="#docs-needed">Upload documents</a>' : '') + '</div>' : '';
      var cl = o.checklist;
      var checklistHtml = cl && cl.items.length ? '<div class="panel" id="docs-needed"><div class="cl-head"><h3>Documents we need</h3><span class="cl-count">' + cl.done + ' of ' + cl.total + ' sent</span></div>' +
        '<div class="cl-bar"><span style="width:' + (cl.total ? Math.round(cl.done * 100 / cl.total) : 100) + '%"></span></div>' +
        '<ul class="checklist">' + cl.items.map(function (it) {
          var st = DOC_STATE[it.state];
          var canUp = o.can.upload_doc && (it.state === 'missing' || it.state === 'uploaded');
          return '<li class="cl-' + st[0] + '"><span class="tick" aria-hidden="true"></span><div class="cl-t"><div>' + esc(it.label) + '</div>' + (it.hint ? '<div class="small muted">' + esc(it.hint) + '</div>' : '') +
            '<span class="chip ' + st[0] + '">' + st[1] + (it.files > 1 ? ' · ' + it.files + ' files' : '') + '</span></div>' +
            (canUp ? '<label class="btn btn-sm file-btn">' + (it.state === 'uploaded' ? 'Add another' : 'Upload') + '<input type="file" hidden data-doc="' + esc(it.k) + '" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"></label>' : '') + '</li>';
        }).join('') + '</ul><p class="small muted" id="cl-msg" role="status">PDF, photo, Word or Excel, up to 3 MB each. Your expert ticks each one once checked.</p></div>' : '';
      var finals = o.files.filter(function (f) { return f.is_final; });
      var working = o.files.filter(function (f) { return !f.is_final; });
      var finalHtml = (finals.length || o.can.receipt) ? '<div class="panel final-panel"><h3>Your final documents</h3>' +
        (finals.length ? filesHtml(finals, q) : '<p class="small muted">Certificates and filed forms appear here once your expert shares them.</p>') +
        (o.can.receipt ? '<a class="btn btn-sm receipt-btn" target="_blank" rel="noopener" href="' + (DEMO ? '#' : '/api/my?receipt=1&' + orderUrlQ()) + '">Payment receipt</a>' : '') + '</div>' : '';
      var action = '';
      if (o.can.pay || o.can.approve) {
        action = '<div class="action-card"><div class="label">Your quote</div><div class="big">' + rupees(o.price) + '</div>' + (o.quote_note ? '<p class="note">' + esc(o.quote_note) + '</p>' : '') +
          (o.charges && o.charges.in_house ? '<p class="small muted">This is SthapnaCorp\'s total fee for the work. Government fees, if any, are shown in the quote note or charged at actuals.</p>' :
          (o.charges ? '<table class="fee-split"><tr><td>Expert\'s professional fee</td><td>' + rupees(o.charges.expert_fee) + '</td></tr><tr><td>SthapnaCorp platform fee</td><td>' + rupees(o.charges.platform_fee) + '</td></tr><tr><th>Total</th><th>' + rupees(o.charges.total) + '</th></tr></table>' : '') +
          '<p class="small muted">The expert\'s fee is the professional fee for the work. The platform fee covers secure payment, tracking, reminders and SthapnaCorp support. Government fees, if any, are shown in the quote note or charged at actuals.</p>') +
          (o.can.pay ? '<button class="btn btn-gold btn-lg" id="pay-btn">Pay ' + rupees(o.price) + ' securely</button>' : '<button class="btn btn-gold btn-lg" id="approve-btn">Accept quote</button><p class="small muted" style="margin-top:8px">SthapnaCorp will send you a payment link by WhatsApp or email.</p>') +
          '<p class="small" style="margin-top:8px">Questions first? Message ' + (o.expert && o.expert.in_house ? 'us' : 'your expert') + ' below.</p></div>';
      } else if (o.status === 'approved') {
        action = '<div class="action-card"><div class="label">Quote accepted</div><div class="big">' + rupees(o.price) + '</div><p>SthapnaCorp will send you a payment link shortly. Work starts as soon as it is paid.</p></div>';
      } else if (o.can.rate) {
        action = '<div class="action-card"><div class="label">How was ' + (o.expert && o.expert.in_house ? 'our service' : 'your expert') + '?</div><div class="rate" id="rate">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" aria-label="' + n + ' stars">☆</button>'; }).join('') + '</div>' +
          '<textarea class="input" id="review" rows="2" maxlength="1000" placeholder="Anything you want to tell us (optional)"></textarea><button class="btn btn-navy" id="rate-btn" style="margin-top:10px">Submit rating</button><p class="small muted" style="margin-top:10px">Your rating stays on SthapnaCorp. If you were happy, we will also show a link to review us on Google.</p></div>';
      } else if (o.rating) {
        action = '<div class="action-card soft"><div>You rated this request <span class="stars">' + stars(o.rating) + '</span>. Thank you!' +
          (o.rating >= 4 ? '<br><a class="btn btn-gold btn-sm" style="margin-top:8px" href="https://g.page/r/CeqE5ELs1IReEBM/review" target="_blank" rel="noopener">Review SthapnaCorp on Google</a>' : '') + '</div></div>';
      }
      var ex = o.expert;
      var expertHtml = ex && ex.in_house ? '<div class="pro-card"><div class="av">S</div><div><div class="label">Handled by</div><strong>' + esc(ex.name) + '</strong><br><span class="small">SthapnaCorp is handling this request directly.</span></div></div>' : ex ? '<div class="pro-card"><div class="av">' + esc(ex.name.charAt(0)) + '</div><div><div class="label">Your SthapnaCorp expert</div><strong>' + esc(ex.name) + '</strong> · ' + esc(ex.qualification) +
        '<br><span class="small">' + (ex.rating ? '<span class="stars">★ ' + ex.rating + '</span> (' + ex.ratings + ') · ' : '') + (ex.completed ? ex.completed + ' requests completed · ' : 'New on SthapnaCorp · ') + esc(ex.city) + '</span></div></div>' : '';
      $('#my-order').innerHTML =
        (tokenQ && !o.signed_in ? '' : '<a class="back" href="/my">‹ My requests</a>') +
        (qs.get('new') ? '<div class="form-msg ok" style="display:block;margin-bottom:14px">Request submitted. We have emailed you a link to this page.</div>' : '') +
        '<div class="panel"><div class="label">Request ' + esc(o.ref) + ' · ' + when(o.created_at) + '</div><h2 style="margin:6px 0 4px">' + esc(o.service) + '</h2>' +
        '<p class="muted">' + esc(o.city || '') + ' · <strong>' + esc(o.status_label) + '</strong></p>' + stepHtml + (action || nextHtml) + expertHtml + '</div>' +
        (checklistHtml ? '<div style="margin-top:16px">' + checklistHtml + '</div>' : '') + (finalHtml ? '<div style="margin-top:16px">' + finalHtml + '</div>' : '') +
        '<div class="my-grid"><div class="panel"><h3>Chat with ' + (ex && !ex.in_house ? 'your expert' : 'SthapnaCorp') + '</h3><div class="chat" id="chat">' + chatHtml(o.messages, 'client') + '</div>' +
        (o.can.message ? '<form class="chat-form" id="chat-form"><textarea class="input" id="chat-input" rows="2" maxlength="3000" placeholder="Type a message"></textarea><div class="chat-acts"><label class="btn btn-sm file-btn">📎 Attach<input type="file" id="file-input" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"></label><button class="btn btn-navy btn-sm" type="submit">Send</button></div><div class="form-msg" role="status"></div></form>' : '') +
        '</div><div><div class="panel"><h3>' + (finals.length ? 'Working documents' : 'Documents') + '</h3>' + filesHtml(working, q) + '</div>' +
        '<div class="panel" style="margin-top:16px"><h3>Updates</h3><ul class="timeline">' + o.events.slice().reverse().map(function (e) { return '<li><time>' + when(e.at) + '</time>' + esc(e.message) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="panel" style="margin-top:16px"><h3>Free due-date reminders</h3><p class="small">Get an email before every ROC, GST and income-tax deadline for your business. Free, and you can unsubscribe any time.</p><a class="btn btn-sm" href="/tools#calendar">Set up reminders</a></div>' +
        '<div class="panel" style="margin-top:16px"><h3>Need help?</h3><p class="small">WhatsApp SthapnaCorp on <a href="' + SUPPORT_WA + '?text=' + encodeURIComponent('Hi, about request ' + o.ref) + '" target="_blank" rel="noopener">' + esc(o.support_phone) + '</a> quoting ' + esc(o.ref) + '.</p>' +
        (o.can.cancel ? '<button class="btn btn-sm" id="cancel-btn">Cancel request</button>' : '') + '</div></div></div>';
      if (draft) $('#chat-input').value = draft;
      var chat = $('#chat'); chat.scrollTop = chat.scrollHeight;
    };
    var loadOrder = function (keep) {
      var p = tokenQ ? 't=' + encodeURIComponent(tokenQ) : 'id=' + encodeURIComponent(qs.get('id'));
      return myApi('/api/my?' + p).then(function (o) { drawOrder(o, keep); }).catch(function (err) {
        if (!keep) { show('my-order'); $('#my-order').innerHTML = '<div class="panel"><p>' + esc(err.message) + '</p><a class="btn btn-navy" href="/my">Sign in</a></div>'; }
      });
    };
    var act = function (body) { return myApi('/api/my', 'POST', Object.assign(body, orderQ(current))).then(function () { return loadOrder(true); }); };
    var loadScript = function (src) { return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('Could not load the payment window. Check your connection.')); }; document.head.appendChild(s); }); };

    myApp.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.id === 'company-edit') { editingCompany = true; drawCompany(listData); return; }
      if (t.id === 'company-cancel') { editingCompany = false; drawCompany(listData); return; }
      var star = t.closest('[data-star]');
      if (star) {
        var n = Number(star.getAttribute('data-star'));
        $('#rate').setAttribute('data-value', n);
        $all('#rate button').forEach(function (b, i) { b.textContent = i < n ? '★' : '☆'; b.classList.toggle('on', i < n); });
        return;
      }
      if (t.id === 'rate-btn') {
        var v = Number($('#rate').getAttribute('data-value'));
        if (!v) { alert('Tap the stars to choose a rating.'); return; }
        act({ action: 'rate', stars: v, review: $('#review').value }).catch(function (e) { alert(e.message); });
      }
      if (t.id === 'approve-btn') { t.disabled = true; act({ action: 'approve' }).catch(function (e) { alert(e.message); t.disabled = false; }); }
      if (t.id === 'cancel-btn') {
        var reason = prompt('Cancel this request? Tell us why (optional):');
        if (reason === null) return;
        act({ action: 'cancel', reason: reason }).catch(function (e) { alert(e.message); });
      }
      if (t.id === 'pay-btn') {
        t.disabled = true;
        Promise.all([myApi('/api/my', 'POST', Object.assign({ action: 'pay' }, orderQ(current))), window.Razorpay ? null : loadScript('https://checkout.razorpay.com/v1/checkout.js')])
          .then(function (r) {
            var p = r[0];
            var rz = new window.Razorpay({
              key: p.key_id, amount: p.amount, currency: 'INR', order_id: p.rzp_order_id, name: 'SthapnaCorp', description: p.description,
              prefill: { name: p.name, email: p.email, contact: p.mobile }, theme: { color: '#0D1B3E' },
              handler: function (resp) { act(Object.assign({ action: 'paid' }, resp)).then(function () { track('purchase', { value: p.amount / 100, currency: 'INR' }); }).catch(function (e) { alert(e.message); }); },
              modal: { ondismiss: function () { t.disabled = false; } },
            });
            rz.open();
          }).catch(function (e) { alert(e.message); t.disabled = false; });
      }
    });
    myApp.addEventListener('submit', function (ev) {
      if (ev.target.id === 'company-form') {
        ev.preventDefault();
        var cf = ev.target.elements, cmsg = $('.form-msg', ev.target);
        if (!cf.company.value.trim()) { msg(cmsg, 'err', 'Enter the company or LLP name.'); return; }
        var prof = { company: cf.company.value, entity: (ev.target.querySelector('input[name=entity]:checked') || {}).value, incDate: cf.incDate.value, agmDate: cf.agmDate.value,
          cin: cf.cin.value, gst: cf.gst.checked, tds: cf.tds.checked, msme: cf.msme.checked, taxAudit: cf.taxAudit.checked };
        myApi('/api/my', 'POST', { action: 'profile', profile: prof }).then(function (r) { listData.profile = r.profile; editingCompany = false; drawCompany(listData); })
          .catch(function (e) { msg(cmsg, 'err', e.message); });
        return;
      }
      if (ev.target.id !== 'chat-form') return;
      ev.preventDefault();
      var input = $('#chat-input'), m = $('.form-msg', ev.target);
      if (!input.value.trim()) return;
      var body = input.value;
      input.value = '';
      myApi('/api/my', 'POST', Object.assign({ action: 'message', body: body }, orderQ(current))).then(function () { return loadOrder(true); })
        .catch(function (e) { input.value = body; msg(m, 'err', e.message); });
    });
    myApp.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.name === 'entity' && t.closest('#company-form')) { $('.agm-f', t.form).hidden = t.value !== 'pvt'; return; }
      if (t.hasAttribute('data-doc') && t.files[0]) {
        var cm = $('#cl-msg');
        cm.textContent = 'Uploading…';
        myUpload(t.files[0], Object.assign({ doc_key: t.getAttribute('data-doc') }, orderQ(current))).then(function () { return loadOrder(true); })
          .catch(function (e) { cm.textContent = e.message; cm.classList.add('err-text'); });
        t.value = '';
        return;
      }
      if (ev.target.id !== 'file-input' || !ev.target.files[0]) return;
      var m = $('#chat-form .form-msg');
      msg(m, 'ok', 'Uploading…');
      myUpload(ev.target.files[0], orderQ(current)).then(function () { m.className = 'form-msg'; return loadOrder(true); }).catch(function (e) { msg(m, 'err', e.message); });
      ev.target.value = '';
    });

    // sign in with a code
    var login = $('#my-login');
    $('#code-form', login).addEventListener('submit', function (ev) {
      ev.preventDefault();
      var form = ev.target, m = $('.form-msg', form);
      if (!form.elements.code.value) {
        myApi('/api/my', 'POST', { action: 'code', email: form.elements.email.value }).then(function () {
          $('#code-field').hidden = false; form.elements.code.focus();
          $('button', form).textContent = 'Sign in';
          msg(m, 'ok', 'If you have used SthapnaCorp with this email, a 6-digit code is on its way. It is valid for 10 minutes.');
        }).catch(function (e) { msg(m, 'err', e.message); });
        return;
      }
      myApi('/api/my', 'POST', { action: 'verify', email: form.elements.email.value, code: form.elements.code.value })
        .then(function () { location.reload(); }).catch(function (e) { msg(m, 'err', e.message); });
    });
    $('#my-logout').addEventListener('click', function () { myApi('/api/my', 'POST', { action: 'logout' }).then(function () { location.href = '/my'; }); });

    if (DEMO && DEMO !== 'list') tokenQ = 'demo';
    if (tokenQ || qs.get('id')) {
      loadOrder(false);
      timer = setInterval(function () { if (!document.hidden && current) loadOrder(true); }, 20000);
    } else {
      myApi('/api/my').then(drawList).catch(function (err) { if (err.status === 401) show('my-login'); else alert(err.message); });
    }
  }

  // ── expert sign-up ──
  var partnerForm = $('#partner-form');
  if (partnerForm && C) {
    $('#cat-checks').innerHTML = C.CATS.map(function (c) {
      return '<label class="check"><input type="checkbox" name="categories" value="' + c.id + '"> <span>' + esc(c.name) + '<br><span class="muted small">' + esc(c.line) + '</span></span></label>';
    }).join('');
    var advOnly = ['legal', 'ip'];
    partnerForm.elements.qualification.addEventListener('change', function () {
      var adv = this.value === 'Advocate';
      $('#adv-note').hidden = !adv;
      $all('input[name=categories]', partnerForm).forEach(function (x) {
        var off = adv && advOnly.indexOf(x.value) < 0;
        x.disabled = off; if (off) x.checked = false;
        x.closest('label').style.opacity = off ? '.45' : '';
      });
    });
    partnerForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = partnerForm.elements, m = $('.form-msg', partnerForm), btn = $('button[type=submit]', partnerForm);
      btn.disabled = true;
      api('/api/providers', 'POST', {
        name: f.name.value, firm: f.firm.value, email: f.email.value, mobile: f.mobile.value, qualification: f.qualification.value,
        membership_no: f.membership_no.value, city: f.city.value, remote_ok: f.remote_ok.checked, about: f.about.value, website: f.website.value,
        agree: f.agree.checked, utm: utm(),
        categories: $all('input[name=categories]:checked', partnerForm).map(function (x) { return x.value; }),
      }).then(function () {
        track('generate_lead', { method: 'partner_signup' });
        partnerForm.innerHTML = '<div class="done-box"><h2>Application received</h2><p>We will verify your membership and email you within two working days. Once approved, matching jobs come straight to your inbox.</p></div>';
      }).catch(function (err) { msg(m, 'err', err.message); }).then(function () { btn.disabled = false; });
    });
  }

  // ── expert app: My jobs ──
  var dash = $('#pro-app');
  if (dash) {
    var loginBox = $('#pro-login'), board = $('#pro-board');
    var openChats = {};
    var tracking = false;
    var proApi = DEMO ? demoProApi : api;
    if (/expired=1/.test(location.search)) msg($('.form-msg', loginBox), 'err', 'That login link has expired or was already used. Request a new one.');
    var showLogin = function () { loginBox.hidden = false; board.hidden = true; };
    var PILL = { assigned: 'New — accept or decline', accepted: 'Send your quote', quoted: 'Waiting for customer payment', approved: 'Customer accepted · payment pending', paid: 'Paid · start work', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
    var card = function (o) {
      var head = '<div class="meta">' + esc(o.ref) + ' · ' + esc(o.city || '') + ' · ' + when(o.created_at) + ' <span class="pill-s ' + o.status + '">' + PILL[o.status] + '</span></div>' +
        '<h3>' + esc(o.service) + '</h3>' + (o.company ? '<div class="small muted">' + esc(o.company) + '</div>' : '') +
        (o.details ? '<div class="req">' + esc(o.details) + '</div>' : '');
      if (o.status === 'assigned') {
        return '<div class="order-card new" data-id="' + o.id + '">' + head + (o.price != null ? '<p class="small">Fixed professional fee ' + rupees(o.price) + '</p>' : '') +
          '<p class="small">Accept by <strong>' + when(o.accept_by) + '</strong>, or it goes back to SthapnaCorp.</p>' +
          '<div class="acts"><button class="btn btn-navy btn-sm" data-act="accept">Accept job</button><button class="btn btn-sm" data-act="decline">Decline</button></div></div>';
      }
      var money = o.price != null ? '<div class="money">Your professional fee <strong>' + rupees(o.money.expert_earning) + '</strong> (the customer pays SthapnaCorp\'s platform fee separately)' +
        (o.status === 'completed' ? ' · ' + (o.payout_status === 'paid' ? 'paid out' : 'payout due') : '') + '</div>' : '';
      var body = '';
      if (['accepted', 'quoted', 'approved'].indexOf(o.status) >= 0) {
        body = '<form class="quote-form' + (tracking ? ' has-eta' : '') + '"><div class="field" style="margin:0"><label>Your professional fee (₹)</label><input class="input" name="amount" type="number" min="1" step="1" value="' + (o.price != null ? o.price : '') + '" required></div>' +
          '<div class="field" style="margin:0"><label>What it includes, documents needed, timeline</label><input class="input" name="note" maxlength="1500" value="' + esc(o.quote_note || '') + '"></div>' +
          (tracking ? '<div class="field" style="margin:0"><label>Expected completion (optional)</label><input class="input" type="date" name="eta" value="' + esc(o.eta || '') + '"></div>' : '') +
          '<button class="btn btn-navy btn-sm" type="submit">' + (o.status === 'accepted' ? 'Send quote' : 'Update quote') + '</button></form>';
      } else if (o.status === 'paid' || o.status === 'in_progress') {
        body = '<form class="upd' + (tracking && o.steps && o.steps.length ? ' has-steps' : '') + '"><div class="field" style="margin:0"><label>Status</label><select class="input" name="status">' +
          '<option value="in_progress"' + (o.status === 'in_progress' ? ' selected' : '') + '>In progress</option><option value="completed">Completed</option></select></div>' +
          (tracking && o.steps && o.steps.length ? '<div class="field" style="margin:0"><label>Step done</label><select class="input" name="milestone"><option value="">No change</option>' +
            o.steps.map(function (st) { return '<option value="' + esc(st.k) + '"' + (o.milestone === st.k ? ' selected' : '') + '>' + esc(st.label) + '</option>'; }).join('') + '</select></div>' +
            '<div class="field" style="margin:0"><label>Expected completion</label><input class="input" type="date" name="eta" value="' + esc(o.eta || '') + '"></div>' : '') +
          '<div class="field" style="margin:0"><label>Update for the customer</label><input class="input" name="message" maxlength="1000" placeholder="e.g. Application filed; SRN shared in documents"></div>' +
          '<button class="btn btn-navy btn-sm" type="submit">Save</button></form>';
      } else if (o.status === 'completed' && o.rating) {
        body = '<div class="small">Customer rating: <span class="stars">' + stars(o.rating) + '</span></div>';
      }
      var docs = '';
      if (tracking && o.checklist && o.checklist.items.length && ['accepted', 'quoted', 'approved', 'paid', 'in_progress'].indexOf(o.status) >= 0) {
        var CL_SENT = { uploaded: ' · customer uploaded', missing: '', received: '', na: '' };
        docs = '<details class="job-docs"><summary>Documents from the customer: ' + o.checklist.done + ' of ' + o.checklist.total + ' in</summary><ul class="checklist pro">' +
          o.checklist.items.map(function (it) {
            var v = it.state === 'uploaded' ? 'missing' : it.state;
            return '<li class="cl-' + DOC_STATE[it.state][0] + '"><div class="cl-t">' + esc(it.label) + '<span class="small muted">' + CL_SENT[it.state] + (it.files > 1 ? ' (' + it.files + ' files)' : '') + '</span></div>' +
              '<select class="input sel-sm" data-doc-state="' + esc(it.k) + '"><option value="missing"' + (v === 'missing' ? ' selected' : '') + '>Waiting</option><option value="received"' + (v === 'received' ? ' selected' : '') + '>Received</option><option value="na"' + (v === 'na' ? ' selected' : '') + '>Not needed</option></select></li>';
          }).join('') + '</ul><p class="small muted">Mark each document once you have checked it. The customer sees this list on their request page.</p></details>';
      }
      var chat = o.status !== 'cancelled' ? '<details class="job-chat" data-chat="' + o.id + '"' + (openChats[o.id] ? ' open' : '') + '><summary>Chat with ' + esc(o.customer || 'customer') + ' & documents' + (o.message_count ? ' (' + o.message_count + ')' : '') + '</summary><div class="chat-body"><p class="muted small">Loading…</p></div></details>' : '';
      return '<div class="order-card" data-id="' + o.id + '">' + head + money + body + docs + chat + '</div>';
    };
    var loadChat = function (id) {
      var box = $('details[data-chat="' + id + '"] .chat-body');
      if (!box) return;
      proApi('/api/provider?order=' + id).then(function (j) {
        var draft = $('textarea', box) ? $('textarea', box).value : '';
        box.innerHTML = '<div class="chat">' + chatHtml(j.messages, 'expert') + '</div>' +
          '<form class="chat-form" data-id="' + id + '"><textarea class="input" rows="2" maxlength="3000" placeholder="Message the customer (they get it by email)"></textarea><div class="chat-acts"><label class="btn btn-sm file-btn">📎 Attach<input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" data-id="' + id + '"></label><button class="btn btn-navy btn-sm" type="submit">Send</button></div>' +
          (tracking ? '<label class="check small final-check"><input type="checkbox" class="final-flag"> <span>The next file I attach is a final document (certificate, approval or filed form)</span></label>' : '') + '<div class="form-msg"></div></form>' +
          '<h4 style="margin:14px 0 6px">Documents</h4>' + filesHtml(j.files, '', true);
        if (draft) $('textarea', box).value = draft;
        var c = $('.chat', box); c.scrollTop = c.scrollHeight;
      }).catch(function (e) { box.innerHTML = '<p class="form-msg err" style="display:block">' + esc(e.message) + '</p>'; });
    };
    var load = function () {
      return proApi('/api/provider').then(function (j) {
        tracking = !!j.tracking;
        loginBox.hidden = true; board.hidden = false;
        $('#pro-name').textContent = j.me.name + ' · ' + j.me.qualification;
        $('#pro-rating').textContent = j.me.rating ? '★ ' + j.me.rating + ' (' + j.me.ratings + ' ratings)' : 'No ratings yet';
        $('#pro-online').checked = !!j.me.available;
        $('#pro-online-label').textContent = j.me.available ? 'Online — receiving new jobs' : 'Offline — no new jobs';
        $('#pro-earn-due').textContent = rupees(j.earnings.due);
        $('#pro-earn-paid').textContent = rupees(j.earnings.paid_out);
        var news = j.jobs.filter(function (o) { return o.status === 'assigned'; });
        var active = j.jobs.filter(function (o) { return ['accepted', 'quoted', 'approved', 'paid', 'in_progress'].indexOf(o.status) >= 0; });
        var done = j.jobs.filter(function (o) { return o.status === 'completed' || o.status === 'cancelled'; });
        $('#pro-new').innerHTML = news.length ? news.map(card).join('') : '<p class="muted">No new jobs right now. We email you the moment one matches your work.</p>';
        $('#pro-active').innerHTML = active.length ? active.map(card).join('') : '<p class="muted">Nothing in progress.</p>';
        $('#pro-done').innerHTML = done.length ? done.map(card).join('') : '<p class="muted">No completed jobs yet.</p>';
        $('#pro-terms').hidden = !!j.me.terms_accepted;
        $('#pro-counts').textContent = news.length + ' new · ' + active.length + ' active · ' + done.filter(function (o) { return o.status === 'completed'; }).length + ' completed';
        Object.keys(openChats).forEach(function (id) { if (openChats[id]) loadChat(id); });
      }).catch(function (err) { if (err.status === 401) showLogin(); else alert(err.message); });
    };
    $('form', loginBox).addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, m = $('.form-msg', f), btn = $('button', f);
      btn.disabled = true;
      proApi('/api/provider', 'POST', { action: 'login', email: f.elements.email.value })
        .then(function () { msg(m, 'ok', 'If this email belongs to an approved expert, a login link is on its way. It works once, for 30 minutes.'); })
        .catch(function (err) { msg(m, 'err', err.message); }).then(function () { btn.disabled = false; });
    });
    board.addEventListener('toggle', function (ev) {
      var d = ev.target;
      if (!d.matches || !d.matches('details[data-chat]')) return;
      var id = d.getAttribute('data-chat');
      openChats[id] = d.open;
      if (d.open) loadChat(id);
    }, true);
    board.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-act]');
      if (!b) return;
      var id = Number(b.closest('.order-card').getAttribute('data-id'));
      var a = b.getAttribute('data-act');
      var body = { action: a, order_id: id };
      if (a === 'decline') {
        var reason = prompt('Decline this job? It goes back to SthapnaCorp. Reason (optional):');
        if (reason === null) return;
        body.reason = reason;
      }
      b.disabled = true;
      proApi('/api/provider', 'POST', body).then(load).catch(function (err) { alert(err.message); b.disabled = false; });
    });
    board.addEventListener('submit', function (ev) {
      var form = ev.target;
      ev.preventDefault();
      var cardEl = form.closest('.order-card');
      var id = Number(cardEl ? cardEl.getAttribute('data-id') : form.getAttribute('data-id'));
      if (form.classList.contains('quote-form')) {
        proApi('/api/provider', 'POST', { action: 'quote', order_id: id, amount: form.elements.amount.value, note: form.elements.note.value, eta: form.elements.eta ? form.elements.eta.value : '' }).then(load).catch(function (e) { alert(e.message); });
      } else if (form.classList.contains('upd')) {
        if (form.elements.status.value === 'completed' && !confirm('Mark this job completed? The customer is told by email and asked to rate you.')) return;
        proApi('/api/provider', 'POST', { action: 'update', order_id: id, status: form.elements.status.value, message: form.elements.message.value,
          milestone: form.elements.milestone ? form.elements.milestone.value : '', eta: form.elements.eta ? form.elements.eta.value : '' }).then(load).catch(function (e) { alert(e.message); });
      } else if (form.classList.contains('chat-form')) {
        var ta = $('textarea', form);
        if (!ta.value.trim()) return;
        var text = ta.value; ta.value = '';
        proApi('/api/provider', 'POST', { action: 'message', order_id: id, body: text }).then(function () { loadChat(id); }).catch(function (e) { ta.value = text; alert(e.message); });
      }
    });
    board.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.id === 'pro-online') {
        proApi('/api/provider', 'POST', { action: 'availability', available: t.checked }).then(load).catch(function (e) { alert(e.message); });
        return;
      }
      if (t.hasAttribute('data-doc-state')) {
        var oid = Number(t.closest('.order-card').getAttribute('data-id'));
        proApi('/api/provider', 'POST', { action: 'doc', order_id: oid, key: t.getAttribute('data-doc-state'), state: t.value }).then(load).catch(function (e) { alert(e.message); });
        return;
      }
      if (t.type === 'file' && t.files[0]) {
        var id = Number(t.getAttribute('data-id'));
        var flag = $('.final-flag', t.closest('form'));
        if (flag && flag.checked && !confirm('Share "' + t.files[0].name + '" as a final document? The customer is emailed and it is saved under their final documents.')) { t.value = ''; return; }
        (DEMO ? Promise.reject(new Error('Sample page: nothing is uploaded.')) : upload(t.files[0], { order_id: id, is_final: !!(flag && flag.checked) }))
          .then(function () { loadChat(id); }).catch(function (e) { alert(e.message); });
        t.value = '';
      }
    });
    $('#pro-terms-btn').addEventListener('click', function () { proApi('/api/provider', 'POST', { action: 'accept_terms' }).then(load).catch(function (e) { alert(e.message); }); });
    $('#pro-logout').addEventListener('click', function () { proApi('/api/provider', 'POST', { action: 'logout' }).then(showLogin, showLogin); });
    load();
    if (!DEMO) setInterval(function () { if (!document.hidden && !board.hidden && !document.activeElement.closest('form')) load(); }, 60000);
  }
})();
