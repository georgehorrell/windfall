import * as THREE from 'three';
const VARY = `
varying vec3 vT; varying vec3 vB; varying vec3 vW;`;
const TANG = `
 vec3 bn = normal.xyz; vec3 bt = abs(bn.y) > .985 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), bn)); vec3 bb = cross(bn, bt);
 vT = normalMatrix * bt; vB = normalMatrix * bb; vW = (modelMatrix * vec4(position, 1.)).xyz;`;
const NOISE = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }`;
export function opaqueMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec4 aC; attribute vec4 aD; varying vec2 vU; varying vec4 vC; flat varying vec4 vD;' + VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aUv; vC = aC; vD = aD;' + TANG);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vU; varying vec4 vC; flat varying vec4 vD;${VARY}
uniform sampler2DArray tA; uniform sampler2DArray tN; uniform float uWet; uniform float uNight;${NOISE}
const float SC[12] = float[12](1.95, 2.25, 1.5, 1.2, 2.2, 1.0, 3.0, 5.2, 2.6, 2.0, 2.4, 2.1);
const float NS[12] = float[12](1.1, 1.0, 1.1, .9, .5, .8, 1.0, 1.0, 1.1, .7, .6, 1.2);`)
      .replace('#include <map_fragment>', `
 int bl = int(vD.x + .5); float bs = vD.z; vec3 buv = vec3(vU / SC[bl], vD.x); buv.y = 1. - buv.y; vec4 bx = texture(tA, buv);
 vec3 btint = vC.rgb * 1.5; btint = pow(btint, vec3(2.2)); vec3 bc = bx.rgb * btint; float brough = vD.w > 0. ? vD.w / 255. : clamp(.35 + bx.a * .62, 0., 1.);
 if (vD.w > 0.) bc = mix(bc, btint * .604, .55); if (bl == 4) bc *= .84; if (bl < 4) { float bv = h21(floor(vec2(vU.x / .225 + .5 * mod(floor(vU.y / .075), 2.), vU.y / .075)) + bs); bc *= mix(1., .72 + .5 * bv, .55); }
 float m1 = vn(vU * .55 + bs), m2 = vn(vU * vec2(2.6, .42) + bs * 1.7), m3 = vn(vU * 7. + bs);
 bool wallish = bl < 7 || bl > 9; float hgt = vU.y;
 if (vD.y > 0.) {
  float gk = vD.y / 255.; bc *= .8 + .3 * m1; bc *= 1. - gk * .42 * smoothstep(.42, .85, m2);                                  // streaks and patches
  float damp = smoothstep(1.15 * (.55 + m1), .0, hgt); bc *= mix(vec3(1.), vec3(.62, .64, .56), damp * gk);                      // rising damp and splash by the pavement
  bc = mix(bc, bc * vec3(.72, .84, .6), smoothstep(.45, .05, hgt) * smoothstep(.45, .75, m3) * gk);                              // algae
 } else if (bl == 7 || bl == 8) {
  bc *= .82 + .34 * m1; float mo = smoothstep(.56, .8, vn(vU * 1.6 + bs * 3.) * .65 + m3 * .4); bc = mix(bc, vec3(.105, .115, .05), mo * .5);
  bc *= .9 + .2 * h21(floor(vU / vec2(.3, .22)) + bs);
 } else if (bl == 9) { bc *= .7 + .55 * m1; bc = mix(bc, bc * .55, smoothstep(.6, .72, vn(vU * .22 + bs * 2.))); }
 bc *= mix(vec3(1.), vec3(vC.a), .92);
 float wetk = uWet * (bl == 7 || bl == 8 || bl == 9 ? 1. : .45 * smoothstep(3.5, 0., hgt) + .12); bc *= 1. - .38 * wetk; brough = mix(brough, bl > 6 && bl < 10 ? .28 : brough * .72, wetk);
 diffuseColor.rgb = bc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = brough;')
      .replace('#include <normal_fragment_maps>', `
 { vec2 nx = texture(tN, buv).rg * 2. - 1.; nx *= NS[bl] * (vD.w > 0. ? .25 : 1.); normal = normalize(normalize(vT) * nx.x * faceDirection + normalize(vB) * nx.y * faceDirection + normal * sqrt(max(.05, 1. - dot(nx, nx)))); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= .35 + .65 * vC.a; reflectedLight.indirectSpecular *= vC.a * vC.a;');
  };
  m.customProgramCacheKey = () => 'bld-solid'; return m;
}
const DETAIL = `
varying vec2 vU; varying vec4 vC; flat varying vec4 vD; flat varying vec2 vS;${VARY}
uniform sampler2D tS; uniform sampler2D tD; uniform float uWet, uNight, uLit, uShop, uTime, uGW, uGS, uOn;${NOISE}
float bar(float x, float n, float w, float t) { float c = w / n; float k = clamp(floor(x / c + .5), 1., n - 1.); return n < 1.5 ? 9. : abs(x - k * c) - t; }
float box4(vec2 p, vec2 a, vec2 b) { vec2 q = min(p - a, b - p); return min(q.x, q.y); }
/* distance into the glass: below zero is frame. lead = thin glazing lines drawn over the glass */
float pane(vec2 p, vec2 s, int t, float sd, out float lead, out float depth) {
 lead = 9.; depth = 0.; float g;
 if (t <= 3) {
  float mid = s.y * .5; g = box4(p, vec2(.055, .085), s - vec2(.055, .05)); g = min(g, abs(p.y - mid) - .021); bool up = p.y > mid; depth = up ? 0. : 1.; float w = s.x - .11, x = p.x - .055;
  if (t == 1) g = min(g, bar(x, 2., w, .011)); else if (t == 2) { g = min(g, bar(x, 3., w, .01)); g = min(g, bar(up ? p.y - mid : p.y, 2., mid, .01)); } else if (t == 3 && up) { g = min(g, bar(x, max(2., floor(w / .3)), w, .01)); g = min(g, bar(p.y - mid, 2., mid - .04, .01)); }
 } else if (t == 4 || t == 5) {
  float n = max(1., floor(s.x / .62 + .4)); g = box4(p, vec2(.05), s - .05); g = min(g, bar(p.x, n, s.x, .032)); float cx = fract(p.x / s.x * n), ci = floor(p.x / s.x * n); float tr = s.y * .72;
  if (t == 4) { g = min(g, abs(p.y - tr) - .028); if (p.y > tr) { vec2 q = vec2(p.x + p.y * .62, p.x - p.y * .62); lead = min(abs(fract(q.x / .15) - .5), abs(fract(q.y / .15) - .5)) * .15 - .003; } }
  else { if (h11(ci + sd) > .5 || n < 2.) g = min(g, abs(p.y - tr) - .035); float e = min(cx, 1. - cx) * s.x / n; if (h11(ci + sd) > .5) g = min(g, e - .062); }
 } else if (t == 6 || t == 18) { float n = max(1., floor(s.x / 1.15 + .5)); g = box4(p, vec2(t == 18 ? .07 : .045), s - .045); g = min(g, bar(p.x, n, s.x, .035)); if (t == 18) g = min(g, abs(p.y - 1.05) - .03); }
 else if (t == 12) { g = box4(p, vec2(.035), s - .035); g = min(g, bar(p.x, max(2., floor(s.x / .42)), s.x, .013)); g = min(g, bar(p.y, max(2., floor(s.y / .36)), s.y, .011)); }
 else if (t == 15) { g = box4(p, vec2(.02), s - .02); vec2 q = p / vec2(.16, .13); lead = min(abs(fract(q.x) - .5) * .16, abs(fract(q.y) - .5) * .13) - .004; }
 else if (t == 10) { g = box4(p, vec2(.1, .24), s - vec2(.1, .1)); g = min(g, abs(p.y - 1.02) - .035); }
 else if (t == 14) { g = box4(p, vec2(.06), s - .06); }
 else g = box4(p, vec2(.0), s) + .004;
 return g;
}
vec3 wallpaper(float h) { return h < .3 ? vec3(.62, .58, .5) : h < .5 ? vec3(.5, .55, .52) : h < .65 ? vec3(.35, .42, .5) : h < .8 ? vec3(.68, .62, .55) : vec3(.55, .32, .28); }
/* a furnished box behind the glass. o = entry point in metres from the window's lower left, r = ray into the room (z negative) */
vec3 room(vec2 o, vec3 r, vec2 s, float sd, float D, bool office, out float lamp) {
 float W = max(s.x * 1.5, 2.9), x0 = (s.x - W) * .5 + (h11(sd + 3.) - .5) * (W - s.x) * .8, y0 = -.85, H = 2.55; vec3 p = vec3(o.x - x0, o.y - y0, 0.); r.z = min(r.z, -.02);
 float tz = -D / r.z, tx = (r.x > 0. ? (W - p.x) : -p.x) / (abs(r.x) < 1e-3 ? 1e-3 : r.x), ty = (r.y > 0. ? (H - p.y) : -p.y) / (abs(r.y) < 1e-3 ? 1e-3 : r.y); float t = min(tz, min(abs(tx), abs(ty))); vec3 q = p + r * t; vec3 wp = office ? vec3(.7, .7, .68) : wallpaper(h11(sd * 1.7)); vec3 c; float dp = -q.z / D; lamp = 1.;
 if (t == tz) { c = wp; vec2 b = q.xy; float a = h11(sd + 7.); 
   if (a < .4) { vec2 f = abs(b - vec2(W * .5, 1.55)) - vec2(.42, .3); c = max(f.x, f.y) < 0. ? (max(f.x, f.y) > -.03 ? vec3(.12, .09, .06) : mix(vec3(.3, .36, .4), vec3(.7, .5, .3), vn(b * 6. + sd))) : c; } else if (a < .72) { vec2 f = abs(b - vec2(W * .62, 1.)) - vec2(.6, 1.); if (max(f.x, f.y) < 0.) { float sh = fract(b.y / .34); vec2 id = vec2(floor(b.x / .045), floor(b.y / .34)); c = sh < .08 ? vec3(.3, .2, .12) : mix(vec3(.08), vec3(h21(id), h21(id + 3.), h21(id + 7.)) * .6, step(sh, .55 + .35 * h21(id + 1.))); } }
   if (b.y < .85 && abs(b.x - W * .4) < .95) c = mix(vec3(.25, .22, .2), wallpaper(h11(sd + 9.)) * .7, .6); }
 else if (t == abs(tx)) c = wp * .82; else c = r.y > 0. ? vec3(.8, .79, .76) : vec3(.3, .2, .13);
 lamp = office ? 1. : .55 + .9 * exp(-1.6 * distance(q, vec3(W * .5, 2.2, -D * .5))); c *= mix(1., .32, dp); return c;
}`;
export function detailMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec2 aS; attribute vec4 aC; attribute vec4 aD; varying vec2 vU; varying vec4 vC; flat varying vec4 vD; flat varying vec2 vS;' + VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aUv; vC = aC; vD = aD; vS = aS;' + TANG);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + DETAIL).replace('#include <map_fragment>', `
 int ty = int(vD.x + .5); float sd = vD.y; vec2 p = vU, sz = vS; vec3 col = pow(vC.rgb, vec3(2.2)); float rgh = .42, isGlass = 0.; vec3 emi = vec3(0.); vec2 fwp = fwidth(p); float fw = max(fwp.x, fwp.y); vec2 bev = vec2(0.);
 vec3 Vn = normalize(vViewPosition), tT = normalize(vT), tB = normalize(vB), tN2 = normalize(cross(tT, tB)); vec3 vt = vec3(dot(Vn, tT), dot(Vn, tB), max(dot(Vn, tN2), .04)); vec3 ray = vec3(-vt.xy, -vt.z);
 vec3 letc = vec3(0.); if (ty == 16) { letc = mod(floor(vec3(sz.y / 65536., sz.y / 256., sz.y)), 256.) / 255.; sz.y = .62; }
 float gs = max(1., 8.7 * sz.y / sz.x); vec2 gu = clamp(vec2((p.x - sz.x * .5) / sz.y * 48. / 512. * gs + .5, .5 - (p.y / sz.y - .5) * gs), .004, .996); float idx = vD.z; vec2 suv = vec2((gu.x + floor(idx / 64.)) * .5, (mod(idx, 64.) + gu.y) / 64.); vec2 sdx = dFdx(suv), sdy = dFdy(suv);
 if (ty == 16) {
  vec2 k = textureGrad(tS, suv, sdx, sdy).rg; float sharp = clamp(.5 / max(fwidth(k.r), .004), 1., 40.); float a = clamp((k.r - .5) * sharp + .5, 0., 1.), b = clamp((k.g - .5) * clamp(.5 / max(fwidth(k.g), .004), 1., 40.) + .5, 0., 1.); int fin = int(vD.w + .5); float lum = dot(col, vec3(.3, .59, .11));
  vec3 L1 = pow(letc, vec3(2.2)); vec3 L2 = mix(L1, col, .25); vec2 sh = textureGrad(tS, suv + vec2(-.0016, -.0011), sdx, sdy).rg; float shade = clamp((sh.r - .5) * 6. + .5, 0., 1.) * (1. - a);
  vec3 bd = col * (.9 + .12 * vn(p * vec2(1.5, 5.) + sd)); bd *= 1. - .3 * smoothstep(.1, 0., sz.y - p.y); if (fin == 1) bd *= 1. - .55 * shade; else if (fin == 3) bd *= 1. - .3 * shade;
  col = mix(mix(bd, L2, b), L1, a); rgh = fin == 2 ? .25 : fin == 3 ? mix(.3, .28, a) : .45; float on = step(h11(sd + 5.), uShop) * uOn * uGS;
  if (fin == 2) emi = col * 1.1 * on; else { float spot = .35 + .65 * exp(-pow((fract(p.x / 1.3) - .5) * 2.6, 2.)); emi = col * vec3(1., .82, .58) * on * .5 * spot * smoothstep(-.1, sz.y, p.y); if (fin == 1 && h11(sd + 8.) > .6) emi += L1 * a * on * .8; }
  if (fin == 3) col = mix(col, L1 * 1.15, a);
 } else if (ty == 17) {
  vec2 q = p / sz; float ic = vD.z; vec2 iu = vec2((q.x + mod(ic, 10.)) * 48. / 1024. + .5, (62. + floor(ic / 10.) + 1. - q.y) / 64.); float a = smoothstep(.44, .56, texture2D(tS, iu).r); float lum = dot(col, vec3(.3, .59, .11)); vec3 fg = lum > .3 ? vec3(.02) : vec3(.86, .74, .45); vec2 e = min(q, 1. - q); float bdv = min(e.x, e.y); col = mix(col, fg, max(a, smoothstep(.02, .03, bdv) * smoothstep(.055, .045, bdv))); rgh = .4; emi = col * uOn * uGS * .25;
 } else if (ty == 11) {
  float n = 7.; float y = fract(p.y / .29), x = p.x / sz.x; vec2 q = vec2(fract(p.x / (sz.x / 4.)) * sz.x / 4., fract(p.y / (sz.y / 4.)) * sz.y / 4.); float hz = h11(sd) < .5 ? min(y, 1. - y) * .29 : min(box4(q, vec2(.06), vec2(sz.x, sz.y) / 4. - .06), .05); float ln = smoothstep(.0, .02, abs(hz)); col *= .72 + .28 * ln; bev.y = (1. - ln) * .5; col *= .9 + .14 * vn(p * 3. + sd); rgh = .5;
 } else if (ty == 8 || ty == 9) {
  // panelled front doors with glass above, letter box and knocker
  float fan = vD.z / 100., dh = sz.y - fan; vec2 q = p; col *= .93 + .1 * vn(p * vec2(30., 2.)); rgh = .28; float g = -1.;
  if (fan > .05 && p.y > dh) { g = box4(p, vec2(.05, dh + .06), sz - vec2(.05, .05)); col = vec3(.8); } else if (ty == 8) {
   vec2 h = vec2(sz.x * .5, 0.); float lx = abs(p.x - h.x); float top = box4(vec2(lx, p.y), vec2(.045, dh * .5), vec2(sz.x * .5 - .11, dh - .12)), bot = box4(vec2(lx, p.y), vec2(.045, .2), vec2(sz.x * .5 - .11, dh * .5 - .16)); bool glz = h11(sd + 2.) < .62; if (glz) g = top; float pn = max(bot, glz ? -1. : top); float ed = smoothstep(0., .03, abs(pn - .012)); col *= .62 + .38 * ed; if (pn > .0 && pn < .03) bev = vec2(sign(p.x - h.x) * .3, .3);
  } else { float r = length((p - vec2(sz.x * .5, dh * .74)) / vec2(.23, .27)); g = h11(sd + 2.) < .5 ? (1. - r) * .2 : box4(p, vec2(.18, dh * .55), vec2(sz.x - .18, dh - .16)); float pn = box4(p, vec2(.16, .2), vec2(sz.x - .16, dh * .45)); col *= .65 + .35 * smoothstep(0., .025, abs(pn)); }
  vec2 lb = abs(p - vec2(sz.x * .5, dh * .5 - .08)) - vec2(.13, .028); if (max(lb.x, lb.y) < 0. && p.y < dh) { col = vec3(.62, .47, .2); rgh = .25; } if (length(p - vec2(sz.x * .86, dh * .48)) < .03) { col = vec3(.62, .47, .2); rgh = .2; }
  if (g > 0.) { isGlass = 1.; float lit = step(h11(sd * 3.1), uLit * 1.1); vec3 st = ty == 9 || h11(sd + 6.) < .4 ? mix(vec3(.5, .6, .45), vec3(.7, .35, .2), step(.5, vn(floor(p / .09) * 3.3 + sd))) : vec3(.42, .45, .46); col = st * .16; emi = st * vec3(1., .72, .42) * lit * 1.3 * uGW; rgh = .18; }
 } else if (ty == 20) { // pointed church window with tracery in a stone surround
  float w = sz.x, x = p.x - w * .5, sp = sz.y - w * .8, m = .13; float r = w - m; float od = p.y < sp ? min(p.x, w - p.x) - m : w * .92 - m - length(vec2(abs(x) + w * .42, (p.y - sp) * 1.02)); od = min(od, p.y - .12); if (od < -.13) discard; float g = od; float nl = w > 1.5 ? 2. : 1.; float hw = w / nl, lx = nl > 1. ? abs(abs(x) - hw * .5) : abs(x);
  if (nl > 1.) { float sub = p.y < sp ? hw * .5 - lx : hw * .92 - length(vec2(lx + hw * .42, p.y - sp)); float c = length(vec2(x, p.y - sp - w * .42)) - w * .17; g = min(g, max(sub - .05, max(-c - .02, 0.) > 0. ? -c - .05 : -9.)); }
  float a = clamp(g / max(fw, 1e-4) + .5, 0., 1.); vec2 q = vec2(p.x + p.y * .6, p.x - p.y * .6) / .2; float ld = min(abs(fract(q.x) - .5), abs(fract(q.y) - .5)); vec3 gl = mix(vec3(.05, .06, .07), vec3(.09, .1, .1), h21(floor(q + .5))) * mix(.35, 1., smoothstep(.0, .06, ld)); vec3 st = col * (.82 + .25 * vn(p * 5.)) * (1. - .45 * smoothstep(.12, 0., abs(od)) * step(od, 0.)); col = mix(st, gl, a); isGlass = a * .9; rgh = mix(.9, .22, a); emi = vec3(1., .7, .4) * a * uLit * uGW * .5;
 } else if (ty == 13) { isGlass = 1.; col = vec3(.1, .125, .125) * (1.2 - .5 * p.y); rgh = .08; }
 else {
  float lead, dp; float g = pane(p, sz, ty, sd, lead, dp); float a = clamp(g / max(fw, 1e-4) + .5, 0., 1.);
  vec3 fc = col * (.93 + .09 * vn(p * 9. + sd)); fc *= 1. - .34 * smoothstep(.02, 0., abs(g)) * step(fw, .03); if (dp > .5) fc *= .88;
  // behind the glass
  vec2 e = p; float bright = 0.; vec3 inn; float lamp = 1.; bool shop = ty == 7 || ty == 10; float cs = h11(sd * 1.37 + .5), cs2 = h11(sd * 2.11 + 1.); float lit = 0.;
  if (shop) {
   float kind = vD.z; bool shut = vD.w > .5; float ds = .55; vec2 q = p + ray.xy / -ray.z * ds; float cw = 4.2, x = q.x / cw + h11(sd) * 3.; x = abs(fract(x * .5) * 2. - 1.); float y = clamp((q.y + (ty == 7 && sz.y < .9 ? 1.85 : 0.)) / 2.25, .01, .99); vec2 du = vec2((clamp(x, .008, .992) + mod(kind, 2.)) * .5, (floor(kind / 2.) + 1. - y) / 8.); vec2 dd = p / cw * .5; vec3 im = textureGrad(tD, du, vec2(dFdx(dd.x), 0.), vec2(0., dFdy(dd.y) * .46)).rgb; im *= im;
   inn = im; lit = shut ? 0. : step(h11(sd + 5.), uShop); if (shut) inn = mix(vec3(.55, .54, .5), vec3(.35), vn(p * vec2(2., 5.) + sd)) * .5; bright = lit; float px = h11(floor(p.x / .9) + sd); vec2 pq = vec2(fract(p.x / .9) * .9, p.y); if (kind == 2. && ty == 7 && sz.y > .9) { vec2 cq = vec2(mod(p.x, .32), mod(p.y - .25, .34)); if (p.y > .25 && p.y < 1.6 && box4(cq, vec2(.03), vec2(.29, .3)) > 0.) { inn = mix(vec3(.85), mix(vec3(.35, .45, .55), vec3(.55, .4, .3), vn(cq * 14. + floor(p.x / .32) * 7.)), step(.13, cq.y)); } }
   else if (px < .22 && ty == 7 && sz.y > .9 && box4(pq, vec2(.2, .3), vec2(.62, .9)) > 0.) inn = mix(vec3(.75), mix(vec3(.42, .4, .36), vec3(h11(px * 91.), h11(px * 17.), h11(px * 53.)) * .6, .4), step(.35, vn(pq * vec2(6., 14.) + px * 90.)));
   emi = min(inn, .55) * vec3(1., .82, .58) * lit * .85 * uGS; inn *= .24;
  } else {
   bool office = vD.w > .5; float D = 2.8 + 1.6 * cs2; vec2 o = p + ray.xy / -ray.z * .1; inn = room(p, ray, sz, sd, D, office, lamp); lit = step(h11(sd * 5.3 + 2.), uLit); vec3 lc = cs2 < .14 ? vec3(.75, .88, 1.) : mix(vec3(1., .66, .34), vec3(1., .8, .56), cs); vec3 em = inn * lamp; float cur = 0.; vec3 cc = vec3(0.);
   if (!office && ty != 14 && ty != 15) {
    float k = uNight * .55 + (cs < .28 ? .3 : .2) ; float half_ = cs < .1 ? .5 : cs < .75 ? (cs2 < uNight * .6 ? .5 : .13 + .12 * h11(sd + 11.)) : -1.; float u = min(o.x, sz.x - o.x) / sz.x;
    if (half_ > 0. && u < half_) { float f = o.x * 46. + sin(o.y * 1.3 + sd) * 1.2; float fold = .5 + .5 * sin(f) * (.7 + .3 * sin(f * .37 + sd)); float hh = h11(sd * .71 + 4.); cc = hh < .45 ? vec3(.74, .7, .62) : hh < .6 ? vec3(.5, .53, .55) : hh < .72 ? vec3(.34, .12, .1) : hh < .85 ? vec3(.16, .24, .22) : vec3(.62, .5, .3); cc *= .5 + .5 * fold; cur = 1.; }
    else if (cs >= .75 && cs < .9) { float dn = sz.y * (.25 + .75 * h11(sd + 13.)); if (sz.y - o.y < dn) { float sl = fract(o.y / .034); cc = vec3(.78, .77, .73) * (.55 + .45 * smoothstep(0., .5, sl)); if (fw > .012) cc = vec3(.78, .77, .73) * .8; cur = .92; } }
    else if (cs >= .9) { if (sz.y - o.y < sz.y * (.2 + .5 * h11(sd + 13.))) { cc = vec3(.76, .73, .65); cur = 1.; } }
    if (cur < .5 && cs > .3 && cs < .55 && o.y < sz.y * .52) { cc = vec3(.8, .8, .78) * (.82 + .18 * sin(o.x * 60. + sin(o.y * 3.) * .6)); cur = .62; }
   }
   inn = mix(inn * .2, cc * .44, cur); em = mix(em * .62, cc * .34 * (.7 + .5 * smoothstep(0., sz.y, o.y)), cur); emi = em * lc * lc * lit * 1.35 * uGW;
   if (ty == 14) { inn = vec3(.03); emi *= .8; }
  }
  float edge = smoothstep(0., .055, g), tp = smoothstep(.0, .16, sz.y - p.y); inn *= .45 + .55 * edge * tp;
  if (lead < 0.) { inn = vec3(.05); a = min(a, .75); fc = vec3(.12); }
  isGlass = a; col = mix(fc, inn, a); emi *= a; rgh = mix(.4, .05, a);
 }
 float gRough = rgh; diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `
 { vec2 w = bev; if (isGlass > .5) { float pid = floor(vU.x * 1.7) + floor(vU.y * 1.3) * 7. + sd; w += (vec2(h11(pid), h11(pid + 5.)) - .5) * .022 + (vec2(vn(vU * 2.3 + sd), vn(vU * 2.3 + sd + 40.)) - .5) * (ty < 4 ? .035 : .008); } normal = normalize(normal + (tT * w.x + tB * w.y) * faceDirection); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += emi;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
 if (isGlass > .3) { // the street opposite, mirrored: a dark skyline below the sky
  vec3 R = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float az = atan(R.z, R.x) * 9. + dot(vW.xz, vec2(.045)); float sk = .2 + .16 * vn(vec2(az, 1.)) + .06 * step(.5, fract(az * .7)); float o = smoothstep(sk + .02, sk - .02, R.y);
  vec3 opp = irradiance * .3183 * mix(vec3(.3, .24, .2), vec3(.42, .4, .36), step(.5, h11(floor(az * .7)))); float win = step(.45, fract(az * 1.9)) * step(.4, fract(R.y * 16.)); opp *= 1. - .6 * win; radiance = mix(radiance, opp, o * .92) * 2.; }
#endif`);
  };
  m.customProgramCacheKey = () => 'bld-detail'; return m;
}
