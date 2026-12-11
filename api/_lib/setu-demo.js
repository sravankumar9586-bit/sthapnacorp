// Sample data for Sthapna Setu previews. Preview deployments share the production database,
// so they never read or write it for Setu: they show this sample data and send no email.
const D = (n) => new Date(Date.now() - n * 86400000).toISOString();

const PROVIDERS = [
  { id: 1, slug: 'sample-kaveri-filings', business_name: 'Kaveri Filings (sample)', city: 'Bengaluru', state: 'Karnataka',
    about: 'Sample provider for the preview. GST and shop registrations for small shops, cafes and home businesses. Kannada, English and Hindi.',
    address: '12 Sample Road, Jayanagar, Bengaluru 560041', customer_care: '00000000001 (sample)', gstin: '29AAAAA0000A1Z5', checked_on: D(20), rating: 4.8, ratings: 23, done: 31,
    coverage: [['gst-registration', 'Karnataka', ''], ['shops-establishments', 'Karnataka', ''], ['trade-licence', 'Karnataka', 'Bengaluru'], ['fssai-registration', 'Karnataka', '']] },
  { id: 2, slug: 'sample-charminar-registrations', business_name: 'Charminar Registrations (sample)', city: 'Hyderabad', state: 'Telangana',
    about: 'Sample provider for the preview. Trade licence, FSSAI and labour registrations for shops and restaurants. Telugu, Urdu and English.',
    address: '4-5 Sample Lane, Abids, Hyderabad 500001', customer_care: '00000000002 (sample)', gstin: '', checked_on: D(35), rating: 4.6, ratings: 17, done: 22,
    coverage: [['trade-licence', 'Telangana', 'Hyderabad'], ['fssai-registration', 'Telangana', ''], ['shops-establishments', 'Telangana', ''], ['professional-tax', 'Telangana', ''], ['gst-registration', 'Telangana', '']] },
  { id: 3, slug: 'sample-marine-drive-desk', business_name: 'Marine Drive Business Desk (sample)', city: 'Mumbai', state: 'Maharashtra',
    about: 'Sample provider for the preview. Gumasta (shop act), professional tax and EPF/ESIC registrations. Marathi, Hindi and English.',
    address: '88 Sample Chambers, Fort, Mumbai 400001', customer_care: '00000000003 (sample)', gstin: '27AAAAA0000A1Z3', checked_on: D(12), rating: 4.4, ratings: 9, done: 12,
    coverage: [['shops-establishments', 'Maharashtra', ''], ['professional-tax', 'Maharashtra', ''], ['epf-esic-registration', 'Maharashtra', ''], ['gst-registration', 'Maharashtra', '']] },
  { id: 4, slug: 'sample-online-gst-help', business_name: 'Online GST Help (sample)', city: 'Jaipur', state: 'Rajasthan',
    about: 'Sample provider for the preview. Online GST and EPF/ESIC registrations for businesses anywhere in India. Hindi and English.',
    address: '7 Sample Market, C-Scheme, Jaipur 302001', customer_care: '00000000004 (sample)', gstin: '08AAAAA0000A1Z1', checked_on: D(5), rating: null, ratings: 0, done: 0,
    coverage: [['gst-registration', '*', ''], ['epf-esic-registration', '*', '']] },
];

const REVIEWS = {
  1: [{ rating: 5, review: 'GST number came in nine days. They told me exactly which documents to upload.', name: 'Ravi K.', at: D(14), service: 'gst-registration', reply: 'Thank you, glad it went smoothly.' },
      { rating: 4, review: 'Shop registration done. One extra visit needed for the rent agreement.', name: 'Meena S.', at: D(40), service: 'shops-establishments', reply: null }],
  2: [{ rating: 5, review: 'Trade licence for my tiffin centre handled well, including the inspection.', name: 'Anwar M.', at: D(9), service: 'trade-licence', reply: null }],
  3: [{ rating: 4, review: 'Clear quote, no surprises.', name: 'Pooja D.', at: D(21), service: 'professional-tax', reply: null }],
  4: [],
};

const QUOTE = { fee: 1500, govt_fee: 0, gst_pct: 18, gst: 270, total: 1770, days: '7 to 10 working days',
  includes: 'Application filing on the GST portal, follow-up on any clarification notice, and the GST certificate.', excludes: 'Monthly GST returns.', valid_until: D(-7).slice(0, 10) };

function request(token) {
  const base = { ref: 'SETU-DEMO1', service: 'gst-registration', state: 'Karnataka', city: 'Bengaluru', name: 'Sample customer', details: 'Home bakery, selling online. Need GST registration.',
    created_at: D(3), provider: { business_name: PROVIDERS[0].business_name, slug: PROVIDERS[0].slug, city: 'Bengaluru', state: 'Karnataka', customer_care: PROVIDERS[0].customer_care, address: PROVIDERS[0].address, gstin: PROVIDERS[0].gstin } };
  const t = String(token || '');
  if (t === 'demo-new') return { ...base, status: 'new', quote: null };
  if (t === 'demo-accepted') return { ...base, status: 'accepted', quote: QUOTE, quoted_at: D(2), accepted_at: D(1) };
  if (t === 'demo-delivered') return { ...base, status: 'delivered', quote: QUOTE, quoted_at: D(2), accepted_at: D(1), delivered_at: D(0) };
  if (t === 'demo-done') return { ...base, status: 'done', quote: QUOTE, quoted_at: D(2), accepted_at: D(1), delivered_at: D(0), done_at: D(0), rating: 5, review: 'Quick and clear.' };
  return { ...base, status: 'quoted', quote: QUOTE, quoted_at: D(1) };
}

const PARTNER = { business_name: PROVIDERS[0].business_name, status: 'listed', fee_per_job: 300,
  jobs: [
    { ref: 'SETU-DEMO1', service: 'gst-registration', state: 'Karnataka', city: 'Bengaluru', status: 'new', created_at: D(0), name: 'Sample customer', details: 'Home bakery, selling online. Need GST registration.' },
    { ref: 'SETU-DEMO2', service: 'shops-establishments', state: 'Karnataka', city: 'Bengaluru', status: 'accepted', created_at: D(4), name: 'Second sample', mobile: '00000000010 (sample)', email: 'customer@example.com', details: 'Small office, 3 staff.', quote: QUOTE },
  ] };

const ADMIN = {
  providers: [
    { id: 11, business_name: 'Sample applicant (pending)', contact_name: 'Applicant', email: 'applicant@example.com', mobile: '00000000020 (sample)', city: 'Pune', state: 'Maharashtra', status: 'pending', checks: {}, requested: [{ service: 'shops-establishments', state: 'Maharashtra', city: '' }], is_member: false, created_at: D(1), fee_per_job: null, coverage: [] },
    ...PROVIDERS.map((p) => ({ id: p.id, business_name: p.business_name, contact_name: 'Sample contact', email: 'provider@example.com', mobile: p.customer_care, city: p.city, state: p.state, status: 'listed',
      checks: { identity: true, business: true, track_record: true, not_member: true, test_job: true, agreement: true }, requested: [], is_member: false, created_at: p.checked_on, fee_per_job: 300,
      coverage: p.coverage.map((c) => ({ service: c[0], state: c[1], city: c[2] })), rating: p.rating, done: p.done })),
  ],
  requests: [{ ref: 'SETU-DEMO1', service: 'gst-registration', state: 'Karnataka', city: 'Bengaluru', status: 'quoted', business_name: PROVIDERS[0].business_name, name: 'Sample customer', created_at: D(3), fee_due: null }],
  complaints: [{ ticket: 'SETU-C-DEMO', name: 'Sample complainant', ref: 'SETU-DEMO1', text: 'Provider has not replied for two days.', status: 'open', created_at: D(1), ack_at: null, resolved_at: null }],
};

module.exports = { PROVIDERS, REVIEWS, QUOTE, request, PARTNER, ADMIN };
