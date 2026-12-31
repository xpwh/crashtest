// Findet installierte Browser und startet den gewünschten mit leerem Wegwerfprofil.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, delimiter, dirname, join } from 'node:path';
import { openChrome } from './chrome.mjs';
import { openFirefox } from './firefox.mjs';

const { env, platform } = process;
// Name, Ordner unter Windows, App auf dem Mac, Befehle unter Linux
const KNOWN = [
  ['Google Chrome', 'Google/Chrome/Application/chrome.exe', 'Google Chrome', 'google-chrome google-chrome-stable'],
  ['Microsoft Edge', 'Microsoft/Edge/Application/msedge.exe', 'Microsoft Edge', 'microsoft-edge microsoft-edge-stable'],
  ['Chromium', 'Chromium/Application/chrome.exe', 'Chromium', 'chromium chromium-browser'],
  ['Brave', 'BraveSoftware/Brave-Browser/Application/brave.exe', 'Brave Browser', 'brave-browser brave'],
  ['Vivaldi', 'Vivaldi/Application/vivaldi.exe', 'Vivaldi', 'vivaldi vivaldi-stable'],
  ['Opera', 'Programs/Opera/opera.exe', 'Opera', 'opera'],
  ['Opera GX', 'Programs/Opera GX/opera.exe', 'Opera GX', 'opera-gx'],
  ['Yandex', 'Yandex/YandexBrowser/Application/browser.exe', 'Yandex', 'yandex-browser'],
  ['Firefox', 'Mozilla Firefox/firefox.exe', 'Firefox', 'firefox'],
  ['Mullvad Browser', 'Mullvad/MullvadBrowser/Release/mullvadbrowser.exe', 'Mullvad Browser', 'mullvad-browser'],
  ['Zen', 'Zen Browser/zen.exe', 'Zen', 'zen-browser zen'],
  ['LibreWolf', 'LibreWolf/librewolf.exe', 'LibreWolf', 'librewolf'],
  ['Waterfox', 'Waterfox/waterfox.exe', 'Waterfox', 'waterfox'],
  ['Floorp', 'Ablaze Floorp/floorp.exe', 'Floorp', 'floorp'],
];
// Diese Browser lassen sich nicht fernsteuern. Ein Chromium-Browser mit derselben Technik vertritt sie.
const LOCKED = /zephium|duckduckgo/i;
const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const isFirefox = (path) => /firefox|mullvad|zen|librewolf|waterfox|floorp/i.test(basename(path)) || existsSync(join(dirname(path), 'application.ini')) || existsSync(join(dirname(path), '../Resources/application.ini'));

// Windows führt jeden Browser, der sich als solcher anmeldet. So werden auch unbekannte gefunden.
function registered() {
  return ['HKCU', 'HKLM'].flatMap((root) => {
    let text = '';
    try { text = execFileSync('reg', ['query', `${root}\\SOFTWARE\\Clients\\StartMenuInternet`, '/s', '/ve'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* keiner eingetragen */ }
    return [...text.matchAll(/StartMenuInternet\\([^\\\r\n]+)\\shell\\open\\command\s+\S.*?REG_SZ\s+"?([^"\r\n]+?\.exe)/gi)].map(([, name, path]) => ({ name: name.replace(/-[0-9A-F]{12,}$|\.exe$/i, ''), path }));
  });
}
export function findBrowsers() {
  const bases = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
  const list = KNOWN.flatMap(([name, win, mac, linux]) => (platform === 'win32' ? bases.map((base) => join(base, win))
    : platform === 'darwin' ? ['/Applications', join(env.HOME ?? '', 'Applications')].flatMap((base) => [mac, plain(mac), 'firefox'].map((file) => join(base, `${mac}.app/Contents/MacOS`, file)))
      : linux.split(' ').flatMap((file) => (env.PATH ?? '').split(delimiter).map((base) => join(base, file)))).map((path) => ({ name, path })));
  if (platform === 'win32') list.push(...registered().filter(({ name }) => !/^iexplore/i.test(name)));
  const seen = new Set();
  return list.filter(({ path }) => existsSync(path) && !seen.has(path.toLowerCase()) && seen.add(path.toLowerCase())).map((entry) => ({ ...entry, firefox: isFirefox(entry.path), locked: LOCKED.test(entry.name) }));
}

export function pickBrowser(wish = env.CHROME) {
  if (wish && /[\\/]/.test(wish)) { if (!existsSync(wish)) throw new Error(`${wish} gibt es nicht.`); return { name: basename(wish).replace(/\.exe$/i, ''), path: wish, firefox: isFirefox(wish) }; }
  const all = findBrowsers();
  const usable = all.filter(({ locked }) => !locked);
  const names = usable.map(({ name }) => name).join(', ') || 'keine';
  const chromium = usable.find(({ firefox }) => !firefox);
  if (wish && LOCKED.test(wish)) {
    if (!chromium) throw new Error(`${wish} lässt sich nicht fernsteuern, und kein Chromium-Browser ist da, der ihn vertreten kann.`);
    return { ...chromium, name: `${chromium.name} statt ${wish}`, insteadOf: wish };
  }
  const found = wish ? usable.find(({ name }) => plain(name) === plain(wish)) ?? usable.find(({ name, path }) => plain(name).includes(plain(wish)) || plain(basename(path)).includes(plain(wish))) : chromium ?? usable[0];
  if (!found) throw new Error(wish ? `Browser „${wish}“ nicht gefunden. Vorhanden: ${names}. Ein Pfad geht auch.` : 'Kein Browser gefunden. Pfad mit --browser angeben.');
  return found;
}
export const openBrowser = (browser, options) => (browser.firefox ? openFirefox : openChrome)({ ...options, path: browser.path });
