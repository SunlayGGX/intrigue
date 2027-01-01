import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Bridge } from '../core/bridge.ts';

// Errors cross over as "Error invoking remote method 'x': Error: text": keep the text.
const call = (name: string, ...a: unknown[]) => ipcRenderer.invoke(name, ...a).catch((e: Error) => { throw new Error(e.message.replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')); });
let progress: (share: number) => void = () => {};
ipcRenderer.on('progress', (_e, n: number) => progress(n));
const heard = new Map<string, (part: string) => void>();
ipcRenderer.on('said', (_e, x: { id: string; part: string }) => heard.get(x.id)?.(x.part));

const bridge: Bridge = {
  load: () => call('load'),
  update: (u) => ipcRenderer.send('update', u), aware: (u) => ipcRenderer.send('aware', u), prefs: (p) => ipcRenderer.send('prefs', p),
  addFile: async (f) => { const path = webUtils.getPathForFile(f); return call('add-file', path ? { path } : { bytes: new Uint8Array(await f.arrayBuffer()), ext: (f.name.split('.').pop() || f.type.split('/').pop() || '').toLowerCase() }); },
  server: (p) => call('server', p), saveNow: () => call('save-now'), newKey: () => call('new-key'), openFolder: () => call('open-folder'),
  ask: (id, kind, ask, on) => { if (on) heard.set(id, on); return call('ask', id, kind, ask).finally(() => heard.delete(id)); }, hush: (id) => ipcRenderer.send('hush', id),
  assistant: (p) => call('assistant', p), lookUp: (word, french) => call('look-up', word, french), video: (id) => call('video', id), misspelled: (l) => call('misspelled', l), point: (p) => { ipcRenderer.sendSync('point', p); },
  join: (p) => call('join', p), leave: () => call('leave'),
  checkUpdate: () => call('check-update'), installUpdate: (on) => { progress = on; return call('install-update'); },
  other: (x) => ipcRenderer.send('other', x),
  frame: (back, ink) => ipcRenderer.send('frame', back, ink), fullscreen: (on) => ipcRenderer.send('fullscreen', on),
  on: (e) => { for (const k of ['update', 'aware', 'net', 'file', 'conflicts', 'word', 'prefs', 'release', 'other'] as const) ipcRenderer.on(k, (_e, x) => e[k](x as never)); },
};
contextBridge.exposeInMainWorld('bridge', bridge);
