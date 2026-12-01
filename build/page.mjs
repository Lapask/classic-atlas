// Puts the page together: viewer/src/*.js in order as viewer.js, the styles, index.html and the rest.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VIEWER } from './paths.mjs';

const MANIFEST = { name: 'Classic Atlas', short_name: 'Classic Atlas', start_url: './', display: 'browser', background_color: '#020c34', theme_color: '#1b1713', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };

// site: { data, scrambled } for a hosted copy; nothing for one that has its data next to it
export function writePage(out, site = {}) {
  mkdirSync(out, { recursive: true });
  const all = (dir) => readdirSync(join(VIEWER, dir)).sort().map((f) => readFileSync(join(VIEWER, dir, f), 'utf8'));
  const js = all('src').join('\n'), veil = readFileSync(join(VIEWER, 'veil.js'), 'utf8');
  if (js.split('//VEIL\n').length !== 2) throw new Error('viewer/src: the //VEIL mark must be there exactly once');
  writeFileSync(join(out, 'viewer.js'), js.replace('//VEIL\n', () => veil));
  writeFileSync(join(out, 'style.css'), all('styles').join('\n'));
  const at = site.data ?? ''; // a hosted copy's icons are with its data
  writeFileSync(join(out, 'index.html'), readFileSync(join(VIEWER, 'index.html'), 'utf8').replace(/href="((?:favicon|apple-touch-icon)[^"]*)"/g, (_, f) => `href="${at}${f}"`));
  writeFileSync(join(out, 'site.json'), JSON.stringify(site));
  writeFileSync(join(out, 'site.webmanifest'), JSON.stringify({ ...MANIFEST, icons: MANIFEST.icons.map((i) => ({ ...i, src: at + i.src })) }));
  writeFileSync(join(out, '404.html'), '<!doctype html><title>Not found</title><p>Not found.</p>\n');
}
