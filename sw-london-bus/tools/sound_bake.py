#!/usr/bin/env python3
"""Bakes game/assets/audio/{bus,world,impact}.pack for game/audio/sound.js.
   python3 tools/sound_bake.py [--src DIR] [--wav DIR] [--only bus|world|impact]
DIR holds shallow clones r8..r12 of github.com/zuujis-cc0/opengameart-sound-effect-8 .. -12 (all CC0, see CREDITS.d/sound.md).
Everything else is synthesised here. Pack = u32 header length, JSON header, blobs. Codecs: 'a' IMA ADPCM mono (sample exact, for loops that must
stay in phase and for clicks), 'm' MP3 (long beds; loops carry `pad` seconds of wrap-around each side so encoder delay cannot click)."""
import sys, os, json, struct, subprocess, tempfile, argparse
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve
ap = argparse.ArgumentParser(); ap.add_argument('--src', default='/tmp/claude-0/s/457095916408/scratchpad/ext/oga'); ap.add_argument('--wav'); ap.add_argument('--only'); A = ap.parse_args()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'assets', 'audio'); os.makedirs(OUT, exist_ok=True)
SR = 32000; TAU = 2 * np.pi
R = np.random.default_rng(68)
db = lambda d: 10 ** (d / 20)
T = lambda s: np.arange(int(s * SR)) / SR
rms = lambda x: np.sqrt(np.mean(x ** 2) + 1e-20)
def load(rel, st=False, sr=SR):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(A.src, rel), '-f', 'f32le', '-ac', '2' if st else '1', '-ar', str(sr), '-'], capture_output=True, stdin=subprocess.DEVNULL, check=True).stdout
    x = np.frombuffer(r, np.float32).astype(float); return x.reshape(-1, 2).T.copy() if st else x.copy()
def bp(x, lo=None, hi=None, o=2):
    if lo and hi: s = butter(o, [lo, min(hi, SR * .49)], 'band', fs=SR, output='sos')
    elif lo: s = butter(o, lo, 'high', fs=SR, output='sos')
    else: s = butter(o, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
def cfilt(x, g):                                    # circular filter with a gain curve g(f): seamless for loops
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR); return np.fft.irfft(np.fft.rfft(x) * g(f), x.shape[-1])
def cconv(x, h):
    n = x.shape[-1]; k = np.zeros(n); m = len(h); 
    for i in range(0, m, n): k[:min(n, m - i)] += h[i:i + n]
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(k), n)
def hump(f, c, w, d): return db(d * np.exp(-(np.log2(np.maximum(f, 1) / c) / w) ** 2))
def slope(f, lo, hi, a=2, b=2): return 1 / np.sqrt((1 + (lo / np.maximum(f, 1e-3)) ** (2 * a)) * (1 + (f / hi) ** (2 * b)))
def noise(n): return R.standard_normal(n)
def cnoise(n, g): return (lambda y: y / rms(y))(cfilt(noise(n), g))
def norm(x, d=-3): return x * db(d) / np.abs(x).max()
def fade(x, a=.002, b=.02):
    x = x.copy(); i, j = max(1, int(a * SR)), max(1, int(b * SR)); x[..., :i] *= np.linspace(0, 1, i); x[..., -j:] *= np.linspace(1, 0, j) ** 1.5; return x
def mix(n, *parts):
    y = np.zeros(int(n * SR))
    for at, g, x in parts: i = int(at * SR); m = min(len(x), len(y) - i); y[i:i + m] += g * x[:m]
    return y
def xloop(x, L, xf):                                # turn a recording into a loop of L seconds with an equal-power seam
    n, k = int(L * SR), int(xf * SR); y = x[..., :n].copy(); a = np.linspace(0, 1, k)
    y[..., :k] = y[..., :k] * np.sqrt(a) + x[..., n:n + k] * np.sqrt(1 - a); return y
def modes(fs, decs, amps, dur=.3):                  # struck body: sum of damped sines
    t = T(dur); return sum(a * np.exp(-t / d) * np.sin(TAU * f * t + R.uniform(0, 6)) for f, d, a in zip(fs, decs, amps))
def thud(f0=70, dur=.35, bend=.5, click=.15):
    t = T(dur); f = f0 * (1 + bend * np.exp(-t / .03)); y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / (dur / 5)); return (y + click * bp(noise(len(t)), 200, 1800) * np.exp(-t / .012)) * np.minimum(1, (1 - t / dur) * 3)
def hiss(dur, lo=900, hi=9000, att=.01, shape=1.6, whistle=0):   # air escaping: band falls as the pressure drops
    t = T(dur); e = np.minimum(1, t / att) * (1 - t / dur) ** shape; n = noise(len(t)); a, b = bp(n, lo, hi), bp(n, lo * .5, hi * .35); k = t / dur
    y = (a * (1 - k) + b * k) * e; y /= np.abs(y).max()
    if whistle: y += whistle * np.sin(TAU * np.cumsum(2300 - 700 * k) / SR) * e ** 2
    return y

BUS, WORLD, IMPACT = {}, {}, {}
def put(B, name, x, codec='a', loop=False, kbps=64, pad=.12, **meta): B[name] = dict(x=np.asarray(x), codec=codec, loop=loop, kbps=kbps, pad=pad if loop and codec == 'm' else 0, meta=meta)

# ---------------------------------------------------------------- engine
MODES = [(230, .016), (380, .013), (560, .011), (820, .008), (1130, .007), (1480, .006), (1950, .005), (2500, .0042), (3150, .0034), (4100, .0026), (5300, .002)]
CYL = np.array([1, .86, 1.08, .93, 1.12, .82]); CM = np.exp(np.random.default_rng(6).normal(0, .28, (6, len(MODES))))
def engine(rpm, load):
    """Six-cylinder 6.7 litre diesel. One loop = whole engine cycles, first firing at sample 0, so every loop stays in phase with the others."""
    fc = rpm / 120; N = max(8, round(2.6 * fc)); n = int(round(N / fc * SR)); fc = N * SR / n; f = fc * 6
    k = np.arange(N * 6); cyl = k % 6; amp = CYL[cyl] * (1 + R.normal(0, .10 if load < .5 else .05, N * 6)); jit = R.normal(0, .010, N * 6)
    pos = ((k + jit) / 6 / fc * SR) % n
    def train(a, d=0):
        y = np.zeros(n); p = (pos + d * SR) % n; i = p.astype(int); w = p - i; np.add.at(y, i, a * (1 - w)); np.add.at(y, (i + 1) % n, a * w); return y
    # exhaust: blowdown pulse then a rebound, through a silencer with a few pipe resonances
    w = .085 / f + .0007; t = T(min(.08, .9 * n / SR)); pulse = (t / w) * np.exp(1 - t / w) - .55 * ((t - 1.7 * w).clip(0) / (1.6 * w)) * np.exp(1 - (t - 1.7 * w).clip(0) / (1.6 * w))
    ex = cconv(train(amp * (1 + .5 * load)), pulse)
    ex = cfilt(ex, lambda q: slope(q, 70, 700 + 700 * load, 1.5, 1) * hump(q, 92, .35, 5) * hump(q, 172, .3, 6) * hump(q, 285, .3, 6) * hump(q, 430, .3, 5) * hump(q, 128, .16, -5))
    ex /= rms(ex)
    # combustion knock and injectors: each firing rings the block a little differently
    kn = np.zeros(n); hard = 1.0 if rpm < 800 else .8
    for j, (mf, md) in enumerate(MODES):
        tt = T(md * 9); h = np.exp(-tt / md) * np.sin(TAU * mf * tt)
        a = amp ** 1.5 * CM[cyl, j] * np.exp(R.normal(0, .22, N * 6)); lvl = (mf / 700) ** (-.55 + .2 * load) if mf > 700 else (mf / 700) ** .7
        kn += lvl * cconv(train(a, .0004), h); kn += .28 * lvl * cconv(train(a * R.uniform(.5, 1, N * 6), -.0016), h)      # pilot injection tick
    kn /= rms(kn)
    # breathing noise, modulated by the firing
    ph = TAU * np.arange(n) / SR * f; am = 1 + (.45 + .2 * load) * np.cos(ph - .6) + .2 * np.cos(ph / 6 + 1)
    nz = cnoise(n, lambda q: slope(q, 240, 2100 + 900 * load, 1, 1.3) * hump(q, 700, .7, 5)) * am
    fan = cnoise(n, lambda q: slope(q, 130, 900, 1, 1.4))
    # timing gears / pumps: whole numbers of teeth per engine cycle
    g = sum(a * np.sin(ph / 6 * o + p + .25 * np.sin(ph / 6)) for o, a, p in ((42, 1, 0), (58, .7, 1), (84, .5, 2), (116, .3, 4)))
    rev = np.clip((rpm - 650) / 1550, 0, 1)
    y = ex * (.95 + .1 * load) + kn * hard * (.62 - .16 * rev + .12 * load) + nz * (.10 + .13 * rev + .16 * load) + fan * (.07 + .22 * rev) + g * (.016 + .022 * rev)
    y = cfilt(y, lambda q: slope(q, 30, 7500, 3, 1)); y /= rms(y); y = cfilt(y, lambda q: slope(q, 85, 20000, 1.2, 1) * hump(q, 330, .9, 4)); y /= rms(y); y = np.tanh(y * .62) / .62       # a little compression, as a body panel would
    return y / rms(y) * db(-17), fc * 120
def bake_engine():
    for rpm in (650, 900, 1200, 1600, 2150):
        for l, ld in (('c', 0.), ('p', 1.)):
            y, r = engine(rpm, ld); put(BUS, f'eng{rpm}{l}', y, loop=True, rpm=round(r, 4))
    # traction motor and inverter: orders of a 100 Hz base, played at v / 5 m/s
    n = SR * 2; t = np.arange(n) / SR; wob = .35 * np.sin(TAU * .5 * t) + .2 * np.sin(TAU * 1.5 * t + 1); y = np.zeros(n)
    for o, a in ((3, .22), (6, 1), (6.5, .12), (9, .16), (12, .55), (18, .26), (24, .32), (30, .10), (36, .12), (48, .06)): y += a * np.sin(TAU * 100 * o * t + o * wob * .2 + o * o)
    y *= 1 + .16 * np.sin(TAU * 12 * t) + .1 * np.sin(TAU * 25 * t); y += .10 * cnoise(n, lambda q: slope(q, 500, 1800))
    put(BUS, 'whine', y / rms(y) * db(-19), loop=True)
    y = np.zeros(n)
    for o, a in ((1, .5), (2, 1), (4, .45), (6, .5), (12, .2)): y += a * np.sin(TAU * 50 * o * t + o)
    for q0, a in ((3950, .10), (4000, .20), (4050, .10), (4100, .08), (3900, .08)): y += a * np.sin(TAU * q0 * t)
    y += .3 * cnoise(n, lambda q: slope(q, 150, 700)); put(BUS, 'hum', y / rms(y) * db(-22), loop=True)          # electrics, saloon blowers
    n = int(2.4 * SR); y = cnoise(n, lambda q: slope(q, 180, 1500, 1.5, 1.2) * hump(q, 420, .4, 6)); put(BUS, 'blower', y * db(-21), loop=True)
    # compressor: reciprocating thump at 14 Hz with valve clatter
    n = SR * 2; tr = np.zeros(n); ii = (np.arange(28) * n / 28).astype(int); tr[ii] = R.uniform(.8, 1.1, 28) * np.where(np.arange(28) % 2, .8, 1)
    y = cconv(tr, modes((95, 190, 340, 610, 1250, 2400), (.02, .018, .012, .009, .005, .003), (1, .9, .6, .4, .28, .16), .15)); y = y / rms(y) + .18 * cnoise(n, lambda q: slope(q, 600, 4000))
    put(BUS, 'comp', y / rms(y) * db(-20), loop=True)
def bake_road():
    n = int(3.2 * SR)
    y = cnoise(n, lambda q: slope(q, 260, 1500, 1.2, 1.5) * hump(q, 850, .55, 9)); m = 1 + .18 * cnoise(n, lambda q: slope(q, .3, 5)); put(BUS, 'tyre', y * m * db(-20), loop=True)
    y = cnoise(n, lambda q: slope(q, 1100, 7000, 1, 1) * hump(q, 3500, .9, 5)); sp = cnoise(n, lambda q: slope(q, 2, 22, 1, 1)); put(BUS, 'wet', y * np.exp(.35 * np.clip(sp, -2, 2)) * db(-20), loop=True)
    y = cnoise(n, lambda q: slope(q, 38, 120, 2, 1.6) * hump(q, 62, .25, 6) * hump(q, 105, .2, 5)); put(BUS, 'rumble', np.tanh(y * .8) * db(-15), loop=True)
    # loose trim buzzing: dense tiny impacts on panel modes
    tr = np.zeros(n); i = R.integers(0, n, 420); tr[i] = np.exp(R.normal(-.6, .8, 420)) * (np.sin(TAU * 11 * i / n) > -.2)
    y = cconv(tr, modes((310, 540, 910, 1370, 2050, 3300, 4700), (.012, .01, .007, .006, .004, .003, .002), (.8, 1, .9, .7, .6, .4, .25), .1)); put(BUS, 'buzz', norm(y, -2) * .6, loop=True)
    y = cnoise(n, lambda q: slope(q, 180, 700, 1, 1.4) * hump(q, 420, .4, 6)); put(BUS, 'wind', y * db(-20), loop=True)

# ---------------------------------------------------------------- one-shots
MW = 'r10/100-cc0-metal-and-wood-sfx/100-CC0-wood-metal-SFX/'
def trim(x, th=.03, pre=.004):
    i = np.argmax(np.abs(x) > th * np.abs(x).max()); return x[max(0, i - int(pre * SR)):]
def tone(f, dur, h=(1, .25, .3, .08, .1), a=.004, d=.012):
    t = T(dur); y = sum(g * np.sin(TAU * f * (i + 1) * t) for i, g in enumerate(h) if f * (i + 1) < SR * .45); return fade(y / sum(h), a, d)
def bake_shots():
    st = [trim(bp(load(f'r12/steam-release-sounds/steam_hisses/steam hisses - Marker #{i}.wav'), 250)) for i in (1, 2, 3)]; st = [s / np.abs(s).max() for s in st]
    clunk = [trim(load(f'r9/4-door-closes/door_close_-_starninjas/door.{i}.ogg')) for i in (1, 2, 3, 4)]; clunk = [c / np.abs(c).max() for c in clunk]
    slam = trim(load('r10/cardoorsfx/door_closing.wav')); slam /= np.abs(slam).max()
    lift = bp(load('r9/elevatordoor/elevator_door.wav'), 160, 5000); lift /= np.abs(lift).max()
    glide = lambda a, d: fade(lift[int(a * SR):int((a + d) * SR)], .12, .2)
    seal = bp(thud(95, .3, .3, .5), None, 900); seal /= np.abs(seal).max()
    put(BUS, 'doorOpen', norm(fade(mix(1.95, (0, .55, clunk[1][:int(.12 * SR)]), (.02, .9, st[0]), (.03, .3, hiss(.5, 1500, 9000)), (.12, .55, glide(.5, 1.05)), (1.12, .8, clunk[2][:int(.4 * SR)]), (1.12, .8, seal), (1.2, .5, st[1][:int(.45 * SR)]))), -3))
    put(BUS, 'doorClose', norm(fade(mix(2.1, (0, .75, st[1]), (.1, .55, glide(1.7, 1.15)), (1.12, .5, slam), (1.14, .9, clunk[3][:int(.45 * SR)]), (1.12, .9, seal), (1.26, .8, st[2]), (1.3, .25, hiss(.35, 2500, 11000)))), -3))
    put(BUS, 'doorBeep', norm(tone(1960, .11, (1, .1, .35, .05, .15)), -9))
    # air system
    put(BUS, 'airRelease', norm(fade(mix(.95, (0, .5, thud(120, .1, .2, .8)), (.004, 1, st[2]), (.004, .55, hiss(.7, 1200, 11000, .004, 2.2)))), -3))
    put(BUS, 'airTap', norm(mix(.38, (0, .35, thud(150, .08, .2, .6)), (0, 1, hiss(.35, 1600, 10000, .006, 2.4))), -5))
    put(BUS, 'parkOn', norm(fade(mix(1.5, (0, .9, clunk[0][:int(.1 * SR)]), (.03, 1, hiss(1.4, 700, 10000, .004, 2.6)), (.03, .8, st[0]), (.05, .5, thud(80, .25)))), -2))
    put(BUS, 'parkOff', norm(fade(mix(.8, (0, .9, clunk[1][:int(.1 * SR)]), (.03, .55, hiss(.6, 1300, 9000, .02, 1.8)), (.42, .5, thud(110, .15)))), -4))
    put(BUS, 'purge', norm(fade(mix(1.1, (0, .5, thud(140, .1, .3, 1)), (0, 1, hiss(.28, 900, 12000, .002, 1.2)), (.26, .45, hiss(.8, 1500, 9000, .01, 2.2)))), -3))
    put(BUS, 'kneel', norm(fade(mix(2.3, (0, .4, clunk[1][:int(.08 * SR)]), (.02, .9, hiss(2.2, 600, 7000, .08, .7)), (.02, .4, st[1]), (.5, .10, bp(thud(60, .5), None, 400)), (2.0, .25, seal))), -5))
    put(BUS, 'raise', norm(fade(mix(1.9, (0, .4, clunk[2][:int(.08 * SR)]), (.03, .55, hiss(1.7, 350, 3500, .15, .6)), (.05, .25, bp(noise(int(1.6 * SR)), 90, 420) * np.hanning(int(1.6 * SR)) * .3))), -7))
    # bell: a single struck-bar ding through a cheap speaker
    t = T(1.5); y = sum(a * np.exp(-t / d) * np.sin(TAU * 1245 * r * t) for r, d, a in ((1, .42, 1), (1.003, .36, .5), (2.01, .2, .32), (2.76, .13, .30), (5.4, .04, .16))); put(BUS, 'bell', norm(fade(bp(y, 500, 9000), .001, .3), -4))
    # relays, stalk, wipers
    bl = 'r11/click-car-blinker/click_and_blinker/click_and_blinker/j1987 blinkers click%d.wav'
    c = [trim(load(bl % i), .1, .002)[:int(.09 * SR)] for i in (1, 4)]
    put(BUS, 'tick', norm(fade(c[0], .001, .03), -5)); put(BUS, 'tock', norm(fade(resample_poly(c[1], 9, 8), .001, .03), -7))
    put(BUS, 'wipe', norm(fade((lambda t: bp(noise(len(t)), 250, 2600) * np.sin(np.pi * t / t[-1]) ** .6 * (1 + .5 * np.sin(TAU * 43 * t) * (t > .3)))(T(.75)), .05, .1), -9))
    t = T(.5); f = 780 + 260 * np.sin(np.pi * t / .5) + 18 * np.sin(TAU * 31 * t); y = np.tanh(2.2 * np.sin(TAU * np.cumsum(f) / SR)) * (.5 + .5 * np.sin(TAU * 47 * t)) * np.hanning(len(t)); put(BUS, 'squeak', norm(bp(y, 600, 5000), -10))
    put(BUS, 'slap', norm(fade(mix(.16, (0, 1, thud(170, .12, .4, .7)), (.006, .35, c[1])), .001, .05), -8))
    # body and suspension
    hit = lambda f: (lambda x: x / np.abs(x).max())(trim(load(MW + f)))
    for i, (f, g) in enumerate((('misc_03.ogg', 1), ('metal_hit_02.ogg', .5), ('keys_02.ogg', .6), ('wood_misc_04.ogg', 1))):
        b = hit(f)[:int(.42 * SR)]; y = mix(.45, (0, g, bp(b, 180, 4500)), (.0, .35, thud(130, .15)), (.07, .3 * g, bp(b, 300, 3500))); put(BUS, f'rattle{i}', norm(fade(y, .002, .12), -5))
    tc = load('r9/tree-creaking/tree_creak.flac')
    for i, (a, d) in enumerate(((.15, .75), (3.0, .5), (4.6, .9))): put(BUS, f'creak{i}', norm(fade(bp(tc[int(a * SR):int((a + d) * SR)], 220, 5000), .03, .1), -8))
    for i, (f, d) in enumerate(((62, .4), (54, .5))): put(BUS, f'thump{i}', norm(fade(mix(.7, (0, 1, thud(f, d, .6, .35)), (.11, .55, thud(f * .9, d, .4, .2)), (.02, .22, bp(hit('wood_hit_03.ogg'), 200, 2500)))), -3))
    put(BUS, 'kerb', norm(fade(mix(.95, (0, 1, thud(74, .4, 1.1, .8)), (.0, .5, slam), (.17, .8, thud(66, .4, .6, .4)), (.02, .35, bp(noise(int(.5 * SR)), 500, 3500) * np.exp(-T(.5) / .14) * .5), (.2, .3, bp(hit('metal_sheet_02.ogg'), 200, 3000)))), -2))
    put(BUS, 'crash', norm(fade(mix(1.5, (0, 1, slam), (0, .9, thud(60, .5, 1.2, 1)), (.01, .6, hit('metal_slam_01.ogg')), (.05, .45, hit('metal_sheet_01.ogg')), (.22, .35, hit('metal_falling_01.ogg'))), .001, .3), -1.5))
    put(BUS, 'scrape', norm(fade(bp(noise(int(.9 * SR)), 350, 4200) * (.6 + .4 * np.sin(TAU * 27 * T(.9)) * np.sin(TAU * 61 * T(.9))) * np.hanning(int(.9 * SR)) ** .5, .02, .2), -6))
    y = np.zeros(int(1.1 * SR)); t = T(1.1); 
    for f0, a in ((1180, 1), (1260, .6), (2390, .4), (3560, .2)): y += a * np.sin(TAU * np.cumsum(f0 * (1 - .10 * t) * (1 + .012 * np.interp(t, np.linspace(0, 1.1, 60), R.normal(0, 1, 60)))) / SR)
    put(BUS, 'squeal', norm(fade((y + 1.2 * bp(noise(len(t)), 800, 5000)) * np.hanning(len(t)) ** .7, .05, .3), -8))
    # brake squeak as the discs grab at walking pace
    t = T(.9); f = 2850 - 420 * t; y = np.sin(TAU * np.cumsum(f) / SR + .6 * np.sin(TAU * 90 * t)) + .4 * np.sin(TAU * np.cumsum(f * 1.51) / SR); put(BUS, 'squeakBrake', norm(fade(y * np.hanning(len(t)) + .25 * bp(noise(len(t)), 1500, 5000) * np.hanning(len(t)), .1, .3), -12))
    # driver's floor pedal, buttons, reader
    put(BUS, 'click', norm(fade(c[0][:int(.05 * SR)], .001, .02), -9))
    put(BUS, 'tapOk', norm(mix(.24, (0, 1, tone(1568, .16, (1, .12, .22)))), -7)); lo = tone(622, .13, (1, .5, .45, .2, .2)); put(BUS, 'tapNo', norm(mix(.52, (0, 1, lo), (.18, 1, lo), (.36, 1, lo)), -7))
    put(BUS, 'reverse', norm(tone(1175, .42, (1, .2, .45, .1, .2), .006, .02), -8))
    put(BUS, 'dash', norm(mix(.5, (0, 1, tone(988, .16)), (.2, 1, tone(988, .16))), -9))
    # twin electric horn, looped with a separate envelope in the game
    n = SR; t = np.arange(n) / SR; y = np.zeros(n)
    for f0, g in ((370, 1), (466, .9)):
        for k in range(1, 22): y += g * np.sin(TAU * f0 * k * t + k * k * .7) * (1 / k ** .55) * hump(np.array(f0 * k), 2300, 1.1, 7)
    put(BUS, 'horn', norm(np.tanh(y / rms(y) * .9), -4), loop=True)
    # announcement chime (own motif: D, A, F sharp on soft mallets), radio
    def mallet(f, d=.9): t = T(d); return (np.sin(TAU * f * t) * np.exp(-t / .28) + .3 * np.sin(TAU * f * 3.93 * t) * np.exp(-t / .06) + .15 * np.sin(TAU * 2 * f * t) * np.exp(-t / .2)) * np.minimum(1, t / .003) * np.minimum(1, (1 - t / d) * 2.5)
    put(BUS, 'chime', norm(fade(mix(1.25, (0, .8, mallet(587.3)), (.16, .8, mallet(880)), (.32, 1, mallet(740))), .002, .25), -6))
    put(BUS, 'squelch', norm(fade(mix(.28, (0, .8, c[1]), (.02, .8, bp(noise(int(.2 * SR)), 700, 3200) * np.exp(-T(.2) / .07))), .001, .05), -9))
    # small interface sounds
    put(BUS, 'uiMove', norm(fade(mallet(990, .12), .002, .06), -16)); put(BUS, 'uiOk', norm(fade(mix(.4, (0, .8, mallet(660, .3)), (.07, 1, mallet(990, .3))), .002, .1), -11)); put(BUS, 'uiBack', norm(fade(mix(.4, (0, .8, mallet(660, .3)), (.07, 1, mallet(495, .3))), .002, .1), -12))
    put(BUS, 'good', norm(fade(mix(.8, (0, .7, mallet(880, .7)), (.09, 1, mallet(1318.5, .7))), .002, .2), -11)); put(BUS, 'bad', norm(fade(mix(.6, (0, 1, mallet(330, .5)), (.12, 1, mallet(277.2, .45))), .002, .15), -10))
    # shoes on the pavement for the runner; one step, varied in the game
    put(BUS, 'step', norm(fade(mix(.16, (0, .5, thud(120, .1, .3, .6)), (0, 1, bp(noise(int(.09 * SR)), 500, 5200) * np.exp(-T(.09) / .016))), .001, .04), -9))
    # wheels over a joint / manhole
    put(BUS, 'joint', norm(fade(mix(.42, (0, 1, thud(88, .2, .5, .6)), (.0, .3, bp(hit('metal_hit_01.ogg'), 200, 2200))), .001, .1), -7))

# ---------------------------------------------------------------- the town
def parakeet(dur=.42):       # ring-necked parakeet: harsh, down-swept, strongly harmonic squawk
    t = T(dur); k = t / dur; f = 3100 + 900 * np.sin(np.pi * k ** .6) - 700 * k + 130 * np.sin(TAU * 58 * t); p = TAU * np.cumsum(f) / SR
    y = np.sin(p) + .5 * np.sin(2 * p + 1) + .55 * np.sin(p * .5) + .25 * np.sin(1.5 * p); return (y * (1 + .5 * np.sin(TAU * 58 * t)) + .5 * bp(noise(len(t)), 2200, 7000)) * np.sin(np.pi * k) ** .7
def bake_world():
    tr = load('r11/high-traffic-road-sounds/gatve Varniu_2.ogg', True); tr = np.stack([tr[0], np.roll(tr[1], int(9.7 * SR))])
    tr = np.stack([bp(c, 45, 9000) for c in tr]); y = xloop(tr[:, int(4 * SR):], 34, 5); e = np.sqrt(cfilt(y[0] ** 2 + y[1] ** 2, lambda q: slope(q, 0, .25)).clip(1e-9)); y = y / (e / e.mean()) ** .55; put(WORLD, 'traffic', y / rms(y) * db(-20), 'm', True, 64)
    b = load('r10/ambient-bird-sounds/birds-isaiah658_0.ogg', True); b = np.stack([bp(c, 1500, 12000, 5) for c in b]); put(WORLD, 'birds', norm(np.tanh(xloop(b, 24, 3) * 3), -4), 'm', True, 48)
    b = load('r8/park-ambiences/park_ambience_birds.wav', True)[:, 60 * SR:100 * SR]; b = np.stack([bp(c, 180, 12000) for c in b]); y = xloop(b, 26, 4); put(WORLD, 'park', y / rms(y) * db(-23), 'm', True, 48)
    b = load('r8/park-ambiences/park_ambience_river.wav', True)[:, 30 * SR:70 * SR]; y = xloop(np.stack([bp(c, 70, 10000) for c in b]), 13, 3); y = y / rms(y); w = np.stack([cnoise(y.shape[1], lambda q: slope(q, 180, 2600, 1, 1) * hump(q, 500, .8, 5)) for _ in 'lr']); put(WORLD, 'weir', (y + .75 * w) / 1.4 * db(-20), 'm', True, 64)
    c = load('r9/crowd-shoutingspeaking-ambience/crowd_shouting_0.ogg', True); L = 15; y = 0                 # shouting slowed, shuffled and stacked until only a murmur is left
    for i, (p, q, a, g) in enumerate(((7, 6, 0, 1), (9, 8, 6, .9), (1, 1, 11, .7), (5, 4, 3, .9))): z = resample_poly(c, p, q, axis=1); z = np.roll(z, i * 37001, 1)[::(-1 if i % 2 else 1)]; z = z[:, int(a * SR):]; y = y + g * xloop(np.pad(z, ((0, 0), (0, max(0, int(18 * SR) - z.shape[1]))), 'wrap'), L, 2.5)
    y = np.stack([cfilt(k, lambda q: slope(q, 170, 1500, 2, 1)) for k in y]); y = y / rms(y); put(WORLD, 'murmur', np.tanh(y * .7) * 1.2 * db(-19), 'm', True, 56)
    c = load('r9/children-voices/children.wav', True); c = np.stack([bp(k, 280, 9000) for k in c]); y = 0
    for a, p, q, g in ((0, 1, 1, 1), (2.6, 15, 16, .8), (5.1, 17, 16, .7), (3.9, 9, 8, .5)): z = resample_poly(c, p, q, axis=1); z = np.tile(z, 4)[:, int(a * SR):]; y = y + g * xloop(z, 11 + 0 * a, 2.5)
    y = y / rms(y); put(WORLD, 'school', np.tanh(y * .8) * db(-18), 'm', True, 56)
    r = load('r8/rain-on-window-loop/rain_on_window_loop.wav', True); y = np.stack([bp(k, 160) for k in r]); y = xloop(y, 9.2, 1.4); put(WORLD, 'rainGlass', y / rms(y) * db(-20), 'm', True, 56)
    r = load('r11/rain-loopable/Rain OGG/2.ogg', True); y = xloop(np.stack([bp(k, 200) for k in r]), 14, 3); put(WORLD, 'rain', y / rms(y) * db(-20), 'm', True, 56)
    w = load('r9/mild-wind-background-noise/wind background noise 2.wav', True); y = xloop(np.stack([bp(k, 70, 5000) for k in w]), 26, 5); y = np.tanh(y / rms(y) * .7); put(WORLD, 'gust', y * db(-17), 'm', True, 48)
    # other vehicles. Sample exact mono, because they are pitch bent
    def small(rpm, cyl, knock, tyre):
        fc = rpm / 120; N = round(2.4 * fc); n = int(round(N / fc * SR)); t = np.arange(n) / SR; f = N / (n / SR) * cyl
        tr0 = np.zeros(n); i = ((np.arange(N * cyl) / (N * cyl) * n) + R.normal(0, 8, N * cyl)).astype(int) % n; np.add.at(tr0, i, 1 + R.normal(0, .12, len(i)) + .15 * (np.arange(len(i)) % cyl == 0))
        ex = cfilt(cconv(tr0, (T(.03) / .002) * np.exp(1 - T(.03) / .002)), lambda q: slope(q, 45, 420, 2, 1) * hump(q, 180, .4, 6)); kn = cconv(tr0, modes((700, 1300, 2100, 3300), (.006, .005, .004, .003), (1, .9, .7, .4), .05))
        ty = cnoise(n, lambda q: slope(q, 260, 2000, 1.2, 1.3) * hump(q, 950, .6, 8)); y = ex / rms(ex) + knock * kn / rms(kn) + tyre * ty; return y / rms(y) * db(-18)
    put(WORLD, 'car', small(1900, 4, .12, 1.3), loop=True); put(WORLD, 'van', small(1500, 4, .55, .7), loop=True)
    n = int(2.5 * SR); t = np.arange(n) / SR; ev = cnoise(n, lambda q: slope(q, 260, 2200, 1.2, 1.3) * hump(q, 950, .6, 8)) + .22 * sum(a * np.sin(TAU * f * t) for f, a in ((440, 1), (660, .6), (880, .5), (1320, .3))); put(WORLD, 'ev', ev / rms(ev) * db(-18), loop=True)
    # bicycle freewheel
    tr0 = np.zeros(SR); i = (np.arange(24) * SR / 24).astype(int); tr0[i] = R.uniform(.7, 1, 24); y = cconv(tr0, modes((2900, 4100, 5600), (.003, .002, .0015), (1, .8, .5), .03)); put(WORLD, 'bike', norm(y, -8), loop=True)
    # single birds
    for i in range(3): p = [(0, .9, parakeet(.36 + .05 * i))] + [(.42 + j * (.3 + .04 * i), .8, parakeet(.26 + .03 * j)) for j in range(i + 1)]; put(WORLD, f'parakeet{i}', norm(fade(mix(1.6, *p), .005, .1), -6))
    t = T(1.6); y = np.zeros(len(t))                                                                      # crow: three coarse caws
    for a in (0, .5, 1.02): k = (t - a) / .3; m = (k > 0) & (k < 1); f = 1250 - 260 * k; y += m * np.sin(np.pi * k.clip(0, 1)) ** .5 * np.tanh(3 * np.sin(TAU * np.cumsum(np.where(m, f, 0)) / SR)) * (.6 + .4 * np.sign(np.sin(TAU * 95 * t)))
    put(WORLD, 'crow', norm(fade(bp(y + .4 * bp(noise(len(t)), 900, 3500) * (np.abs(y) > .02), 700, 5000), .005, .1), -8))
    t = T(1.9); y = sum(((t > a) & (t < a + d)) * np.sin(np.pi * ((t - a) / d).clip(0, 1)) * np.sin(TAU * f * t + 1.2 * np.sin(TAU * 7 * t)) for a, d, f in ((0, .28, 500), (.36, .55, 545), (.98, .24, 480), (1.3, .24, 480))); put(WORLD, 'pigeon', norm(fade(bp(y + .12 * bp(noise(len(t)), 300, 900) * (np.abs(y) > .05), 250, 2000), .01, .1), -8))
    t = T(2.6); y = np.zeros(len(t))                                                                      # duck by the river
    for j, a in enumerate((0, .3, .56, .8, 1.02)): k = (t - a) / .2; m = (k > 0) & (k < 1); y += m * np.sin(np.pi * k.clip(0, 1)) * np.tanh(4 * np.sin(TAU * (470 - 12 * j) * (t - a) - 5 * k.clip(0, 1) ** 2)) * (1 - .13 * j)
    put(WORLD, 'duck', norm(fade(bp(y, 700, 4200), .005, .2), -8))
    # encounter calls
    t = T(3.4); y = np.zeros(len(t))                                                                      # rutting stag: a groaning roar and two grunts
    for a, d, f0, g in ((0, 1.7, 118, 1), (1.95, .45, 105, .8), (2.55, .6, 98, .9)):
        k = (t - a) / d; m = (k > 0) & (k < 1); f = f0 * (1 + .35 * np.sin(np.pi * k.clip(0, 1) ** .7)); p = TAU * np.cumsum(np.where(m, f, 0) * (1 + .03 * cnoise(len(t), lambda q: slope(q, 8, 45)))) / SR
        y += g * m * np.sin(np.pi * k.clip(0, 1)) ** .5 * (sum(np.sin(j * p + j) / j ** .6 for j in range(1, 16)) * (1 + .5 * np.sin(p / 2)) + .9 * noise(len(t)))
    y = sum(g * bp(y, c * .8, c * 1.25) for c, g in ((260, 1), (520, .9), (1050, .55), (2300, .22))); y = np.tanh(y / rms(y) * .8); y += .3 * fftconvolve(y, np.exp(-T(.8) / .2) * noise(int(.8 * SR)) * .012)[:len(y)]; put(WORLD, 'stag', norm(fade(y, .02, .25), -4))
    n = int(6 * SR); t = np.arange(n) / SR; y = np.zeros((2, n))                                         # choir warming up in E: hum opening to an ah
    for m0, m1 in ((40, 45), (52, 52), (56, 57), (59, 61), (64, 64), (68, 69), (71, 73)):
        for s in range(3):
            c = R.normal(0, .06); hzz = 440 * 2 ** ((np.where(t < 3, m0, m1) + c - 69) / 12); hzz = cfilt(np.concatenate([hzz, hzz[::-1]]), lambda q: 1 / (1 + (q / 6) ** 2))[:n]; vb = 1 + .006 * np.sin(TAU * R.uniform(4.6, 5.8) * t + R.uniform(0, 6)) * np.clip(t - .5, 0, 1); p = TAU * np.cumsum(hzz * vb) / SR; op = np.clip((t - 1.2) / 1.2, 0, 1); v = np.zeros(n)
            for j in range(1, 26):
                fq = hzz.mean() * j
                if fq < 5200: F = lambda L: sum(g * np.exp(-((fq - c0) / w) ** 2) for c0, w, g in L); v += np.sin(j * p + R.uniform(0, 6)) / j ** .5 * (F(((260, 180, 1), (1000, 200, .05))) * (1 - op) + F(((680, 210, 1), (1120, 220, .6), (2650, 350, .22), (3500, 400, .10))) * op)
            e = np.clip((t - R.uniform(0, .12)) / .35, 0, 1) * np.clip((5.6 - t) / .8, 0, 1); pn = R.uniform(.25, .75); y[0] += v * e * pn; y[1] += v * e * (1 - pn)
    y = np.stack([k + .5 * fftconvolve(k, np.exp(-T(1.2) / .3) * bp(noise(int(1.2 * SR)), 200, 5000) * .02)[:n] for k in y]); put(WORLD, 'choir', norm(fade(y, .02, .3), -4), 'm', kbps=48)
    c = load('r9/crowd-shoutingspeaking-ambience/crowd_shouting_0.ogg', True)[:, 2 * SR:]; n = int(7 * SR); t = np.arange(n) / SR   # match-day crowd: a swell, clapping
    y = sum(resample_poly(c, p, q, axis=1)[:, a * SR:a * SR + n] for p, q, a in ((1, 1, 0), (8, 7, 7), (6, 7, 3), (15, 16, 14))); y /= rms(y); cl = np.zeros(n)
    for a in np.arange(1.2, 6.2, .42):
        for i in range(14): cl[int((a + abs(R.normal(0, .022))) * SR)] += R.uniform(.4, 1)
    h = bp(noise(int(.03 * SR)), 900, 5000) * np.exp(-T(.03) / .006); cl = fftconvolve(cl, h)[:n]; roar = cnoise(n, lambda q: slope(q, 350, 1600, 1.5, 1.2)); env = .55 + .45 * np.exp(-((t - 3) / 1.7) ** 2)
    put(WORLD, 'rugby', norm(np.tanh(fade((y * .8 + .5 * roar) * env + cl / np.abs(cl).max() * .9, .5, 1.2) * .7), -4), 'm', kbps=48)
    n = int(1.3 * SR); t = np.arange(n) / SR; y = np.zeros(n)                                             # a car leaning on its horn, twice
    for a, d in ((0, .22), (.36, .75)): m = np.clip((t - a) / .008, 0, 1) * np.clip((a + d - t) / .02, 0, 1); y += m * sum(np.sin(TAU * f0 * j * t + j * j) / j ** .5 * hump(np.array(f0 * j), 2600, 1, 8) for f0 in (415, 523) for j in range(1, 16))
    y = np.tanh(y / rms(y) * .7); y += .25 * fftconvolve(y, np.exp(-T(.5) / .11) * noise(int(.5 * SR)) * .02)[:n]; put(WORLD, 'honk', norm(fade(y, .001, .15), -4))
    # electric train heard across the roofs: motor whirr, wheel beats on joints
    n = int(13 * SR); t = np.arange(n) / SR; env = np.exp(-((t - 6) / 2.9) ** 2); y = cnoise(n, lambda q: slope(q, 140, 900, 1, 1.4)) * env; bt = np.zeros(n)
    for a in np.arange(1.5, 11, .84):
        for o in (0, .13, .42, .55): bt[int((a + o) * SR)] = R.uniform(.7, 1)
    y += .9 * (lambda z: z / np.abs(z).max())(fftconvolve(bt, modes((180, 320, 610), (.03, .02, .012), (1, .8, .4), .2))[:n]) * env * 2; y += .3 * env * np.sin(TAU * np.cumsum(520 + 60 * np.tanh((6 - t) / 2)) / SR) + .15 * env * np.sin(TAU * np.cumsum(1040 + 120 * np.tanh((6 - t) / 2)) / SR)
    put(WORLD, 'train', norm(fade(y, .5, 1.5), -4), 'm', kbps=32)
    # Heathrow arrival going over: roar whose comb sweeps with the angle to the ground, buzz falling in pitch
    n = int(30 * SR); t = np.arange(n) / SR; env = np.exp(-((t - 13) / np.where(t < 13, 5.2, 7)) ** 2); w = noise(n); lo, hi = bp(w, 60, 420), bp(w, 380, 1900); k = np.exp(-((t - 12) / 4.2) ** 2); y = lo * 1.2 + hi * k
    d = (.0012 + .0075 * np.abs(np.tanh((t - 12.5) / 6))) * SR; y = y + .6 * np.interp(np.arange(n) - d, np.arange(n), y); y = y / rms(y) + .10 * k * np.sin(TAU * np.cumsum(1500 - 420 * np.tanh((t - 12.5) / 3)) / SR) + .05 * k * np.sin(TAU * np.cumsum(2260 - 630 * np.tanh((t - 12.5) / 3)) / SR)
    put(WORLD, 'plane', norm(fade(y * env, 1.5, 3), -4), 'm', kbps=32)
    # distant siren (two-tone sweep) and a dog
    t = T(9); f = 900 + 420 * np.sin(TAU * .32 * t - 1.5) ; f = np.where(t > 5, 900 + 380 * np.sin(TAU * 2.6 * t), f); y = np.tanh(1.6 * np.sin(TAU * np.cumsum(f) / SR)) * np.exp(-((t - 4.2) / 2.6) ** 2); y = bp(y, 500, 2200); y = fftconvolve(y, np.exp(-T(.9) / .22) * noise(int(.9 * SR)))[:len(y)]; put(WORLD, 'siren', norm(fade(y, .5, 1.5), -8), 'm', kbps=32)
    t = T(1.1); y = np.zeros(len(t))
    for a, g in ((0, 1), (.38, .8), (.66, .9)): k = (t - a) / .17; m = (k > 0) & (k < 1); y += g * m * np.sin(np.pi * k.clip(0, 1)) ** .6 * (np.tanh(3 * np.sin(TAU * np.cumsum(np.where(m, 560 - 190 * k, 0)) / SR)) + .5 * noise(len(t)))
    y = bp(y, 380, 2600); y = y + .25 * fftconvolve(y, np.exp(-T(.4) / .1) * noise(int(.4 * SR)) * .05)[:len(y)]; put(WORLD, 'dog', norm(fade(y, .002, .2), -8))

# ---------------------------------------------------------------- music: two original pieces for a small late-night group
def song(bpm, bars, chords, bassline, tune, swing=.62, lead='vibes', seed=1):
    G = np.random.default_rng(seed); n = int(round(bars * 4 * 60 / bpm * SR)); bt = 60 / bpm; L = np.zeros((2, n)); wet = np.zeros((2, n)); hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    sw = lambda b: (np.floor(b) + (lambda f: f / .5 * swing if f <= .5 else swing + (f - .5) / .5 * (1 - swing))(b % 1)) * bt
    def add(at, x, g=1, pan=0, w=.3):
        i = (int(at * SR) + np.arange(len(x))) % n; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        for c, k in ((0, l), (1, r)): np.add.at(L[c], i, x * g * k); np.add.at(wet[c], i, x * g * k * w)
    def rhodes(m, d, v):
        t = T(d + .5); f = hz(m); e = np.exp(-t / (1.5 * (60 / m) ** 1.5)) * np.minimum(1, t / .004) * np.where(t > d, np.exp(-(t - d) / .09), 1); I = (.35 + 1.1 * v) * np.exp(-t / .5) + .12
        return v * e * (np.sin(TAU * f * t + I * np.sin(TAU * f * t)) + .3 * np.sin(TAU * f * 1.0025 * t) + .10 * np.exp(-t / .05) * np.sin(TAU * min(f * 14, 9000) * t))
    def bass(m, d, v):
        t = T(d + .15); f = hz(m) * (1 - .025 * np.exp(-t / .03)); p = TAU * np.cumsum(f) / SR; y = sum(np.sin(k * p + k) / k ** 1.15 * np.exp(-t * k / 1.5) for k in range(1, 9)); return fade(np.tanh(v * (y * np.where(t > d, np.exp(-(t - d) / .04), 1) + .25 * bp(noise(len(t)), 300, 1800) * np.exp(-t / .012)) * 1.1), .004, .03)
    def vibes(m, d, v): t = T(2.2); f = hz(m); return fade(v * np.minimum(1, t / .002) * (np.sin(TAU * f * t) * np.exp(-t / .8) + .22 * np.sin(TAU * 3.98 * f * t) * np.exp(-t / .09) + .06 * np.sin(TAU * 9.6 * f * t) * np.exp(-t / .02)) * (1 + .25 * np.sin(TAU * 4.6 * t)), .001, .4)
    def flugel(m, d, v):
        t = T(d + .12); f = hz(m) * (1 - .018 * np.exp(-t / .045)) * (1 + .0045 * np.sin(TAU * 5.1 * t) * np.clip((t - .3) / .4, 0, 1)); p = TAU * np.cumsum(f) / SR; e = np.minimum(1, t / .06) * np.where(t > d, np.exp(-(t - d) / .035), 1) * (.82 + .18 * np.exp(-t / .2))
        y = sum(a * np.sin(k * p) * np.exp(-(k - 1) * .25 * (1 - np.minimum(1, t / .09))) for k, a in enumerate((1, .62, .36, .17, .09, .045, .02), 1)); return fade(v * e * (y + .05 * bp(noise(len(t)), 700, 4500)), .003, .05)
    for bar, spec in enumerate(chords):
        for (beat, ln, notes) in spec:
            for b0, d0, v0 in ((0, .95, .8), (1.5, .4, .45), (2.5, min(1.2, ln - 2.5), .62)) if ln > 2.6 else ((0, ln * .85, .75),):
                if b0 >= ln or (v0 < .5 and G.random() < .35): continue
                for j, m in enumerate(notes): add(sw(bar * 4 + beat + b0) + j * .007 + abs(G.normal(0, .004)), rhodes(m, d0 * bt, v0 * G.uniform(.85, 1.05)), .085, -.25 + .12 * j, .35)
    for b, m, d in bassline: add(sw(b) + .004, bass(m, d * bt * .93, G.uniform(.8, 1)), .135, 0, .05)
    for b in np.arange(0, bars * 4, .5):                                                                 # brushes, feathered kick, cross stick
        on = b % 1 == 0; t = T(.34 if on else .16); s = bp(noise(len(t)), 1800, 9500) * (np.sin(np.pi * t / t[-1]) ** .8 if on else np.exp(-t / .035)); add(sw(b) + G.normal(0, .004), s, .034 if on else .026, .3, .2)
        if b % 4 in (1, 3): t = T(.2); add(sw(b), bp(noise(len(t)), 1200, 8000) * np.exp(-t / .055), .05, .15, .3)
        if b % 4 == 0 or b % 8 == 6.5: add(sw(b), thud(58, .22, .5, .05), .10, 0, .04)
        if b % 8 == 7.5: add(sw(b), modes((820, 1650, 2700), (.012, .008, .005), (1, .6, .3), .08), .05, -.3, .5)
    for b, m, d, v in tune: add(sw(b) + G.normal(0, .006), (vibes if lead == 'vibes' else flugel)(m, d * bt, v), .19 if lead == 'vibes' else .13, .1, .6)
    t = T(1.7); out = np.zeros((2, n))
    for c in (0, 1): ir = bp(noise(len(t)), 250, 5200) * np.exp(-t / .38); ir /= np.sqrt((ir ** 2).sum()); out[c] = L[c] + .5 * cconv(wet[c], ir)
    a = 1 + .10 * np.sin(TAU * round(n / SR * 4.2) * np.arange(n) / n); out *= np.stack([a, 2 - a]) ** .5
    out = np.stack([cfilt(c, lambda q: slope(q, 38, 9500, 2, 1)) for c in out]); out = np.tanh(out / rms(out) * .2); return norm(out, -4)
def bake_music():
    C = {'Gm9': (53, 58, 62, 69), 'C13': (52, 58, 62, 69), 'F9': (52, 57, 60, 67), 'Dm9': (53, 57, 60, 64), 'Bb9': (50, 57, 60, 65), 'A7#5': (49, 55, 60, 65), 'D7b9': (54, 60, 63, 69), 'Eb9': (50, 55, 58, 65), 'Dm11': (53, 55, 60, 64), 'G13': (53, 59, 64, 69), 'Csus': (53, 58, 62, 67),
         'Bbm6': (49, 53, 55, 60), 'F/A': (52, 55, 60, 64), 'Cm9': (51, 58, 62, 67), 'F13': (51, 57, 62, 67)}
    w = lambda k: [(0, 4, C[k])]; h = lambda a, b: [(0, 2, C[a]), (2, 2, C[b])]
    ch = [w('Gm9'), w('C13'), w('F9'), w('Dm9'), w('Bb9'), w('A7#5'), w('Dm9'), w('D7b9'), w('Eb9'), w('Eb9'), w('Dm11'), w('G13'), w('Gm9'), w('Csus'), w('F9'), h('A7#5', 'D7b9')]
    rt = [43, 36, 41, 38, 46, 45, 38, 38, 39, 39, 38, 43, 43, 36, 41, 45]; bl = []
    for i, r in enumerate(rt): nx = rt[(i + 1) % 16]; f = r + 7 if r < 43 else r - 5; bl += [(i * 4, r, 1.6), (i * 4 + 1.5, r, .45), (i * 4 + 2, f if i != 15 else 38, 1.3), (i * 4 + 3.5, nx + (1 if i % 3 else -1), .45)]
    tn = [(1, 74, .5, .7), (1.5, 77, .5, .6), (2, 76, 1.5, .8), (5, 74, .5, .6), (5.5, 72, .5, .6), (6, 69, 2, .75), (9, 72, .5, .6), (9.5, 74, 1, .7), (11, 67, 1, .6), (12.5, 69, 2, .7),
          (17, 77, .5, .7), (17.5, 76, .5, .6), (18, 74, 1.5, .75), (21, 73, .5, .6), (21.5, 76, .5, .7), (22, 81, 1.5, .8), (25, 77, 1, .7), (26.5, 74, 1.5, .6), (29.5, 75, .5, .6), (30, 72, 1.5, .65),
          (33, 74, .5, .7), (33.5, 79, 1.5, .8), (36.5, 77, .5, .6), (37, 74, .5, .6), (37.5, 70, 1.5, .7), (41, 72, .5, .6), (41.5, 76, 1, .7), (43, 81, 1, .75), (45, 79, .5, .7), (45.5, 76, 1.5, .7),
          (49, 74, .5, .7), (49.5, 77, .5, .6), (50, 82, 1.5, .8), (53, 81, .5, .7), (53.5, 79, .5, .6), (54, 74, 1.5, .7), (57, 76, .5, .6), (57.5, 72, 2, .7)]
    put(WORLD, 'title', song(79, 16, ch, bl, tn, seed=33), 'm', True, 64)
    ch = [w('Bb9'), w('A7#5'), w('Dm9'), h('Cm9', 'F13'), w('Bb9'), w('Bbm6'), w('F/A'), h('Gm9', 'C13')]; rt = [46, 45, 38, 36, 46, 46, 45, 43]; bl = []
    for i, r in enumerate(rt): two = {3: 41, 7: 36}.get(i, r - 5 if r > 42 else r + 7); bl += [(i * 4, r, 1.9), (i * 4 + 2, two, 1.4), (i * 4 + 3.5, rt[(i + 1) % 8] + 1, .4)]
    tn = [(.5, 69, .5, .7), (1, 74, 1.4, .8), (3, 72, .9, .7), (4.5, 69, .5, .6), (5, 65, 2.2, .75), (8.5, 64, .5, .6), (9, 65, .5, .65), (9.5, 69, 2, .8), (12.5, 67, .5, .6), (13, 70, 1, .7), (14, 69, 1.6, .7), (17, 77, 1.4, .8), (18.5, 76, .5, .7), (19, 74, .9, .7), (20.5, 73, 1.8, .75), (23, 70, .8, .6), (24.5, 72, 2.4, .75), (28.5, 70, .5, .6), (29, 69, .9, .7), (30, 67, 1.6, .65)]
    put(WORLD, 'report', song(68, 8, ch, bl, tn, .6, 'flugel', 68), 'm', True, 64)

# ---------------------------------------------------------------- impacts and reversing
def bake_impact():
    hit = lambda f, a=0, b=9: (lambda x: x / np.abs(x).max())(trim(load(MW + f + '.ogg'))[int(a * SR):int(b * SR)]); g = load('r11/glass-break/glass_breaking.wav'); g = bp(g, 1400, 13000); g /= np.abs(g).max(); I = lambda k, x, d=-3, b=.12: put(IMPACT, k, norm(fade(x, .001, b), d))
    slow = lambda x, p, q: resample_poly(x, p, q); grit = lambda d, lo, hi, dec: bp(noise(int(d * SR)), lo, hi) * np.exp(-T(d) / dec) * (.4 + (R.random(int(d * SR)) > .93) * 2)
    I('crunch0', mix(.62, (0, .7, thud(92, .22, .8, .8)), (0, .8, hit('metal_sheet_05')), (.02, .7, hit('metal_sheet_03')), (.09, .35, hit('misc_11'))))
    I('crunch1', mix(1.15, (0, 1, thud(58, .5, 1.2, 1)), (0, .9, slow(hit('metal_sheet_03'), 5, 4)), (.03, .8, slow(hit('metal_slam_01'), 6, 5)), (.10, .7, slow(hit('metal_sheet_01'), 4, 3)), (.2, .5, hit('metal_sheet_05')), (.42, .22, hit('metal_hit_03'))), -1.5, .25)
    I('glass', g, -5, .3); I('mirror', mix(.42, (0, 1, hit('wood_cracking_02')), (.005, .5, hit('metal_hit_01', 0, .1)), (.09, .3, g[:int(.3 * SR)])), -4)
    I('wall', mix(.8, (0, 1, thud(52, .5, .8, .5)), (0, .8, slow(hit('wood_slam_01'), 4, 3)), (.01, .3, grit(.7, 500, 6000, .16))), -2)
    I('bin', mix(1.1, (0, .9, modes((148, 236, 395, 610, 980), (.05, .045, .03, .02, .012), (1, .8, .6, .4, .25), .3)), (0, .6, hit('misc_06')), (.22, .5, hit('misc_01')), (.5, .35, slow(hit('metal_sheet_05'), 6, 5))), -4, .25)
    I('sign', mix(1.0, (0, .9, hit('metal_hit_05')), (0, .5, modes((478, 1130, 1790, 2870, 4300), (.22, .16, .10, .07, .04), (1, .8, .6, .4, .25), .95)), (.24, .25, hit('metal_hit_03'))), -5, .25)
    I('bollard', mix(.4, (0, 1, modes((165, 310, 520, 870), (.035, .025, .016, .01), (1, .8, .5, .3), .3)), (0, .35, hit('wood_cracking_02')), (.13, .35, modes((180, 340, 560), (.03, .02, .012), (1, .7, .4), .2))), -5)
    ru = load('r12/20-rustles-dry-leaves/qubodup-rustle/rustle/rustle02.flac'); I('hedge', mix(1.0, (0, 1, bp(ru, 300)), (.0, .25, hit('wood_breaking_01')), (.2, .5, bp(slow(ru, 5, 4), 300))), -6, .3)
    I('fence', mix(.8, (0, 1, hit('wood_breaking_01')), (.05, .6, slow(hit('wood_falling_02'), 7, 6)), (0, .5, thud(110, .2))), -4, .2)
    n = int(1.6 * SR); y = cnoise(n, lambda q: slope(q, 350, 3800, 1.5, 1) * hump(q, 760, .2, 8) * hump(q, 1650, .15, 8) * hump(q, 2900, .15, 7)); m = cnoise(n, lambda q: slope(q, 6, 38, 1, 1)); put(IMPACT, 'rub', np.tanh(y * np.exp(.55 * np.clip(m, -2, 2)) * .8) * db(-12), loop=True)
    n = int(1.2 * SR); t = np.arange(n) / SR; y = np.zeros(n)                                             # hazard-style hoot: on for 0.45 s, off, twice a second or so
    for a in (0, .6): m = np.clip((t - a) / .01, 0, 1) * np.clip((a + .34 - t) / .03, 0, 1); y += m * sum(np.sin(TAU * f0 * j * t + j) / j ** .6 for f0 in (640, 805) for j in range(1, 9))
    put(IMPACT, 'alarm', norm(bp(y, 500, 5000), -6), loop=True)
    n = SR; t = np.arange(n) / SR; y = sum(a * np.sin(TAU * f * t + b * np.sin(TAU * 20 * t) + f) for f, a, b in ((300, .5, .2), (600, 1, .3), (900, .3, .3), (1200, .4, .5), (1800, .15, .6))) * (1 + .12 * np.sin(TAU * 20 * t)) + .15 * cnoise(n, lambda q: slope(q, 300, 1500)); put(IMPACT, 'revWhine', y / rms(y) * db(-20), loop=True)

# ---------------------------------------------------------------- packing
STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]
IDX = [-1, -1, -1, -1, 2, 4, 6, 8]
def adpcm(x, warm=False):
    s = np.clip(np.round(x * 32767), -32768, 32767).astype(int).tolist(); p, i = 0, 0
    def run(seq, p, i, keep):
        out = []
        for v in seq:
            st = STEP[i]; d = v - p; c = 0
            if d < 0: c = 8; d = -d
            e = st >> 3
            if d >= st: c |= 4; d -= st; e += st
            if d >= st >> 1: c |= 2; d -= st >> 1; e += st >> 1
            if d >= st >> 2: c |= 1; e += st >> 2
            p = max(-32768, min(32767, p - e if c & 8 else p + e)); i = max(0, min(88, i + IDX[c & 7])); 
            if keep: out.append(c)
        return out, p, i
    if warm: _, p, i = run(s[-400:], p, i, False)                    # a loop starts in the state it ends in
    p0, i0 = p, i; o, _, _ = run(s, p, i, True); o += [0] * (len(o) % 2)
    return bytes(a | b << 4 for a, b in zip(o[::2], o[1::2])), p0, i0
def mp3(x, kbps):
    x = np.atleast_2d(x); f = tempfile.mktemp('.mp3'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(len(x)), '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-joint_stereo', '1', f], input=x.T.astype(np.float32).tobytes(), check=True); d = open(f, 'rb').read(); os.unlink(f); return d
def pack(B, name):
    head, blobs, at = {}, [], 0
    for k, e in B.items():
        x = e['x']; pk = np.abs(x).max()
        if pk > .985: print('  limited', k, round(20 * np.log10(pk), 1)); x = np.tanh(x / pk * 1.2) / np.tanh(1.2) * .97
        n = x.shape[-1]
        if A.wav: os.makedirs(A.wav, exist_ok=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(len(np.atleast_2d(x))), '-ar', str(SR), '-i', '-', f'{A.wav}/{k}.wav'], input=np.atleast_2d(x).T.astype(np.float32).tobytes(), check=True)
        h = dict(c=e['codec'], n=n, at=at, **e['meta'])
        if e['loop']: h['loop'] = 1
        if e['codec'] == 'a': d, h['p'], h['i'] = adpcm(x, e['loop'])
        else:
            if e['pad']: q = int(e['pad'] * SR); x = np.concatenate([x[..., -q:], x, x[..., :q]], -1); h['pad'] = e['pad']
            d = mp3(x, e['kbps'])
        h['len'] = len(d); at += len(d); blobs.append(d); head[k] = h
    j = json.dumps(dict(sr=SR, s=head), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f'{OUT}/{name}.pack', 'wb') as f: f.write(struct.pack('<I', len(j)) + j + b''.join(blobs))
    print(name, len(B), 'sounds', at // 1024, 'KB'); 
if A.only in (None, 'bus'): bake_engine(); bake_road(); bake_shots(); pack(BUS, 'bus')
if A.only in (None, 'world'): bake_world(); bake_music(); pack(WORLD, 'world')
if A.only in (None, 'impact'): bake_impact(); pack(IMPACT, 'impact')
