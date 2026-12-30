import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Bridge } from '../core/bridge.ts';

// Errors cross over as "Error invoking remote method 'x': Error: text": keep the text.
const call = (name: string, ...a: unknown[]) => ipcRenderer.invoke(name, ...a).catch((e: Error) => { throw new Error(e.message.replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')); });
let progress: (share: number) => void = () => {};
ipcRenderer.on('progress', (_e, n: number) => progress(n));

const bridge: Bridge = {
  load: () => call('load'),
  update: (u) => ipcRenderer.send('update', u), aware: (u) => ipcRenderer.send('aware', u), prefs: (p) => ipcRenderer.send('prefs', p),
  addFile: async (f) => { const path = webUtils.getPathForFile(f); return call('add-file', path ? { path } : { bytes: new Uint8Array(await f.arrayBuffer()), ext: (f.name.split('.').pop() || f.type.split('/').pop() || '').toLowerCase() }); },
  server: (p) => call('server', p), saveNow: () => call('save-now'), newKey: () => call('new-key'), openFolder: () => call('open-folder'),
  join: (p) => call('join', p), leave: () => call('leave'),
  checkUpdate: () => call('check-update'), installUpdate: (on) => { progress = on; return call('install-update'); },
  frame: (back, ink) => ipcRenderer.send('frame', back, ink), fullscreen: (on) => ipcRenderer.send('fullscreen', on),
  on: (e) => { for (const k of ['update', 'aware', 'net', 'file', 'conflicts'] as const) ipcRenderer.on(k, (_e, x) => e[k](x as never)); },
};
contextBridge.exposeInMainWorld('bridge', bridge);
