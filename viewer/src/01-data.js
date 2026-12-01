// Where the data is. On your own computer everything sits next to the page. A hosted copy can keep it on
// another address (set in site.json) with the pictures scrambled under made-up names; the key then comes
// from the site's own server, and the pictures are turned back here.
const lost = () => fail('The atlas could not be loaded. Try reloading the page.');
const getJson = (url, o) => fetch(url, o).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
const SITE = await getJson('site.json', { cache: 'no-cache' }).catch(lost);
const DATA = SITE.data ?? ''; // ends in /, or empty
const veil = SITE.scrambled ? await getJson('k', { headers: { 'X-Atlas': '1' } }).catch(lost) : null;
//VEIL
const fileAt = (path) => DATA + (veil ? `d/${veilName(path)}.bin` : path);
const clearBytes = (buf, path, at) => { const b = new Uint8Array(buf); return veil ? unveil(b, path, at) : b; };
async function grab(path, q = '', type = 'image/webp') {
  const r = await fetch(fileAt(path) + q);
  if (!r.ok) throw new Error(r.status);
  return new Blob([clearBytes(await r.arrayBuffer(), path)], { type });
}
const M = await fetch(veil ? `${DATA}m.bin` : `${DATA}manifest.json`).then(async (r) => (r.ok ? JSON.parse(new TextDecoder().decode(clearBytes(await r.arrayBuffer(), 'manifest'))) : fail('The map list could not be loaded.'))).catch(lost);
