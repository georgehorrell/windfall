/* Bundles game/ into dist/: plain files, one main.js, workers at their own paths, credits.json, versioned sw.js.
   node tools/build.mjs [--version N] [--textures: also write GPU-compressed copies, slow the first time] */
import * as esbuild from 'esbuild'; import fs from 'fs'; import crypto from 'crypto'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), G = path.join(ROOT, 'game'), D = path.join(ROOT, 'dist');
const i = process.argv.indexOf('--version'), V = i > 0 ? process.argv[i + 1] : 'dev';
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(G).map(f => path.relative(G, f)), workers = files.filter(f => f.endsWith('.worker.js') || f.endsWith('.worklet.js'));
const EXTRA = ['play/pad-page.js', 'vendor/phone-link.js'].filter(f => files.includes(f));
const opt = { bundle: true, minify: true, format: 'esm', target: ['safari16.4', 'chrome110'], outdir: D, outbase: G, absWorkingDir: ROOT, logLevel: 'warning', legalComments: 'none' };
await esbuild.build({ ...opt, entryPoints: [path.join(G, 'main.js'), ...[...workers, ...EXTRA].map(f => path.join(G, f))], splitting: false });
for (const f of files) {
  if (/\.(js|md|map|txt|py)$/.test(f) && f !== 'sw.js' || path.basename(f).startsWith('.')) continue;
  fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.copyFileSync(path.join(G, f), path.join(D, f));
}
const C = path.join(ROOT, 'CREDITS.d'), credits = fs.existsSync(C) ? fs.readdirSync(C).filter(f => f.endsWith('.md')).sort().map(f => ({ module: f.slice(0, -3), text: fs.readFileSync(path.join(C, f), 'utf8') })) : [];
credits.push({ module: 'three.js', text: 'three.js, © 2010-2026 three.js authors, MIT licence.' });
fs.mkdirSync(path.join(D, 'data'), { recursive: true }); fs.writeFileSync(path.join(D, 'data/credits.json'), JSON.stringify(credits));
fs.writeFileSync(path.join(D, 'index.html'), fs.readFileSync(path.join(G, 'index.html'), 'utf8').replace(/<!--dev-->.*?<!--\/dev-->\n?/s, '').replace('src="main.js"', `src="main.js?v=${V}"`).replace('href="play/ui.css"', `href="play/ui.css?v=${V}"`));
if (files.includes('pad.html')) fs.writeFileSync(path.join(D, 'pad.html'), fs.readFileSync(path.join(G, 'pad.html'), 'utf8').replace(/<!--dev-->.*?<!--\/dev-->\n?/s, '').replace('play/pad.css"', `play/pad.css?v=${V}"`).replace('play/pad-page.js"', `play/pad-page.js?v=${V}"`));
(await import('child_process')).execFileSync(process.execPath, [path.join(ROOT, 'tools/split_packs.mjs'), D], { cwd: ROOT, stdio: 'inherit' });   // the closest shapes into files of their own, fetched while driving
if (process.argv.includes('--textures')) (await import('child_process')).execFileSync(process.execPath, [path.join(ROOT, 'tools/light_textures.mjs'), '--dir', 'dist'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });   // before the hashes, so the service worker knows the compressed files
if (files.includes('sw.js')) {
  const hashes = Object.fromEntries(walk(D).map(f => [path.relative(D, f), crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 10)]));
  const shell = ['./', 'index.html', `main.js?v=${V}`, `play/ui.css?v=${V}`, 'pad.html', `play/pad.css?v=${V}`, `play/pad-page.js?v=${V}`, 'vendor/phone-link.js', 'data/credits.json', 'data/terrain.json', 'data/terrain.i16.gz', 'data/routes.json.gz', 'data/drives.json.gz', ...workers, ...files.filter(f => /^(manifest|icon)|^play\/.*\.(woff2|png|webp|svg)$/.test(f))].filter(f => f === './' || fs.existsSync(path.join(D, f.split('?')[0])));
  fs.writeFileSync(path.join(D, 'sw.js'), fs.readFileSync(path.join(G, 'sw.js'), 'utf8').replace(/^\/\*.*?\*\/\s*/s, '').replaceAll('__VERSION__', V).replace(/(['"]?)__SHELL__\1/g, JSON.stringify(shell)).replace(/(['"]?)__HASHES__\1/g, JSON.stringify(hashes)));
}
const all = walk(D), sz = f => fs.statSync(f).size, by = {}; for (const f of all) { const k = path.relative(D, f).split('/').slice(0, 2).join('/'); by[k] = (by[k] || 0) + sz(f); }
console.log('dist', V, all.length, 'files', (all.reduce((a, f) => a + sz(f), 0) / 1e6).toFixed(1) + ' MB'); for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('  ' + (v / 1e6).toFixed(2).padStart(7) + ' MB ' + k);
