// Is the game, its launcher or anything belonging to it running? Reads the system's process list, nothing
// more: no process is opened, inspected or changed.
import { spawnSync } from 'node:child_process';
import { platform } from 'node:os';

const NAMES = {
  darwin: /\/MapleStoryNA\/|MapleStory Launcher\.app|maplestory\.exe|wineserver|wine(64)?-preloader|winedevice\.exe|NexonLauncher/i,
  win32: /^"?(maplestory|nexonlauncher|nexon_|nexonplug|nxl|blackcipher|blackcall|ngservice|machineid)/i,
  linux: /maplestory|wineserver|wine(64)?-preloader|winedevice\.exe|NexonLauncher/i,
};
export function pick(listing, os) {
  const re = NAMES[os] ?? NAMES.linux;
  return listing.split('\n').map((l) => l.trim()).filter((l) => l && re.test(l) && !/^(\S*\/)?(z|ba)?sh -c |^grep |^(\S*\/)?node .*atlas\.mjs/.test(l));
}
export function running(os = platform()) {
  const r = os === 'win32' ? spawnSync('tasklist', ['/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true }) : spawnSync('ps', ['-axo', 'command='], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.error || r.status !== 0) throw new Error("The list of running programs couldn't be read, so it isn't known whether the game is open. Stopping to be safe.");
  return pick(r.stdout, os);
}
export function mustBeClosed() {
  const on = running();
  if (on.length) throw new Error(`The game, its launcher or its background programs are open:\n${on.slice(0, 6).map((l) => '  ' + l.slice(0, 110)).join('\n')}\nQuit them and try again.`);
}
