// Search box on the services page: filters the list as you type, and also points to
// Sthapna Setu pages for licences that checked providers handle. Works with ?q= links.
(function () {
  var box = document.getElementById('svc-q'); if (!box) return;
  var items = [].slice.call(document.querySelectorAll('.cat-item'));
  var secs = [].slice.call(document.querySelectorAll('.cat-sec'));
  var nav = document.querySelector('.cat-nav');
  var out = document.getElementById('svc-results');
  // Words people use that the service names do not.
  var SYN = {
    'shop act': 'shops establishments', 'gumasta': 'shops establishments', 'shop license': 'shops establishments', 'shop licence': 'shops establishments',
    'labour license': 'labour licence contract', 'labour licence': 'labour contract', 'fire noc': 'fire', 'fire license': 'fire',
    'food license': 'fssai food', 'food licence': 'fssai food', 'pf': 'provident epf', 'esi': 'esic', 'iec': 'import export',
    'trademark': 'trademark', 'tm': 'trademark', 'company registration': 'private limited company', 'msme': 'udyam', 'pt': 'professional tax',
    'pollution': 'pollution consent', 'drug license': 'drug', 'medical license': 'drug', 'petrol': 'peso', 'gas': 'peso', 'license': 'licence'
  };
  var SETU = [
    ['GST registration', '/setu/gst-registration', 'gst'], ['Shops and establishments registration', '/setu/shops-establishments', 'shops establishments shop act gumasta'],
    ['Trade licence', '/setu/trade-licence', 'trade licence license municipal'], ['FSSAI registration and licence', '/setu/fssai-registration', 'fssai food'],
    ['Professional tax', '/setu/professional-tax', 'professional tax pt'], ['EPF and ESIC registration', '/setu/epf-esic-registration', 'epf esic pf esi provident'],
    ['Import Export Code', '/setu/iec-registration', 'iec import export'], ['Drug licence', '/setu/drug-licence', 'drug medical pharmacy medicine'],
    ['Labour licences and BOCW', '/setu/labour-licences', 'labour contract bocw'], ['Pollution consent', '/setu/pollution-consent', 'pollution cte cto consent'],
    ['PESO licence', '/setu/peso-licence', 'peso petrol gas explosive'], ['Fire NOC', '/setu/fire-noc', 'fire noc'],
    ['Seed, fertiliser and pesticide dealer licence', '/setu/agri-input-licence', 'seed fertiliser fertilizer pesticide insecticide agri input dealer licence'], ['Legal Metrology registration and licence', '/setu/legal-metrology', 'legal metrology packaged commodities packer importer registration weights measures weighing scale dealer repairer lmpc'], ['EPR registration (plastic, e-waste, batteries)', '/setu/epr-registration', 'epr extended producer responsibility plastic packaging e-waste ewaste battery cpcb pibo'], ['RCMC (export promotion council membership)', '/setu/rcmc-registration', 'rcmc registration cum membership certificate export promotion council fieo apeda spices board epc exporter'], ['Factory licence', '/setu/factory-licence', 'factory licence license plan approval factories act inspector of factories osh code manufacturing unit'], ['Clinical establishment registration', '/setu/clinical-establishment', 'clinical establishment registration clinic hospital nursing home diagnostic centre lab laboratory health registration kpme'],
    ['Licence finder', '/setu/licence-finder', 'licence license which need finder all licences'], ['FSSAI licence checker', '/setu/fssai-licence-checker', 'fssai checker which food licence basic state central'], ['Do I need GST registration?', '/setu/gst-registration-checker', 'gst checker need registration limit threshold'], ['Renewal reminders', '/setu/renewal-reminders', 'renewal renew reminder expiry']
  ];
  var text = items.map(function (el) { return el.querySelector('h3').textContent + ' ' + el.querySelector('p').textContent + ' ' + ((el.querySelector('.cat-codes') || {}).textContent || ''); }).map(norm);
  function norm(s) { return ' ' + String(s).toLowerCase().replace(/licen[cs]e/g, 'licence').replace(/[^a-z0-9₹]+/g, ' ') + ' '; }
  // Each word typed, with the words its synonyms add. A service matches when every word (or one of its alternatives) appears.
  function groups(q) {
    var n = norm(q).trim(); if (!n) return [];
    var words = n.split(' ').filter(function (w) { return w.length > 1 || /\d/.test(w); });
    return words.map(function (w) {
      var alt = [w];
      Object.keys(SYN).forEach(function (k) {
        if ((' ' + k + ' ').indexOf(' ' + w + ' ') !== -1 && (' ' + n + ' ').indexOf(' ' + k + ' ') !== -1) alt = alt.concat(SYN[k].split(' '));
      });
      return alt;
    });
  }
  function has(t, w) { return t.indexOf(' ' + w) !== -1; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function run() {
    var q = box.value, g = groups(q), shown = 0;
    items.forEach(function (el, i) {
      var hit = !g.length || g.every(function (alt) { return alt.some(function (w) { return has(text[i], w); }); });
      el.hidden = !hit; if (hit) shown++;
    });
    if (g.length && !shown) items.forEach(function (el, i) {
      var hit = g.some(function (alt) { return alt.some(function (w) { return w.length > 2 && has(text[i], w); }); });
      el.hidden = !hit; if (hit) shown++;
    });
    secs.forEach(function (s) { s.hidden = !s.querySelector('.cat-item:not([hidden])'); });
    if (nav) nav.hidden = !!g.length;
    var flat = [].concat.apply([], g);
    var setu = g.length ? SETU.filter(function (x) { var k = ' ' + x[2] + ' '; return flat.some(function (w) { return w.length > 1 && k.indexOf(' ' + w + ' ') !== -1; }); }) : [];
    out.innerHTML = !g.length ? '' :
      '<p class="small">' + (shown ? shown + (shown > 1 ? ' services match “' : ' service matches “') + esc(q.trim()) + '”.' : 'No service matches “' + esc(q.trim()) + '”.') + ' <a href="#" data-clear>Show all</a></p>' +
      (setu.length ? '<p class="small">Checked providers on Sthapna Setu: ' + setu.slice(0, 4).map(function (x) { return '<a href="' + x[1] + '">' + esc(x[0]) + '</a>'; }).join(', ') + '.</p>' : '') +
      (shown ? '' : '<div class="svc-none"><p>Tell us what you need and we will reply with a written quote. <a href="/order">Ask for a quote</a> or <a href="/contact">contact us</a>.</p></div>');
    var c = out.querySelector('[data-clear]'); if (c) c.addEventListener('click', function (e) { e.preventDefault(); box.value = ''; run(); sync(); box.focus(); });
  }
  function sync() { history.replaceState(null, '', location.pathname + (box.value.trim() ? '?q=' + encodeURIComponent(box.value.trim()) : '') + location.hash); }
  var timer;
  box.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { run(); sync(); }, 120); });
  box.form.addEventListener('submit', function (e) { e.preventDefault(); run(); sync(); });
  var q0 = new URLSearchParams(location.search).get('q');
  if (q0) { box.value = q0.slice(0, 80); run(); }
})();
