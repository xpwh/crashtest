// Steuert Firefox und seine Verwandten (Mullvad, Zen, LibreWolf ...) über WebDriver BiDi.
// Nach außen spricht es dieselben DevTools-Befehle wie chrome.mjs, damit die Tests nur einmal existieren.
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Frozen, sleep } from './chrome.mjs';

const PREFS = {
  'browser.shell.checkDefaultBrowser': false, 'browser.startup.page': 0, 'browser.startup.homepage': 'about:blank', 'browser.startup.homepage_override.mstone': 'ignore', 'browser.aboutwelcome.enabled': false,
  'datareporting.policy.dataSubmissionEnabled': false, 'toolkit.telemetry.reportingpolicy.firstRun': false, 'app.update.enabled': false, 'app.update.auto': false, 'extensions.update.enabled': false, 'browser.sessionstore.resume_from_crash': false,
  'media.volume_scale': '0.0', 'dom.disable_beforeunload': true, 'dom.ipc.processHangMonitor': false, 'dom.max_script_run_time': 0,
  'network.proxy.allow_hijacking_localhost': false, // lokale Seiten nie über Tor oder einen Proxy
  'privacy.resistFingerprinting.letterboxing': false, // sonst stellt der Browser eigene Fenstergrößen ein
};
const KEYS = { ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015', Escape: '\uE00C', Enter: '\uE007', Tab: '\uE004' };
const NOTHING = {};

function plain({ type, value }) { // BiDi verpackt jeden Wert mit seinem Typ
  if (type === 'array') return value?.map(plain) ?? [];
  if (type === 'object') return Object.fromEntries((value ?? []).map(([key, entry]) => [typeof key === 'string' ? key : plain(key), plain(entry)]));
  if (type === 'null') return null;
  return type === 'number' && typeof value === 'string' ? Number(value) : value;
}

export async function openFirefox({ path, headed, onEvent, guard }) {
  const profile = mkdtempSync(join(tmpdir(), 'crashtest-'));
  const downloads = { 'browser.download.folderList': 2, 'browser.download.dir': join(profile, 'laden'), 'browser.download.useDownloadDir': true };
  writeFileSync(join(profile, 'user.js'), Object.entries({ ...PREFS, ...downloads }).map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});`).join('\n'));
  const child = spawn(path, [...(headed ? ['--width', '1300', '--height', '900'] : ['--headless']), ...(process.platform === 'win32' ? ['--wait-for-browser'] : []), '--no-remote', '--profile', profile, '--remote-debugging-port', '0', 'about:blank'], { stdio: 'ignore' });
  const gone = new Promise((done) => { child.on('close', done); child.on('error', done); });
  const kill = () => (process.platform === 'win32' && child.pid ? execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], () => {}) : child.kill('SIGKILL'));
  const clean = () => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 80 }); } catch { /* räumt das System auf */ } };
  let server;
  for (let i = 0; i < 600 && !server && child.exitCode === null; i++) {
    await sleep(50);
    try { server = JSON.parse(readFileSync(join(profile, 'WebDriverBiDiServer.json'), 'utf8')); } catch { /* noch nicht geschrieben */ }
  }
  if (!server) { kill(); await gone; clean(); throw new Error(`Browser startet nicht oder erlaubt keine Fernsteuerung: ${path}`); }
  const socket = new WebSocket(`ws://${server.ws_host}:${server.ws_port}/session`);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });

  const waiting = new Map();
  let id = 0;
  const call = (method, params = {}, limit = 12000) => new Promise((done, fail) => {
    const key = ++id;
    const timer = setTimeout(() => { waiting.delete(key); fail(new Frozen(method)); }, limit);
    waiting.set(key, (message) => { clearTimeout(timer); done(message.type === 'error' ? { error: { message: `${message.error}: ${message.message}` } } : message.result); });
    socket.send(JSON.stringify({ id: key, method, params }));
  });

  let context; let offline = false; let at = { x: 0, y: 0 }; let fingers = [];
  const act = (actions) => call('input.performActions', { context, actions });
  const spot = ({ x, y }) => ({ type: 'pointerMove', x: Math.round(x), y: Math.round(y), duration: 0 });
  const mouse = (...actions) => act([{ type: 'pointer', id: 'maus', parameters: { pointerType: 'mouse' }, actions }]);
  const wheel = ({ x, y, deltaX = 0, deltaY = 0 }) => act([{ type: 'wheel', id: 'rad', actions: [{ type: 'scroll', x: Math.round(x), y: Math.round(y), deltaX, deltaY }] }]);
  const touch = (points, make) => act(points.map((point) => ({ type: 'pointer', id: `finger${point.id}`, parameters: { pointerType: 'touch' }, actions: make(point) })));
  const evaluate = (expression, limit) => call('script.evaluate', { expression, target: { context }, awaitPromise: true, userActivation: true }, limit);

  // Manche Firefox-Verwandte bestätigen eine neue Fenstergröße nie. Deshalb zählt, was die Seite selbst misst.
  const resize = async (width, height, devicePixelRatio) => {
    await Promise.race([call('browsingContext.setViewport', { context, viewport: { width, height }, devicePixelRatio }).catch(() => {}), sleep(1500)]);
    const real = plain((await evaluate('innerWidth', 3000)).result ?? {});
    return Math.abs(real - width) <= 1 ? NOTHING : { error: { message: `Der Browser stellt ${width} px Breite nicht ein` } };
  };

  // DevTools-Befehl -> BiDi. Was hier fehlt, kann Firefox nicht, und der Test bleibt offen.
  const COMMANDS = {
    'Page.enable': () => NOTHING, 'Runtime.enable': () => NOTHING, 'Network.enable': () => NOTHING, 'Inspector.enable': () => NOTHING, 'Browser.setDownloadBehavior': () => NOTHING, 'Emulation.setTouchEmulationEnabled': () => NOTHING,
    'Page.getFrameTree': () => ({ frameTree: { frame: { id: context } } }),
    'Page.navigate': async ({ url }, limit) => { const { navigation, error } = await call('browsingContext.navigate', { context, url, wait: 'none' }, limit); return { loaderId: navigation, errorText: error?.message }; },
    'Page.reload': () => call('browsingContext.reload', { context, wait: 'none' }),
    'Page.handleJavaScriptDialog': ({ accept }) => call('browsingContext.handleUserPrompt', { context, accept }),
    'Page.captureScreenshot': ({ quality = 100 }, limit) => call('browsingContext.captureScreenshot', { context, format: { type: 'image/jpeg', quality: quality / 100 } }, limit),
    'Page.addScriptToEvaluateOnNewDocument': async ({ source }) => ({ identifier: (await call('script.addPreloadScript', { functionDeclaration: `() => { ${source} }` })).script }),
    'Page.removeScriptToEvaluateOnNewDocument': ({ identifier }) => call('script.removePreloadScript', { script: identifier }),
    'Emulation.setDeviceMetricsOverride': ({ width, height, deviceScaleFactor }) => resize(width, height, deviceScaleFactor),
    'Emulation.setTimezoneOverride': ({ timezoneId }) => call('emulation.setTimezoneOverride', { contexts: [context], timezone: timezoneId || null }),
    'Emulation.setLocaleOverride': ({ locale = null }) => call('emulation.setLocaleOverride', { contexts: [context], locale }),
    'Network.emulateNetworkConditions': (params) => { if (params.latency) return { error: { message: 'Firefox kann das Netz nicht bremsen' } }; offline = params.offline; return NOTHING; },
    'Fetch.enable': () => call('network.addIntercept', { phases: ['beforeRequestSent'] }),
    'Fetch.continueRequest': ({ requestId }) => call('network.continueRequest', { request: requestId }),
    'Fetch.failRequest': ({ requestId }) => call('network.failRequest', { request: requestId }),
    'Fetch.fulfillRequest': ({ requestId, responseCode, responseHeaders, body }) => call('network.provideResponse', { request: requestId, statusCode: responseCode, reasonPhrase: 'Crashtest', headers: responseHeaders.map(({ name, value }) => ({ name, value: { type: 'string', value } })), body: { type: 'base64', value: body } }),
    'Input.insertText': ({ text }) => evaluate(`document.execCommand('insertText', false, ${JSON.stringify(text)})`),
    'Input.synthesizeScrollGesture': ({ x, y, yDistance }) => wheel({ x, y, deltaY: -yDistance }),
    'Input.dispatchMouseEvent': ({ type, x, y, deltaX, deltaY }) => {
      if (type === 'mouseWheel') return wheel({ x, y, deltaX, deltaY });
      at = { x, y };
      return type === 'mousePressed' ? mouse(spot(at), { type: 'pointerDown', button: 0 }) : type === 'mouseReleased' ? mouse(spot(at), { type: 'pointerUp', button: 0 }) : mouse(spot(at));
    },
    'Input.dispatchKeyEvent': ({ type, key }) => act([{ type: 'key', id: 'tastatur', actions: [{ type: type === 'keyUp' ? 'keyUp' : 'keyDown', value: KEYS[key] ?? key }] }]),
    'Input.dispatchTouchEvent': ({ type, touchPoints }) => {
      if (type === 'touchStart') { fingers = touchPoints; return touch(fingers, (point) => [spot(point), { type: 'pointerDown', button: 0 }]); }
      if (type === 'touchMove') return touch(touchPoints, (point) => [spot(point)]);
      const up = fingers; fingers = []; return touch(up, () => [{ type: 'pointerUp', button: 0 }]);
    },
  };
  const send = async (method, params = {}, limit) => {
    if (!COMMANDS[method]) return { error: { message: `Firefox kann ${method} nicht` } };
    try { return await COMMANDS[method](params, limit); } catch (error) {
      // Hängt nur der Befehl, ist der Test offen. Eingefroren ist die Seite erst, wenn auch sie selbst nicht mehr antwortet.
      if (error instanceof Frozen) await evaluate('1', 3000).then(() => { throw new Error(`Der Browser beantwortet ${method} nicht`); });
      throw error;
    }
  };

  const EVENTS = {
    'browsingContext.load': (p) => { if (p.context === context) onEvent('Page.loadEventFired', {}, send); },
    'browsingContext.fragmentNavigated': (p) => { if (p.context === context) onEvent('Page.loadEventFired', {}, send); },
    'browsingContext.userPromptOpened': (p) => onEvent('Page.javascriptDialogOpening', p, send),
    'log.entryAdded': (p) => {
      if (p.method === 'debug') onEvent('Runtime.consoleAPICalled', { type: 'debug', args: [{ value: p.text }] }, send);
      if (p.level !== 'error') return;
      const text = p.text ?? '';
      const stack = p.stackTrace?.callFrames.map((frame) => `\n    at ${frame.functionName || 'Seite'} (${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`).join('') ?? '';
      if (p.type === 'javascript') onEvent('Runtime.exceptionThrown', { exceptionDetails: { text, exception: { description: text + stack } } }, send);
      else if (p.method === 'error') onEvent('Runtime.consoleAPICalled', { type: 'error', args: [{ value: text }] }, send);
    },
    'network.responseCompleted': (p) => onEvent('Network.responseReceived', { response: { status: p.response.status, url: p.response.url }, type: p.navigation ? 'Document' : 'Other', frameId: p.context }, send),
    'network.beforeRequestSent': (p) => {
      if (!p.isBlocked) return;
      const { request, url, method, bodySize, initiatorType, destination } = p.request;
      if (offline) { call('network.failRequest', { request }).catch(() => {}); return; }
      const type = p.navigation ? 'Document' : /^(fetch|xmlhttprequest|beacon)$/.test(initiatorType ?? '') || destination === '' ? 'Fetch' : 'Other';
      onEvent('Fetch.requestPaused', { requestId: request, request: { url, method, postData: bodySize ? `${bodySize} Bytes` : '' }, resourceType: type, frameId: p.context }, send);
    },
  };
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'event') EVENTS[message.method]?.(message.params);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  const session = await call('session.new', { capabilities: { alwaysMatch: { unhandledPromptBehavior: { default: 'ignore' } } } }, 20000);
  if (session.error) { kill(); await gone; clean(); throw new Error(session.error.message); }
  context = (await call('browsingContext.getTree')).contexts[0].context;
  await call('session.subscribe', { events: Object.keys(EVENTS) });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: guard });

  return {
    send,
    firefox: true,
    async evaluate(expression) {
      const reply = await evaluate(expression, 8000);
      if (reply.error) throw new Error(reply.error.message);
      if (reply.type === 'exception') throw new Error(reply.exceptionDetails.text);
      return plain(reply.result);
    },
    async close() {
      const timer = setTimeout(kill, 3000);
      call('browser.close').catch(() => {});
      await gone;
      clearTimeout(timer);
      clean();
    },
  };
}
