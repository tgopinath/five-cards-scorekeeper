// Captures the portfolio card screenshots from the LIVE site and doubles as a click-through smoke test:
//   node tools/shots.mjs            (or SHOTS_URL=http://localhost:5173 node tools/shots.mjs)
// Flow: welcome -> guest sign-in -> new game (5 players) -> 4 rounds by quick entry -> keypad -> finish -> results,
// plus dark notebook mode. Saves 600-wide JPEGs to prototype/shots and a 1440 x 900 prototype/web.jpg.
// Fails (exit 1) on any page error or console error.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS = path.join(ROOT, 'prototype', 'shots');
const URL0 = (process.env.SHOTS_URL || 'https://five-cards-scorekeeper.vercel.app').replace(/\/$/, '');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));

fs.mkdirSync(SHOTS, { recursive: true });
const tmp = fs.mkdtempSync(path.join(ROOT, '.shots-'));
const dbg = 6700 + Math.floor(Math.random() * 200);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${dbg}`, `--user-data-dir=${tmp}/profile`, 'about:blank'], { stdio: 'ignore' });
const errors = [];
try {
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    try { const p = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(t => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
    if (!ws) await sleep(250);
  }
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = {};
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed: ' + expression);
    return r.result?.result?.value;
  };
  await send('Runtime.enable');
  // Page helpers (React-safe input setter, click by visible text).
  const HELPERS = `
    window.__set = (el, v) => { const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(p, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.__click = (txt) => { const b = [...document.querySelectorAll('button,a')].find(e => e.textContent.trim().startsWith(txt) && !e.disabled); if (!b) throw new Error('No button: ' + txt); b.click(); };`;
  const go = async (p, wait = 2500) => { await send('Page.navigate', { url: URL0 + p }); await sleep(wait); await js(HELPERS); };
  const click = async (t, wait = 900) => { await js(`__click(${JSON.stringify(t)})`); await sleep(wait); };
  const shot = async (file) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    const png = path.join(tmp, file + '.png');
    fs.writeFileSync(png, Buffer.from(s.result.data, 'base64'));
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', '--resampleWidth', '600', png, '--out', path.join(SHOTS, file + '.jpg')], { stdio: 'pipe' });
  };
  const phone = () => send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await phone();
  await go('/', 1500);
  await js(`localStorage.clear(); sessionStorage.clear();`);
  await go('/', 3000);
  await shot('welcome');

  // Guest sign-in
  await click('Create new game', 1200);
  await js(`__set(document.querySelector('input[autocomplete=nickname]'), 'Arun')`);
  await click('Continue as guest', 2000);
  // New game
  await js(`__set(document.querySelector('input[placeholder="Friday night"]'), 'Friday night')`);
  await js(`const s = document.querySelector('select'); if (s.value !== '__new') __set(s, '__new')`); await sleep(400);
  await js(`__set(document.querySelector('input[placeholder="Weekend Friends"]'), 'Weekend Friends')`);
  await click('Paste a list', 500);
  await js(`__set(document.querySelector('textarea'), 'Bala\\nKumar\\nPriya\\nRavi')`);
  await click('Add these players', 700);
  await js(`scrollTo(0, 0)`);
  await shot('new-game');
  await click('Start game with 5 players', 2500);

  // Four rounds by quick entry
  const rounds = [[12, 0, 25, 7, 18], [0, 30, 14, 9, 4], [22, 5, 0, 16, 11], [8, 13, 19, 0, 27]];
  for (let r = 0; r < rounds.length; r++) {
    await click(`Add round ${r + 1}`, 1200);
    const vals = JSON.stringify(rounds[r]);
    await js(`const ins = [...document.querySelectorAll('.qe-row input')]; ${vals}.forEach((v, i) => __set(ins[i], String(v)));`);
    await sleep(400);
    if (r === 3) await shot('quick-entry');
    await click('Save round', 1500);
  }
  await sleep(1500);
  await shot('score-sheet');
  // Keypad on one cell (opens, then closes without changing anything)
  await js(`document.querySelectorAll('td.c-round button')[2].click()`); await sleep(1000);
  await shot('keypad');
  await js(`document.querySelector('[aria-label=Close]').click()`); await sleep(800);
  const sheetUrl = await js(`return location.pathname`);

  // Dark notebook mode
  await js(`localStorage.setItem('5c-settings-v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('5c-settings-v1') || '{}'), theme: 'dark' }))`);
  await go(sheetUrl, 3000);
  await shot('score-sheet-dark');
  await js(`localStorage.setItem('5c-settings-v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('5c-settings-v1') || '{}'), theme: 'light' }))`);

  // Desktop 1440 x 900 shot of the live sheet for the card's browser window
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await go(sheetUrl, 3000);
  const d = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  fs.writeFileSync(path.join(ROOT, 'prototype', 'web.jpg'), Buffer.from(d.result.data, 'base64'));
  await phone();
  await go(sheetUrl, 2500);

  // Finish -> results
  await click('Finish', 900);
  await click('Finish & show results', 2500);
  const at = await js(`return location.pathname`);
  if (!at.endsWith('/summary')) throw new Error('Finish did not open the summary: ' + at);
  await shot('results');
  // Home + history + stats
  await go('/home', 2500); await shot('home');
  await go('/history', 2500); await shot('history');
  console.log('captured', fs.readdirSync(SHOTS).join(', '));
  ws.close();
} finally {
  const exited = new Promise(r => chrome.once('exit', r));
  chrome.kill();
  await Promise.race([exited, sleep(5000)]);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
if (errors.length) { console.error('Page errors:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors');
