// Starts the packaged app as a user would have it, with its own folders. Runs in a test machine:
//   node tests/app/<name>.mjs   with INTRIGUE_EXE=path of Intrigue.exe
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

export const exe = process.env.INTRIGUE_EXE ?? path.resolve('release/Intrigue-win32-x64/Intrigue.exe'), out = process.env.INTRIGUE_OUT ?? 'release/shots';
fs.mkdirSync(out, { recursive: true });
export const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'intrigue-'));
export async function open({ role = 'client', home = fresh(), data = path.join(home, 'db'), settings } = {}) {
  if (settings) fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify(settings));
  const app = await _electron.launch({ executablePath: exe, args: [], colorScheme: null, env: { ...process.env, INTRIGUE_HOME: home, INTRIGUE_ROLE: role, INTRIGUE_DATA: data } }), page = await app.firstWindow(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(12e3); await page.waitForSelector('.app, .welcome');
  const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: path.join(out, `${name}.png`) }); };
  return { app, page, errors, home, data, shot, quit: async () => { const done = new Promise((ok) => app.process().once('exit', ok)); await app.evaluate(({ app: a }) => a.quit()).catch(() => {}); await done; } };
}
let failed = 0;
export async function step(name, f) { const t = Date.now(); try { await f(); console.log(`ok    ${name} (${Date.now() - t} ms)`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.stack ?? e).split('\n').slice(0, 8).join('\n      ')}`); } }
export const end = () => { console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0); };
