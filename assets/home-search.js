// Home page "What do you need?" box: suggests pages, Sthapna Setu licences and every
// service in the catalogue as you type. Enter opens the best match, or the services search.
(function () {
  var form = document.getElementById('ph-search'); if (!form) return;
  var box = document.getElementById('ph-q'), list = document.getElementById('ph-sugg');
  var SYN = {
    'shop act': 'shops establishments', 'gumasta': 'shops establishments', 'shop license': 'shops establishments', 'shop licence': 'shops establishments',
    'labour licence': 'labour contract', 'fire noc': 'fire', 'fire license': 'fire', 'food licence': 'fssai food', 'food license': 'fssai food',
    'pf': 'provident epf', 'esi': 'esic', 'iec': 'import export', 'tm': 'trademark', 'msme': 'udyam', 'pt': 'professional tax',
    'drug license': 'drug', 'medical license': 'drug', 'petrol': 'peso', 'gas': 'peso', 'pvt': 'private limited', 'ltd': 'limited',
    'roc': 'annual filing aoc mgt', 'agm': 'annual', 'director': 'director', 'closure': 'close strike', 'close': 'strike off',
    'company registration': 'private limited company incorporation', 'register company': 'private limited company incorporation'
  };
  // [label, link, extra words, kind]
  var PAGES = [
    ['Private limited company registration', '/services/company-registration', 'company incorporation pvt ltd private limited register start', 'Service'],
    ['LLP registration', '/services/llp-registration', 'llp limited liability partnership register', 'Service'],
    ['One person company (OPC) registration', '/services/opc-registration', 'opc one person company', 'Service'],
    ['Section 8 company registration', '/services/section-8-company-registration', 'section 8 ngo non profit charity', 'Service'],
    ['Udyam (MSME) registration', '/services/udyam-msme-registration', 'udyam msme small business', 'Service'],
    ['Trademark registration', '/services/trademark-registration', 'trademark brand logo tm', 'Service'],
    ['Private company annual filing', '/services/private-limited-annual-compliance', 'annual filing roc aoc 4 mgt 7 agm compliance', 'Service'],
    ['LLP annual filing', '/services/llp-annual-compliance', 'llp annual filing form 8 form 11', 'Service'],
    ['Overdue ROC filings', '/services/overdue-roc-filings', 'overdue pending late roc filings din deactivated revival', 'Service'],
    ['INC-20A commencement of business', '/services/commencement-of-business-inc-20a', 'inc 20a commencement business', 'Service'],
    ['Add or remove a director', '/services/add-remove-director', 'director appointment resignation dir 12', 'Service'],
    ['Increase authorised capital', '/services/increase-authorised-capital', 'authorised capital increase sh 7', 'Service'],
    ['Change registered office', '/services/registered-office-change', 'registered office address change inc 22', 'Service'],
    ['Share allotment and FEMA', '/services/fema-share-allotment', 'fema share allotment foreign investment fc gpr pas 3', 'Service'],
    ['Close a company (strike-off)', '/services/close-company-strike-off', 'close closure strike off stk 2 wind', 'Service'],
    ['NRI tax and notices', '/services/nri-itr-tax-notices', 'nri tax notice income', 'Service'],
    ['GST registration', '/setu/gst-registration', 'gst goods services tax', 'Checked providers'],
    ['FSSAI food licence', '/setu/fssai-registration', 'fssai food licence restaurant', 'Checked providers'],
    ['Shop act registration', '/setu/shops-establishments', 'shops establishments shop act gumasta', 'Checked providers'],
    ['Trade licence', '/setu/trade-licence', 'trade licence municipal ghmc', 'Checked providers'],
    ['Professional tax', '/setu/professional-tax', 'professional tax pt', 'Checked providers'],
    ['EPF and ESIC registration', '/setu/epf-esic-registration', 'epf esic provident pf esi', 'Checked providers'],
    ['Import Export Code (IEC)', '/setu/iec-registration', 'iec import export', 'Checked providers'],
    ['Drug licence', '/setu/drug-licence', 'drug pharmacy medical medicine', 'Checked providers'],
    ['Labour licences and BOCW', '/setu/labour-licences', 'labour contract bocw construction', 'Checked providers'],
    ['Pollution consent (CTE, CTO)', '/setu/pollution-consent', 'pollution consent cte cto pcb', 'Checked providers'],
    ['PESO licence', '/setu/peso-licence', 'peso petrol gas explosive', 'Checked providers'],
    ['Fire NOC', '/setu/fire-noc', 'fire noc safety', 'Checked providers'],
    ['Seed, fertiliser and pesticide dealer licence', '/setu/agri-input-licence', 'seed fertiliser fertilizer pesticide insecticide agri input dealer licence', 'Checked providers'],
    ['Legal Metrology registration and licence', '/setu/legal-metrology', 'legal metrology packaged commodities packer importer registration weights measures weighing scale dealer repairer lmpc', 'Checked providers'],
    ['EPR registration (plastic, e-waste, batteries)', '/setu/epr-registration', 'epr extended producer responsibility plastic packaging e-waste ewaste battery cpcb pibo', 'Checked providers'],
    ['RCMC (export promotion council membership)', '/setu/rcmc-registration', 'rcmc registration cum membership certificate export promotion council fieo apeda spices board epc exporter', 'Checked providers'],
    ['Factory licence', '/setu/factory-licence', 'factory licence license plan approval factories act inspector of factories osh code manufacturing unit', 'Checked providers'],
    ['Clinical establishment registration', '/setu/clinical-establishment', 'clinical establishment registration clinic hospital nursing home diagnostic centre lab laboratory health registration kpme', 'Checked providers'],
    ['Which licences do I need?', '/setu/licence-finder', 'licence finder which need all licences', 'Free tool'],
    ['Which FSSAI licence do I need?', '/setu/fssai-licence-checker', 'fssai food licence checker basic state central which', 'Free tool'],
    ['Do I need GST registration?', '/setu/gst-registration-checker', 'gst registration need checker limit threshold turnover', 'Free tool'],
    ['FSSAI registration documents: the 2026 checklist', '/guides/fssai-registration-documents', 'fssai registration documents', 'Guide'],
    ['FSSAI basic registration, state licence or central licence?', '/guides/fssai-basic-state-central-licence', 'fssai basic state central licence', 'Guide'],
    ['Shop act registration and renewal, state by state', '/guides/shop-act-registration-by-state', 'shop act registration by state', 'Guide'],
    ['Trade licence: documents and how to apply', '/guides/trade-licence-documents', 'trade licence documents', 'Guide'],
    ['GST registration documents and process', '/guides/gst-registration-documents', 'gst registration documents', 'Guide'],
    ['Which states levy professional tax?', '/guides/professional-tax-states', 'professional tax states', 'Guide'],
    ['Import Export Code (IEC): documents, steps and the yearly update', '/guides/iec-registration-guide', 'iec registration guide', 'Guide'],
    ['Fire NOC: when your business needs one', '/guides/fire-noc-when-needed', 'fire noc when needed', 'Guide'],
    ['Trade licence in Bengaluru', '/setu/trade-licence-bengaluru', 'trade licence bengaluru bangalore', 'Checked providers'],
    ['Shop act registration in Bengaluru', '/setu/shops-establishments-bengaluru', 'shops establishments bengaluru bangalore gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Bengaluru', '/setu/fssai-registration-bengaluru', 'fssai registration bengaluru bangalore', 'Checked providers'],
    ['Trade licence in Mumbai', '/setu/trade-licence-mumbai', 'trade licence mumbai', 'Checked providers'],
    ['Shop act registration in Mumbai', '/setu/shops-establishments-mumbai', 'shops establishments mumbai gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Mumbai', '/setu/fssai-registration-mumbai', 'fssai registration mumbai', 'Checked providers'],
    ['Trade licence in Delhi', '/setu/trade-licence-delhi', 'trade licence delhi', 'Checked providers'],
    ['Shop act registration in Delhi', '/setu/shops-establishments-delhi', 'shops establishments delhi gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Delhi', '/setu/fssai-registration-delhi', 'fssai registration delhi', 'Checked providers'],
    ['Trade licence in Chennai', '/setu/trade-licence-chennai', 'trade licence chennai', 'Checked providers'],
    ['Shop act registration in Chennai', '/setu/shops-establishments-chennai', 'shops establishments chennai gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Chennai', '/setu/fssai-registration-chennai', 'fssai registration chennai', 'Checked providers'],
    ['Trade licence in Hyderabad', '/setu/trade-licence-hyderabad', 'trade licence hyderabad', 'Checked providers'],
    ['Shop act registration in Hyderabad', '/setu/shops-establishments-hyderabad', 'shops establishments hyderabad gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Hyderabad', '/setu/fssai-registration-hyderabad', 'fssai registration hyderabad', 'Checked providers'],
    ['Trade licence in Pune', '/setu/trade-licence-pune', 'trade licence pune', 'Checked providers'],
    ['Shop act registration in Pune', '/setu/shops-establishments-pune', 'shops establishments pune gumasta shop act', 'Checked providers'],
    ['FSSAI registration and licence in Pune', '/setu/fssai-registration-pune', 'fssai registration pune', 'Checked providers'],
    ['Licence renewal reminders', '/setu/renewal-reminders', 'renewal renew reminder expiry licence', 'Free tool'],
    ['Compliance health check', '/tools#health-check', 'health check penalty review', 'Free tool'],
    ['Compliance calendar and reminders', '/tools#calendar', 'calendar due date dates deadline reminder', 'Free tool'],
    ['Late fee calculator', '/tools#late-fee', 'late fee penalty calculator additional fee', 'Free tool'],
    ['AOC-4 and MGT-7 due dates', '/annual-filing-deadline', 'aoc 4 mgt 7 due date deadline', 'Guide'],
    ['DIR-3 KYC new rules', '/guides/dir-3-kyc-2026', 'dir 3 kyc director', 'Guide']
  ];
  var STATES = ['Andhra Pradesh', 'Delhi', 'Gujarat', 'Haryana', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'West Bengal'];
  STATES.forEach(function (s) { PAGES.push(['Licences in ' + s, '/setu/' + s.toLowerCase().replace(/ /g, '-'), s + ' state licences', 'Checked providers']); });
  var CITIES = [['Bengaluru', 'bangalore', 'bangalore'], ['Mumbai and Pune', 'mumbai', 'pune'], ['Delhi NCR', 'delhi', 'noida gurgaon gurugram ncr'], ['Chennai', 'chennai', ''], ['Hyderabad', 'hyderabad', ''], ['Kolkata', 'kolkata', ''], ['Ahmedabad', 'ahmedabad', ''], ['Andhra Pradesh', 'andhra-pradesh', 'vijayawada visakhapatnam vizag guntur']];
  CITIES.forEach(function (c) { PAGES.push(['Company registration in ' + c[0], '/services/company-registration-' + c[1], 'company registration ' + c[0] + ' ' + c[2], 'Service']); });

  function norm(s) { return ' ' + String(s).toLowerCase().replace(/licen[cs]e/g, 'licence').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
  var ITEMS = PAGES.map(function (p) { return { label: p[0], href: p[1], kind: p[3], t: norm(p[0]), k: norm(p[0] + ' ' + p[2]) }; });
  var seen = {}; ITEMS.forEach(function (x) { seen[norm(x.label).trim()] = 1; });
  if (window.SCCatalogue) SCCatalogue.CATS.forEach(function (c) {
    c.services.forEach(function (s) {
      if (seen[norm(s.name).trim()]) return;
      ITEMS.push({ label: s.name, href: '/order?s=' + encodeURIComponent(s.slug), kind: 'Get a quote', t: norm(s.name), k: norm(s.name + ' ' + s.desc + ' ' + (s.forms || []).join(' ') + ' ' + c.name), quote: 1 });
    });
  });

  function words(q) {
    var n = norm(q).trim(); if (!n) return [];
    return n.split(' ').filter(function (w) { return w.length > 1 || /\d/.test(w); }).map(function (w) {
      var alt = [w];
      Object.keys(SYN).forEach(function (k) {
        if ((' ' + k + ' ').indexOf(' ' + w + ' ') !== -1 && (' ' + n + ' ').indexOf(' ' + k + ' ') !== -1) alt = alt.concat(SYN[k].split(' '));
      });
      return alt;
    });
  }
  function hit(t, w) { return t.indexOf(' ' + w) !== -1; }
  function match(q) {
    q = String(q);
    var g = words(q); if (!g.length) return [];
    var scored = [];
    ITEMS.forEach(function (x) {
      var s = 0, all = true;
      g.forEach(function (alt) {
        if (alt.some(function (w) { return hit(x.t, w); })) s += 3;
        else if (alt.some(function (w) { return hit(x.k, w); })) s += 1;
        else all = false;
      });
      if (!all) return;
      var ph = norm(q).trim();
      if (ph && x.t.indexOf(' ' + ph) !== -1) s += 2;
      if (x.quote) s -= 1;
      scored.push([s, x]);
    });
    scored.sort(function (a, b) { return b[0] - a[0]; });
    return scored.slice(0, 7).map(function (a) { return a[1]; });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var cur = [], active = -1;
  function draw() {
    var q = box.value.trim();
    cur = match(q); active = -1;
    if (!q) { list.hidden = true; box.setAttribute('aria-expanded', 'false'); return; }
    list.innerHTML = cur.map(function (x, i) {
      return '<li role="option" id="ph-o' + i + '"><a href="' + esc(x.href) + '"><span>' + esc(x.label) + '</span><small>' + esc(x.kind) + '</small></a></li>';
    }).join('') + '<li class="ph-sugg-more"><a href="/services?q=' + encodeURIComponent(q) + '">Search all services for “' + esc(q) + '”</a></li>' +
      (cur.length ? '' : '<li class="ph-sugg-more"><a href="/order">Not listed? Ask for a written quote</a></li>');
    list.hidden = false; box.setAttribute('aria-expanded', 'true');
  }
  function mark() {
    [].forEach.call(list.querySelectorAll('[role=option]'), function (li, i) { li.classList.toggle('on', i === active); });
    if (active >= 0) box.setAttribute('aria-activedescendant', 'ph-o' + active); else box.removeAttribute('aria-activedescendant');
  }
  var timer;
  box.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(draw, 80); });
  box.addEventListener('focus', function () { if (box.value.trim()) draw(); });
  box.addEventListener('keydown', function (e) {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, cur.length - 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, -1); mark(); }
    else if (e.key === 'Escape') { list.hidden = true; box.setAttribute('aria-expanded', 'false'); }
  });
  document.addEventListener('click', function (e) { if (!form.contains(e.target)) { list.hidden = true; box.setAttribute('aria-expanded', 'false'); } });
  form.addEventListener('submit', function (e) {
    var q = box.value.trim(); e.preventDefault();
    if (!q) { box.focus(); return; }
    var pick = active >= 0 ? cur[active] : match(q)[0];
    location.href = pick ? pick.href : '/services?q=' + encodeURIComponent(q);
  });
})();
