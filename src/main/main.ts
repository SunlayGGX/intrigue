// The desktop process: owns the copy of the stories on this computer, serves or joins the team, and opens the window.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, Menu, Tray, app, dialog, ipcMain, nativeImage, nativeTheme, net, protocol, screen, session, shell } from 'electron';
import * as Y from 'yjs';
import { applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { MODELS, type Asks, type Duty } from '../core/assistant.ts';
import { COLORS, type Across, type Bridge, type Net, type Point, type Prefs, type Release, type Start, type WordAction } from '../core/bridge.ts';
import { WHY_KEY } from '../core/keys.ts';
import { schema } from '../core/schema.ts';
import { certFingerprint, inviteOf, makeCertificate, readInvite, type Address } from './cert.ts';
import { readDoc, readSafe, writeDoc, writeSafe } from './disk.ts';
import { Engine } from './engine.ts';
import { Link } from './link.ts';
import { Media, isMedia, kindOf, typeOf } from './media.ts';
import { Host } from './server.ts';
import { learn, like, misspelled } from './spelling.ts';
import { download, installerArgs, intact, newer, type Offer } from './update.ts';

dns.setDefaultResultOrder('ipv4first'); // a computer name often gives an IPv6 link-local address first, which Node cannot use
if (process.env.INTRIGUE_HOME) app.setPath('userData', path.resolve(process.env.INTRIGUE_HOME));
app.setAppUserModelId('app.intrigue.desktop');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

interface Settings { prefs: Prefs; server: { port: number; adapter: string; every: number; use?: Record<Duty, string> }; link?: Address; /** The last server that got these stories. */ met?: string; /** When the server last had everything from here, and last saved. */ last?: { synced: number; saved: number }; bounds?: Electron.Rectangle; max?: boolean; /** Where the second window was. */ beside?: Electron.Rectangle; version?: string; told?: boolean; /** The version that is being installed. */ coming?: string }
const home = app.getPath('userData'), settingsFile = path.join(home, 'settings.json'), dist = path.join(__dirname, '..', 'dist'), icon = path.join(__dirname, 'icon.ico');
const saved = readSafe(settingsFile, (b) => JSON.parse(b.toString()) as Partial<Settings>) ?? {};
const settings: Settings = { ...saved, prefs: { name: '', color: COLORS[Math.floor(Math.random() * COLORS.length)], theme: 'system', seen: {}, ...saved.prefs }, server: { port: 4790, adapter: '', every: 5, ...saved.server } };
const keep = () => writeSafe(settingsFile, JSON.stringify(settings));

/** The answers given to the installer: `role=` and `data=`. */
const setup = Object.fromEntries((readSafe(path.join(path.dirname(process.execPath), 'setup.txt'), String) ?? '').replace(/^\ufeff/, '').split(/\r?\n/).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const isServer = (process.env.INTRIGUE_ROLE ?? setup.role) === 'server';
/** The server's database is where the installer was told; a client keeps its copy with its settings. */
const folder = isServer ? path.resolve(process.env.INTRIGUE_DATA ?? (setup.data || path.join(app.getPath('documents'), 'Intrigue'))) : path.join(home, 'copy');
const files = { doc: path.join(folder, 'stories', 'stories.bin'), base: path.join(folder, 'stories', 'last-sync.bin'), identity: path.join(folder, 'server', 'identity.json') };

let win: BrowserWindow | null = null, second: BrowserWindow | null = null, tray: Tray | null = null, quitting = false;
let doc: Y.Doc, media: Media, link: Link | null = null, host: Host | null = null, engine: Engine | null = null, identity: { key: string; cert: string; team: string } | null = null;
let unsaved = false, savedAt = 0, problem = '', listening = false, timer: NodeJS.Timeout | undefined, retry: NodeJS.Timeout | undefined;
/** `but`: the window that it comes from. */
const tell = (channel: string, x?: unknown, but?: unknown) => { for (const w of [win, second]) if (w && !w.isDestroyed() && w.webContents !== but) w.webContents.send(channel, x); };

// ---- Saving. A client saves its copy a second after a change; the server at the pace of its settings. ----
function save(asked = false) {
  if (!unsaved && !asked) return;
  writeDoc(files.doc, doc); if (link) writeDoc(files.base, link.base);
  unsaved = false; savedAt = Date.now(); host?.saved(savedAt); tellNet();
}
const trySave = () => { try { save(); if (problem.startsWith('Could not save')) { problem = ''; tellNet(); } } catch (e) { problem = `Could not save in ${folder}: ${(e as Error).message}`; tellNet(); } };
function pace() { clearInterval(timer); if (isServer) timer = setInterval(trySave, settings.server.every * 60e3); }

// ---- Network ----
const adapters = () => Object.entries(os.networkInterfaces()).map(([name, l]) => ({ name, addresses: (l ?? []).filter((a) => !a.internal && !a.address.startsWith('fe80')).map((a) => a.address).sort((a, b) => Number(a.includes(':')) - Number(b.includes(':'))) })).filter((a) => a.addresses.length);
function netNow(): Net {
  if (!host || !identity) return { role: 'client', state: link!.state, problem: link!.problem || problem, files: link!.files, savedAt, unsaved, link: { syncedAt: link!.syncedAt, savedAt: link!.savedAt, host: settings.link?.host ?? '', port: settings.link?.port ?? 4790, joined: !!settings.link }, ai: link!.ai };
  const { use: _use, ...s } = settings.server, list = adapters(), ip = list.find((a) => a.name === s.adapter)?.addresses[0], at = !ip ? os.hostname() : ip.includes(':') ? `[${ip}]` : ip;
  return { role: 'server', state: listening ? 'online' : 'offline', problem, files: 0, savedAt, unsaved, ai: atWork(), server: { ...s, assistant: { use: engine!.use, here: MODELS.filter((m) => engine!.has(m.id)).map((m) => m.id), coming: engine!.coming, problem: engine!.problem, memory: Math.round(os.totalmem() / 2 ** 30) }, adapters: list, computer: os.hostname(), invite: inviteOf({ host: at, port: s.port, key: identity.team, pin: certFingerprint(identity.cert) }), folder, people: host.count, atLogin: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin } };
}
const atWork = (): Record<Duty, string> => ({ check: engine?.at('check')?.name ?? '', explain: engine?.at('explain')?.name ?? '' });
let soon: NodeJS.Timeout | undefined;
function tellNet() { clearTimeout(soon); soon = setTimeout(() => tell('net', netNow()), 50); }
async function listen() {
  clearTimeout(retry); listening = false; problem = '';
  const { port, adapter } = settings.server, ip = adapters().find((a) => a.name === adapter)?.addresses[0];
  try {
    if (adapter && !ip) throw new Error(`The network “${adapter}” is not connected.`);
    await host!.start(port, ip); listening = true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    problem = code === 'EADDRINUSE' ? `Another program already uses port ${port}. Pick another one in the settings.` : code === 'EACCES' ? `Windows keeps port ${port} for itself. Pick another one in the settings.` : (e as Error).message;
    retry = setTimeout(() => void listen(), 30e3);
  }
  tellNet();
}

function openCopy() {
  media = new Media(path.join(folder, 'media')); doc = readDoc(files.doc); savedAt = fs.existsSync(files.doc) ? fs.statSync(files.doc).mtimeMs : 0;
  doc.on('update', (u: Uint8Array, origin: unknown) => {
    tell('update', u, origin);
    if (!unsaved) { unsaved = true; if (isServer) tellNet(); else setTimeout(trySave, 1000); }
  });
  if (isServer) {
    identity = readSafe(files.identity, (b) => JSON.parse(b.toString()));
    if (!identity) { identity = { ...makeCertificate(), team: crypto.randomBytes(24).toString('base64url') }; writeSafe(files.identity, JSON.stringify(identity)); }
    host = new Host(doc, media, identity, (f) => tell('file', f));
    host.aware.on('update', ({ added, updated, removed }: Record<string, number[]>, origin: unknown) => { if (origin !== 'window') tell('aware', encodeAwarenessUpdate(host!.aware, [...added, ...updated, ...removed])); tellNet(); });
    engine = new Engine(path.join(folder, 'assistant'), path.join(process.resourcesPath, 'runtime'), (u, o) => net.fetch(u, o), () => { settings.server.use = engine!.use; host!.offers(atWork()); tellNet(); }, process.env.INTRIGUE_ENGINE?.split('|'));
    Object.assign(engine.use, settings.server.use); host.offers(atWork()); host.assistant = (kind, ask, signal) => engine!.ask(kind, ask, signal);
    host.savedAt = savedAt; host.onSave = () => save(true);
    pace(); void listen();
  } else {
    link = new Link(doc, readDoc(files.base), media, schema, () => settings.prefs.name || os.userInfo().username, { state: tellNet, aware: (u) => tell('aware', u), file: (f) => tell('file', f), conflicts: (n) => tell('conflicts', n) });
    link.syncedAt = settings.last?.synced ?? 0; link.savedAt = settings.last?.saved ?? 0;
    if (settings.link) link.connect(settings.link);
  }
}

// ---- Files served to the window ----
const thumbs = path.join(home, 'thumbs');
async function thumb(f: string): Promise<string> {
  const from = media.path(f), png = /\.(png|gif|webp|avif)$/.test(f), to = path.join(thumbs, `${f}.${png ? 'png' : 'jpg'}`);
  if (fs.existsSync(to)) return to;
  try {
    const i = await nativeImage.createThumbnailFromPath(from, { width: 640, height: 640 }), b = png ? i.toPNG() : i.toJPEG(84);
    if (!b.length) return from;
    writeSafe(to, b); return to;
  } catch { return from; } // Windows has no reader for this kind: use the picture itself
}
function sendFile(p: string, type: string, range: string | null): Response {
  const { size } = fs.statSync(p), m = /^bytes=(\d*)-(\d*)$/.exec(range ?? ''), head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'max-age=31536000' };
  const from = m ? (m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))) : 0, to = m && m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(Readable.toWeb(fs.createReadStream(p, { start: from, end: to })) as ReadableStream, { status: m ? 206 : 200, headers: { ...head, 'content-length': String(to - from + 1), ...(m ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) } });
}
async function serve(req: Request): Promise<Response> {
  const url = new URL(req.url), rel = decodeURIComponent(url.pathname), none = new Response('Not found', { status: 404 });
  if (url.host === 'media' || url.host === 'thumb') {
    const f = rel.slice(1); if (!isMedia(f)) return none;
    if (!media.has(f)) try { await link?.fetch(f); } catch { /* offline, or not sent yet */ }
    if (!media.has(f)) return none;
    if (url.host === 'thumb' && kindOf(f) === 'image') { const p = await thumb(f); return sendFile(p, p.endsWith('.jpg') ? 'image/jpeg' : p.endsWith('.png') ? 'image/png' : typeOf(f), null); }
    return sendFile(media.path(f), typeOf(f), req.headers.get('range'));
  }
  const file = path.normalize(path.join(dist, rel === '/' ? 'index.html' : rel));
  return url.host === 'intrigue' && file.startsWith(dist + path.sep) ? net.fetch(pathToFileURL(file).toString()) : none; // never outside dist/
}

// ---- Window ----
function show() { if (!win) return openWindow(); if (win.isMinimized()) win.restore(); if (!win.isVisible() && (settings.max ?? true)) win.maximize(); /* not earlier: it shows a hidden window */ win.show(); win.focus(); }
/** Windows opens a program behind the others when they were in use: after an update it has to be seen. */
function front() { if (!win || process.argv.includes('--hidden')) return; win.setAlwaysOnTop(true); show(); win.setAlwaysOnTop(false); }
/** Where a window was, if that is still on a screen. */
function onScreen(b?: Electron.Rectangle): Electron.Rectangle | undefined { const area = b && screen.getDisplayMatching(b).workArea; return b && area && b.x < area.x + area.width - 80 && b.x + b.width > area.x + 80 && b.y >= area.y - 10 && b.y < area.y + area.height - 80 ? b : undefined; }
function makeWindow(size: Electron.BrowserWindowConstructorOptions): BrowserWindow {
  const w = new BrowserWindow({
    ...size, show: false, title: 'Intrigue', icon, backgroundColor: nativeTheme.shouldUseDarkColors ? '#17161b' : '#f3f3f5',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#eceaf1' : '#1d1b22', height: 52 },
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  w.webContents.on('before-input-event', (_e, k) => { if (k.type === 'keyDown' && k.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
  w.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && !quitting) w.reload(); });
  w.webContents.on('context-menu', (_e, p) => {
    const wc = w.webContents, at = pointed, whyKey = settings.prefs.whyKey ?? WHY_KEY, act = (a: WordAction) => () => wc.send('word', a), items: Electron.MenuItemConstructorOptions[] = p.dictionarySuggestions.slice(0, 5).map((s) => ({ label: s, click: () => wc.replaceMisspelling(s) })); pointed = null;
    if (at?.typo) items.push(...like(at.typo).map((s) => ({ label: s, click: act({ spell: s }) })), { label: `Add “${at.typo}” to the dictionary`, click: () => { learn(at.typo!); wc.send('word', 'learn'); } }, { type: 'separator' });
    if (at?.fix !== undefined) items.unshift({ label: at.fix ? `Change to “${at.fix}”` : `Remove “${at.text}”`, click: act('fix') }, { type: 'separator' });
    if (p.misspelledWord) items.push({ label: `Add “${p.misspelledWord}” to the dictionary`, click: () => learn(p.misspelledWord) }, { type: 'separator' });
    if (p.isEditable) items.push({ role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { label: 'Paste without format', role: 'pasteAndMatchStyle', enabled: p.editFlags.canPaste }); else if (p.selectionText.trim()) items.push({ role: 'copy' });
    if (at) items.push({ type: 'separator' }, ...(at.word ? [{ label: 'Definition', click: act('define') }] : []), { label: 'What does it mean?', click: act('explain') }, ...(at.word ? [{ label: 'Add definition…', click: act('add') }] : []), ...(at.inText ? [{ label: 'Add explanatory side note…', click: act('why'), ...(/^(?:\w+\+)*[A-Z0-9]+$/.test(whyKey) && { accelerator: whyKey, registerAccelerator: false }) }] : []));
    if (items.length) Menu.buildFromTemplate(items).popup({ window: w });
  });
  void w.loadURL('app://intrigue/index.html');
  return w;
}
function openWindow() {
  win = makeWindow({ width: 1440, height: 900, ...onScreen(settings.bounds), minWidth: 980, minHeight: 620 });
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) show(); });
  win.on('session-end', () => { quitting = true; leave(); });
  win.on('close', (e) => {
    settings.bounds = win!.getNormalBounds(); settings.max = win!.isMaximized(); second?.close();
    if (quitting) return;
    if (updateFirst(isServer ? 'hidden' : 'closed', () => (isServer ? win?.hide() : app.quit()))) return e.preventDefault();
    if (!isServer) return;
    e.preventDefault(); win!.hide(); // the team still needs the server
    if (!settings.told) { settings.told = true; tray?.displayBalloon({ title: 'Intrigue still serves your team', content: 'Open or quit it from its icon, next to the clock.', iconType: 'info' }); }
  });
  win.on('closed', () => { win = null; if (!quitting) app.quit(); });
}
let shown = { story: '', sheet: '' };
/** The second window shows a sheet to read it, on the other screen if there is one. The keys stay in the first window. */
function openSecond(x: typeof shown) {
  shown = x;
  if (second) { second.webContents.send('other', { show: x }); if (second.isMinimized()) second.restore(); return second.moveTop(); }
  const here = screen.getDisplayMatching(win!.getBounds()), a = (screen.getAllDisplays().find((d) => d.id !== here.id) ?? here).workArea, width = Math.min(620, a.width), height = Math.min(860, a.height);
  const w = second = makeWindow({ width, height, x: a.x + a.width - width, y: a.y + Math.round((a.height - height) / 2), ...onScreen(settings.beside), minWidth: 420, minHeight: 420 });
  w.once('ready-to-show', () => w.showInactive());
  w.on('close', () => { settings.beside = w.getNormalBounds(); keep(); });
  w.on('closed', () => { second = null; });
}
function leave() { try { save(); if (link) settings.last = { synced: link.syncedAt, saved: link.savedAt }; keep(); } catch (e) { dialog.showErrorBox('Your last changes could not be saved', String((e as Error).message)); } }

if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.quit(); // the lock comes first: asking for it is what tells a running copy to quit
else {
  app.on('second-instance', (_e, argv) => { if (argv.includes('--quit')) app.quit(); else show(); });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { link?.close(); engine?.stop(); void host?.stop(); if (doc) leave(); });
  app.on('web-contents-created', (_e, wc) => {
    // Web and mail links go to the programs of the user; the window shows this app only.
    wc.setWindowOpenHandler(({ url }) => { if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
    wc.on('will-navigate', (e, url) => { if (!url.startsWith('app://intrigue/')) e.preventDefault(); });
    wc.on('will-attach-webview', (e) => e.preventDefault());
  });
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    nativeTheme.themeSource = settings.prefs.theme;
    protocol.handle('app', (r) => serve(r).catch(() => new Response('', { status: 500 })));
    session.defaultSession.setPermissionRequestHandler((_wc, p, answer) => answer(p === 'clipboard-sanitized-write' || p === 'fullscreen'));
    // YouTube only plays for a page that says which app it belongs to, and the pages of this app have no address to send.
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/embed/*'] }, (d, go) => go({ requestHeaders: { ...d.requestHeaders, Referer: 'https://sunlayggx.github.io/intrigue/' } }));
    const speak = session.defaultSession; speak.setSpellCheckerLanguages(['en-US', 'fr'].filter((l) => speak.availableSpellCheckerLanguages.includes(l)));
    try { openCopy(); } catch (e) { dialog.showErrorBox('Intrigue cannot open its database', `${folder}\n\n${(e as Error).message}`); quitting = true; return app.exit(1); }
    if (isServer) {
      tray = new Tray(icon); tray.setToolTip('Intrigue server');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Intrigue', click: show }, { type: 'separator' }, { label: 'Quit and stop serving', click: () => { if (!updateFirst('closed', () => app.quit())) app.quit(); } }]));
      tray.on('click', show);
    }
    openWindow();
    setTimeout(() => void findUpdate(), 15e3); setInterval(() => void findUpdate(), 4 * 3600e3);
  });
}

// ---- What the window asks ----
ipcMain.handle('load', (e): Start => {
  if (e.sender === second?.webContents) return { second: shown, release, doc: Y.encodeStateAsUpdate(doc), aware: null, prefs: settings.prefs, version: app.getVersion(), updated: '', failed: '', net: netNow() };
  const version = app.getVersion(), updated = settings.version && newer(version, settings.version) ? version : '';
  const failed = !updated && settings.coming && newer(settings.coming, version) ? settings.coming : ''; delete settings.coming;
  settings.version = version; keep();
  if (updated || failed) front();
  const here = host ? [...host.aware.getStates().keys()] : [];
  return { doc: Y.encodeStateAsUpdate(doc), aware: here.length ? encodeAwarenessUpdate(host!.aware, here) : null, prefs: settings.prefs, version, updated, failed, release, net: netNow() };
});
ipcMain.on('update', (e, u: Uint8Array) => Y.applyUpdate(doc, new Uint8Array(u), e.sender));
ipcMain.on('other', (_e, x: Across) => { if ('show' in x) openSecond(x.show); else if (win) { win.webContents.send('other', x); show(); } });
let mineId = 0;
ipcMain.on('aware', (_e, raw: Uint8Array) => {
  const u = new Uint8Array(raw); if (!host) return link?.sendAware(u);
  const before = new Set(host.aware.getStates().keys()); applyAwarenessUpdate(host.aware, u, 'window');
  // A reloaded window has a new number: the old one leaves at once.
  for (const id of host.aware.getStates().keys()) if (!before.has(id)) { if (mineId) removeAwarenessStates(host.aware, [mineId], null); mineId = id; }
});
let prefsSoon: NodeJS.Timeout | undefined;
ipcMain.on('prefs', (e, p: Partial<Prefs>) => { Object.assign(settings.prefs, p); tell('prefs', p, e.sender); if (p.theme) nativeTheme.themeSource = p.theme; if (p.second === false) second?.close(); if (p.byHand === false) void findUpdate(); clearTimeout(prefsSoon); prefsSoon = setTimeout(keep, 500); });
ipcMain.on('frame', (e, color: string, symbolColor: string) => { try { BrowserWindow.fromWebContents(e.sender)?.setTitleBarOverlay({ color, symbolColor }); } catch { /* only the color of the window buttons */ } });
ipcMain.on('fullscreen', (_e, on: boolean) => win?.setFullScreen(on));
ipcMain.handle('add-file', async (_e, f: { path?: string; bytes?: Uint8Array; ext?: string }) => {
  const file = f.path ? await media.addPath(f.path) : await media.add(Readable.from([Buffer.from(f.bytes!)]), f.ext ?? '');
  host?.announce(file); return { file, kind: kindOf(file) };
});
ipcMain.handle('server', async (_e, p: { port?: number; adapter?: string; every?: number; atLogin?: boolean }) => {
  const s = settings.server;
  if (p.atLogin !== undefined) app.setLoginItemSettings({ openAtLogin: p.atLogin, args: ['--hidden'] });
  if (p.port !== undefined && !(Number.isInteger(p.port) && p.port >= 1024 && p.port < 65536)) throw new Error('Pick a port between 1024 and 65535.');
  const move = (p.port !== undefined && p.port !== s.port) || (p.adapter !== undefined && p.adapter !== s.adapter);
  Object.assign(s, { port: p.port ?? s.port, adapter: p.adapter ?? s.adapter, every: Math.min(120, Math.max(1, p.every ?? s.every)) }); keep(); pace();
  if (move) await listen(); else tellNet();
});
ipcMain.handle('save-now', async () => { save(true); if (link && link.state !== 'online') return 'here'; await link?.save(); return 'server'; });
// ---- The model of the server, and the dictionary ----
let pointed: Point | null = null;
ipcMain.on('point', (e, p: Point | null) => { pointed = p; e.returnValue = 0; });
const asking = new Map<string, AbortController>();
ipcMain.handle('ask', async (_e, id: string, kind: keyof Asks, ask: any) => {
  const stop = new AbortController(); asking.set(id, stop); let all = '';
  try { for await (const part of (engine ?? link!).ask(kind, ask, stop.signal)) { all += part; tell('said', { id, part }); } return all; } finally { asking.delete(id); }
});
ipcMain.on('hush', (_e, id: string) => asking.get(id)?.abort());
ipcMain.handle('assistant', async (_e, p: Parameters<Bridge['assistant']>[0]) => {
  if (!engine) return;
  if (p.use) { Object.assign(engine.use, p.use); engine.settle(); }
  if (p.cancel) engine.cancel();
  if (p.remove) await engine.remove(p.remove);
  if (p.get) void engine.download(p.get).then(keep);
  keep();
});
ipcMain.handle('misspelled', (_e, words: string[]) => misspelled(words));
/** Only this word goes out, to Wiktionary, and only when somebody asks for its definition. */
ipcMain.handle('look-up', async (_e, word: string, french: boolean) => {
  if (settings.prefs.noLookup) return null;
  const w = encodeURIComponent(word.trim().slice(0, 60).replace(/ /g, '_')), r = await net.fetch(french ? `https://fr.wiktionary.org/w/api.php?action=parse&page=${w}&prop=text&redirects=1&format=json&formatversion=2` : `https://en.wiktionary.org/api/rest_v1/page/definition/${w}?redirect=true`, { signal: AbortSignal.timeout(8e3), credentials: 'omit' });
  if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status));
  return r.text();
});
/** Only the id of the video goes out, to YouTube, when somebody adds its link. */
ipcMain.handle('video', async (_e, id: string) => {
  if (!/^[\w-]{11}$/.test(id)) throw new Error('This is not a video.');
  const get = (u: string) => net.fetch(u, { signal: AbortSignal.timeout(8e3), credentials: 'omit' }), r = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
  const title = r.ok ? String((await r.json()).title ?? '').slice(0, 200) : '';
  for (const size of ['maxresdefault', 'hqdefault']) { const p = await get(`https://i.ytimg.com/vi/${id}/${size}.jpg`); if (p.ok && p.body) { const file = await media.add(Readable.fromWeb(p.body as never), 'jpg'); host?.announce(file); return { title, file }; } }
  return { title, file: '' };
});
ipcMain.handle('new-key', () => { identity!.team = crypto.randomBytes(24).toString('base64url'); writeSafe(files.identity, JSON.stringify(identity)); host!.lock(identity!.team); tellNet(); });
ipcMain.handle('open-folder', () => { fs.mkdirSync(folder, { recursive: true }); void shell.openPath(folder); });
ipcMain.handle('join', (_e, p: { invite?: string; host?: string; port?: number; fresh?: boolean }) => {
  const old = settings.link, to = p.invite !== undefined ? readInvite(p.invite) : old && { ...old, host: p.host?.trim() || old.host, port: p.port ?? old.port };
  if (!to) throw new Error('This is not an invitation. Copy the whole line from the settings of the server.');
  // Another team's server: its people must not receive these stories without a decision.
  if (p.fresh === undefined && settings.met && settings.met !== to.pin && doc.getMap('stories').size) return { other: true };
  if (settings.met !== to.pin) { delete settings.last; link!.syncedAt = link!.savedAt = 0; }
  settings.link = to; settings.met = to.pin; keep();
  if (p.fresh) {
    link!.close(); unsaved = true; save();
    fs.renameSync(path.dirname(files.doc), path.join(folder, `stories-before-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}`));
    unsaved = false; second?.close(); openCopy(); win?.reload();
  } else link!.connect(to);
  return {};
});
ipcMain.handle('leave', () => { delete settings.link; keep(); link!.close(); tellNet(); });

// ---- Updates: found and downloaded by themselves, installed on the way out. Or all of it with the button in the settings. ----
type Found = Offer & { notes: string };
const setupFile = (version: string) => path.join(app.getPath('temp'), `Intrigue-${version}-setup.exe`);
let offer: Found | null = null, ready: Found | null = null, release: Release | null = null, getting: { version: string; file: Promise<string> } | null = null, updating = false, notBefore = 0;
function setRelease(r: Release | null) { release = r; tell('release', r); }
async function askGitHub(): Promise<Found | null> {
  const r = await net.fetch('https://api.github.com/repos/SunlayGGX/intrigue/releases/latest', { headers: { accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`The update check failed (${r.status}). Try again later.`);
  const x = (await r.json()) as { tag_name: string; body?: string; assets: { name: string; browser_download_url: string; digest?: string; size: number }[] }, version = x.tag_name.replace(/^v/, ''), a = x.assets.find((f) => f.name === 'Intrigue-setup.exe');
  return a && newer(version, app.getVersion()) ? { url: a.browser_download_url, digest: a.digest, size: a.size, version, notes: x.body ?? '' } : null;
}
/** The installer on this computer. It is downloaded once, even if the button is pressed meanwhile. */
function fetchSetup(o: Found): Promise<string> {
  if (getting?.version === o.version) return getting.file;
  const file = setupFile(o.version), mine = getting = { version: o.version, file: (async () => { if (!(await intact(file, o.digest))) await download((u) => net.fetch(u), o, file, (share) => tell('progress', share)); return file; })().finally(() => { if (getting === mine) getting = null; }) };
  return mine.file;
}
async function findUpdate() {
  if (settings.prefs.byHand || setup.role === undefined || Date.now() < notBefore) return; // not from the installer: a copy to develop or to test
  fs.rm(setupFile(app.getVersion()), () => {}); // the one that brought us here
  try {
    const o = await askGitHub(); if (!o || o.version === ready?.version) return;
    await fetchSetup(o); ready = o; setRelease({ version: o.version, notes: o.notes });
  } catch { /* not connected: the next time */ }
}
/** Runs the installer. It closes this copy (Intrigue.exe --quit) once it has its permission, so this only ends if it stops before that, and then nothing changed. */
async function install(o: Found, back: Parameters<typeof installerArgs>[0]): Promise<never> {
  const file = await fetchSetup(o); settings.coming = o.version; keep();
  return new Promise((_ok, fail) => {
    const p = spawn(file, installerArgs(back), { detached: true, stdio: 'ignore' });
    p.on('error', (x) => fail(new Error(`The installer did not start: ${x.message}`)));
    p.on('exit', () => fail(new Error('The update was not installed. Nothing changed.')));
    p.unref();
  });
}
/** On the way out: installs what is ready, if there is something. `otherwise`: how to close without it. */
function updateFirst(back: 'hidden' | 'closed', otherwise: () => void): boolean {
  const o = ready; if (!o || updating || settings.prefs.byHand) return false;
  trySave(); if (unsaved) return false;
  updating = true; setRelease({ version: o.version, notes: o.notes, closing: true });
  install(o, back).catch(() => { updating = false; ready = null; notBefore = Date.now() + 24 * 3600e3; setRelease(null); otherwise(); }); // refused, or nobody was there to answer: not at every closing
  return true;
}
ipcMain.handle('check-update', async () => { offer = await askGitHub(); return offer && { version: offer.version, notes: offer.notes }; });
ipcMain.handle('install-update', async () => {
  const o = offer ?? ready; if (!o) throw new Error('There is no update to install.');
  save(); updating = true;
  try { await install(o, 'window'); } catch (e) { updating = false; delete settings.coming; keep(); throw e; }
});
