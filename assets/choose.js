// Decision helpers on /choose: suggest a business structure, and list the licences a business needs.
(function () {
  var form = document.getElementById('structure-helper');
  if (form) {
    var out = document.getElementById('structure-out');
    var REC = {
      'private-limited-company': ['Private limited company', 'Investors can only put equity into a company, and a private limited company is what they expect. You need 2 directors and 2 shareholders: a family member can be the second.'],
      'one-person-company-opc': ['One person company (OPC)', 'You get limited liability and a company\'s credibility as a single owner. When a co-founder or investor joins, it converts into a private limited company.'],
      'sole-proprietorship-set-up': ['Sole proprietorship', 'The cheapest and simplest way to start alone: just GST, Udyam and a shops registration. Your personal assets are not protected, so move to an OPC or company as you grow.'],
      'limited-liability-partnership-llp': ['Limited liability partnership (LLP)', 'Partners are protected from the business\'s debts, and yearly compliance is much lighter than a company\'s. LLPs cannot issue shares, so choose a company if investors may come in.'],
      'partnership-firm-registration': ['Partnership firm', 'The cheapest way for two or more people to start, with a registered partnership deed. Partners are personally liable, so consider an LLP once the business grows.'],
      'section-8-non-profit-company': ['Section 8 company', 'CSR committees and foreign donors favour Section 8 companies because they are regulated by MCA and file audited accounts publicly.'],
      'trust-or-society-registration': ['Trust or society', 'Simple and inexpensive to set up and run. Get 12A and 80G registration afterwards so donations are tax-free.'],
    };
    var val = function (n) { var el = form.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; };
    var update = function () {
      var kind = val('kind');
      Array.prototype.forEach.call(form.querySelectorAll('fieldset[data-for]'), function (fs) { fs.hidden = fs.getAttribute('data-for') !== kind; });
      var slug = '';
      if (kind === 'nonprofit') {
        var fu = val('funders');
        if (fu) slug = fu === 'csr' ? 'section-8-non-profit-company' : 'trust-or-society-registration';
      } else {
        var owners = val('owners'), funding = val('funding'), pr = val('priority');
        if (owners && funding === 'yes') slug = 'private-limited-company';
        else if (owners && funding && pr) {
          if (owners === '1') slug = funding === 'unsure' ? 'one-person-company-opc' : (pr === 'cost' ? 'sole-proprietorship-set-up' : 'one-person-company-opc');
          else slug = funding === 'unsure' ? (pr === 'cost' ? 'limited-liability-partnership-llp' : 'private-limited-company') : (pr === 'cost' ? 'partnership-firm-registration' : 'limited-liability-partnership-llp');
        }
      }
      if (!slug) { out.innerHTML = '<p class="muted" style="margin:0">Answer the questions and we will suggest a structure.</p>'; return; }
      var r = REC[slug];
      out.innerHTML = '<div class="label">Our suggestion</div><h3>' + r[0] + '</h3><p>' + r[1] + '</p>' +
        '<a class="btn btn-navy btn-sm" href="/order?s=' + slug + '">Start ' + r[0] + ' →</a> ' +
        '<span class="small muted">Your expert will confirm the choice with you before you pay.</span>';
      if (window.gtag) window.gtag('event', 'structure_suggested', { item_id: slug });
    };
    form.addEventListener('change', update);
    update();
  }

  var lic = document.getElementById('licence-helper');
  if (lic) {
    lic.addEventListener('change', function () {
      var on = {};
      Array.prototype.forEach.call(lic.querySelectorAll('input:checked'), function (c) { on[c.value] = 1; });
      Array.prototype.forEach.call(lic.querySelectorAll('#licence-out li'), function (li) {
        var k = li.getAttribute('data-k');
        li.hidden = !(k === 'all' || on[k]);
      });
    });
  }
})();
