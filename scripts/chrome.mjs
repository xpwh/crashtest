// Steuert einen installierten Chromium-Browser über das DevTools-Protokoll. Keine Pakete nötig, Node 22 oder neuer.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export class Frozen extends Error {}

const { env } = process;
const PATHS = [env.CHROME,
  ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((base) => [`${base}/Google/Chrome/Application/chrome.exe`, `${base}/Microsoft/Edge/Application/msedge.exe`]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

export async function openChrome({ headed, place = 0, onEvent }) {
  const path = PATHS.find((entry) => entry && existsSync(entry));
  if (!path) throw new Error('Kein Chrome oder Edge gefunden. Pfad in der Umgebungsvariable CHROME angeben.');
  const profile = mkdtempSync(join(tmpdir(), 'crashtest-'));
  const child = spawn(path, [...(headed ? ['--window-size=1300,900', `--window-position=${place * 110},${place * 40}`] : ['--headless=new', '--hide-scrollbars']), '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const gone = new Promise((done) => { child.on('close', done); child.on('error', done); });
  let port;
  for (let i = 0; i < 300 && !port; i++) {
    await sleep(50);
    try { port = /^\d+/.exec(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8'))?.[0]; } catch { /* noch nicht geschrieben */ }
  }
  if (!port) { child.kill(); throw new Error(`Browser startet nicht: ${path}`); }
  let page;
  while (!page) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((entry) => entry.type === 'page'); if (!page) await sleep(50); }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });

  const waiting = new Map();
  let id = 0;
  const send = (method, params = {}, limit = 12000) => new Promise((done, fail) => {
    const key = ++id;
    const timer = setTimeout(() => { waiting.delete(key); fail(new Frozen(method)); }, limit);
    waiting.set(key, (message) => { clearTimeout(timer); done(message.result ?? { error: message.error }); });
    socket.send(JSON.stringify({ id: key, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method) onEvent(message.method, message.params, send);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  return {
    send,
    async evaluate(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, 8000);
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result?.value;
    },
    async close() {
      const timer = setTimeout(() => child.kill(), 2000);
      send('Browser.close').catch(() => {});
      await gone;
      clearTimeout(timer);
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 80 }); } catch { /* räumt das System auf */ }
    },
  };
}
