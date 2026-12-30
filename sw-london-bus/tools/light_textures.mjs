/* GPU texture compression, run after tools/build.mjs:   node tools/light_textures.mjs [--dir dist] [--only regex] [--check]
   Writes <image>.ktx2 beside every WebP/PNG/JPEG in <dir>/assets that core/assets.js may load as a texture, a list in <dir>/assets/ktx2.json, and the Basis transcoder in
   <dir>/vendor/basis/. The originals stay (canvas readers and flipY users need them; the game fetches only one of the two). iPhone memory falls from 5.6 MB per 1024 px map to 1.4 MB (UASTC -> ASTC 4x4)
   or 0.7-1.4 MB (ETC1S -> ETC2/ASTC).  Colour maps, cut-outs included: ETC1S, high quality. Normal maps: UASTC with rate-distortion optimisation + Zstandard.
   The encoder (npm ktx2-encoder 0.6.0, MIT, Basis Universal wasm) installs itself into node_modules/.light-tools; results are cached there by content. Decoding uses python3 + Pillow. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), TL = path.join(ROOT, 'node_modules/.light-tools'), PK = path.join(TL, 'node_modules/ktx2-encoder/dist/node/index.js'), CACHE = path.join(TL, 'cache');
const PY = 'import sys\nfrom PIL import Image\ni=Image.open(sys.argv[1]);a=i.mode in("RGBA","LA","PA") or "transparency" in i.info;i=i.convert("RGBA");w,h=i.size;W,H=[max(4,(v+2)//4*4) for v in(w,h)]\nif (W,H)!=(w,h):i=i.resize((W,H),3)\na=a and i.getextrema()[3][0]<255\nsys.stdout.buffer.write(W.to_bytes(4,"little")+H.to_bytes(4,"little")+bytes([a,0,0,0])+i.tobytes())';
const decode = f => { const r = spawnSync('python3', ['-I', '-c', PY, f], { maxBuffer: 1 << 28 }); if (r.status) throw new Error(f + ' ' + r.stderr); const b = r.stdout; return { width: b.readUInt32LE(0), height: b.readUInt32LE(4), alpha: !!b[8], data: new Uint8Array(b.buffer, b.byteOffset + 12, b.length - 12) }; };
/* normal maps that come out as well, or hardly worse, in the small format, at a third of the bytes and half the graphics memory: mean error in degrees, fine against small: hands 1.1 / 1.5, bark 1.8 / 3.0 */
const SMALL = new Set(['hands_n.webp', 'bark_n.webp']);
if (!isMainThread) {
  const { encodeToKTX2 } = await import(pathToFileURL(PK).href);
  parentPort.on('message', async j => {
    try {
      const im = decode(j.src); if (im.height >= im.width * 4) { fs.writeFileSync(j.out + '.skip', ''); parentPort.postMessage({ ...j, strip: true }); return; } const name = path.basename(j.src).toLowerCase(), normal = /(^|[_\-.])(n|nrm|nor|normal|normals)(?=[_\-.\d])/.test(name), data = normal || /(^|[_\-.])(r|orm|arm|rough|roughness|mask|ao|metal|h|height|data|mr)(?=[_\-.\d])/.test(name), fine = normal && !SMALL.has(name);
      const o = { enableDebug: false, isUASTC: fine, generateMipmap: true, isKTX2File: true, needSupercompression: fine, isNormalMap: normal, isPerceptual: !data, isSetKTX2SRGBTransferFunc: !data, imageDecoder: async () => im, ...(fine ? { uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 2.2 } : { qualityLevel: 235, compressionLevel: 2 }) };
      const out = await encodeToKTX2(new Uint8Array(1), o); fs.writeFileSync(j.out, out); parentPort.postMessage({ ...j, w: im.width, h: im.height, kind: fine ? 'UASTC' : 'ETC1S', bytes: out.length });
    } catch (e) { parentPort.postMessage({ ...j, error: String(e).slice(0, 300) }); }
  });
} else {
  const a = process.argv, g = k => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1]; }, dir = path.resolve(ROOT, g('--dir') || 'dist'), only = g('--only') && new RegExp(g('--only')), A = path.join(dir, 'assets');
  if (!fs.existsSync(PK)) { fs.mkdirSync(TL, { recursive: true }); if (!fs.existsSync(path.join(TL, 'package.json'))) fs.writeFileSync(path.join(TL, 'package.json'), '{"private":true}'); execFileSync('npm', ['install', '--prefix', TL, '--no-audit', '--no-fund', 'ktx2-encoder@0.6.0'], { stdio: 'inherit' }); } fs.mkdirSync(CACHE, { recursive: true });
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  /* never compressed: the sky's packed rows, buildings (repacks its images itself), strips at least 4 times as tall as wide (cut into array textures through a canvas), and anything a module says it reads through a canvas (list in assets/<module>/noktx.txt, one name or regex per line) */
  const skipOf = {}; const skip = f => { const m = path.relative(A, f).split(path.sep)[0]; if (m === 'sky' || m === 'buildings') return true; skipOf[m] ??= fs.existsSync(path.join(A, m, 'noktx.txt')) ? fs.readFileSync(path.join(A, m, 'noktx.txt'), 'utf8').split('\n').filter(Boolean).map(l => new RegExp(l.trim())) : []; return skipOf[m].some(r => r.test(path.relative(path.join(A, m), f))); };
  const files = walk(A).filter(f => /\.(webp|png|jpe?g)$/i.test(f) && !skip(f) && (!only || only.test(f))), jobs = [], done = [];
  for (const f of files) { const h = crypto.createHash('sha1').update((SMALL.has(path.basename(f)) ? 'v5s' : 'v5') + path.basename(f)).update(fs.readFileSync(f)).digest('hex'); jobs.push({ src: f, out: path.join(CACHE, h + '.ktx2') }); }
  const todo = jobs.filter(j => !fs.existsSync(j.out) && !fs.existsSync(j.out + '.skip')); console.log(files.length, 'images,', todo.length, 'to encode'); if (a.includes('--check')) process.exit(0);
  await new Promise(ok => { let n = todo.length; if (!n) return ok(); for (let k = 0; k < Math.min(2, n); k++) { const w = new Worker(fileURLToPath(import.meta.url), { workerData: 1, stdout: true, stderr: true }), next = () => { const j = todo.shift(); if (j) w.postMessage(j); else w.terminate(); }; w.on('message', m => { if (m.strip) console.log('  strip, left alone', path.relative(A, m.src)); else if (m.error) console.log('  FAILED', path.relative(A, m.src), m.error); else console.log(' ', m.kind, `${m.w}x${m.h}`, (fs.statSync(m.src).size / 1024 | 0) + ' ->', (m.bytes / 1024 | 0) + ' KB', path.relative(A, m.src)); if (!--n) ok(); next(); }); next(); } });
  let bytes = 0; for (const j of jobs) if (fs.existsSync(j.out)) { fs.copyFileSync(j.out, j.src + '.ktx2'); bytes += fs.statSync(j.out).size; done.push('assets/' + path.relative(A, j.src).split(path.sep).join('/')); }
  if (!only) fs.writeFileSync(path.join(A, 'ktx2.json'), JSON.stringify(done.sort()));
  const B = path.join(dir, 'vendor/basis'); fs.mkdirSync(B, { recursive: true }); for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) fs.copyFileSync(path.join(ROOT, 'node_modules/three/examples/jsm/libs/basis', f), path.join(B, f));
  console.log(done.length, 'compressed,', (bytes / 1e6).toFixed(1), 'MB'); process.exit(0);
}
