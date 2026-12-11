/* Documents a client sends for each service, and the named steps the work goes through.
   Shared by the client's request page (/my) and the expert's job list (/provider). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SCChecklists = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function d(k, label, hint) { return { k: k, label: label, hint: hint || '' }; }

  var PEOPLE = [
    d('pan', 'PAN of each director and shareholder'),
    d('aadhaar', 'Aadhaar of each director and shareholder'),
    d('photo', 'Passport-size photo of each director'),
    d('addr', 'Address proof of each director', 'Bank statement or utility bill under two months old'),
  ];
  var OFFICE = [
    d('office', 'Registered office proof', 'Rent agreement or ownership document'),
    d('bill', 'Utility bill for the office', 'Electricity, water or gas bill under two months old'),
    d('noc', "Owner's NOC for the office", 'We can draft it for the owner to sign'),
  ];
  var CO = [
    d('coi', 'Certificate of incorporation'),
    d('moa', 'Current MoA and AoA'),
  ];

  var DOCS = {
    'private-limited-company': PEOPLE.concat(OFFICE, [d('names', 'Two or three proposed names and what the business does', 'You can type these in the chat')]),
    'one-person-company-opc': [
      d('pan', 'Your PAN'), d('aadhaar', 'Your Aadhaar'), d('photo', 'Your passport-size photo'),
      d('addr', 'Your address proof', 'Bank statement or utility bill under two months old'),
      d('nominee', "Nominee's PAN and Aadhaar"),
    ].concat(OFFICE, [d('names', 'Two or three proposed names', 'You can type these in the chat')]),
    'limited-liability-partnership-llp': [
      d('pan', 'PAN of each designated partner'), d('aadhaar', 'Aadhaar of each designated partner'),
      d('photo', 'Photo of each designated partner'),
      d('addr', 'Address proof of each partner', 'Bank statement or utility bill under two months old'),
    ].concat(OFFICE, [d('capital', "Each partner's capital contribution and profit share", 'You can type these in the chat')]),
    'section-8-non-profit-company': PEOPLE.concat(OFFICE, [
      d('objects', 'The non-profit objects of the company'),
      d('projection', 'Estimate of income and expenditure for three years'),
    ]),
    'public-limited-company': PEOPLE.concat(OFFICE, [d('names', 'Proposed names and what the business does')]),
    'producer-company': PEOPLE.concat(OFFICE, [d('members', 'List of producer members with their details')]),
    'indian-subsidiary-of-a-foreign-company': [
      d('parent', 'Certificate of incorporation of the foreign company', 'Notarised or apostilled'),
      d('board', 'Board resolution of the foreign company'),
      d('foreignkyc', 'Passport and address proof of foreign directors', 'Notarised or apostilled'),
    ].concat(PEOPLE.slice(0, 2), OFFICE),
    'partnership-firm-registration': [
      d('pan', 'PAN of each partner'), d('aadhaar', 'Aadhaar of each partner'),
      d('office', 'Business premises proof', 'Rent agreement or ownership document'),
      d('bill', 'Utility bill for the premises'),
      d('capital', "Each partner's capital and profit share", 'You can type these in the chat'),
    ],
    'commencement-of-business': [
      d('bankstmt', 'Bank statement showing the share subscription money received'),
      d('coi', 'Certificate of incorporation'),
      d('auditor', 'Details of the first auditor'),
    ],
    'annual-compliance-plan-company': [
      d('fs', "Audited financial statements and auditor's report"),
      d('share', 'Shareholding and director details, with any changes in the year'),
      d('loans', 'Details of loans, deposits and MSME dues'),
    ],
    'financial-statements-filing': [d('fs', "Audited financial statements and auditor's report"), d('agm', 'Date of the AGM')],
    'annual-return': [d('share', 'Shareholder list with holdings at year end'), d('agm', 'Date of the AGM'), d('meetings', 'Dates of board meetings held in the year')],
    'annual-compliance-plan-llp': [
      d('fs', 'Statement of accounts and solvency for the year'),
      d('partners', 'Partner details and any changes in the year'),
    ],
    'llp-annual-compliance': [
      d('fs', 'Statement of accounts and solvency for the year'),
      d('partners', 'Partner details and any changes in the year'),
    ],
    'director-kyc-and-disclosures': [
      d('pan', 'PAN of the director'), d('aadhaar', 'Aadhaar of the director'),
      d('mobile', 'Mobile number and email for the OTPs', 'You can type these in the chat'),
    ],
    'auditor-appointment-and-resignation': [d('consent', "Auditor's consent and eligibility certificate"), d('meeting', 'Date of the board or general meeting')],
    'director-appointment-or-resignation': [
      d('pan', "New director's PAN"), d('aadhaar', "New director's Aadhaar"),
      d('photo', "New director's photo"), d('addr', "New director's address proof"),
      d('resign', 'Resignation letter with the date', 'Only if a director is leaving'),
      d('meeting', 'Date of the board meeting'),
    ],
    'registered-office-change': [
      d('office', 'New office proof', 'Rent agreement or ownership document'),
      d('bill', 'Utility bill for the new office'),
      d('noc', "Owner's NOC for the new office"),
      d('meeting', 'Date of the board meeting'),
    ],
    'company-name-change': [d('names', 'Proposed new names'), d('moa', 'Current MoA and AoA'), d('meeting', 'Preferred meeting dates')],
    'increase-in-authorised-capital': [
      d('moa', 'Current MoA and AoA'),
      d('capital', 'Present and proposed authorised capital', 'You can type this in the chat'),
      d('meeting', "Preferred dates for the board and shareholders' meetings"),
    ],
    'share-allotment': [
      d('allottees', 'List of allottees with PAN, address and number of shares'),
      d('valuation', 'Valuation report', 'If shares are issued at a premium or to a foreign investor'),
      d('bankstmt', 'Bank statement showing the share money received'),
    ],
    'share-transfer-and-transmission': [d('sh4', 'Signed share transfer deed (SH-4)'), d('cert', 'Original share certificates'), d('pan', 'PAN of the buyer and seller')],
    'charges-for-loans': [d('sanction', 'Loan sanction letter'), d('security', 'Security or hypothecation documents')],
    'llp-changes': [d('pan', "Incoming partner's PAN and Aadhaar"), d('agreement', 'Current LLP agreement'), d('resign', 'Resignation letter if a partner is leaving')],
    'foreign-investment-reporting': [
      d('firc', 'FIRC or bank KYC report for the money received'),
      d('investor', "Investor's KYC"),
      d('valuation', 'Valuation report'),
      d('share', 'Existing shareholding pattern'),
    ],
    'annual-fla-return': [d('fs', 'Audited financial statements'), d('share', 'Foreign shareholding details')],
    'overdue-filings': [
      d('fs', 'Audited financial statements for each pending year'),
      d('share', 'Director and shareholder details for each year'),
      d('notices', 'Any notices received from the ROC'),
    ],
    'din-re-activation-and-disqualification': [d('pan', 'PAN of the director'), d('aadhaar', 'Aadhaar of the director'), d('company', 'Name and CIN of the companies involved')],
    'strike-off-of-a-company': [
      d('soa', 'Statement of accounts not older than 30 days, certified by a CA'),
      d('bankclose', 'Bank account closure letter'),
      d('pan', 'PAN of each director'),
    ],
    'llp-closure': [d('soa', 'Statement of accounts certified by a CA'), d('bankclose', 'Bank account closure letter'), d('pan', 'PAN of each partner')],
    'gst-registration': [
      d('pan', 'PAN of the business'),
      d('owners', 'PAN, Aadhaar and photo of the owners or directors'),
      d('office', 'Business premises proof', 'Rent agreement or ownership document'),
      d('bill', 'Utility bill for the premises'),
      d('bank', 'Cancelled cheque or bank statement'),
      d('coi', 'Certificate of incorporation or partnership deed', 'For a company, LLP or firm'),
    ],
    'gst-returns': [d('sales', 'Sales invoices or sales register for the period'), d('purchases', 'Purchase invoices for the period'), d('gstin', 'GSTIN of the business')],
    'gst-annual-return': [d('returns', 'GSTR-1 and GSTR-3B for the year'), d('fs', 'Financial statements for the year')],
    'lut-for-exports': [d('gstin', 'GSTIN of the business'), d('signatory', 'Name of the authorised signatory')],
    'company-and-llp-income-tax-returns': [d('fs', 'Audited financial statements'), d('ais', 'Form 26AS and AIS'), d('taxaudit', 'Tax audit report', 'If a tax audit applies')],
    'individual-and-nri-returns': [
      d('form16', 'Form 16 or 16A'), d('ais', 'AIS and Form 26AS'),
      d('bank', 'Bank interest, rent and capital gains statements'),
      d('travel', 'Passport travel dates for the year', 'For NRIs, to work out residential status'),
    ],
    'income-tax-notices': [d('notice', 'The notice received'), d('ais', 'AIS and Form 26AS'), d('itr', 'The return the notice relates to')],
    'msme-udyam-registration': [d('aadhaar', 'Aadhaar of the owner or authorised signatory'), d('pan', 'PAN of the business'), d('bank', 'Bank account details')],
    'import-export-code-iec': [d('pan', 'PAN of the business'), d('bank', 'Cancelled cheque or bank certificate'), d('office', 'Business address proof')],
    'fssai-registration-and-licences': [d('owners', 'Photo ID of the owner or directors'), d('office', 'Premises proof'), d('foods', 'List of food products', 'You can type it in the chat')],
    'startup-india-recognition': [d('coi', 'Certificate of incorporation'), d('pitch', 'Short note or deck on what makes the business innovative')],
    'digital-signature-certificate': [d('pan', 'PAN'), d('aadhaar', 'Aadhaar'), d('photo', 'Photo')],
    'shops-and-establishments-registration': [d('pan', 'PAN of the business and owner'), d('office', 'Premises proof'), d('photo', 'Photo of the premises with the name board')],
    'ghmc-trade-licence': [d('pan', 'PAN of the business'), d('office', 'Premises proof and property tax receipt'), d('photo', 'Photo of the premises')],
    'trademark-search-and-application': [
      d('logo', 'The brand name or logo', 'A clear image if it is a logo'),
      d('goods', 'Goods or services the brand is used for', 'You can type these in the chat'),
      d('user', 'Date of first use, if already in use'),
      d('msme', 'Udyam certificate', 'If you have one; it lowers the government fee'),
    ],
    'examination-report-reply-and-hearing': [d('report', 'The examination report'), d('use', 'Proof of use, such as invoices or ads')],
    'renewal-and-assignment': [d('cert', 'Registration certificate'), d('deed', 'Assignment deed', 'Only for an assignment')],
    'copyright-registration': [d('work', 'Copy of the work'), d('author', "Author's ID and address")],
  };

  var CAT_DOCS = {
    register: PEOPLE.concat(OFFICE),
    annual: [d('fs', 'Financial statements for the year'), d('share', 'Shareholder and director details')],
    changes: CO.concat([d('meeting', 'Date of the board meeting')]),
    fema: [d('fs', 'Latest financial statements'), d('share', 'Shareholding pattern'), d('bankdocs', 'Bank documents for the money received or sent')],
    exit: CO.concat([d('fs', 'Latest financial statements')]),
    tax: [d('pan', 'PAN'), d('fs', 'Accounts or statements for the period')],
    licences: [d('pan', 'PAN of the business'), d('office', 'Premises proof')],
    telangana: [d('pan', 'PAN of the business and owner'), d('office', 'Premises proof')],
    ip: [d('work', 'The mark, work or design')],
    legal: [d('brief', 'A short note of what you need', 'You can type it in the chat'), d('drafts', 'Any existing drafts or agreements')],
  };

  function s(k, label) { return { k: k, label: label }; }
  var STEPS = {
    'private-limited-company': [s('docs', 'Documents checked'), s('name', 'Name approved'), s('drafts', 'MoA, AoA and forms ready to sign'), s('filed', 'SPICe+ filed with MCA'), s('coi', 'Certificate of incorporation issued'), s('pan', 'PAN and TAN received')],
    'one-person-company-opc': [s('docs', 'Documents checked'), s('name', 'Name approved'), s('drafts', 'MoA, AoA and forms ready to sign'), s('filed', 'SPICe+ filed with MCA'), s('coi', 'Certificate of incorporation issued'), s('pan', 'PAN and TAN received')],
    'section-8-non-profit-company': [s('docs', 'Documents checked'), s('name', 'Name approved'), s('drafts', 'MoA, AoA and forms ready to sign'), s('filed', 'SPICe+ filed with MCA'), s('coi', 'Certificate of incorporation issued'), s('pan', 'PAN and TAN received')],
    'limited-liability-partnership-llp': [s('docs', 'Documents checked'), s('name', 'Name approved'), s('filed', 'FiLLiP filed with MCA'), s('coi', 'Certificate of incorporation issued'), s('agreement', 'LLP agreement drafted'), s('form3', 'LLP agreement filed (Form 3)')],
    'gst-registration': [s('docs', 'Documents checked'), s('filed', 'Application filed'), s('arn', 'ARN generated'), s('query', 'Department query answered, if any'), s('gstin', 'GSTIN issued')],
    'trademark-search-and-application': [s('search', 'Search done'), s('drafts', 'Application ready to sign'), s('filed', 'Application filed'), s('number', 'Application number issued')],
    'annual-compliance-plan-company': [s('docs', 'Documents checked'), s('drafts', "Board's report and notices drafted"), s('agm', 'AGM held'), s('aoc4', 'AOC-4 filed'), s('mgt7', 'MGT-7 filed')],
  };
  var GENERIC_STEPS = [s('docs', 'Documents checked'), s('drafts', 'Drafts ready'), s('signed', 'Signed by you'), s('filed', 'Filed with the authority'), s('approved', 'Approved')];

  function forService(slug, cat) {
    return {
      docs: DOCS[slug] || CAT_DOCS[cat] || [d('docs', 'Documents your expert asks for in the chat')],
      steps: STEPS[slug] || GENERIC_STEPS,
    };
  }
  return { forService: forService };
});
