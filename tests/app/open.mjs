// Starts the packaged app as a user would have it, with its own folders. Runs in a test machine:
//   node tests/app/<name>.mjs   with INTRIGUE_EXE=path of Intrigue.exe
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

export const exe = process.env.INTRIGUE_EXE ?? path.resolve('release/Intrigue-win32-x64/Intrigue.exe'), out = process.env.INTRIGUE_OUT ?? 'release/shots';
fs.mkdirSync(out, { recursive: true });
/** Runs in the window: buttons that something covers, texts written over each other, and anything under the buttons of the window. */
function crowded() {
  // Windows draws the buttons of the window, 138 px wide. What Chromium says about them can be out of date.
  const bad = new Set(), area = { right: innerWidth - 138, height: 52 }, layer = [...document.querySelectorAll('.read, .board, .lightbox, dialog[open], .menu:popover-open')].at(-1) ?? document.body, layers = [layer, ...(layer.matches('.read') ? document.querySelectorAll('.beside') : [])];
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 2).join('.')} “${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}”`;
  const cut = (r, e) => { let [l, t, x, b] = [Math.max(0, r.left), Math.max(0, r.top), Math.min(innerWidth, r.right), Math.min(innerHeight, r.bottom)]; for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); x = Math.min(x, q.right); b = Math.min(b, q.bottom); } return x - l > 3 && b - t > 3 ? { l, t, x, b } : null; };
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), onMap = (e) => !!e.closest('.react-flow__viewport'), meets = (p, q) => ({ l: Math.max(p.l, q.l), t: Math.max(p.t, q.t), x: Math.min(p.x, q.x), b: Math.min(p.b, q.b) });
  const buttons = layers.flatMap((l) => [...l.querySelectorAll('button, a, input, .field')]).filter(shown).map((e) => ({ e, r: cut(e.getBoundingClientRect(), e) })).filter((x) => x.r);
  for (const { e, r } of buttons) {
    if (r.x > area.right && r.t < area.height) bad.add(`${name(e)} is under the buttons of the window`);
    for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5]]) { const h = document.elementFromPoint(r.l + (r.x - r.l) * fx, r.t + (r.b - r.t) * fy); if (h && !e.contains(h) && !h.contains(e) && !(onMap(e) && !onMap(h)) && !h.closest('.toasts, .tools, .float')) bad.add(`${name(e)} is covered by ${name(h)}`); }
  }
  for (const e of document.querySelectorAll('.menu:popover-open')) { const r = e.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.add(`${name(e)} sticks out of the window`); }
  for (const e of document.querySelectorAll('.segments button')) if (shown(e) && e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right) bad.add(`${name(e)} sticks out of its bar`);
  const panels = [...layer.querySelectorAll('.map-tools, .legend, .react-flow__minimap, .papers, .read > .icon'), ...document.querySelectorAll('.toasts p')].filter(shown).map((e) => { const r = e.getBoundingClientRect(); return { e, r: { l: r.left, t: r.top, x: r.right, b: r.bottom } }; });
  panels.forEach((a, i) => panels.slice(i + 1).forEach((b) => { const m = meets(a.r, b.r); if (m.x > m.l && m.b > m.t) bad.add(`${name(a.e)} covers ${name(b.e)}`); }));
  const texts = [], range = document.createRange();
  for (const walk of layers.map((l) => document.createTreeWalker(l, NodeFilter.SHOW_TEXT))) for (let n = walk.nextNode(); n; n = walk.nextNode()) { const e = n.parentElement; if (!n.data.trim() || /^(STYLE|TITLE|OPTION)$/i.test(e.tagName) || !shown(e)) continue; range.selectNodeContents(n); for (const q of range.getClientRects()) { const r = cut(q, e); if (r) texts.push({ e, r }); } }
  const solid = (e) => { const c = getComputedStyle(e).backgroundColor, a = /[/,]\s*([\d.]+)\)$/.exec(c); return e.tagName === 'IMG' || (c !== 'transparent' && !(c.startsWith('rgba') || c.includes('/') ? Number(a?.[1]) < 0.7 : false)); };
  for (const { e, r } of texts) if (r.x > area.right && r.t < area.height) bad.add(`${name(e)} is under the buttons of the window`);
  for (const a of texts) for (const b of buttons) { const m = meets(a.r, b.r); if (m.x - m.l > 3 && m.b - m.t > 3 && !b.e.contains(a.e) && !a.e.contains(b.e) && onMap(a.e) === onMap(b.e) && !b.e.closest('.tools') && !a.e.closest('.tools, .toasts')) bad.add(`${name(b.e)} is over the text ${name(a.e)}`); }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const m = meets(a.r, b.r); if (m.x - m.l < 4 || m.b - m.t < 5) continue;
    const stack = document.elementsFromPoint((m.l + m.x) / 2, (m.t + m.b) / 2), ia = stack.indexOf(a.e), ib = stack.indexOf(b.e); if (ia < 0 || ib < 0) continue;
    if (!stack.slice(Math.min(ia, ib), Math.max(ia, ib)).some(solid)) bad.add(`${name(a.e)} and ${name(b.e)} are written over each other`);
  }
  return [...bad];
}
export const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'intrigue-'));
export async function open({ role = 'client', home = fresh(), data = path.join(home, 'db'), settings, args = [] } = {}) {
  if (settings) fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify(settings));
  const app = await _electron.launch({ executablePath: exe, args, colorScheme: null, env: { ...process.env, INTRIGUE_HOME: home, INTRIGUE_ROLE: role, INTRIGUE_DATA: data } }), page = await app.firstWindow(), errors = [], crowds = new Set();
  const hear = (w) => { w.on('pageerror', (e) => errors.push(String(e.stack ?? e))); w.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); }); }; hear(page); app.on('window', hear);
  page.setDefaultTimeout(12e3); await page.waitForSelector('.app, .welcome');
  const look = async (name, w = page) => { for (const x of await w.evaluate(crowded)) crowds.add(`${name}: ${x}`); }, shot = async (name, w = page) => { await w.waitForTimeout(450); await w.screenshot({ path: path.join(out, `${name}.png`) }); await look(name, w); };
  return { app, page, errors, crowds, home, data, look, shot, quit: async () => { const done = new Promise((ok) => app.process().once('exit', ok)); await app.evaluate(({ app: a }) => a.quit()).catch(() => {}); await done; } };
}
/** What is written in a field. */
export const val = (page, sel) => page.$eval(sel, (e) => [...e.children].map((x) => x.textContent).join('\n'));
let failed = 0;
export async function step(name, f) { const t = Date.now(); try { await f(); console.log(`ok    ${name} (${Date.now() - t} ms)`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.stack ?? e).split('\n').slice(0, 24).join('\n      ')}`); } }
export const end = () => { console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0); };
/** The right button of the mouse: the menus of Windows are not shown, a test reads them. */
export function menus(p, app) {
  const ready = app.evaluate(({ Menu }) => { const build = Menu.buildFromTemplate; Menu.buildFromTemplate = (l) => (l.some((x) => x.role === 'copy' || x.label === 'What does it mean?') ? { popup() { globalThis.items = l; } } : build.call(Menu, l)); });
  /** Where some words are on the screen. */
  const spot = async (words, root = '.page .tiptap') => { const box = await p.evaluate(([w, q]) => { for (const e of document.querySelectorAll(q)) for (const b of [...e.querySelectorAll('p'), e]) { const l = [], t = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); for (let n = t.nextNode(); n; n = t.nextNode()) l.push(n); const i = l.map((n) => n.data).join('').indexOf(w); if (i < 0) continue; l[0].parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); let k = 0; for (const n of l) { if (i >= k && i < k + n.length) r.setStart(n, i - k); if (i + w.length > k && i + w.length <= k + n.length) r.setEnd(n, i + w.length - k); k += n.length; } const x = [...r.getClientRects()], f = x[0], z = x.at(-1); return { x: f.left + Math.min(f.width / 2, 20), y: f.top + f.height / 2, from: [f.left + 1, f.top + f.height / 2], to: [z.right - 1, z.top + z.height / 2] }; } return null; }, [words, root]); if (!box) throw new Error(`“${words}” is not on the screen`); return box; };
  /** Opens the menu of Windows on some words, without showing it; gives what it offers. */
  const menu = async (words, { root, select } = {}) => { await ready; const s = await spot(words, root); if (select) { await p.mouse.move(...s.from); await p.mouse.down(); await p.mouse.move(...s.to, { steps: 5 }); await p.mouse.up(); } await app.evaluate(() => { globalThis.items = null; }); await p.mouse.click(s.x, s.y, { button: 'right' }); for (let i = 0; i < 40; i++) { const l = await app.evaluate(() => globalThis.items?.map((x) => x.label ?? x.role ?? x.type)); if (l) return l; await p.waitForTimeout(50); } throw new Error(`no menu on “${words}”`); };
  const choose = (label) => app.evaluate((_e, t) => { const i = globalThis.items.find((x) => x.label?.startsWith(t)); if (!i) throw new Error(`${t} is not in ${globalThis.items.map((x) => x.label)}`); i.click(); }, label);
  return { spot, menu, choose };
}
