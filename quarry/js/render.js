'use strict';
/* WebGL 2 renderer. Each frame: sun shadow map, sky (gradient, sun, moon, stars, clouds), solid world, loose boxes, water.
   Lighting is done in linear light and tone-mapped at the end of each shader. */

const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
if (!gl) {
  const el = document.getElementById('pad');
  el.textContent = 'This browser has no WebGL 2, so the world cannot draw.'; el.className = 'chip blocked';
  throw new Error('WebGL 2 unavailable');
}

function program(vs, fs, attribs) {
  const mk = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/* shared by every fragment shader: sky colour in a direction, light response, tone mapping */
const COMMON = `
precision highp float; precision mediump sampler2DArray; precision mediump sampler2DShadow;
uniform sampler2DArray uTex;
uniform vec3 uSunDir, uLightDir, uLightCol, uAmbient, uZen, uHor, uGlow, uFogTint;
uniform float uDay, uTime, uUnder;
uniform vec2 uFog;
vec3 skyBase(vec3 d){
  float t=clamp(d.y*1.3+0.06,0.0,1.0);
  vec3 c=mix(uHor,uZen,pow(t,0.55));
  float s=max(dot(d,uSunDir),0.0);
  c+=uGlow*(pow(s,6.0)*0.35+pow(s,48.0)*0.5);
  return mix(c,uFogTint,uUnder);
}
float curve(float l){ return l/(4.0-3.0*l); }
vec3 tone(vec3 x){ x*=0.9; return pow(clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0),vec3(1.0/2.2)); }
vec3 blockGlow(float b){ float k=curve(b); return vec3(1.0,0.56,0.24)*k*(2.5+0.4*k); }
`;

const chunkProg = program(`#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aA; layout(location=2) in vec2 aB;
uniform mat4 uVP, uShadowMat; uniform vec3 uOrigin, uCamW; uniform float uTime;
out vec3 vUV; out vec3 vPos; out vec3 vWorld; out vec3 vN; out vec3 vSh; out vec2 vLight; out float vAO; flat out float vFlags;
const vec3 NRM[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));
void main(){
  vec3 p=aPos/16.0+uOrigin;
  vec3 w=p+uCamW;
  float flags=aB.y, corner=aA.y;
  vec2 uv=vec2(mod(corner,2.0),floor(corner/2.0));
  if(mod(floor(flags/2.0),2.0)>0.5 && mod(aPos.y,16.0)>1.0) p.y+=sin(w.x*0.9+uTime*1.3)*0.035+cos(w.z*0.8+uTime*1.1)*0.035;   // water surface
  if(mod(floor(flags/4.0),2.0)>0.5 && uv.y<0.5) p.xz+=vec2(sin(uTime*1.7+w.x*1.9+w.z*1.3),cos(uTime*1.4+w.x*1.1+w.z*2.3))*0.07; // grass and flowers
  if(mod(floor(flags/16.0),2.0)>0.5) p.xz+=vec2(sin(uTime*1.1+w.y*1.7+w.z*0.9),cos(uTime*0.9+w.y*1.3+w.x*1.1))*0.025;          // leaves
  gl_Position=uVP*vec4(p,1.0);
  vec3 n=NRM[int(floor(aA.z/4.0))];
  vUV=vec3(uv,aA.x); vPos=p; vWorld=w; vN=n;
  vSh=(uShadowMat*vec4(p+n*0.08,1.0)).xyz*0.5+0.5;
  vLight=vec2(aA.w,aB.x)/255.0; vAO=0.5+mod(aA.z,4.0)/6.0; vFlags=flags;
}`, `#version 300 es
${COMMON}
uniform sampler2DShadow uShadow; uniform float uShadowOn, uShadowTexel;
in vec3 vUV; in vec3 vPos; in vec3 vWorld; in vec3 vN; in vec3 vSh; in vec2 vLight; in float vAO; flat in float vFlags;   // flat: an interpolated 16 can arrive as 15.999 and read as other flags
out vec4 o;
float shadow(){
  if(uShadowOn<0.5) return 1.0;
  vec3 s=vSh;
  if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z>1.0) return 1.0;
  float b=0.0009, t=uShadowTexel*0.75, r=0.0;
  r+=texture(uShadow,vec3(s.xy+vec2(-t,-t),s.z-b)); r+=texture(uShadow,vec3(s.xy+vec2(t,-t),s.z-b));
  r+=texture(uShadow,vec3(s.xy+vec2(-t,t),s.z-b)); r+=texture(uShadow,vec3(s.xy+vec2(t,t),s.z-b));
  float edge=max(abs(s.x-0.5),abs(s.y-0.5))*2.0;
  return mix(r*0.25,1.0,smoothstep(0.85,1.0,edge));
}
void main(){
  vec4 c=texture(uTex,vUV);
  if(c.a<0.15) discard;
  float dist=length(vPos);
  vec3 view=vPos/max(dist,0.001);
  float fog=clamp((dist-uFog.x)/(uFog.y-uFog.x),0.0,1.0); fog*=fog;
  vec3 alb=pow(c.rgb,vec3(2.2));
  float sky=curve(vLight.x);
  float water=mod(floor(vFlags/2.0),2.0);
  vec3 n=vN;
  if(water>0.5 && n.y>0.5){
    vec2 w=vWorld.xz;
    float calm=1.0/(1.0+dist*0.045);                       // ripples fade with distance so far water does not sparkle
    n=normalize(vec3((sin(w.x*1.7+uTime*1.5)*0.05+sin((w.x+w.y)*3.1-uTime*2.1)*0.035)*calm,1.0,
                     (cos(w.y*1.5+uTime*1.3)*0.05+sin((w.x-w.y)*2.7+uTime*1.7)*0.035)*calm));
  }
  float ndl=max(dot(n,uLightDir),0.0);
  float sh=shadow();
  float open=smoothstep(0.25,0.95,vLight.x);
  vec3 hemi=uAmbient*(0.62+0.38*vN.y);
  vec3 light=hemi*sky*vAO + uLightCol*ndl*sh*open*(0.6+0.4*vAO) + blockGlow(vLight.y)*vAO + vec3(0.004,0.005,0.008);
  vec3 col=alb*light;
  float alpha=c.a;
  if(mod(vFlags,2.0)>0.5){                                // glowing blocks
    float pulse=mod(floor(vFlags/8.0),2.0)>0.5 ? 0.85+0.15*sin(uTime*1.6+vWorld.x*0.7+vWorld.z*0.9) : 1.0;
    col=alb*2.3*pulse;
  }
  if(water>0.5){
    vec3 v=-view;
    float f=pow(1.0-clamp(abs(dot(n,v)),0.0,1.0),4.0); f=0.05+0.95*f;
    vec3 r=reflect(view,n); r.y=abs(r.y);
    vec3 refl=skyBase(r)*(0.25+0.75*sky);
    vec3 deep=vec3(0.015,0.09,0.2)*(uAmbient*1.6+uLightCol*ndl*sh*0.5)*sky+blockGlow(vLight.y)*vec3(0.02,0.1,0.2);
    float spec=pow(max(dot(r,uLightDir),0.0),160.0)*sh*open;
    col=mix(deep,refl,f)+uLightCol*spec*2.5;
    alpha=mix(0.66,0.97,f);
  }
  col=mix(col,skyBase(view),fog);
  o=vec4(tone(col),alpha);
}`, ['aPos', 'aA', 'aB']);

/* depth only, from the sun */
const shadowProg = program(`#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aA; layout(location=2) in vec2 aB;
uniform mat4 uShadowMat; uniform vec3 uOrigin;
out vec3 vUV;
void main(){ gl_Position=uShadowMat*vec4(aPos/16.0+uOrigin,1.0); vUV=vec3(mod(aA.y,2.0),floor(aA.y/2.0),aA.x); }`,
`#version 300 es
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray uTex; in vec3 vUV;
void main(){ if(texture(uTex,vUV).a<0.15) discard; }`, ['aPos', 'aA', 'aB']);

const dynProg = program(`#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aUV; layout(location=2) in vec2 aL;
uniform mat4 uVP;
out vec3 vUV; out vec2 vLight; out vec3 vPos;
void main(){ gl_Position=uVP*vec4(aPos,1.0); vUV=aUV; vLight=aL; vPos=aPos; }`,
`#version 300 es
${COMMON}
in vec3 vUV; in vec2 vLight; in vec3 vPos;
out vec4 o;
void main(){
  vec4 c=texture(uTex,vUV);
  if(c.a<0.1) discard;
  vec3 alb=pow(c.rgb,vec3(2.2));
  vec3 col=vLight.x>1.5 ? alb*1.6 : alb*((uAmbient+uLightCol*0.45)*curve(vLight.x)+blockGlow(vLight.y)+vec3(0.01));
  float dist=length(vPos), fog=clamp((dist-uFog.x)/(uFog.y-uFog.x),0.0,1.0);
  col=mix(col,skyBase(vPos/max(dist,0.001)),fog*fog);
  o=vec4(tone(col),c.a);
}`, ['aPos', 'aUV', 'aL']);

const skyProg = program(`#version 300 es
layout(location=0) in vec2 aPos;
uniform vec3 uRight, uUp, uFwd;
out vec3 vDir;
void main(){ gl_Position=vec4(aPos,1.0,1.0); vDir=uFwd+uRight*aPos.x+uUp*aPos.y; }`,
`#version 300 es
${COMMON}
uniform vec3 uCloudCol; uniform float uStars;
in vec3 vDir; out vec4 o;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 d=normalize(vDir);
  vec3 col=skyBase(d);
  if(uUnder<0.5){
    // square sun and moon, to match the blocks
    vec3 a=normalize(cross(uSunDir,vec3(0.0,0.0,1.0))), b=cross(uSunDir,a);
    float sd=dot(d,uSunDir);
    vec2 q=vec2(dot(d,a),dot(d,b));
    if(sd>0.0 && max(abs(q.x),abs(q.y))<0.055) col=mix(col,vec3(1.0,0.93,0.72)*5.0,smoothstep(-0.12,0.05,uSunDir.y));
    if(sd<0.0 && max(abs(q.x),abs(q.y))<0.042) col=mix(col,vec3(0.72,0.78,0.92)*(h2(floor(q*190.0))>0.8?0.55:0.85),smoothstep(-0.05,0.12,-uSunDir.y));
    if(d.y>0.0 && uStars>0.01){
      vec3 g=floor(d*170.0); float s=fract(sin(dot(g,vec3(12.9898,78.233,37.719)))*43758.5453);
      col+=vec3(0.8,0.85,1.0)*step(0.9965,s)*uStars*(0.6+0.4*sin(uTime*2.0+s*90.0))*smoothstep(0.0,0.25,d.y);
    }
    if(d.y>0.015){
      // clouds: soft noise sampled on a coarse grid, so they come out as flat blocks
      vec2 uv=d.xz/d.y*1.1+vec2(uTime*0.012,uTime*0.004);
      vec2 cell=floor(uv*7.0);
      float n=vn(cell*0.21)*0.65+vn(cell*0.07+7.3)*0.35;
      float c=smoothstep(0.56,0.6,n)*smoothstep(0.015,0.16,d.y);
      col=mix(col,uCloudCol*(0.9+0.1*h2(cell)),c*0.9);
    }
  }
  o=vec4(tone(col),1.0);
}`, ['aPos']);

/* tile textures as one array texture: no bleeding between tiles */
const tex = gl.createTexture();
(function () {
  const n = TEX.data.length, all = new Uint8Array(n * TS * TS * 4);
  TEX.data.forEach((img, i) => all.set(img.data, i * TS * TS * 4));
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, TS, TS, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, all);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 2);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
})();

/* shadow map */
const SHADOW_SIZE = 2048, SHADOW_EXTENT = 76, SHADOW_DEPTH = 190;
const shadowTex = gl.createTexture(), shadowFbo = gl.createFramebuffer();
let shadowOk = true;
(function () {
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  shadowOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
})();

/* one big triangle for the sky */
const skyVao = gl.createVertexArray();
(function () {
  gl.bindVertexArray(skyVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
})();

/* every chunk draws quads through one shared index buffer */
const quadIdx = gl.createBuffer();
let quadCap = 0;
function ensureQuads(n) {
  if (n <= quadCap) return;
  quadCap = Math.max(n, quadCap * 2, 8192);
  const d = new Uint32Array(quadCap * 6);
  for (let q = 0, v = 0, i = 0; q < quadCap; q++, v += 4) { d[i++] = v; d[i++] = v + 1; d[i++] = v + 2; d[i++] = v; d[i++] = v + 2; d[i++] = v + 3; }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d, gl.STATIC_DRAW);
}
function uploadChunk(c, O, W) {
  ensureQuads((O.n + W.n) / 4);
  if (!c.vao) {
    c.vao = gl.createVertexArray(); c.vbo = gl.createBuffer();
    gl.bindVertexArray(c.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, c.vbo);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 12, 0);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, false, 12, 6);
    gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, false, 12, 10);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx);
  } else { gl.bindVertexArray(c.vao); gl.bindBuffer(gl.ARRAY_BUFFER, c.vbo); }
  const no = O.n * 12, nw = W.n * 12;
  gl.bufferData(gl.ARRAY_BUFFER, no + nw, gl.STATIC_DRAW);
  if (no) gl.bufferSubData(gl.ARRAY_BUFFER, 0, O.u8, 0, no);
  if (nw) gl.bufferSubData(gl.ARRAY_BUFFER, no, W.u8, 0, nw);
  gl.bindVertexArray(null);
  c.nO = O.n / 4; c.nW = W.n / 4;
}
function freeChunk(c) { if (c.vao) { gl.deleteVertexArray(c.vao); gl.deleteBuffer(c.vbo); c.vao = c.vbo = null; } }

/* loose boxes: positions are relative to the camera, light is (sky, block) or 2 for full bright */
const DYN_STRIDE = 8;
function dynList() { return { d: new Float32Array(DYN_STRIDE * 36 * 24), n: 0, vao: gl.createVertexArray(), vbo: gl.createBuffer(), ready: false }; }
const dynSolid = dynList(), dynGlass = dynList();
let camX = 0, camY = 0, camZ = 0;
function dynBox(L, x0, y0, z0, x1, y1, z1, tSide, tTop, sky, blk) {
  if (L.n + 36 * DYN_STRIDE > L.d.length) { const g = new Float32Array(L.d.length * 2); g.set(L.d); L.d = g; }
  const d = L.d; let n = L.n;
  for (let f = 0; f < 6; f++) {
    const F = FACES[f], N = F.n, U = F.u, V = F.v, ti = F.t === 1 ? tSide : tTop;
    for (let k = 0; k < 6; k++) {
      const i = k < 3 ? k : (k === 3 ? 0 : k - 2), cu = CORN[i][0], cv = CORN[i][1];
      const ox = (N[0] > 0 ? 1 : 0) + cu * U[0] + cv * V[0], oy = (N[1] > 0 ? 1 : 0) + cu * U[1] + cv * V[1], oz = (N[2] > 0 ? 1 : 0) + cu * U[2] + cv * V[2];
      let a = cu, c = cv; if (F.swap) { a = cv; c = cu; }
      d[n++] = (ox ? x1 : x0) - camX; d[n++] = (oy ? y1 : y0) - camY; d[n++] = (oz ? z1 : z0) - camZ;
      d[n++] = a; d[n++] = 1 - c; d[n++] = ti; d[n++] = sky; d[n++] = blk;
    }
  }
  L.n = n;
}
// the same box turned about its own upright axis, for things that spin
function dynSpin(L, cx, y0, cz, hx, h, hz, ang, tSide, tTop, sky, blk) {
  const from = L.n;
  dynBox(L, cx - hx, y0, cz - hz, cx + hx, y0 + h, cz + hz, tSide, tTop, sky, blk);
  const c = Math.cos(ang), s = Math.sin(ang), ox = cx - camX, oz = cz - camZ, d = L.d;
  for (let i = from; i < L.n; i += DYN_STRIDE) { const x = d[i] - ox, z = d[i + 2] - oz; d[i] = ox + x * c - z * s; d[i + 2] = oz + x * s + z * c; }
}
function drawDyn(L) {
  if (!L.n) return;
  gl.bindVertexArray(L.vao); gl.bindBuffer(gl.ARRAY_BUFFER, L.vbo);
  if (!L.ready) {
    L.ready = true;
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
  }
  gl.bufferData(gl.ARRAY_BUFFER, L.d.subarray(0, L.n), gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.TRIANGLES, 0, L.n / DYN_STRIDE);
  gl.bindVertexArray(null);
}

function mat4mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const visible = [];
let drawnChunks = 0;
/* env: { day 0..1, tod 0..1 (0.25 is noon), under 0 none / 1 water / 2 lava, viewDist in chunks, time seconds, shadows bool } */
function renderWorld(cam, env) {
  resizeCanvas();
  const day = env.day, ang = env.tod * 6.2832, glow = 4 * day * (1 - day);
  const sunDir = norm3([Math.cos(ang) * 0.92, Math.sin(ang), 0.38]), elev = sunDir[1];
  const sunUp = elev > -0.02;
  const lightDir = sunUp ? sunDir : [-sunDir[0], -sunDir[1], sunDir[2]];
  const sunPow = sstep(-0.02, 0.2, elev), moonPow = sstep(0.05, 0.3, -elev);
  const lightCol = sunUp ? mix3([1.4, 0.58, 0.2], [1.36, 1.26, 1.08], sstep(0.05, 0.45, elev)).map(v => v * sunPow) : [0.1 * moonPow, 0.14 * moonPow, 0.26 * moonPow];
  const ambient = mix3([0.05, 0.066, 0.115], [0.44, 0.48, 0.56], day);
  let zen = mix3([0.004, 0.008, 0.03], [0.09, 0.27, 0.78], day), hor = mix3([0.016, 0.026, 0.06], [0.46, 0.66, 0.9], day);
  hor = [hor[0] + 0.5 * glow, hor[1] + 0.16 * glow, hor[2] - 0.02 * glow]; zen = [zen[0] + 0.05 * glow, zen[1] + 0.01 * glow, zen[2] + 0.04 * glow];
  const sunGlow = [1.0 * (0.25 + glow), 0.55 * (0.25 + glow * 0.8), 0.2 * (0.2 + glow * 0.4)].map(v => v * Math.max(0, Math.min(1, (elev + 0.25) * 3)));
  const cloud = mix3([0.03, 0.04, 0.07], mix3([1.3, 0.62, 0.36], [1.05, 1.07, 1.1], sstep(0.0, 0.5, 1 - glow)), day);
  const fogTint = env.under === 2 ? [0.9, 0.2, 0.02] : [0.012 + 0.03 * day, 0.07 + 0.16 * day, 0.16 + 0.34 * day];

  const aspect = canvas.width / canvas.height, fov = aspect < 1 ? 1.25 : 1.12, tf = Math.tan(fov / 2), f = 1 / tf, near = 0.08, far = (env.viewDist + 2) * 24;
  const proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const fx = sy * cp, fy = sp, fz = -cy * cp, rx = cy, rz = sy, ux = -sy * sp, uy = cp, uz = cy * sp;
  const view = new Float32Array([rx, ux, -fx, 0, 0, uy, -fy, 0, rz, uz, -fz, 0, 0, 0, 0, 1]);   // rotation only: the camera sits at the origin
  const vp = mat4mul(proj, view);
  const fogFar = env.under ? (env.under === 2 ? 5 : 22) : env.viewDist * 16 - 4, fogNear = env.under ? 0.5 : fogFar * 0.45;

  // which chunks are in view, nearest first
  visible.length = 0;
  const cosCut = Math.cos(Math.min(3.1, Math.atan(tf * Math.max(1, aspect)) + 0.6));
  const flat = Math.abs(cam.pitch) < 0.95, maxD = (env.viewDist + 0.5) * 16;
  const casters = [];
  for (const c of chunks.values()) {
    if (!c.meshed) continue;
    const dx = c.cx * 16 + 8 - cam.x, dz = c.cz * 16 + 8 - cam.z, d = Math.hypot(dx, dz);
    if (d > maxD + 12) continue;
    c.dist = d;
    if (d < SHADOW_EXTENT * 1.45 && c.nO) casters.push(c);
    if (flat && d > 28 && (dx * sy - dz * cy) / d < cosCut) continue;
    visible.push(c);
  }
  visible.sort((a, b) => a.dist - b.dist);
  drawnChunks = visible.length;

  /* 1. shadow map from the sun or moon */
  const shadows = env.shadows && shadowOk && !env.under && (sunUp ? sunPow : moonPow) > 0.05;
  const sf = [-lightDir[0], -lightDir[1], -lightDir[2]];
  const sr = norm3(cross3(sf, Math.abs(sf[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0])), su = cross3(sr, sf);
  const texel = 2 * SHADOW_EXTENT / SHADOW_SIZE, camW = [cam.x, cam.y, cam.z];
  const snap = v => { const m = v % texel; return m < 0 ? m + texel : m; };     // lock the map to a world grid so shadows do not crawl
  const ox = snap(dot3(camW, sr)), oy = snap(dot3(camW, su));
  const E = SHADOW_EXTENT, D = SHADOW_DEPTH;
  const smat = new Float32Array([sr[0] / E, su[0] / E, sf[0] / D, 0, sr[1] / E, su[1] / E, sf[1] / D, 0, sr[2] / E, su[2] / E, sf[2] / D, 0, ox / E, oy / E, 0, 1]);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  if (shadows) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    gl.useProgram(shadowProg.p);
    gl.uniformMatrix4fv(shadowProg.u.uShadowMat, false, smat);
    for (const c of casters) {
      gl.uniform3f(shadowProg.u.uOrigin, c.cx * 16 - cam.x, -cam.y, c.cz * 16 - cam.z);
      gl.bindVertexArray(c.vao);
      gl.drawElements(gl.TRIANGLES, c.nO * 6, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.depthMask(true);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  const setCommon = P => {
    gl.useProgram(P.p);
    const u = P.u;
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform2f(u.uFog, fogNear, fogFar);
    gl.uniform3fv(u.uSunDir, sunDir); gl.uniform3fv(u.uLightDir, lightDir); gl.uniform3fv(u.uLightCol, lightCol);
    gl.uniform3fv(u.uAmbient, ambient); gl.uniform3fv(u.uZen, zen); gl.uniform3fv(u.uHor, hor); gl.uniform3fv(u.uGlow, sunGlow); gl.uniform3fv(u.uFogTint, fogTint);
    gl.uniform1f(u.uDay, day); gl.uniform1f(u.uTime, env.time); gl.uniform1f(u.uUnder, env.under ? 1 : 0);
  };

  /* 2. sky */
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  setCommon(skyProg);
  gl.uniform3f(skyProg.u.uRight, rx * tf * aspect, 0, rz * tf * aspect);
  gl.uniform3f(skyProg.u.uUp, ux * tf, uy * tf, uz * tf);
  gl.uniform3f(skyProg.u.uFwd, fx, fy, fz);
  gl.uniform3fv(skyProg.u.uCloudCol, cloud);
  gl.uniform1f(skyProg.u.uStars, 1 - sstep(0.0, 0.5, day));
  gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

  /* 3. solid world */
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE);
  setCommon(chunkProg);
  const cu = chunkProg.u;
  gl.uniformMatrix4fv(cu.uShadowMat, false, smat);
  gl.uniform3f(cu.uCamW, cam.x % 1024, cam.y, cam.z % 1024);
  gl.uniform1f(cu.uShadowOn, shadows ? 1 : 0); gl.uniform1f(cu.uShadowTexel, 1 / SHADOW_SIZE);
  gl.uniform1i(cu.uTex, 0); gl.uniform1i(cu.uShadow, 1);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.activeTexture(gl.TEXTURE0);
  for (const c of visible) {
    if (!c.nO) continue;
    gl.uniform3f(cu.uOrigin, c.cx * 16 - cam.x, -cam.y, c.cz * 16 - cam.z);
    gl.bindVertexArray(c.vao);
    gl.drawElements(gl.TRIANGLES, c.nO * 6, gl.UNSIGNED_INT, 0);
  }
  setCommon(dynProg);
  drawDyn(dynSolid);

  /* 4. see-through things: aim highlight, then water far to near */
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  drawDyn(dynGlass);
  gl.disable(gl.CULL_FACE);
  gl.useProgram(chunkProg.p);
  for (let i = visible.length - 1; i >= 0; i--) {
    const c = visible[i];
    if (!c.nW) continue;
    gl.uniform3f(cu.uOrigin, c.cx * 16 - cam.x, -cam.y, c.cz * 16 - cam.z);
    gl.bindVertexArray(c.vao);
    gl.drawElements(gl.TRIANGLES, c.nW * 6, gl.UNSIGNED_INT, c.nO * 24);
  }
  gl.bindVertexArray(null);
  gl.depthMask(true);
  dynSolid.n = 0; dynGlass.n = 0;
}
