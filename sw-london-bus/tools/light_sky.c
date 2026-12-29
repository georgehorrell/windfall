/* Offline sky bake for game/fx/light.js. Built and run by tools/light_sky.py.
   Part 1: clear-air scattering (Rayleigh, Mie haze, ozone, multiple scattering; after Hillaire 2020) for a table of sun elevations.
   Part 2: ray-marched volumetric clouds over a spherical earth, lit by the real early-November sun of 51.4 N at five times of day.
   Output is raw float32; the python side packs it. */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <pthread.h>
#define PI 3.14159265358979f
#define NT 3
typedef struct { float x, y, z; } v3;
static v3 V(float a, float b, float c) { v3 r = {a, b, c}; return r; }
static v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static v3 mul(v3 a, float s) { return V(a.x * s, a.y * s, a.z * s); }
static v3 had(v3 a, v3 b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static v3 vexp(v3 a) { return V(expf(a.x), expf(a.y), expf(a.z)); }
static float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static float cl(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static float ss(float a, float b, float x) { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static float mixf(float a, float b, float t) { return a + (b - a) * t; }

/* ---------- atmosphere (km) ---------- */
#define RG 6360.0f
#define RT 6460.0f
static const v3 bR = {5.802e-3f, 13.558e-3f, 33.1e-3f}, bO = {0.650e-3f, 1.881e-3f, 0.085e-3f}, SUN = {1.0f, 1.02f, 0.985f};
static float bM = 3.996e-3f * 3.2f, bMa = 4.4e-3f * 1.6f, HM = 1.2f;                 /* damp November air over a city */
static void medium(float h, v3 *sR, float *sM, v3 *ext) {
  float r = expf(-h / 8.0f), m = expf(-h / HM), o = fmaxf(0, 1 - fabsf(h - 25) / 15);
  *sR = mul(bR, r); *sM = bM * m; float mm = (bM + bMa) * m;
  *ext = V(sR->x + mm + bO.x * o, sR->y + mm + bO.y * o, sR->z + mm + bO.z * o);
}
static float hitS(float r, float mu, float R) { float d = r * r * (mu * mu - 1) + R * R; return d < 0 ? -1 : -r * mu + sqrtf(d); }
static int hitG(float r, float mu) { return mu < 0 && r * r * (mu * mu - 1) + RG * RG >= 0; }
static v3 trans(float h, float mu) {                                                 /* to the top of the air; 0 if the earth is in the way */
  float r = RG + fmaxf(h, .001f); if (hitG(r, mu)) { float d = -r * mu, gap = sqrtf(fmaxf(0, r * r - d * d)); if (gap < RG - .001f) return V(0, 0, 0); }
  float L = hitS(r, mu, RT); v3 t = V(0, 0, 0); const int N = 60;
  for (int i = 0; i < N; i++) { float a = (i + .5f) / N, s = L * a * a, ds = L * 2 * a / N, rr = sqrtf(r * r + s * s + 2 * r * mu * s); v3 sR, e; float sM; medium(rr - RG, &sR, &sM, &e); t = add(t, mul(e, ds)); }
  return vexp(mul(t, -1));
}
#define TW 256
#define TH 64
static v3 Tl[TH][TW];
static void transInit(void) { for (int j = 0; j < TH; j++) for (int i = 0; i < TW; i++) { float a = (i + .5f) / TW * 2 - 1, mu = a * fabsf(a) , h = powf((j + .5f) / TH, 2) * 100; Tl[j][i] = trans(h, mu); } }
static v3 T(float h, float mu) {
  float x = ((mu < 0 ? -sqrtf(-mu) : sqrtf(mu)) + 1) * .5f * TW - .5f, y = sqrtf(cl(h / 100, 0, 1)) * TH - .5f; x = cl(x, 0, TW - 1.001f); y = cl(y, 0, TH - 1.001f); int i = x, j = y; float a = x - i, b = y - j;
  return add(mul(add(mul(Tl[j][i], 1 - a), mul(Tl[j][i + 1], a)), 1 - b), mul(add(mul(Tl[j + 1][i], 1 - a), mul(Tl[j + 1][i + 1], a)), b));
}
#define MS 32
static v3 Ml[MS][MS];
static v3 march(float h0, v3 d, v3 sun, int ms, int N, v3 *fms, float *sunVis) {     /* radiance for unit sun irradiance; fms: transfer factor when building the MS table */
  float r = RG + fmaxf(h0, .002f), mu = d.y; int g = hitG(r, mu); float L = g ? -r * mu - sqrtf(fmaxf(0, r * r * (mu * mu - 1) + RG * RG)) : hitS(r, mu, RT);
  v3 thr = V(1, 1, 1), out = V(0, 0, 0), f = V(0, 0, 0); float c = dot(d, sun), pR = 3 / (16 * PI) * (1 + c * c), gg = .78f, pM = 3 / (8 * PI) * (1 - gg * gg) * (1 + c * c) / ((2 + gg * gg) * powf(1 + gg * gg - 2 * gg * c, 1.5f)); (void)sunVis;
  if (fms) { pR = pM = 1 / (4 * PI); }
  for (int i = 0; i < N; i++) {
    float a = (i + .5f) / N, s = L * a * a, ds = L * 2 * a / N; v3 p = V(d.x * s, r + d.y * s, d.z * s); float rr = sqrtf(dot(p, p)), h = rr - RG; v3 sR, e; float sM; medium(h, &sR, &sM, &e);
    float ms_ = dot(p, sun) / rr; v3 st = T(h, ms_), src = had(st, V(sR.x * pR + sM * pM, sR.y * pR + sM * pM, sR.z * pR + sM * pM));
    if (ms) { float x = cl((ms_ * .5f + .5f) * MS - .5f, 0, MS - 1.001f), y = cl(h / 100 * MS - .5f, 0, MS - 1.001f); int ii = x, jj = y; float A = x - ii, B = y - jj; v3 m = add(mul(add(mul(Ml[jj][ii], 1 - A), mul(Ml[jj][ii + 1], A)), 1 - B), mul(add(mul(Ml[jj + 1][ii], 1 - A), mul(Ml[jj + 1][ii + 1], A)), B)); src = add(src, had(m, V(sR.x + sM, sR.y + sM, sR.z + sM))); }
    v3 tr = vexp(mul(e, -ds)), k = V((1 - tr.x) / e.x, (1 - tr.y) / e.y, (1 - tr.z) / e.z);
    out = add(out, had(had(src, k), thr)); if (fms) f = add(f, had(had(V(sR.x + sM, sR.y + sM, sR.z + sM), k), thr)); thr = had(thr, tr);
  }
  if (g && fms) { float ms_ = sun.y; if (ms_ > 0) out = add(out, had(had(mul(T(0, ms_), ms_ * .15f / PI), thr), V(1, 1, 1))); }
  if (fms) *fms = f; return out;
}
static void msInit(void) {
  for (int j = 0; j < MS; j++) for (int i = 0; i < MS; i++) {
    float mu = (i + .5f) / MS * 2 - 1, h = (j + .5f) / MS * 100; v3 sun = V(sqrtf(1 - mu * mu), mu, 0), L = V(0, 0, 0), F = V(0, 0, 0); const int N = 8;
    for (int a = 0; a < N; a++) for (int b = 0; b < N; b++) { float th = 2 * PI * (a + .5f) / N, c = 1 - 2 * (b + .5f) / N, s = sqrtf(1 - c * c); v3 f, l = march(h, V(s * cosf(th), c, s * sinf(th)), sun, 0, 20, &f, 0); L = add(L, mul(l, 1.f / (N * N))); F = add(F, mul(f, 1.f / (N * N))); }
    Ml[j][i] = V(L.x / (1 - F.x), L.y / (1 - F.y), L.z / (1 - F.z));
  }
}
static float ELS[] = {-18, -14, -11, -9, -7.5, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3.5, 5, 7, 9, 12, 16, 20, 25}; enum { NE = sizeof ELS / sizeof *ELS, AZ = 32, EL = 32 };

/* ---------- noise ---------- */
#define N3 128
static float *base, *detail; enum { ND = 64 };
static unsigned hsh(int x, int y, int z, int s) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u + s * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h = (h ^ (h >> 11)) * 2654435761u; return h ^ (h >> 15); }
static float rnd(int x, int y, int z, int s) { return hsh(x, y, z, s) / 4294967296.f; }
static int md(int a, int n) { a %= n; return a < 0 ? a + n : a; }
static float worley(float x, float y, float z, int per, int s) {
  int ix = floorf(x), iy = floorf(y), iz = floorf(z); float best = 9;
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { int X = md(ix + a, per), Y = md(iy + b, per), Z = md(iz + c, per); float dx = ix + a + rnd(X, Y, Z, s) - x, dy = iy + b + rnd(X, Y, Z, s + 1) - y, dz = iz + c + rnd(X, Y, Z, s + 2) - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
  return 1 - fminf(1, sqrtf(best));
}
static float gr(int X, int Y, int Z, int s, float x, float y, float z) { float t = rnd(X, Y, Z, s) * 2 * PI, c = rnd(X, Y, Z, s + 7) * 2 - 1, q = sqrtf(1 - c * c); return q * cosf(t) * x + q * sinf(t) * y + c * z; }
static float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static float perlin(float x, float y, float z, int per, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z); x -= i; y -= j; z -= k; float u = fade(x), v = fade(y), w = fade(z), r = 0;
  for (int c = 0; c < 8; c++) { int a = c & 1, b = c >> 1 & 1, d = c >> 2; r += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * gr(md(i + a, per), md(j + b, per), md(k + d, per), s, x - a, y - b, z - d); }
  return r;
}
static float pfbm(float x, float y, float z, int f, int o, int s) { float a = 1, r = 0, n = 0; for (int i = 0; i < o; i++) { r += a * perlin(x * f, y * f, z * f, f, s + i * 31); n += a; a *= .5f; f *= 2; } return r / n; }
static void *noiseJob(void *q) {
  long id = (long)q;
  for (int k = id; k < N3; k += NT) for (int j = 0; j < N3; j++) for (int i = 0; i < N3; i++) {
    float x = i / (float)N3, y = j / (float)N3, z = k / (float)N3, p = cl(pfbm(x, y, z, 4, 6, 11) * 1.25f + .5f, 0, 1);
    float w = worley(x * 6, y * 6, z * 6, 6, 91) * .625f + worley(x * 12, y * 12, z * 12, 12, 47) * .25f + worley(x * 24, y * 24, z * 24, 24, 5) * .125f;
    base[(k * N3 + j) * N3 + i] = cl((p - (1 - w)) / (1 - (1 - w) + 1e-4f) * .5f + p * w * .9f, 0, 1);
  }
  for (int k = id; k < ND; k += NT) for (int j = 0; j < ND; j++) for (int i = 0; i < ND; i++) { float x = i / (float)ND, y = j / (float)ND, z = k / (float)ND; detail[(k * ND + j) * ND + i] = worley(x * 5, y * 5, z * 5, 5, 3) * .55f + worley(x * 10, y * 10, z * 10, 10, 13) * .28f + worley(x * 20, y * 20, z * 20, 20, 23) * .17f; }
  return 0;
}
static float s3(const float *t, int n, float x, float y, float z) {
  x = (x - floorf(x)) * n; y = (y - floorf(y)) * n; z = (z - floorf(z)) * n; int i = x, j = y, k = z; float a = x - i, b = y - j, c = z - k; i %= n; j %= n; k %= n; int I = (i + 1) % n, J = (j + 1) % n, K = (k + 1) % n;
#define G(p, q, r) t[((r) * n + (q)) * n + (p)]
  return ((G(i, j, k) * (1 - a) + G(I, j, k) * a) * (1 - b) + (G(i, J, k) * (1 - a) + G(I, J, k) * a) * b) * (1 - c) + ((G(i, j, K) * (1 - a) + G(I, j, K) * a) * (1 - b) + (G(i, J, K) * (1 - a) + G(I, J, K) * a) * b) * c;
}

/* ---------- clouds (km, y up from the ground, x = east, z = south) ---------- */
#define NS 5
static v3 suns[NS]; static int kind; static float sigma, C0, C1; static int W, H; static float *out;
static float dirAz(v3 d) { return atan2f(d.x, -d.z); }                               /* compass bearing, radians */
static float gapAt(v3 p) {                                                           /* keeps the sun's afternoon path open in the fair sky */
  float az = dirAz(p) * 180 / PI, r = sqrtf(p.x * p.x + p.z * p.z), el = atan2f(p.y, r) * 180 / PI, a = az < 0 ? az + 360 : az, m = 1;
  for (int i = 0; i < NS; i++) { float sa = dirAz(suns[i]) * 180 / PI; if (sa < 0) sa += 360; float se = asinf(suns[i].y) * 180 / PI, d = hypotf((a - sa) * cosf(el * PI / 180), (el - se) * 1.5f); m = fminf(m, ss(3, 12, d)); }
  return m;
}
static float dens(v3 p, float h, int fine) {
  float t = (h - C0) / (C1 - C0); if (t <= 0 || t >= 1) return 0;
  if (kind == 0) {                                                                   /* fair-weather cumulus in loose streets, flat bases */
    float wx = s3(base, N3, p.x / 34 + .13f, .37f, p.z / 27 + .71f), cov = cl(ss(.30f, .62f, wx) * .60f + .10f, 0, 1) * (.25f + .75f * gapAt(p));
    float top = .35f + .65f * ss(.25f, .7f, cov); float shape = ss(0, .07f, t) * (1 - ss(top * .45f, top, t));
    float n = s3(base, N3, p.x / 6.3f, h / 6.3f, p.z / 6.3f) * .75f + s3(base, N3, p.x / 2.3f + .3f, h / 2.3f, p.z / 2.3f) * .25f; float d = (n * shape * 1.7f - (1 - cov)) / fmaxf(cov, .02f); if (d <= 0) return 0;
    if (fine) { float e = s3(detail, ND, p.x / 1.05f, h / 1.05f, p.z / 1.05f) * .65f + s3(detail, ND, p.x / .36f, h / .36f, p.z / .36f) * .35f; e = mixf(e, 1 - e, cl(t * 4, 0, 1)); d = (d - e * .42f * (1 - d * .5f)) / (1 - .42f * .5f); }
    return cl(d, 0, 1) * (.35f + t);
  }
  /* overcast: a deep stratocumulus deck with lumps and thinner lanes */
  float wx = s3(base, N3, p.x / 21 + .4f, .2f, p.z / 15 + .1f), n = s3(base, N3, p.x / 7.5f, h / 5, p.z / 5.2f), cov = .72f + .5f * (wx - .4f);
  float und = .28f * s3(base, N3, p.x / 3.1f, .6f, p.z / 2.2f), shape = ss(und * .8f, und * .8f + .25f, t) * (1 - ss(.55f, 1, t)); float d = cl(n * .55f + cov - .28f, 0, 1.2f) * shape;
  if (fine) d -= .30f * s3(detail, ND, p.x / 1.3f, h / 1.3f, p.z / 1.3f) * (1 - cl(d, 0, 1));
  return cl(d, 0, 1);
}
static float cirrus(v3 p) {                                                          /* wind-combed ice cloud, optical depth */
  float c = .82f, s = .57f, u = (p.x * c + p.z * s), v = (-p.x * s + p.z * c), wa = s3(base, N3, u / 60, .1f, v / 60) - .4f;
  u += 6 * wa; v += 9 * (s3(base, N3, u / 45, .8f, v / 30) - .4f);
  float a = s3(base, N3, u / 90, .5f, v / 14), b = s3(base, N3, u / 40 + .2f, .9f, v / 4.5f), f = s3(detail, ND, u / 16, .3f, v / 1.4f), m = ss(.28f, .62f, s3(base, N3, u / 130 + .6f, .3f, v / 75));
  return m * cl(a * .8f + b * .5f - .34f, 0, 1) * (.45f + .9f * f) * .55f;
}
static float hg(float c, float g) { return (1 - g * g) / (4 * PI * powf(1 + g * g - 2 * g * c, 1.5f)); }
static float phase(float c, float k) { return mixf(hg(c, .80f * k), hg(c, -.25f * k), .32f); }
static float hAt(v3 p) { return sqrtf(p.x * p.x + (p.y + RG) * (p.y + RG) + p.z * p.z) - RG; }
static float shell(v3 d, float R) { float b = RG * d.y; return -b + sqrtf(fmaxf(0, b * b - RG * RG + R * R)); }
static float elOf(float v) { return 90 * powf(v, 1.7f); }
static void *cloudJob(void *q) {
  long id = (long)q; const int AA = 2; int nc = NS + 2;
  for (int j = id; j < H; j += NT) for (int i = 0; i < W; i++) {
    float acc[NS + 2] = {0};
    for (int s = 0; s < AA * AA; s++) {
      float v = (j + (s / AA + .5f) / AA) / H, az = 2 * PI * (i + (s % AA + .5f) / AA) / W, el = fmaxf(.05f, elOf(v)) * PI / 180; v3 d = V(cosf(el) * sinf(az), sinf(el), -cosf(el) * cosf(az));
      float t0 = shell(d, RG + C0), t1 = shell(d, RG + C1); float haze = expf(-t0 / (kind ? 26 : 34)); int N = 90; if (t1 - t0 > 28) t1 = t0 + 28;
      float dt = (t1 - t0) / N, thr = 1, S[NS] = {0}, A = 0, jit = rnd(i * 2 + s % 2, j * 2 + s / 2, s, 77);
      for (int n = 0; n < N && thr > .004f; n++) {
        float t = t0 + (n + jit) * dt; v3 p = mul(d, t); float h = hAt(p), de = dens(p, h, 1); if (de <= .001f) continue;
        float tau = de * sigma * dt, a = 1 - expf(-tau), hh = (h - C0) / (C1 - C0);
        for (int k = 0; k < NS; k++) { if (kind && k) break; v3 sn = kind ? suns[1] : suns[k]; float od = 0, step = .035f, x = 0; for (int m = 0; m < 9; m++) { x += step * .5f; v3 lp = add(p, mul(sn, x)); od += dens(lp, hAt(lp), m < 3) * step; x += step * .5f; step *= 1.55f; } od *= sigma;
          float c = dot(d, sn), L = 0, at = 1, w = 1, ph = 1; for (int o = 0; o < 4; o++) { L += w * phase(c, ph) * expf(-od * at); w *= .62f; at *= .38f; ph *= .6f; } S[k] += thr * a * L; }
        float up = 0; { v3 q1 = V(p.x, p.y + .12f, p.z), q2 = V(p.x, p.y + .4f, p.z); up = (dens(q1, h + .12f, 0) * .2f + dens(q2, h + .4f, 0) * .4f) * sigma; }
        A += thr * a * (.62f * expf(-up * .16f) * (.55f + .45f * cl(hh, 0, 1)) + .16f + .06f * (1 - cl(hh, 0, 1)));
        thr *= 1 - a;
      }
      float Tt = 1 - (1 - thr) * haze; for (int k = 0; k < NS; k++) S[k] *= haze; A *= haze;
      if (kind == 0) { float tc = shell(d, RG + 8.5f); v3 p = mul(d, tc); float od = cirrus(p) * fminf(1 / fmaxf(d.y, .12f), 3.5f) * (.35f + .65f * gapAt(p)), tr = expf(-od), hz = expf(-tc / 160); for (int k = 0; k < NS; k++) S[k] += Tt * (1 - tr) * hz * (phase(dot(d, suns[k]), .9f) * .8f + .05f); A += Tt * (1 - tr) * hz * .5f; Tt *= 1 - (1 - tr) * hz; }
      for (int k = 0; k < NS; k++) acc[k] += S[k]; acc[NS] += A; acc[NS + 1] += Tt;
    }
    for (int k = 0; k < nc; k++) out[((size_t)k * H + j) * W + i] = acc[k] / (AA * AA);
  }
  return 0;
}
static void run(void *(*f)(void *)) { pthread_t t[NT]; for (long i = 0; i < NT; i++) pthread_create(t + i, 0, f, (void *)i); for (int i = 0; i < NT; i++) pthread_join(t[i], 0); }
int main(int c, char **v) {
  const char *dir = v[1]; W = atoi(v[2]); H = atoi(v[3]); char b[512]; transInit(); msInit(); snprintf(b, 512, "%s/atm.f32", dir); FILE *f = fopen(b, "wb");
  /* header rows per sun elevation: el, sun colour at the ground, sun colour at 1.5 km, sun colour at 8 km, horizontal sky irradiance; then the sky itself */
  for (int e = 0; e < NE; e++) {
    float se = ELS[e] * PI / 180; v3 sun = V(cosf(se), sinf(se), 0), t0 = had(T(.01f, sun.y), SUN), t1 = had(trans(1.5f, sun.y), SUN), t2 = had(trans(8, sun.y), SUN), E = V(0, 0, 0); static v3 sky[EL][AZ];
    for (int j = 0; j < EL; j++) for (int i = 0; i < AZ; i++) { float t = j / (EL - 1.f), el = 90 * t * t * PI / 180, az = PI * i / (AZ - 1); sky[j][i] = had(march(.02f, V(cosf(el) * cosf(az), sinf(el), cosf(el) * sinf(az)), sun, 1, 120, 0, 0), SUN); }
    for (int j = 0; j < 24; j++) for (int i = 0; i < 48; i++) { float sn = (j + .5f) / 24, cs = sqrtf(1 - sn * sn), az = 2 * PI * (i + .5f) / 48; E = add(E, mul(march(.02f, V(cs * cosf(az), sn, cs * sinf(az)), sun, 1, 40, 0, 0), sn * 2 * PI / (24 * 48))); } E = had(E, SUN);
    float hd[13] = {ELS[e], t0.x, t0.y, t0.z, t1.x, t1.y, t1.z, t2.x, t2.y, t2.z, E.x, E.y, E.z}; fwrite(hd, 4, 13, f); fwrite(sky, 12, EL * AZ, f);
    printf("el %5.1f sun %.4f %.4f %.4f  sky E %.5f %.5f %.5f  zenith %.5f %.5f %.5f\n", ELS[e], t0.x, t0.y, t0.z, E.x, E.y, E.z, sky[EL - 1][0].x, sky[EL - 1][0].y, sky[EL - 1][0].z);
  }
  fclose(f); if (c > 4 && !strcmp(v[4], "atm")) return 0;
  base = malloc(4 * N3 * N3 * N3); detail = malloc(4 * ND * ND * ND); run(noiseJob);
  float hrs[NS] = {11.75f, 14.25f, 15.5f, 16.1f, 16.5f}, lat = 51.43f * PI / 180, dec = -15.8f * PI / 180;
  for (int k = 0; k < NS; k++) { float ha = (hrs[k] - 11.75f) * PI / 12, se = asinf(sinf(lat) * sinf(dec) + cosf(lat) * cosf(dec) * cosf(ha)), az = PI + atan2f(sinf(ha), cosf(ha) * sinf(lat) - tanf(dec) * cosf(lat)); suns[k] = V(cosf(se) * sinf(az), sinf(se), -cosf(se) * cosf(az)); printf("sun %.2f el %.2f az %.1f\n", hrs[k], se * 180 / PI, az * 180 / PI); }
  out = malloc((size_t)4 * W * H * (NS + 2));
  for (kind = 0; kind < 2; kind++) { sigma = kind ? 22 : 38; C0 = kind ? .75f : 1.15f; C1 = kind ? 1.7f : 2.5f; run(cloudJob); snprintf(b, 512, "%s/cloud%d.f32", dir, kind); f = fopen(b, "wb"); fwrite(out, 4, (size_t)W * H * (NS + 2), f); fclose(f); }
  return 0;
}
