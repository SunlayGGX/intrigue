// Builds the Windows app and its installer, release/Intrigue-setup.exe.
//   1. type-check and vite build   2. Electron packager: release/Intrigue-win32-x64   3. Inno Setup 6 (https://jrsoftware.org/isdl.php)
// Usage: npm run package:win [-- --dir]     --dir stops before the installer
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { packager } from '@electron/packager';
import { makeArt } from './art.mjs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8')), pkg = json('package.json'), stage = 'release/stage', version = process.env.INTRIGUE_VERSION ?? pkg.version; // another version: to test updates
const iscc = [`${process.env.LOCALAPPDATA}\\Programs\\Inno Setup 6\\ISCC.exe`, `${process.env['ProgramFiles(x86)']}\\Inno Setup 6\\ISCC.exe`].find((f) => existsSync(f));

// Notices of everything that ships inside the app.
const notices = new Map(), mit = readFileSync('LICENSE', 'utf8').split('\n').slice(4).join('\n').trim();
(function add(names) {
  for (const name of names) {
    const dir = `node_modules/${name}`; if (notices.has(name) || name.startsWith('@types/') || !existsSync(dir)) continue;
    const p = json(`${dir}/package.json`), file = readdirSync(dir).find((f) => /^(un)?licen[sc]e/i.test(f)), by = p.author?.name ?? p.author ?? `the ${name} authors`;
    if (!file && !/^(MIT|ISC)$/.test(p.license)) throw new Error(`${name} (${p.license}) has no license file`);
    notices.set(name, `${name} ${p.version} (${p.license})\n${String(p.repository?.url ?? p.repository ?? '').replace(/^git\+/, '')}\n\n${file ? readFileSync(`${dir}/${file}`, 'utf8').trim() : `Copyright (c) ${by}\n\n${mit}`}`);
    add(Object.keys(p.dependencies ?? {}));
  }
})(Object.keys(pkg.dependencies));
writeFileSync('public/licenses.txt', `\ufeffIntrigue contains the work of other people. Thank you.\n\nThe spell checker is Hunspell (MPL 1.1, GPL 2.0 or LGPL 2.1, https://github.com/hunspell/hunspell), built by hunspell-asm.\n\n${[...notices.values()].join(`\n\n${'='.repeat(80)}\n\n`)}\n`);

execFileSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
await makeArt('release/art');
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
for (const d of ['dist', 'dist-main']) cpSync(d, `${stage}/${d}`, { recursive: true });
copyFileSync('release/art/icon.ico', `${stage}/dist-main/icon.ico`);
writeFileSync(`${stage}/package.json`, JSON.stringify({ name: 'intrigue', productName: 'Intrigue', version, description: pkg.description, main: pkg.main, license: 'MIT' }, null, 2));

const [dir] = await packager({
  dir: stage, out: 'release', name: 'Intrigue', executableName: 'Intrigue', platform: 'win32', arch: 'x64', overwrite: true, asar: true, prune: false,
  electronVersion: json('node_modules/electron/package.json').version, appVersion: version, buildVersion: version, icon: 'release/art/icon.ico', appCopyright: 'Copyright (c) 2026 SunlayGGX (MIT License)',
  win32metadata: { CompanyName: 'SunlayGGX', ProductName: 'Intrigue', FileDescription: 'Intrigue', OriginalFilename: 'Intrigue.exe' },
});
for (const f of readdirSync(`${dir}/locales`)) if (!/^(en-US|fr)\.pak$/.test(f)) rmSync(`${dir}/locales/${f}`); // the languages of Chromium's own dialogs
// llama.cpp, which the server downloads for its writing assistant, needs the Visual C++ runtime; a new Windows does not have it.
const vs = 'C:/Program Files/Microsoft Visual Studio', crt = globSync(`${vs}/*/*/VC/Redist/MSVC/*/x64/Microsoft.VC*.CRT`).sort().at(-1); if (!crt) throw new Error(`The Visual C++ runtime was not found in ${vs}`);
mkdirSync(`${dir}/resources/runtime`); for (const f of ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']) copyFileSync(`${crt}/${f}`, `${dir}/resources/runtime/${f}`);
console.log(`${dir} ready`);
if (!process.argv.includes('--dir')) {
  if (!iscc) throw new Error('Inno Setup 6 is needed: https://jrsoftware.org/isdl.php');
  execFileSync(iscc, ['/Qp', `/DAppVersion=${version}`, 'installer\\intrigue.iss'], { stdio: 'inherit' });
  console.log(`release/Intrigue-setup.exe ${Math.round(statSync('release/Intrigue-setup.exe').size / 1048576)} MB`);
}
