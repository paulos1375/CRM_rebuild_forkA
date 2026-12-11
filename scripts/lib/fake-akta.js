// A fake akta.pro for the browser test of the AKTA profile (spec/13, Tests). It answers the two endpoints the
// application uses, on this machine, with the shapes of akta.pro's documentation, so no real credits are ever spent.
//
//   const { startFakeAkta } = require('./lib/fake-akta');
//   const fake = await startFakeAkta(4011);   // the dev server runs with AKTA_BASE_URL=http://localhost:4011/api
//   fake.calls                                // every request that reached it
//   fake.failEnrichment(2, 503)               // the next two paid requests answer 503
//   fake.delayEnrichment(500)                 // paid requests take 500 ms (to start several at the same moment)
//   await fake.stop();
//
// The key it accepts is "fake-key": start the dev server with AKTA_API_KEY=fake-key.
const http = require('http');

const KEY = 'fake-key';

const COMPANIES = {
  // The real search is fuzzy: a domain also finds similar companies, and the app has to pick the exact one.
  'canva.com': [
    { uuid: 'FAKE-CANVA', name: 'Canva', website: 'https://www.canva.com', product_category: 'Visual Design Software', company_status: 'private' },
    { uuid: 'FAKE-CANVAS-PRIME', name: 'Canvas Prime', website: 'https://www.canvas.vc', product_category: 'Venture Capital', company_status: 'private' },
    { uuid: 'FAKE-CAVA', name: 'CAVA', website: 'https://cava.com', product_category: 'Restaurants', company_status: 'public' },
  ],
  'small.example': [{ uuid: 'FAKE-SMALL', name: 'Small Example BV', website: 'https://small.example', product_category: 'Consulting', company_status: 'private' }],
  'two.example': [
    { uuid: 'FAKE-TWO-A', name: 'Two Example', website: 'https://two.example', product_category: 'Software', company_status: 'private' },
    { uuid: 'FAKE-TWO-B', name: 'Two Example Holding', website: 'https://www.two.example/holding', product_category: 'Holding', company_status: 'public' },
  ],
  canvas: [
    { uuid: 'FAKE-CANVAS-1', name: 'Canvas', website: 'https://canvas.example', product_category: 'Education software', company_status: 'private' },
    { uuid: 'FAKE-CANVAS-2', name: 'Canvas Group', website: 'https://canvasgroup.example', product_category: 'Art supplies', company_status: 'public' },
    { uuid: 'FAKE-CANVAS-3', name: 'Canvas Labs', website: null, product_category: 'Research', company_status: 'unknown' },
  ],
};

const REDIRECTS = { '/api/v1/company/search': '/api/v1/company/search/', '/api/v1/company/enrichment': '/api/v1/company/enrichment/' };

const item = (extra = {}) => ({ description: 'Sample text made up by the fake akta.pro. The real service returns a sentence about the company here.', source: ['https://example.com/source'], ...extra });
const type = (code, label) => ({ code, label });

function profile(uuid) {
  const base = {
    uuid,
    firmographic: {
      name: 'Canva', legal_name: 'Canva Pty Ltd', website: 'https://www.canva.com', company_type: type('private', 'Private'), founded_year: 2013,
      company_description: 'A long description of the company.', company_description_short: 'A short description.',
      operating_status: type('operating', 'Operating'), ownership_category: type('venture_growth_investor_backed', 'Venture Growth Investor Backed'), headcount_range: '1001-5000',
    },
    business_model: {
      gtm_type: type('b2b_b2c', 'B2B and B2C'), offering_type: type('software', 'Software'),
      gtm_motion: [item({ type: type('product_led_growth', 'Product Led Growth') }), item({ type: type('enterprise_field_sales', 'Enterprise Field Sales') }), item({ type: type('community_led', 'Community Led') }), item({ type: type('partner', 'Partner') })],
      revenue_model: [item({ title: 'Pro subscription', type: type('subscription', 'Subscription') })],
      marketing_channels: [item({ title: 'Social media', stage: type('awareness', 'Awareness'), type: type('social', 'Social') })],
      distribution_channels: [item({ title: 'Web', scope: 'Global', target_buyer: type('smb', 'SMB'), type: type('direct', 'Direct') })],
      pricing_details: [item({ model: type('seat', 'Per seat'), billing_cadence: type('monthly', 'Monthly'), notes: 'Free tier available.' })],
      cost_components: ['Cloud hosting', 'Staff'],
    },
    company_assessment: {
      market_position: 'A leading position in its market.',
      strengths: [item({ headline: 'Brand', details: 'A strong brand.' }), item({ headline: 'Product', details: 'Easy to use.' }), item({ headline: 'Network', details: 'Many users.' }), item({ headline: 'Fourth strength', details: 'Hidden until Show all.' })],
      weakness: [item({ headline: 'Dependence', details: 'On a few channels.' })],
      competitive_moat: [{ details: 'Network effects.', type: type('network_effects', 'Network Effects') }],
      key_risks: [item({ headline: 'Competition', details: 'Large rivals.' })],
      key_highlights: [item({ headline: 'Growth', details: 'Fast growth.' })],
      customer_concentration: { details: 'Many small customers.', classification: type('Low', 'Low') },
      peers: [{ name: 'Adobe', description: 'A rival.', type: type('direct', 'Direct') }],
    },
    industry: {
      keyword: ['design', 'visual'],
      industry: [
        { code: 'HDABAAAD', label: 'Managed Application Platforms (App PaaS & Runtime Services)', is_primary: true },
        { code: 'HDAEAHAF', label: 'Digital Process Automation (DPA) & Orchestration Suites', is_primary: false },
      ],
      naics: [{ code: '511210', label: 'Software Publishers' }], sic: [{ code: '7372', label: 'Prepackaged Software' }], product_category: 'Visual Design Software',
    },
    location: {
      hq: { city: 'Sydney', country: 'AUS', region: 'Oceania' }, market_served: { is_global: true },
      offices: [item({ city: 'Sydney', country: 'AUS', type: type('headquarters', 'Headquarters') }), item({ city: 'Manila', country: 'PHL', type: type('office', 'Office') })],
    },
    technology: {
      is_technology_focussed: true, core_technology: 'A web application.',
      api_detail: { description: 'A public API.', docs_url: 'https://example.com/docs', has_api: true, has_mcp: false },
      integration: [item({ title: 'Slack', type: type('collaboration', 'Collaboration') })],
      ai_capability: [item({ type: type('generative', 'Generative') })], ai_maturity: { label: 'Unknown' },
      app_detail: { has_app: true, app_url: [{ platform: 'appstore', url: 'https://example.com/app' }] },
      feature: [item({ title: 'Templates', differentiator: type('high', 'High') })],
    },
  };
  if (uuid === 'FAKE-SMALL') {
    base.firmographic = { name: 'Small Example BV', website: 'https://small.example', headcount_range: '11-50' };
    base.business_model = {};
    base.location = { hq: { city: 'Amsterdam', country: 'NLD', region: 'Europe' } };
    base.industry = { industry: [{ code: 'CNSAAAAA', label: 'IT Consulting', is_primary: true }] };
  }
  return base;
}

/** Starts the fake on a port and returns the handle described at the top of this file. */
function startFakeAkta(port) {
  const calls = [];
  let failures = [];
  let delay = 0;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'https://fake.invalid');
    const send = (status, body) => {
      res.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    calls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), hasKey: req.headers['x-api-key'] === KEY });
    // Like the real service: an address without the closing slash is answered with a redirect. The target is a fixed
    // address from this list and never built from the request; the application refuses redirects, so it is not followed.
    if (!url.pathname.endsWith('/')) {
      res.writeHead(307, { location: REDIRECTS[url.pathname] || '/api/v1/' });
      return res.end();
    }
    if (req.headers['x-api-key'] !== KEY) return send(401, { error: 'Unauthorized' });
    if (url.pathname === '/api/v1/company/search/') {
      // A scratch company is named ZZ ...; the fake knows the name without that prefix.
      const query = (url.searchParams.get('query') || '').toLowerCase().replace(/^zz\s+/, '');
      if (!query) return send(400, { error: 'query is required' });
      if (query.includes('ratelimit')) return send(429, { error: 'Rate limited' });
      if (query === 'broken.example') return send(500, { error: 'Server error' });
      const found = COMPANIES[query];
      if (!found) return send(204);
      return send(200, { data: found, count: found.length, credits_consumed: 0 });
    }
    if (url.pathname === '/api/v1/company/enrichment/') {
      if (failures.length > 0) return send(failures.shift(), { error: 'Failure on purpose' });
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      const company = url.searchParams.get('company') || '';
      if (!company.startsWith('FAKE-')) return send(400, { error: 'invalid company identifier' });
      const wanted = (url.searchParams.get('sections') || '').split(',');
      const full = profile(company);
      const data = { uuid: company };
      for (const s of wanted) if (full[s] !== undefined) data[s] = full[s];
      return send(200, { status: 'success', data, count: wanted.length, credits_consumed: 9.5 });
    }
    return send(404, { error: 'Not found' });
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () =>
      resolve({
        calls,
        enrichmentCalls: () => calls.filter((c) => c.path.endsWith('/enrichment/')),
        searchCalls: () => calls.filter((c) => c.path.endsWith('/search/')),
        failEnrichment(times, status) { failures = Array.from({ length: times }, () => status); },
        delayEnrichment(ms) { delay = ms; },
        reset() { calls.length = 0; failures = []; delay = 0; },
        stop: () => new Promise((r) => server.close(() => r())),
      }),
    );
  });
}

module.exports = { startFakeAkta, KEY };
