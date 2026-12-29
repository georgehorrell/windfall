// What can be heard where. Latitude and longitude, turned into world metres with the map origin.
const P = {
  weir: [[51.4300, -.3213, 420]],
  centre: [[51.4268, -.3335, 260], [51.4473, -.3285, 330], [51.4602, -.3045, 420], [51.4103, -.3045, 480], [51.4146, -.3695, 220], [51.4650, -.2665, 260], [51.4660, -.2850, 220], [51.4040, -.3420, 180]],
  station: [[51.4245, -.3327, 520], [51.4500, -.3303, 560], [51.4390, -.3394, 480], [51.4632, -.3010, 560], [51.4127, -.3012, 560], [51.4025, -.3427, 420], [51.4340, -.3512, 420], [51.4672, -.2873, 480], [51.4670, -.2420, 420], [51.4553, -.3203, 480]],
  school: [[51.4262, -.3235, 170], [51.4226, -.3100, 200], [51.4445, -.3385, 170], [51.4530, -.3395, 170]],
  park: [[51.4130, -.3370, 1100], [51.4500, -.3130, 330], [51.4615, -.3085, 160], [51.4450, -.2850, 1300], [51.4780, -.2950, 700], [51.4060, -.3370, 500]],
};
const RIVER = [[51.4055, -.3700], [51.4035, -.3425], [51.3945, -.3240], [51.4113, -.3088], [51.4220, -.3075], [51.4305, -.3210], [51.4440, -.3245], [51.4478, -.3110], [51.4500, -.3040], [51.4574, -.3072], [51.4690, -.3190], [51.4800, -.3010], [51.4868, -.2870], [51.4720, -.2680], [51.4735, -.2490]];
export function places(ctx) {
  const o = ctx.data?.origin || { lon: -.3303651, lat: 51.4300702, mPerDegLon: 69288.24, mPerDegLat: 111319.49 }, xy = ([a, b, r]) => [(b - o.lon) * o.mPerDegLon, (a - o.lat) * o.mPerDegLat, r], G = {}; for (const k in P) G[k] = P[k].map(xy);
  const riv = RIVER.map(xy); for (const r of Object.values(ctx.data?.routes || {})) for (const s of r.stops) if (/school|college/i.test(s.name)) G.school.push([s.x, s.y, 150]);
  const near = (k, x, y) => { let m = 0; for (const [a, b, r] of G[k]) { const v = 1 - Math.hypot(x - a, y - b) / r; if (v > m) m = v; } return m; };
  const river = (x, y) => { let m = 1e9; for (let i = 0; i < riv.length - 1; i++) { const [a, b] = riv[i], dx = riv[i + 1][0] - a, dy = riv[i + 1][1] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy))); m = Math.min(m, Math.hypot(x - a - dx * t, y - b - dy * t)); } return m; };
  const at = { weir: 0, centre: 0, station: 0, school: 0, park: 0, river: 1e9 };
  return (x, y) => { for (const k in G) at[k] = near(k, x, y); at.river = river(x, y); at.weirAt = G.weir[0]; return at; };
}
const TOWNS = /^(teddington|twickenham|richmond|kingston|hampton|kew|barnes|mortlake|fulwell|whitton|surbiton|hounslow)$/i;
/* "York Street / Twickenham" is read out as "Twickenham, York Street" */
export const spoken = n => { const p = String(n).split(/\s*\/\s*/); if (p.length === 2 && TOWNS.test(p[1])) p.reverse(); return p.join(', ').replace(/\bSt\b(?=\s+[A-Z])/g, 'Saint').replace(/\bRd\b/g, 'Road'); };
