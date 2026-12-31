// Steuert einen installierten Chromium-Browser über das DevTools-Protokoll. Keine Pakete nötig, Node 22 oder neuer.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export class Frozen extends Error {}

export async function openChrome({ path, headed, place = 0, onEvent, guard }) {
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
  const sendTo = (sessionId) => (method, params = {}, limit = 12000) => new Promise((done, fail) => {
    const key = ++id;
    const timer = setTimeout(() => { waiting.delete(key); fail(new Frozen(method)); }, limit);
    waiting.set(key, (message) => { clearTimeout(timer); done(message.result ?? { error: message.error }); });
    socket.send(JSON.stringify({ id: key, sessionId, method, params }));
  });
  const send = sendTo();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Target.attachedToTarget') adopt(message.params);
    else if (message.method && !message.sessionId) onEvent(message.method, message.params, send);
    else if (message.method === 'Fetch.requestPaused' || (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'debug')) onEvent(message.method, message.params, sendTo(message.sessionId));
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  // Worker und fremde Rahmen halten beim Start an, damit auch dort die Sperre gilt, bevor eine Zeile läuft.
  const adopt = ({ sessionId, targetInfo }) => {
    const tell = (method, params) => sendTo(sessionId)(method, params).catch(() => {});
    tell('Runtime.enable'); tell('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    if (targetInfo.type === 'iframe') { tell('Page.enable'); tell('Page.addScriptToEvaluateOnNewDocument', { source: guard }); }
    tell('Runtime.evaluate', { expression: guard }); tell('Runtime.runIfWaitingForDebugger');
  };
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: guard });
  // Neue Tabs würden an allen Tests und Sperren vorbeilaufen. Sie werden geschlossen, bevor sie etwas senden.
  const tabs = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise((done, fail) => { tabs.onopen = done; tabs.onerror = fail; });
  tabs.onmessage = ({ data }) => {
    const { method, params } = JSON.parse(data);
    if (method !== 'Target.attachedToTarget' || params.targetInfo.targetId === page.id) return;
    tabs.send(JSON.stringify({ id: 2, method: 'Target.closeTarget', params: { targetId: params.targetInfo.targetId } }));
    onEvent('Crashtest.tabClosed', params.targetInfo, send);
  };
  tabs.send(JSON.stringify({ id: 1, method: 'Target.setAutoAttach', params: { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'page' }] } }));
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
