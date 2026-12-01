// Runs in front of the hosted page: turns automated downloaders away, and hands the key for the scrambled
// pictures to the page itself. The key is the project's ATLAS_KEY secret and is never in this repository.
const BOTS = /__BOTS__/i;
const ANY = /bot|crawl|spider|slurp|scrap|preview|fetch|headless|phantom|selenium|puppeteer|playwright/i;
const no = (text, status = 403) => new Response(text, { status, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, noai, noimageai' } });
export default {
  async fetch(req, env) {
    const url = new URL(req.url), ua = req.headers.get('user-agent') ?? '', h = (n) => req.headers.get(n);
    if (!ua || BOTS.test(ua)) return no('Automated downloading is not allowed here. See /robots.txt.');
    if (!['/', '/index.html', '/k'].includes(url.pathname)) return no('Not found', 404); // where files used to be
    if (url.pathname !== '/k') return env.ASSETS.fetch(req);
    const site = h('sec-fetch-site'); // older browsers don't send it
    if (req.method !== 'GET' || ANY.test(ua) || h('x-atlas') !== '1' || (site && site !== 'same-origin') || (!site && !/Mozilla\/5\.0 .*(Safari|Firefox)\//.test(ua))) return no('Not available.');
    if (!env.ATLAS_KEY) return no('The key is not set up.', 500);
    return new Response(env.ATLAS_KEY, { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, noai, noimageai', 'cross-origin-resource-policy': 'same-origin' } });
  },
};
