// Refuses anything in the repository that must not be there: game data, pictures, keys, private paths.
// Runs on GitHub for every push, and before commits if you set it up (see CONTRIBUTING.md).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const OK = /\.(mjs|js|css|html|json|md|yml|svg)$|^(LICENSE|LICENSE-DATA|\.gitignore|\.gitattributes|\.nvmrc|\.editorconfig)$|^tools\/hooks\/pre-commit$/;
const DATA = /^data\/(positions|hidden|return-towns|banners|links|layout|fixes)\.json$|^site\/hosted\.json$|^package(-lock)?\.json$/;
const bad = [];
for (const f of files) {
  if (!OK.test(f)) { bad.push(`${f}: this kind of file isn't kept here`); continue; }
  if (/\.json$/.test(f) && !DATA.test(f)) { bad.push(`${f}: unexpected data file`); continue; }
  if (/^(work|art|custom)\//.test(f)) { bad.push(`${f}: generated or personal`); continue; }
  let b; try { b = readFileSync(f); } catch { continue; }
  if (b.length > 260_000) bad.push(`${f}: too large (${b.length} bytes)`);
  if (b.includes(0)) bad.push(`${f}: not a text file`);
  if (f === 'tools/guard.mjs' || f === 'package-lock.json') continue;
  const t = b.toString('utf8');
  if (/data:(image|font|audio|video|application)\/[\w.+-]+;base64,/i.test(t) || /[A-Za-z0-9+/]{400,}={0,2}/.test(t)) bad.push(`${f}: has a file packed inside it`);
  if (/\/Users\/[a-z]|\/home\/[a-z]+\/|C:\\\\?Users\\/i.test(t)) bad.push(`${f}: a personal folder path`);
  if (/[\w.+-]+@(?!users\.noreply\.github\.com)[\w-]+\.(com|net|org|cc|dev)\b/i.test(t)) bad.push(`${f}: an email address`);
  if (/gh[pousr]_[A-Za-z0-9]{30,}|github_pat_|-----BEGIN [A-Z ]*PRIVATE KEY|CLOUDFLARE_API_TOKEN\s*[=:]\s*['"]?[A-Za-z0-9_-]{30,}/.test(t)) bad.push(`${f}: looks like a secret`);
}
if (bad.length) { console.error(`Not allowed in this repository:\n${bad.map((x) => '  ' + x).join('\n')}`); process.exit(1); }
console.log(`${files.length} files checked, nothing that shouldn't be here.`);
