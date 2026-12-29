/* Rebuilds game/vendor/phone-link.js: PeerJS (WebRTC signalling), MQTT.js (relay fallback) and qrcode-generator (QR), all MIT, as one ES module.
   npm i peerjs@1.5.5 mqtt@5.18.1 qrcode-generator@1.4.4   (in any folder outside the repo)
   node tools/phone_link.mjs /that/folder */
import * as esbuild from 'esbuild'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const dir = path.resolve(process.argv[2] || '.'), out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../game/vendor/phone-link.js');
await esbuild.build({
  stdin: { contents: "export { Peer } from 'peerjs'; export { default as mqtt } from 'mqtt'; export { default as qrcode } from 'qrcode-generator';", resolveDir: dir },
  bundle: true, minify: true, format: 'esm', platform: 'browser', mainFields: ['browser', 'module', 'main'], target: ['safari16.4', 'chrome110'], outfile: out, legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  banner: { js: '/* PeerJS 1.5.5, MQTT.js 5.18.1, qrcode-generator 1.4.4. MIT licences. Built by tools/phone_link.mjs. */' },
});
console.log(out, (fs.statSync(out).size / 1e3).toFixed(0) + ' kB');
