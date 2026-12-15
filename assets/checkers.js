// Free checkers on /setu/fssai-licence-checker and /setu/gst-registration-checker.
// Everything runs in the browser; nothing is sent until the visitor asks for a quote.
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function checked(f, name) { return $$('input[name="' + name + '"]:checked', f).map(function (i) { return i.value; }); }
  function show(out, html, svc) {
    out.innerHTML = html + '<p class="chk-go"><a class="btn btn-gold" href="#quote" data-chk-quote>Get a written quote for this</a> <a class="btn btn-line" href="/setu/licence-finder">See all licences my business needs</a></p>' +
      '<p class="small muted">General guidance from the rules in force in December 2026. Your provider confirms what applies to you before quoting.</p>';
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var go = $('[data-chk-quote]', out);
    go.addEventListener('click', function () {
      var sel = $('#q-svc'); if (sel && svc) sel.value = svc;
      setTimeout(function () { var n = $('#q-name'); if (n) n.focus(); }, 400);
    });
  }

  // ----- FSSAI -----
  var ff = $('#chk-fssai');
  if (ff) ff.addEventListener('submit', function (e) {
    e.preventDefault();
    var out = $('#chk-out'), central = checked(ff, 'central').filter(function (v) { return v !== 'none'; });
    var t = (checked(ff, 'turnover')[0] || '');
    if (!t) { out.hidden = false; out.innerHTML = '<p class="err-text">Choose your expected yearly turnover.</p>'; return; }
    var head, why, svcNote;
    if (central.length) {
      head = 'You need an FSSAI central licence';
      why = 'Your business is one that FSSAI licenses centrally whatever the turnover. Each outlet or unit may also need its own state licence or registration.';
    } else if (t === 'big') {
      head = 'You need an FSSAI central licence';
      why = 'Food businesses with yearly turnover above ₹50 crore take a central licence from FSSAI.';
    } else if (t === 'mid') {
      head = 'You need an FSSAI state licence';
      why = 'From 1 April 2026, turnover above ₹1.5 crore and up to ₹50 crore needs a state licence from the Commissioner of Food Safety of your state.';
    } else {
      head = 'FSSAI basic registration is enough';
      why = 'From 1 April 2026, food businesses with yearly turnover up to ₹1.5 crore need only basic registration, applied for in Form A on FoSCoS.';
    }
    svcNote = checked(ff, 'kind').indexOf('maker') !== -1 ? '<p>As a manufacturer, you may be placed by production capacity, for example in dairy or meat processing. Your provider checks this.</p>' : '';
    show(out, '<h2>' + head + '</h2><p>' + why + '</p>' + svcNote +
      '<p>See the <a href="/guides/fssai-registration-documents">documents you need</a>.</p>', 'fssai-registration');
  });

  // ----- GST -----
  var gf = $('#chk-gst');
  var LOW20 = ['Arunachal Pradesh', 'Meghalaya', 'Sikkim', 'Puducherry', 'Telangana', 'Uttarakhand'];
  var LOW10 = ['Manipur', 'Mizoram', 'Nagaland', 'Tripura'];
  if (gf) {
    var st = $('#g-state');
    if (st && window.SETU) st.innerHTML = '<option value="">Choose your state</option>' + window.SETU.STATES.map(function (s) { return '<option>' + s + '</option>'; }).join('');
    gf.addEventListener('submit', function (e) {
      e.preventDefault();
      var out = $('#chk-out'), what = (checked(gf, 'what')[0] || ''), state = st.value, lakh = parseFloat(($('#g-turnover').value || '').replace(/,/g, ''));
      var must = checked(gf, 'must').filter(function (v) { return v !== 'none'; });
      if (!what) { out.hidden = false; out.innerHTML = '<p class="err-text">Choose whether you supply goods, services or both.</p>'; return; }
      if (!state) { out.hidden = false; out.innerHTML = '<p class="err-text">Choose your state.</p>'; return; }
      if (isNaN(lakh) || lakh < 0) { out.hidden = false; out.innerHTML = '<p class="err-text">Enter your expected yearly turnover in lakh rupees, for example 25.</p>'; return; }
      var limit, basis;
      if (LOW10.indexOf(state) !== -1) { limit = 10; basis = 'In ' + state + ' the limit is ₹10 lakh for goods and services.'; }
      else if (what === 'goods' && checked(gf, 'special').length === 0) {
        limit = LOW20.indexOf(state) !== -1 ? 20 : 40;
        basis = 'For a business that supplies only goods in ' + state + ', the limit is ₹' + limit + ' lakh.';
      } else if (what === 'goods') { limit = 20; basis = 'Makers and sellers of ice cream, pan masala and tobacco products stay at ₹20 lakh.'; }
      else { limit = 20; basis = 'A business that supplies services, or goods and services together, has a limit of ₹20 lakh in ' + state + '.'; }
      var LABEL = { interstate: 'you sell goods to buyers in other states', ecom: 'you sell goods through an online marketplace', casual: 'you supply at fairs or exhibitions in a state where you have no fixed place of business', agent: 'you supply on behalf of someone else as an agent', rcm: 'you must pay tax under reverse charge on what you buy' };
      var head, body = '';
      var reasons = must.filter(function (v) { return v !== 'ecom'; });
      if (reasons.length) {
        head = 'You need GST registration, whatever your turnover';
        body = '<p>Registration is compulsory because ' + reasons.map(function (r) { return LABEL[r]; }).join(', and because ') + '.</p>';
      } else if (lakh > limit) {
        head = 'You need GST registration';
        body = '<p>Your turnover of ₹' + lakh + ' lakh is above the limit. ' + basis + ' Apply within 30 days of crossing it.</p>';
      } else if (must.indexOf('ecom') !== -1) {
        head = 'You may be able to sell online without GST registration';
        body = '<p>Selling goods through a marketplace normally needs GST registration. Since 1 October 2023, a small seller can skip it if they sell only within ' + state + ', stay under the limit, hold a PAN, and take an enrolment number on the GST portal for the marketplace. ' + basis + '</p>';
      } else {
        head = 'GST registration is not compulsory yet';
        body = '<p>' + basis + ' Your turnover of ₹' + lakh + ' lakh is within it. You can still register voluntarily, which helps when your customers are businesses that want input tax credit, but you then file returns every month or quarter.</p>';
      }
      body += '<p>Turnover here means all your supplies across India under the same PAN, including exempt supplies and exports. See the <a href="/guides/gst-registration-documents">documents you need</a>.</p>';
      show(out, '<h2>' + head + '</h2>' + body, 'gst-registration');
    });
  }
})();
