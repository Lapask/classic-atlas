// The files a hosted copy has besides the page: robots.txt, ai.txt, headers and the worker.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const AI = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "Claude-User", "Claude-SearchBot", "anthropic-ai", "CCBot", "PerplexityBot", "Perplexity-User", "Bytespider", "TikTokSpider", "Amazonbot", "meta-externalagent", "meta-externalfetcher", "FacebookBot", "Diffbot", "cohere-ai", "cohere-training-data-crawler", "YouBot", "Timpibot", "ImagesiftBot", "omgili", "omgilibot", "Webzio-Extended", "img2dataset", "PetalBot", "PanguBot", "AI2Bot", "Ai2Bot-Dolma", "DuckAssistBot", "MistralAI-User", "Kangaroo", "iaskspider", "ICC-Crawler", "ISSCyberRiskCrawler", "Sidetrade", "FriendlyCrawler", "VelenPublicWebCrawler", "Scrapy", "Crawlspace", "DataForSeoBot", "SemrushBot-OCOB", "aiHitBot", "Factset spyderbot", "Firecrawl", "FirecrawlAgent", "Andibot", "Brightbot", "DeepSeekBot", "GoogleAgent-Mariner", "NovaAct", "Operator", "QualifiedBot", "wpbot", "Cotoyogi", "TerraCotta", "Google-CloudVertexBot", "Meta-WebIndexer", "LinerBot", "PhindBot", "Poseidon", "SBIntuitionsBot", "Linguee"];
const TOKENS = ["Google-Extended", "Applebot-Extended", "GoogleOther", "GoogleOther-Image", "GoogleOther-Video", "Googlebot-Image"]; // only obeyed through robots.txt
const TOOLS = ["HTTrack", "wget", "curl", "python-requests", "python-urllib", "python-httpx", "aiohttp", "httpx", "Go-http-client", "node-fetch", "axios", "got", "undici", "okhttp", "libwww-perl", "Java/", "Apache-HttpClient", "HeadlessChrome", "PhantomJS", "WebCopier", "WebZIP", "Teleport", "SiteSnagger", "Offline Explorer", "gallery-dl", "yt-dlp", "aria2", "ImageDownloader"];
const VAGUE = ['Operator', 'got', 'Poseidon', 'Kangaroo', 'Sidetrade']; // too common inside real browser names to refuse

export function robots() {
  const named = [...AI, ...TOKENS, 'HTTrack', 'wget', 'curl', 'python-requests'].map((a) => `User-agent: ${a}\n`).join('');
  const closed = ['/d/', '/ov/', '/k', '/m.bin', '/*.bin$', '/*.json$', '/*.webp$'].map((p) => `Disallow: ${p}\n`).join('');
  return `# Reading this site with a browser is fine. Bulk downloading, scraping, text and data mining, and use of\n# any of it to train, ground or feed AI systems are not permitted.\n\n${named}Content-Signal: search=no, ai-input=no, ai-train=no\nDisallow: /\n\nUser-agent: *\nContent-Signal: search=yes, ai-input=no, ai-train=no\n${closed}Allow: /\n`;
}

const TAG = 'X-Robots-Tag: noai, noimageai, noimageindex';
export function siteFiles(out) {
  writeFileSync(join(out, 'robots.txt'), robots());
  writeFileSync(join(out, 'ai.txt'), 'User-Agent: *\nDisallow: /\n');
  writeFileSync(join(out, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  ${TAG}\n  TDM-Reservation: 1\n  Cross-Origin-Resource-Policy: same-origin\n  X-Frame-Options: SAMEORIGIN\n  ! Access-Control-Allow-Origin\n`);
  const names = [...AI, ...TOOLS].filter((x) => !VAGUE.includes(x)).map((x) => x.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')).join('|');
  writeFileSync(join(out, '_worker.js'), readFileSync(new URL('./worker.js', import.meta.url), 'utf8').replace('__BOTS__', () => names));
  writeFileSync(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/', '/index.html', '/k', '/packs/*', '/atlas/*', '/mask/*', '/d/*', '/manifest.json', '/m.bin', '/life.webp', '/background.*'], exclude: [] }));
}

// The data address hands its files only to pages of the one site, as far as a browser is concerned.
export function dataFiles(out, origin) {
  writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nContent-Signal: search=no, ai-input=no, ai-train=no\nDisallow: /\n');
  writeFileSync(join(out, 'ai.txt'), 'User-Agent: *\nDisallow: /\n');
  writeFileSync(join(out, '_headers'), `/*\n  Access-Control-Allow-Origin: ${origin}\n  Vary: Origin\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex, nofollow, noai, noimageai\n  Cache-Control: public, max-age=86400\n`);
  writeFileSync(join(out, '404.html'), '<!doctype html><title>Not found</title><p>Not found.</p>\n');
  writeFileSync(join(out, 'index.html'), '<!doctype html><title>Nothing here</title><p>Nothing to see here.</p>\n');
}
