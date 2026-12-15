// Sthapna Setu: the registrations and licences that checked providers can be listed for,
// and the states and union territories of India. Shared by the pages and the API.
(function (root) {
  var STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
    'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand',
    'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
    'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

  // level: 'india' = central and online, one provider can serve every state;
  //        'state' = each state's own law or office, providers are listed per state;
  //        'city'  = municipal licence, providers are listed per state and city.
  var SERVICES = [
    { key: 'gst-registration', name: 'GST registration', level: 'india',
      issuer: 'GST portal (central law; one GSTIN for each state you operate in)',
      blurb: 'New GST registration for a proprietor, firm, LLP or company, done online with Aadhaar authentication. Udyam registration can be added at no charge.',
      docs: ['PAN of the business and of the proprietor, partners or directors', 'Aadhaar of the authorised signatory (for authentication)', 'Proof of the principal place of business (rent agreement, electricity bill or ownership document)', 'Photograph of the proprietor, partners or directors', 'Bank account details', 'Registration certificate of the firm, LLP or company, where there is one'] },
    { key: 'epf-esic-registration', name: 'EPF and ESIC registration', level: 'india',
      issuer: 'EPFO and ESIC (now under the Code on Social Security)',
      blurb: 'Employer registration with EPFO and ESIC once your business reaches the employee count that requires it, done online.',
      docs: ['PAN of the business', 'Registration certificate of the business', 'Address proof of the business', 'Details of the employer and employees', 'Bank account details', 'Digital signature of the authorised signatory, where needed'] },
    { key: 'fssai-registration', name: 'FSSAI registration and state licence', level: 'state',
      issuer: 'State food safety authority, through FoSCoS (central law, issued by the state)',
      blurb: 'Basic FSSAI registration for small food businesses, or a state licence for larger ones, under your state\'s food safety office.',
      docs: ['Photo ID of the food business operator', 'Proof of the premises', 'List of food products', 'Layout of the premises (state licence)', 'Water test report, where asked (state licence)'] },
    { key: 'shops-establishments', name: 'Shops and establishments registration', level: 'state',
      issuer: 'State labour department, under that state\'s own Shops and Establishments Act',
      blurb: 'Registration of a shop, office or commercial establishment under your state\'s Act. Forms, fees and renewal differ from state to state.',
      docs: ['Photo ID and address proof of the owner', 'Proof of the premises', 'Number of employees', 'Business registration certificate, where there is one'] },
    { key: 'professional-tax', name: 'Professional tax registration', level: 'state',
      issuer: 'State professional tax office (only in states that levy professional tax)',
      blurb: 'Employer and business registration for professional tax, in states that levy it. The provider confirms whether it applies in your state.',
      docs: ['PAN of the business', 'Registration certificate of the business', 'Address proof of the business', 'Details of employees and salaries', 'Bank account details'] },
    { key: 'trade-licence', name: 'Trade licence', level: 'city',
      issuer: 'City municipal corporation or local body (for example GHMC, BBMP, PMC)',
      blurb: 'Trade licence from your city corporation for running a business from a premises, including any local inspection.',
      docs: ['Photo ID of the owner', 'Proof of the premises and property tax receipt', 'Consent of the owner, if rented', 'Business registration certificate, where there is one'] },
    { key: 'iec-registration', name: 'Import Export Code (IEC)', level: 'india',
      issuer: 'DGFT (Directorate General of Foreign Trade), online',
      blurb: 'Import Export Code for a proprietor, firm, LLP or company that imports or exports goods or services, issued online by DGFT and updated once a year.',
      docs: ['PAN of the business', 'Aadhaar or PAN of the proprietor, partners or directors', 'Proof of the business address', 'Cancelled cheque or bank certificate of the business account', 'Registration certificate of the firm, LLP or company, where there is one'] },
    { key: 'drug-licence', name: 'Drug licence (retail and wholesale)', level: 'state',
      issuer: 'State Drugs Control department, under the Drugs and Cosmetics Act (central law, issued by the state)',
      blurb: 'Licence to sell medicines, retail or wholesale, from your premises. Retail sale needs a registered pharmacist on staff; wholesale needs a qualified person. The provider prepares and files the application for you.',
      docs: ['Proof of the premises and its layout plan', 'Photo ID and address proof of the proprietor, partners or directors', 'Registration certificate and appointment letter of the pharmacist or qualified person', 'Details of the cold storage (refrigerator), where needed', 'Affidavits and declarations in the state\'s format'] },
    { key: 'labour-licences', name: 'Labour registration, contractor licence and BOCW', level: 'state',
      issuer: 'State labour department, under the Occupational Safety, Health and Working Conditions Code, 2020 and your state\'s rules (BOCW cess with the state welfare board)',
      blurb: 'Registration of your establishment, the contractor licence for 50 or more contract workers, and building and construction (BOCW) registration and cess. These replaced the old Contract Labour and BOCW Act registrations; forms follow your state\'s rules.',
      docs: ['PAN and registration certificate of the business', 'Address proof of the establishment or work site', 'Number of workers and contract workers, with contractor details', 'Work order or contract (for a contractor licence)', 'Estimated cost of construction (for BOCW cess)'] },
    { key: 'pollution-consent', name: 'Pollution consent (CTE and CTO)', level: 'state',
      issuer: 'State Pollution Control Board, under the Water Act and Air Act',
      blurb: 'Consent to Establish before you set up, and Consent to Operate before you start, for factories, hospitals, hotels and many workshops. Your category (red, orange, green or white) decides what is needed.',
      docs: ['Proof of the site and its layout plan', 'Details of the process, raw materials and products', 'Water use and waste water details', 'Details of air emissions and pollution control equipment', 'Registration certificate of the business'] },
    { key: 'peso-licence', name: 'PESO licence', level: 'state',
      issuer: 'PESO (Petroleum and Explosives Safety Organisation), through its regional offices',
      blurb: 'Licences to store petroleum products, gas cylinders, CNG or explosives, under the Petroleum Act and the Explosives Act. Site plans are drawn to PESO\'s format, and PESO inspects before granting.',
      docs: ['Site plan and layout drawings to PESO format', 'Proof of ownership or lease of the site', 'NOC from the District Magistrate, where needed', 'Details of the storage quantity and tanks or cylinders', 'Photo ID of the applicant'] },
    { key: 'fire-noc', name: 'Fire NOC', level: 'state',
      issuer: 'State fire and emergency services (in some cities, the city fire department)',
      blurb: 'Fire safety no-objection certificate for hotels, hospitals, schools, factories, shops and offices above the size your state sets, with an inspection of fire safety equipment.',
      docs: ['Building plan and occupancy details', 'Proof of the premises', 'Details of fire safety equipment installed', 'Photo ID of the owner or occupier'] },
    { key: 'agri-input-licence', name: 'Seed, fertiliser and pesticide dealer licence', level: 'state',
      issuer: 'State agriculture department, under the Seeds (Control) Order, 1983, the Fertiliser (Control) Order, 1985 and the Insecticides Act, 1968 (central law, issued by the state)',
      blurb: 'Licences to sell seeds, fertilisers and pesticides from a shop or godown, retail or wholesale. Each product type needs its own licence, and fertiliser and pesticide dealers usually need a qualification in agriculture or a recognised dealer course.',
      docs: ['Photo ID and address proof of the proprietor, partners or directors', 'Proof of the shop and godown, with a site plan', 'Principal or source certificates from the companies whose products you will sell', 'Qualification certificate of the dealer or the person in charge (fertiliser and pesticide)', 'Registration certificate of the business, where there is one'] },
    { key: 'legal-metrology', name: 'Legal Metrology registration and licence', level: 'state',
      issuer: 'State Controller of Legal Metrology for packers, dealers and repairers; the Director of Legal Metrology, Government of India, for importers',
      blurb: 'Registration for manufacturers, packers and importers of pre-packed goods under the Legal Metrology (Packaged Commodities) Rules, 2011, and licences for dealers and repairers of weighing and measuring instruments.',
      docs: ['PAN and registration certificate of the business', 'Proof of the premises', 'List of products and pack sizes', 'Sample label showing the declarations', 'IEC (for importers)', 'Details of the instruments you sell or repair (dealer or repairer licence)'] },
    { key: 'epr-registration', name: 'EPR registration (plastic, e-waste, batteries)', level: 'india',
      issuer: 'Central Pollution Control Board, through its online EPR portals',
      blurb: 'Extended Producer Responsibility registration for producers, importers and brand owners who put plastic packaging, electronic goods or batteries on the Indian market, with yearly targets and returns.',
      docs: ['PAN, GSTIN and registration certificate of the business', 'IEC (for importers)', 'Details of products and the quantities placed on the market', 'Consent to establish and operate from the state pollution board (for manufacturers)', 'Authorised signatory details'] },
    { key: 'rcmc-registration', name: 'RCMC (export promotion council membership)', level: 'india',
      issuer: 'Export promotion councils, commodity boards and FIEO, applied for through the DGFT portal',
      blurb: 'Registration-cum-Membership Certificate from the export promotion council for your product, needed to claim benefits under the Foreign Trade Policy. It follows your IEC.',
      docs: ['Import Export Code (IEC)', 'PAN and GSTIN of the business', 'Registration certificate of the business', 'Bank certificate or cancelled cheque', 'Details of your exports or planned exports'] },
    { key: 'factory-licence', name: 'Factory licence', level: 'state',
      issuer: 'State Inspectorate or Directorate of Factories, under the Occupational Safety, Health and Working Conditions Code, 2020 and your state\'s rules (earlier the Factories Act, 1948)',
      blurb: 'Licence to run a factory, usually with approval of the factory building plan first. Plan approval needs drawings and a stability certificate from licensed engineers; the provider prepares and files the applications.',
      docs: ['Factory building plan and site plan', 'Building stability certificate from a licensed engineer', 'List of machinery and the power used', 'Number of workers', 'Proof of ownership or lease of the premises', 'Consent from the state pollution board and fire NOC, where needed'] },
    { key: 'clinical-establishment', name: 'Clinical establishment registration', level: 'state',
      issuer: 'State or district health authority, under the Clinical Establishments Act, 2010 in states that adopted it, or the state\'s own law',
      blurb: 'Registration of clinics, diagnostic centres, labs, nursing homes and hospitals with the health authority, provisional first and permanent later in many states. The doctors and staff hold their own professional registrations; the provider files the establishment\'s application.',
      docs: ['Proof of the premises', 'Qualification and council registration of the doctors and staff', 'List of services, equipment and staff', 'Biomedical waste authorisation or agreement with a waste facility', 'Fire NOC, where needed', 'Photo ID of the owner'] },
  ];

  var LEVEL_NAME = { india: 'All India, online', state: 'State by state', city: 'City by city' };
  var CHECKS = [
    { key: 'identity', name: 'Identity checked (PAN, photo ID, video call)' },
    { key: 'business', name: 'Business checked (GSTIN if any, office address)' },
    { key: 'track_record', name: 'Three past customers called, sample certificates seen' },
    { key: 'not_member', name: 'Not a CA, CS, CMA or advocate' },
    { key: 'test_job', name: 'Test job done and scored' },
    { key: 'agreement', name: 'Provider agreement signed' },
  ];

  function service(key) { for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].key === key) return SERVICES[i]; return null; }
  function stateOk(s) { return STATES.indexOf(s) !== -1; }

  var api = { STATES: STATES, SERVICES: SERVICES, LEVEL_NAME: LEVEL_NAME, CHECKS: CHECKS, service: service, stateOk: stateOk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SETU = api;
})(this);
