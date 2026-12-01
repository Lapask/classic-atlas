// Every folder the scripts use. All of them are inside this repository.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const DATA = join(ROOT, 'data');       // layout, kept in git
export const VIEWER = join(ROOT, 'viewer');   // the page's source, kept in git
export const CUSTOM = join(ROOT, 'custom');   // your own edits and settings, not in git
export const ART = join(ROOT, 'art');         // your own background and icons, not in git
export const WORK = join(ROOT, 'work');       // everything generated, not in git
export const TEMP = join(WORK, 'temp');       // game file copies, deleted after every build
export const SITE = join(WORK, 'site');       // the finished page
export const STATE = join(WORK, 'state');     // notes from the last build, to tell what an update changed
