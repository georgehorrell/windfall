"""The fleet: numbers for each vehicle, and the exporter. Run through tools/cars_model.py"""
import os, json, gzip, sys, time, pickle
import numpy as np
import cars_model as cm
from cars_lib import *
from cars_model import Model, Body, Draw, car, mirrors, handles, plates, wheels, interior, fin, wiper, bake_ao, ROOT, shift, box, lathe, tube

def lerp(a, b, t): return a + (b - a) * t
def fam(name, L, W, H, wb, fo, R, hn, cowl, zc, b0, b1, rf, rear='hatch', rt=.5, rb=.12, zrb=1.0, deck=None, wheel='five', lampF='slim', lampR='wrap', grille='slats', clad=None, sb=None, se=None, rows=None,
        clow=.36, c_end=None, zseat=None, tum=.16, roofpk=2.4, cf=.20, nose=None, extra=None, zp=None, zpr=None, rails=False, tris=2250, framemat='black', tail=None, quarter=True, ww=.21, mz=None, over=None, h=.013, crease=None, drl='low'):
    """one road car from its main dimensions: hn bonnet edge height, cowl/zc windscreen base, b0/b1 waist front/rear, rf windscreen top, rt/rb rear screen top/bottom measured from the tail"""
    sr = fo + wb; dz = H - .07; sb = sb or lerp(cowl, sr, .52) + .30; se = se or sr + .06
    nose = nose or [(.12, .16), (.2, .06), (.32, .012), (.46, 0), (hn - .2, .006), (hn - .08, .035), (hn, .085), (hn + .12, .25)]
    tail = tail or [(.12, .18), (.24, .08), (.36, .01), (.52, 0), (.64, .045), (zrb - .2, .06), (zrb - .05, .085), (zrb + .1, .16)]
    if rear == 'saloon': top = [(sr + .1, b1 - .02), (L - rb - .1, deck), (L - .25, deck + .01), (L - .10, deck - .015), (L, deck - .07)]
    else: top = [(sr - .2, b1), (L - .3, b1 - .01), (L, b1 - .03)]
    p = dict(L=L, W=W, wb=wb, fo=fo, R=R, cowl=cowl, zbelt=(b0 + b1) / 2, tris=tris, cf=cf, h=h,
        top=[(0, hn - .08), (.10, hn + .005), (.30, hn + .06), (cowl * .6, lerp(hn, zc, .62) + .03), (cowl, zc), (cowl + .35, max(zc, b0 + .01)), ] + top, front=nose, rear=tail,
        ws=[(zc - .18, cowl - .21), (zc - .04, cowl - .04), (lerp(zc, dz, .33), lerp(cowl, rf, .36)), (lerp(zc, dz, .70), lerp(cowl, rf, .71)), (dz, rf), (dz + .12, rf + .32)],
        rs=[(zrb - .2, L - rb + (.12 if rear == 'saloon' else .04)), (zrb - .02, L - rb), (lerp(zrb, dz, .5), L - lerp(rb, rt, .42)), (dz - .03, L - rt), (dz + .1, L - rt - .16)],
        roof=[(rf - .1, H - .062), (rf + .25, H - .025), (roofpk, H), (lerp(roofpk, L - rt, .55), H - .012), (L - rt - .1, H - .05), (L - rt + .3, H - .10)], belt=[(1.1, b0 - .015), (2.4, lerp(b0, b1, .4)), (sr, b1 - .005), (L - .2, b1 + .01)],
        crease=crease or [dict(z=b0 - .13, k=.018, d=.016, w=.10, a=cowl - .1, b=L - .15), dict(z=clow, d=-.016, w=.10, a=fo + .45, b=sr - .42)], hood=[dict(m=W * .345, k=.10, d=-.012, w=.06)], tum=tum, flare=.022 if not clad else .028,
        dlo=dict(top=.105, a=.20, c=c_end or .60, lo=.012, rc=.07, framemat=framemat), wstop=H - .085, wsbot=zc + .012, rstop=H - .13, rsbot=zrb + .01,
        recess=[dict(on='front', poly=[(-.5, .20), (.5, .20), (.55, .37), (-.55, .37)], d=.03, r=.03)], clad=clad)
    zl = hn - .13; u1 = W * .5 + .24; Z = p['zones'] = []
    zpr = zpr or (.68 if rear != 'saloon' else .70); p['recess'].append(dict(on='rear', poly=[(-.31, zpr - .09), (.31, zpr - .09), (.35, zpr + .085), (-.35, zpr + .085)], d=.018, r=.03, soft=.03))
    if lampF == 'slim': LP = [(.47, zl + .015), (.70, zl), (1.02, zl + .05), (u1, zl + .125), (u1 - .16, zl + .135), (.66, zl + .105), (.47, zl + .085)]
    elif lampF == 'round': LP = [(.50 + .15 * np.cos(t) + .10, zl + .03 + .105 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]]
    elif lampF == 'block': LP = [(.50, zl - .06), (.86, zl - .05), (.98, zl - .02), (.98, zl + .10), (.50, zl + .10)]
    elif lampF == 'tall': LP = [(.50, zl - .05), (.76, zl - .06), (1.02, zl + .06), (u1 - .05, zl + .22), (u1 - .25, zl + .20), (.62, zl + .10)]
    Z.append(('lampF', 'front', LP, .012, 'LAMP'))
    gz = {'slats': [(-.45, zl), (.45, zl), (.455, zl + .085), (-.455, zl + .085)], 'big': [(-.42, zl - .10), (.42, zl - .10), (.47, zl + .09), (-.47, zl + .09)], 'none': None, 'tall': [(-.30, zl - .24), (.30, zl - .24), (.40, zl + .07), (-.40, zl + .07)]}[grille]
    if gz: Z.append(('grille', 'front', gz, .02, 'black'))
    Z += [('intake', 'front', [(-.50, .215), (.50, .215), (.55, .355), (-.55, .355)], .025, 'under'), ('ventF', 'front', [(.63, .27), (.86, .30), (.84, .42), (.70, .39)], .02, 'black'), ('lip', 'front', [(-2, .0), (2, .0), (2, .20 if not clad else .30), (-2, .20 if not clad else .30)], 0, 'plastic')]
    zt = {'wrap': zrb - .12, 'saloon': deck and deck - .15, 'tall': zrb - .1, 'bar': zrb - .15, 'block': .82}[lampR]; ur = W * .5 + .24
    if lampR in ('wrap', 'saloon'): RP = [(.47, zt), (.72, zt - .03), (ur, zt), (ur + .02, zt + .10), (.84, zt + .125), (.62, zt + .10), (.47, zt + .085)]
    elif lampR == 'tall': RP = [(.66, zt - .06), (.92, zt - .05), (.98, zt + .10), (.98, zt + .52), (.80, zt + .52), (.76, zt + .12)]
    elif lampR == 'bar': RP = [(-1, zt), (.55, zt), (ur, zt - .02), (ur, zt + .09), (.6, zt + .055), (-1, zt + .055)]
    elif lampR == 'block': RP = [(.70, zt - .14), (.94, zt - .13), (.96, zt + .20), (.72, zt + .20)]
    lo = .23 if not clad else .42; Z += [('lampR', 'rear', RP, .012, 'red'), ('diff', 'rear', [(-.62, .0), (.62, .0), (.56, max(.36, lo)), (-.56, max(.36, lo))], .03, 'plastic'), ('lipr', 'rear', [(-2, 0), (2, 0), (2, lo), (-2, lo)], 0, 'plastic')]
    if over: over(p)
    M = car(name, p); d = Draw(M); b = M.body
    lo = .30 if not clad else clad[1] + .015; bz = lambda s: float(b.belt(s)); fd = max(cowl + .02, fo + b.Ra + .02); arcx = sr - b.Ra
    d.shut('side', [(cowl + .0, bz(cowl) + .005), (cowl + .02, .80), (cowl + .06, .62), (max(cowl + .14, fd), .40), (max(cowl + .2, fd + .06), lo + .01), (max(cowl + .32, fd + .2), lo - .015), (sb - .06, lo - .015), (sb, lo + .03), (sb + .005, bz(sb))])
    if rear != 'two': d.shut('side', [(sb + .005, lo + .02), (sb + .08, lo - .015), (arcx - .06, lo - .015), (arcx + .01, .38), (arcx + .03, .48), (sr - .19, .68), (sr - .02, .80), (se, bz(se) - .002)])
    d.shut('side', [(.385, hn - .10), (.42, .60), (.47, .50)]); d.shut('side', [(L - .44, .74), (L - .47, .62), (L - .52, .50)])
    mh = W * .5 - .125; d.shut('top', [(.125, 0), (.135, .3), (.18, .48), (.31, mh - .10), (.43, mh - .035), (.8, mh), (cowl - .06, mh + .01), (cowl + .02, mh - .025)], step=.07)
    if rear == 'saloon': d.shut('rear', [(0, .545), (.60, .55), (.68, .61), (.70, deck - .17)]); d.shut('top', [(L - .10, .60), (L - .25, mh - .05), (L - rb + .06, mh - .05), (L - rb + .02, mh - .12)])
    elif lampR != 'tall': d.shut('rear', [(0, .555), (.60, .56), (.68, .62), (.70, zt - .02)]); d.shut('rear', [(.72, zt + .125), (.80, zrb + .03)])
    else: d.shut('rear', [(0, .50), (.56, .505), (.63, .56), (.645, .9), (.70, zrb + .05)])
    up = H - .105; d.line('side', [(sb - .055, bz(sb) + .012), (sb - .02, up)], .085, 'black', lift=.002)
    if quarter: d.line('side', [(se - .13, bz(se) + .008), (se - .06, lerp(b1, up, .55)), (se - .13, up - .03)], .035, 'black', lift=.002)
    d.line('side', [(cowl + .14, bz(cowl + .14) + .006), (2.4, bz(2.4) + .006), (se + .06, bz(se) + .006)], .014, 'black' if framemat == 'black' else 'chrome', lift=.003)
    if grille == 'slats':
        for z in (.025, .055): d.line('front', [(0, zl + z), (.44, zl + z)], .008, 'chrome', lift=.004)
    elif gz:
        z0, z1 = gz[0][1], gz[2][1]; k = int((z1 - z0) / .035)
        for i in range(1, k): z = lerp(z0, z1, i / k); d.line('front', [(0, z), (lerp(gz[1][0], gz[2][0], i / k) - .02, z)], .009, 'alloyd', lift=.004)
        d.line('front', [(gz[1][0], z0), (gz[2][0], z1)], .010, 'chrome', lift=.005); d.line('front', [(0, z1), (gz[2][0], z1)], .012, 'chrome', lift=.005)
    if drl == 'low': d.line('front', [(.66, .425), (.86, .435)], .014, 'drl', emis='drl', lift=.003)
    IND = dict(emis='indL', emis2='indR')
    if lampF == 'slim':
        d.line('front', [(.50, zl + .029), (.70, zl + .016), (1.0, zl + .063)], .014, 'drl', emis='drl', inset=.012); d.lens('front', .59, zl + .062, .030); d.lens('front', .73, zl + .066, .029); d.line('front', [(.88, zl + .09), (1.05, zl + .115)], .018, 'amber', inset=.02, **IND)
    elif lampF == 'round': d.lens('front', .60, zl + .03, .07, n=12); d.line('front', [(.60 + .12 * np.cos(t), zl + .03 + .085 * np.sin(t)) for t in np.linspace(.5, 2 * np.pi - .5, 11)], .013, 'drl', emis='drl', inset=.012); d.line('front', [(.82, zl - .02), (.92, zl + .0)], .05, 'amber', lift=.002, **IND)
    elif lampF == 'block':
        d.lens('front', .62, zl + .02, .05); d.lens('front', .78, zl + .02, .05); d.line('front', [(.53, zl - .045), (.95, zl - .035)], .014, 'drl', emis='drl', inset=.012); d.line('front', [(.88, zl - .0), (.90, zl + .07)], .05, 'amber', inset=.02, **IND)
    elif lampF == 'tall': d.lens('front', .66, zl + .02, .05); d.lens('front', .84, zl + .07, .045); d.line('front', [(.56, zl - .03), (.76, zl - .04), (.98, zl + .055)], .013, 'drl', emis='drl', inset=.012); d.line('front', [(1.0, zl + .12), (1.09, zl + .17)], .03, 'amber', inset=.02, **IND)
    if lampR in ('wrap', 'saloon'):
        d.line('rear', [(.50, zt + .065), (.80, zt + .085), (ur - .02, zt + .072)], .020, 'redin', emis='tail', lift=.002); d.line('rear', [(.52, zt + .03), (.80, zt + .02), (ur - .03, zt + .035)], .026, 'redin', emis='brake', lift=.002); d.line('rear', [(.52, zt), (.70, zt - .013)], .018, 'amber', lift=.003, **IND); d.line('rear', [(.80, zt - .01), (.92, zt - .01)], .016, 'clearl', emis='rev', lift=.003)
    elif lampR == 'bar':
        d.line('rear', [(0, zt + .035), (.55, zt + .035), (ur - .03, zt + .055)], .016, 'redin', emis='tail', lift=.002); d.line('rear', [(.62, zt + .015), (ur - .04, zt + .01)], .026, 'redin', emis='brake', lift=.002); d.line('rear', [(.62, .50), (.86, .50)], .03, 'amber', lift=.002, **IND); d.line('rear', [(.62, .465), (.74, .465)], .022, 'clearl', emis='rev', lift=.002)
    else:
        a, c0, c1 = (.88, zt + .14, zt + .46) if lampR == 'tall' else (.83, zt + .02, zt + .17); d.line('rear', [(a, c0), (a, c1)], .05, 'redin', emis='tail', lift=.002, step=.08); q = a - .03 if lampR == 'tall' else a; d.line('rear', [(q, zt + .04), (q, zt + .11)] if lampR == 'tall' else [(a - .06, zt + .0), (a - .06, zt + .17)], .07 if lampR == 'tall' else .04, 'redin', emis='brake', lift=.003); d.line('rear', [(q - .09, zt - .025), (q + .06, zt - .02)] if lampR == 'tall' else [(a - .10, zt - .04), (a + .09, zt - .035)], .045, 'amber', lift=.003, **IND); d.line('rear', [(a - .09, zt - .10), (a + .09, zt - .095)] if lampR == 'block' else [(q - .09, zt + .015), (q - .03, zt + .015)], .035, 'clearl', emis='rev', lift=.003)
    rl = .43 if not clad else .47; d.line('rear', [(.66, rl), (.86, rl)], .03, 'red', lift=.002)
    if rear == 'saloon': d.line('rear', [(-.16, zrb + .02), (.16, zrb + .02)], .012, 'red', emis='brake', lift=.004, mirror=False)
    else: d.line('rear', [(-.16, H - .108), (.16, H - .108)], .016, 'red', emis='brake', lift=.004, mirror=False)
    for z in (.25, .285, .32): d.line('front', [(0, z), (.50, z)], .007, 'plastic', lift=.004)
    d.lens('front', 0, zl + (.115 if grille == 'none' else .05), .032, 'chrome', 0, -.02, 1., False, 10, False); d.lens('rear', 0, zrb - .10, .03, 'chrome', 0, -.012, 1., False, 10, False)
    mirrors(M, cowl + .42, mz or b0 + .07, mat=(extra or {}).get('mirmat', 'paint')); hz = lambda s: float(b.belt(s)) - .085
    handles(M, [(sb - .2, hz(sb)), (se - .33, hz(se))] if rear != 'two' else [(sb - .2, hz(sb))], 'paint' if rear != 'two' else 'plastic'); plates(M, zp or .43, zpr); wheels(M, wheel, ww); zs = zseat or min(b0 - .46, H - 1.00); interior(M, rows or (cowl + .88, cowl + 1.76), zs, (rows or [cowl + .88])[0])
    fin(M, L - rt - .35); wiper(M)
    if rails:
        yy = W / 2 - .30; P, _ = d.pts('top', [(rf + .25, yy), (roofpk + .3, yy + .01), (L - rt - .2, yy)], .25); P[1:-1, 2] += .045; V, F = tube(P, .016, 5); M.solid('body', V, F, 'alloy' if rails == 'alloy' else 'black', 50, mirror=True)
    return M

def supermini(): return fam('supermini', 4.04, 1.735, 1.465, 2.51, .82, .305, .775, 1.10, .985, .925, .985, 1.90, rt=.47, rb=.10, zrb=1.0, wheel='multi', lampF='tall', lampR='wrap', grille='big', zpr=.66, rows=(1.95, 2.75), roofpk=2.35, quarter=False, c_end=.50)
def hatch(): return fam('hatch', 4.27, 1.79, 1.46, 2.63, .86, .317, .785, 1.18, .975, .93, .985, 1.98, rt=.47, rb=.10, zrb=1.0, wheel='five', c_end=[(.9, 3.53), (1.05, 3.55), (1.2, 3.47), (1.35, 3.32)], rows=(2.05, 2.92))
def suvs(): return fam('suvs', 4.22, 1.805, 1.56, 2.59, .84, .335, .88, 1.17, 1.07, 1.02, 1.09, 1.92, rt=.52, rb=.12, zrb=1.10, wheel='twin', lampF='slim', lampR='wrap', grille='big', clad=(.065, .33), zp=.46, zpr=.74, rails=True, rows=(2.02, 2.86), c_end=.52, clow=.47)
def suvl(): return fam('suvl', 4.87, 1.97, 1.76, 2.92, .87, .375, 1.02, 1.32, 1.17, 1.13, 1.17, 1.98, rt=.42, rb=.10, zrb=1.17, wheel='dark', lampF='block', lampR='tall', grille='big', tum=.15, cf=.13, zp=.52, zpr=.80, rails=True, rows=(2.2, 3.1), c_end=.50, clow=.48, roofpk=2.7, ww=.25, sb=2.62, se=3.95, tris=2400, clad=(.03, .27))
def estate(): return fam('estate', 4.66, 1.82, 1.475, 2.72, .90, .322, .785, 1.24, .975, .93, .97, 2.04, rt=.52, rb=.12, zrb=.98, wheel='twin', lampF='slim', lampR='wrap', grille='big', rails='alloy', framemat='chrome', rows=(2.12, 3.0), roofpk=2.5, c_end=.62, se=3.72)
def saloon(): return fam('saloon', 4.72, 1.835, 1.44, 2.86, .80, .33, .775, 1.33, .97, .92, .965, 2.13, rear='saloon', rt=1.22, rb=.62, zrb=1.03, deck=1.045, wheel='multi', lampF='slim', lampR='saloon', grille='big', framemat='chrome', rows=(2.2, 3.08), roofpk=2.6, sb=2.50, se=3.62, c_end=[(.9, 3.98), (1.05, 3.92), (1.2, 3.72), (1.35, 3.45)], zpr=.72)
def evx(): return fam('evx', 4.62, 1.89, 1.61, 2.89, .86, .36, .88, 1.13, 1.07, 1.02, 1.09, 2.02, rt=.80, rb=.17, zrb=1.13, wheel='turbine', lampF='slim', lampR='bar', grille='none', zp=.46, zpr=.62, clad=(.05, .30), rows=(2.1, 3.02), roofpk=2.5, c_end=.72, clow=.48, sb=2.42, se=3.70, drl='no')
def taxi(): return fam('taxi', 4.86, 1.87, 1.88, 2.98, .84, .345, .98, 1.16, 1.12, 1.03, 1.05, 1.75, rt=.36, rb=.09, zrb=1.12, wheel='steel', lampF='round', lampR='tall', grille='tall', tum=.13, cf=.24, zp=.42, zpr=.74, rows=(1.95, 3.4), c_end=.55, roofpk=2.6, sb=2.32, se=3.55, framemat='chrome', clow=.45, zseat=.68, over=lambda p: p.update(pf=3.2, kh=.2))

IND = dict(emis='indL', emis2='indR')
def vanfam(name, L, W, H, wb, fo, R, hn, cowl, zc, b0, rf, sb, wheel='van', colour='paint', cab=False, lampF='tall', grille='big', kn=None, bump='plastic', nose=None, zl=None, tris=2100, tum=.10, kr=.16, signs=None, zp=.45):
    """panel vans, and with cab=True the front end of a truck"""
    dz = H - .09; zl = zl or hn - .20; u1 = W * .5 + .2; bt = b0
    p = dict(L=L, W=W, wb=wb, fo=fo, R=R, cowl=cowl, zbelt=b0, tris=tris, cf=.17, pf=3, kc=.26, cr=.02, pr=4, krc=.07, kr=kr, kd=.07, kh=.18, ks=.03, ku=.02, tum=tum, bulge=.02, ghin=[(0, .012)], flare=.02, flw=.10,
        plan=[(0, -.07), (.45, -.02), (1., 0), (1.6, 0), (L, 0)] if not cab else [(0, -.05), (.4, 0), (L, 0)], sec=[(.2, -.05), (.35, -.012), (.55, 0), (.9, 0), (1.2, -.01), (1.4, -.02)],
        top=[(0, hn - .10), (.10, hn), (.30, hn + .07), (cowl, zc), (cowl + .4, b0), (L, b0)], front=nose or [(.2, .10), (.32, .03), (.46, 0), (hn - .3, .02), (hn - .12, .05), (hn, .11), (hn + .14, .30)], rear=[(.2, .06), (.35, .01), (.5, 0), (1.1, .01), (b0, .02)],
        ws=[(zc - .2, cowl - .22), (zc, cowl), (lerp(zc, dz, .5), lerp(cowl, rf, .52)), (dz, rf), (dz + .15, rf + .3)], rs=[(b0 - .2, L - .01), (b0, L - .02), (dz, L - .09), (dz + .1, L - .13)],
        roof=[(rf - .1, H - .075), (rf + .3, H - .03), (rf + .9, H), (L - .3, H), (L, H - .03)], belt=[(1.0, b0 - .02), (L, b0)], crease=[dict(z=b0 - .20, d=.014, w=.12, a=cowl + .2, b=L - .1), dict(z=.52, d=-.012, w=.08, a=fo + .5, b=fo + wb - .45)], rear_glass=False,
        dlo=dict(top=.17, a=.16, c=[(1, sb - .06), (3, sb - .06)], lo=.0, rc=.05, ra=.05), wstop=H - .13, wsbot=zc + .015, rstop=9, rsbot=9, recess=[], clad=(.03, .33) if not cab else None, zones=[])
    LP = {'tall': [(.52, zl - .02), (.78, zl - .03), (.98, zl + .06), (u1 - .05, zl + .24), (u1 - .20, zl + .24), (.62, zl + .12)], 'block': [(.60, zl - .02), (.98, zl - .02), (1.04, zl + .13), (.62, zl + .13)]}[lampF]; gz = [(-.44, zl - .06), (.44, zl - .06), (.52, zl + .12), (-.52, zl + .12)]
    p['zones'] = [('lampF', 'front', LP, .02, 'LAMP'), ('grille', 'front', gz, .03, 'black'), ('bump', 'front', [(-2, 0), (2, 0), (2, .50), (-2, .50)], 0, bump)]
    if not cab: p['zones'] += [('bumpr', 'rear', [(-2, 0), (2, 0), (2, .44), (-2, .44)], 0, 'plastic'), ('lampR', 'rear', [(W / 2 - .13, .86), (W / 2 + .035, .86), (W / 2 + .035, 1.42), (W / 2 - .09, 1.42)], .015, 'red')]
    else: p['bot'] = [(0, .30), (.4, .28), (L, .45)]
    M = car(name, p); d = Draw(M); b = M.body; bz = lambda s: float(b.belt(s))
    d.shut('side', [(cowl + .12, bz(1.3)), (cowl + .13, .95), (max(cowl + .2, fo + .42), .62), (max(cowl + .28, fo + .5), .40), (sb - .06, .385), (sb, .43), (sb, 1.0), (sb, H - .19), (rf + .10, H - .185)])
    if not cab:
        for q in ((sb + .08, sb + 1.28),): d.shut('side', [(q[0], H - .22), (q[0], .42), (q[1], .42), (q[1], H - .22), (q[0], H - .22)]); d.line('side', [(q[1] + .02, b0 - .06), (L - .25, b0 - .06)], .05, 'plastic', lift=.002)
        d.shut('rear', [(0, .47), (0, H - .16)], mirror=False); d.shut('rear', [(.0, .47), (W / 2 - .20, .47), (W / 2 - .18, H - .2), (0, H - .155)]); d.line('rear', [(.05, .98), (.22, .98)], .05, 'black', lift=.006, mirror=False)
        a = W / 2 - .045; d.line('rear', [(a, 1.20), (a, 1.40)], .055, 'redin', emis='tail', lift=.002); d.line('rear', [(a, 1.06), (a, 1.17)], .07, 'redin', emis='brake', lift=.002); d.line('rear', [(a, .96), (a, 1.03)], .07, 'amber', lift=.002, **IND); d.line('rear', [(a, .88), (a, .94)], .07, 'clearl', emis='rev', lift=.002); d.line('rear', [(-.12, H - .10), (.12, H - .10)], .025, 'red', emis='brake', lift=.004, mirror=False)
    m = W / 2 - .14; d.shut('top', [(.17, 0), (.18, .4), (.26, m - .1), (.40, m), (cowl - .06, m)], step=.07) if not cab else d.shut('front', [(0, hn + .03), (W / 2 - .25, hn + .03), (W / 2 - .16, hn - .02), (W / 2 - .14, zl + .16)])
    for k in range(1, 5): z = zl - .06 + .18 * k / 5; d.line('front', [(0, z), (.45 + .08 * k / 5, z)], .012, 'alloyd' if not cab else 'plastic', lift=.004)
    if lampF == 'tall': d.lens('front', .70, zl + .04, .05); d.lens('front', .86, zl + .10, .042); d.line('front', [(.58, zl), (.78, zl - .008), (.97, zl + .07)], .013, 'drl', emis='drl', inset=.012); d.line('front', [(1.0, zl + .13), (1.09, zl + .20)], .035, 'amber', inset=.02, **IND)
    else: d.lens('front', .72, zl + .055, .052); d.lens('front', .86, zl + .055, .045); d.line('front', [(.62, zl), (.98, zl)], .014, 'drl', emis='drl', inset=.012); d.line('front', [(.965, zl + .03), (.985, zl + .11)], .05, 'amber', inset=.015, **IND)
    d.line('front', [(.70, .40), (.84, .40)], .07, 'clearl', lift=.003); d.lens('front', 0, zl + .06, .045, 'chrome', 0, -.012, 1., False, 10, False)
    mirrors(M, cowl + .30, b0 + .22, (.085, .115, .17), 'black2'); handles(M, [(sb - .16, b0 - .12)], 'black2', .20); 
    interior(M, (sb - .42,), b0 - .42, sb - .42, False, cab=sb + .06); wiper(M); M.sb = sb; return M, d
def panels(M, sg, w, h, x, z, dy=.004):
    b = M.body; y = max(float(b.side_w(np.array([x]), np.array([z]))[0]), 0) if z < M.body.zbelt else 0
    for sd, on in ((1, 'L'), (-1, 'R')):
        P, _ = hit(lambda *q: b(*q), np.array([[x + a * w / 2, sd * 1.4, z + c * h / 2] for a in (-1, 1) for c in (-1, 1)]), np.array([[x + a * w / 2, 0, z + c * h / 2] for a in (-1, 1) for c in (-1, 1)])); Y = P[:, 1] + sd * .006
        r = np.array([-1., 0, 0]) * sd; o = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; V = []
        for i, j in o: a = i * -sd; k = (0 if a < 0 else 2) + (0 if j < 0 else 1); V.append([x + a * w / 2, Y[k], z + j * h / 2])
        V = np.array(V); F = np.array([[0, 1, 2], [0, 2, 3]]); n = norm(np.cross(V[1] - V[0], V[2] - V[0])[None])[0]
        if n[1] * sd < 0: F = F[:, ::-1]; n = -n
        u0, v0, u1, v1 = sg
        for l in ('body', 'body1'): M.add(l, V, np.tile(n, (4, 1)), F, 'plate', flat=.93, uv=np.array([[u0, v1], [u1, v1], [u1, v0], [u0, v0]]) + [4, 0])
S_ = lambda i: ((i % 2) * .5 + .004, 2 / 3 + (i // 2) / 6 + .003, (i % 2) * .5 + .496, 2 / 3 + (i // 2) / 6 + 1 / 6 - .003)      # sign cells in the atlas
def van():
    M, d = vanfam('van', 5.34, 2.0, 2.02, 3.30, .99, .345, 1.13, 1.02, 1.26, 1.20, 1.78, 2.12); plates(M, .47, .62); wheels(M, 'van', .22); return M
def delivery():
    M, d = vanfam('delivery', 5.96, 2.05, 2.58, 3.66, 1.0, .35, 1.16, 1.0, 1.30, 1.22, 1.88, 2.14); plates(M, .47, .62); wheels(M, 'van', .23); panels(M, S_(0), 2.6, 1.0, -1.05, 1.72); return M
def truckbed(M, LT, W, zdeck, xb, wheel, Rr, axr, dual=True):
    """chassis rails, rear axle, lamps and guards behind a cab; xb = x of the back of the cab"""
    x1 = -LT / 2
    for y in (.38,): V, F = box((x1 + .15, y - .035, zdeck - .26), (xb + .6, y + .035, zdeck - .07)); M.solid('body', V, F, 'under', mirror=True)
    V, F = box((x1 + .1, -W / 2 + .1, zdeck - .10), (xb - .05, W / 2 - .1, zdeck - .02)); M.solid('body', V, F, 'under'); M.solid('body1', V, F, 'under')
    V, F = box((axr + Rr + .25, W / 2 - .42, .42), (xb - .15, W / 2 - .12, .86), .04); M.solid('body', V, F, 'plastic', mirror=True)          # tank and battery box
    V, F = lathe([(-W / 2 + .4, 0), (-W / 2 + .4, .07), (W / 2 - .4, .07), (W / 2 - .4, 0)], 8); M.solid('body', V + [axr, 0, Rr], F, 'under')
    for z in (.55, .75): V, F = box((axr + Rr + .2, W / 2 - .06, z), (xb - .1, W / 2 - .03, z + .07)); M.solid('body', V, F, 'cage', mirror=True)
    V, F = box((x1 + .02, -W / 2 + .08, .42), (x1 + .10, W / 2 - .08, .54), .015); M.solid('body', V, F, 'plastic'); M.solid('body1', V, F, 'plastic')
    for y0, w, mt, em in ((W / 2 - .30, .12, 'redin', 'tail'), (W / 2 - .42, .11, 'redin', 'brake'), (W / 2 - .18, .10, 'amber', 'ind'), (W / 2 - .52, .08, 'clearl', 'rev')):
        V, F = box((x1 - .012, y0 - w / 2, .60), (x1 + .06, y0 + w / 2, .71), .008)
        for l in ('body', 'body1'): M.solid(l, V, F, mt, mirror=True, **(IND if em == 'ind' else {'emis': em}))
    V, F = box((x1 + .0, W / 2 - .60, .585), (x1 + .05, W / 2 - .11, .725), .01); M.solid('body', V, F, 'black', mirror=True)
    n = np.array([-1., 0, 0]); V = np.array([[x1 + .012, -.26, .43], [x1 + .012, .26, .43], [x1 + .012, .26, .54], [x1 + .012, -.26, .54]]); M.add('body', V, np.tile(n, (4, 1)), np.array([[1, 0, 3], [1, 3, 2]]), 'plate', 'plate', uv=np.array([[1, 1], [0, 1], [0, 0], [1, 0]]) + [2, 2])
    for lv, layer in ((0, 'body'), (1, 'body1')):
        for V, F, mat, ang in cm.wheel(wheel, Rr, .20, lv):
            V, N, F = smooth_normals(V, F, ang)
            for y in ((W / 2 - .18, W / 2 - .42) if dual and lv == 0 else (W / 2 - .18,)): M.mirror(layer, V + [axr, y, Rr], N, F, mat, part='rear', pivot=(axr, Rr))
def tipper():
    Lc, LT = 2.30, 5.75; M, d = vanfam('tipper', Lc, 2.0, 2.10, 9., .99, .345, 1.13, 1.02, 1.26, 1.20, 1.78, 2.12, cab=True, tris=1500); plates(M, .47, None); wheels(M, 'van', .22, only=(0,)); shift(M, (LT - Lc) / 2); xb = LT / 2 - Lc; W = 2.06; zd = .92; axr = -LT / 2 + 1.18
    truckbed(M, LT, W, zd, xb, 'van', .345, axr)
    x0, x1 = -LT / 2 + .02, xb - .10; t = .035; zt = zd + .42
    for l in ('body', 'body1'):
        V, F = box((x0, -W / 2, zd - .02), (x1, W / 2, zd + .03)); M.solid(l, V, F, 'steel')
        V, F = box((x0, W / 2 - t, zd), (x1, W / 2, zt)); M.solid(l, V, F, 'steel', mirror=True, col=(150, 152, 152))
        for x in (x0, x1 - t): V, F = box((x, -W / 2 + t, zd), (x + t, W / 2 - t, zt)); M.solid(l, V, F, 'steel', col=(150, 152, 152))
    for i in range(6): x = lerp(x0 + .1, x1 - .15, i / 5); V, F = box((x, W / 2, zd + .02), (x + .05, W / 2 + .025, zt - .02)); M.solid('body', V, F, 'steel', mirror=True)
    for z in (1.55, 1.80, 2.05): V, F = box((x1 - .03, -W / 2 + .05, z), (x1, W / 2 - .05, z + .03)); M.solid('body', V, F, 'steel')
    for y in (.0, .5, .97): V, F = box((x1 - .04, y - .02, zt), (x1, y + .02, 2.12)); M.solid('body', V, F, 'steel', mirror=y > 0)
    g = lambda P: P[:, 2] - (zd + .20 + .28 * np.exp(-((P[:, 0] + .9) ** 2 / .7 + (P[:, 1] - .1) ** 2 / .35)) + .05 * np.sin(P[:, 0] * 7) * np.cos(P[:, 1] * 6 + P[:, 0] * 3)); nx, ny = 14, 8; X, Y = np.meshgrid(np.linspace(x0 + t, x1 - t, nx), np.linspace(-W / 2 + t, W / 2 - t, ny), indexing='ij'); Q = np.stack([X.ravel(), Y.ravel(), 0 * X.ravel()], 1); Q[:, 2] = -g(Q)
    F = np.array([t for i in range(nx - 1) for j in range(ny - 1) for t in ((i * ny + j, (i + 1) * ny + j, i * ny + j + 1), (i * ny + j + 1, (i + 1) * ny + j, (i + 1) * ny + j + 1))]); 
    for l in ('body', 'body1'): M.solid(l, Q, F, 'mud', 60, flat=.8)
    rg = np.random.default_rng(4)
    for i in range(3): V, F = box((-1.9 + i * .1, -.75 + i * .2, 1.42 + i * .03), (.42 + rg.random() * .1, -.60 + i * .2, 1.46 + i * .03)); M.solid('body', V, F, 'timber')
    for l in ('body', 'body1'):
        V, F = box((LT / 2 - 1.86, -.40, 2.10), (LT / 2 - 1.72, .40, 2.17), .02); M.solid(l, V, F, 'amber', emis='sign')
    panels_cab(M, S_(2), LT / 2 - 1.62, 1.0, .72, .36); M.meta.update(len=LT, ht=2.18, wid=W, axles=[LT / 2 - .99, axr]); return M
def panels_cab(M, sg, x, y, w, h, z=.88):
    for on, sd in (('L', 1), ('R', -1)): cm.sign(M, on, (x, sd * (y + .012), z), w, h, sg)
def lorry():
    Lc, LT = 1.95, 7.6; M, d = vanfam('lorry', Lc, 2.12, 2.42, 9., 1.02, .40, 1.22, .34, 1.42, 1.36, .62, 1.62, cab=True, lampF='block', wheel='truck', tris=1700, tum=.06, zl=.68, nose=[(.3, .05), (.42, .01), (.6, 0), (.9, .012), (1.22, .05), (1.4, .12), (1.6, .2)], bump='body2'); plates(M, .47, None); wheels(M, 'truck', .22, only=(0,)); shift(M, (LT - Lc) / 2); xb = LT / 2 - Lc; W = 2.36; zd = 1.02; axr = -LT / 2 + 1.75
    truckbed(M, LT, W, zd, xb, 'truck', .40, axr); x0, x1 = -LT / 2, xb - .16; zt = 3.42
    for l in ('body', 'body1'):
        V, F = box((x0, -W / 2, zd), (x1, W / 2, zt), .03 if l == 'body' else 0); M.solid(l, V, F, 'white', 20, flat=.92)
    for x in (x0 + .03, x1 - .03):
        for y in (W / 2 - .0,): V, F = box((x - .03, y - .03, zd), (x + .03, y + .008, zt)); M.solid('body', V, F, 'cage', mirror=True)
    for z in (zd, zt - .07): V, F = box((x0, W / 2 - .02, z), (x1, W / 2 + .008, z + .07)); M.solid('body', V, F, 'cage', mirror=True)
    for i in range(15): z = lerp(zd + .12, zt - .2, i / 14); V, F = box((x0 - .006, -W / 2 + .12, z), (x0 + .01, W / 2 - .12, z + .012)); M.solid('body', V, F, 'plastic')          # roller shutter
    V, F = box((x0 - .02, -W / 2, zt - .16), (x0 + .02, W / 2, zt)); M.solid('body', V, F, 'cage')
    V, F = tube([(x1 + .1, 0, 2.45), (x1 + .6, 0, 2.55)], .03); xc = xb
    q = np.array([[xc + .10, 2.26], [xc + 1.28, 2.30], [xc + .75, 3.0], [xc + .15, 3.22]]); V = np.array([[x, y, z] for y in (-.85, .85) for x, z in q]); F = np.array([[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [0, 3, 7], [0, 7, 4]]); 
    for l in ('body', 'body1'): M.solid(l, V, F, 'white', 30, flat=.95)
    for sd, on in ((1, 'L'), (-1, 'R')): cm.sign(M, on, ((x0 + x1) / 2, sd * (W / 2 + .012), 2.25), 3.4, 1.3, S_(1))
    cm.sign(M, 'rear', (x0 - .024, 0, 2.5), 1.6, .61, S_(1)); M.meta.update(len=LT, ht=zt, wid=W, axles=[LT / 2 - 1.02, axr]); return M

# ---------- two wheels
HIP, BB, L1, L2, CR = (-.24, .98), (-.08, .28), .43, .43, .17            # matched in actors/cars.js
def ik(th): px, pz = BB[0] + CR * np.cos(th), BB[1] + CR * np.sin(th); ax, az = px - .06, pz + .085; dx, dz = ax - HIP[0], az - HIP[1]; D = np.hypot(dx, dz); a = np.arctan2(dz, dx); c = np.arccos(np.clip((L1 ** 2 + D * D - L2 ** 2) / (2 * L1 * D), -1, 1)); return (HIP[0] + L1 * np.cos(a + c), HIP[1] + L1 * np.sin(a + c)), (ax, az), (px, pz)
def bikewheel(M, x, R, part, rim='black2', tyre='tyre', w=.018, spokes=9):
    a = np.linspace(0, 2 * np.pi, 21); P = np.stack([np.cos(a) * (R - w), 0 * a, np.sin(a) * (R - w)], 1); V, F = tube(P, w, 6, caps=False); V, N, F = smooth_normals(V, F, 80); kw = dict(part=part, pivot=(x, R)); M.add('body', V + [x, 0, R], N, F, tyre, **kw)
    P2 = np.stack([np.cos(a) * (R - .047), 0 * a, np.sin(a) * (R - .047)], 1); V, F = tube(P2, .014, 4, caps=False); V, N, F = smooth_normals(V, F, 80); M.add('body', V + [x, 0, R], N, F, rim, **kw)
    for i in range(spokes * 2):
        t = i / (spokes * 2) * 2 * np.pi; sd = 1 if i % 2 else -1; V, F = tube([(np.cos(t + .3 * sd) * .025, sd * .028, np.sin(t + .3 * sd) * .025), (np.cos(t) * (R - .05), 0, np.sin(t) * (R - .05))], .0022, 3, caps=False); V, N, F = smooth_normals(V, F, 80); M.add('body', V + [x, 0, R], N, F, 'steel', **kw)
    V, F = lathe([(-.035, 0), (-.035, .022), (.035, .022), (.035, 0)], 8); V, N, F = smooth_normals(V, F, 40); M.add('body', V + [x, 0, R], N, F, 'black2', **kw)
    a = a[::2]; P = np.stack([np.cos(a) * (R - w), 0 * a, np.sin(a) * (R - w)], 1); V, F = tube(P, w * 1.1, 3, caps=False); V, N, F = smooth_normals(V, F, 80); M.add('body1', V + [x, 0, R], N, F, tyre, **kw)
def sdfpart(M, key, f, lo, hi, tris, mat, part=0, h=.018, tris1=None, off=(0, 0, 0)):
    V, N, F = cm.blob(key, f, lo, hi, h, tris); M.add('body', V + np.array(off), N, F, mat, part=part)
    if tris1: V, N, F = cm.blob(key, f, lo, hi, h, tris1); M.add('body1', V + np.array(off), N, F, mat, part=part)
cap = cm.capsule
def rider(M, name, hip, sh, hand, head, coat, legs, elbow, helmet=True, pack=None, full=False, hy=.21):
    """torso, arms and head, leaning from hip to shoulders"""
    H, S, A, K = [np.array(q, float) for q in (hip, sh, hand, head)]; mid = (H + S) / 2; ax = norm((S - H)[None])[0]
    def torso(P):
        L_ = np.linalg.norm(S - H); t = np.clip((P - H) @ ax / L_, 0, 1); c = H + t[:, None] * (S - H); q = P - c; wy = .125 + .045 * t; wn = .105 + .02 * np.sin(t * 3); n = np.array([-ax[2], 0, ax[0]]); e = np.sqrt((q[:, 1] / wy) ** 2 + (q @ n / wn) ** 2 + (q @ ax / .10) ** 2); d = (e - 1) * .10
        for sd in (1, -1):
            s_ = S + [0, sd * .165, -.02]; el = np.array([elbow[0], sd * elbow[1], elbow[2]]); h_ = np.array([A[0], sd * hy, A[2]]); d = smin(d, smin(cap(P, s_, el, .062, .050), cap(P, el, h_ - (h_ - el) * .12, .050, .036), .03), .07)
        return d + .004 * np.sin(P[:, 2] * 46 + P[:, 0] * 30) * np.sin(P[:, 1] * 24)
    lo = np.minimum.reduce([H, S, A]) - [.25, .42, .2]; hi = np.maximum.reduce([H, S, A]) + [.2, .42, .2]; lo[1] = -.42; hi[1] = .42; sdfpart(M, name + 't', torso, lo, hi, 620, coat, tris1=130)
    hand_ = lambda P: np.minimum(*[smin(cap(P, (A[0] - .05, sd * hy, A[2] + .012), (A[0] + .03, sd * (hy - .01), A[2] + .01), .036, .034), cap(P, (A[0] + .03, sd * (hy - .02), A[2] + .02), (A[0] + .035, sd * (hy - .02), A[2] - .035), .03, .024), .02) for sd in (1, -1)]); sdfpart(M, name + 'h', hand_, (A[0] - .12, -hy - .08, A[2] - .09), (A[0] + .12, hy + .08, A[2] + .08), 120, 'black2' if helmet else 'skin')
    face = lambda P: smin(np.sqrt(((P[:, 0] - K[0]) / .095) ** 2 + (P[:, 1] / .073) ** 2 + ((P[:, 2] - K[2]) / .118) ** 2) * .085 - .085, smin(cap(P, S + [0, 0, .02], K + [-.02, 0, -.06], .058, .052), cap(P, K + [.075, 0, -.005], K + [.098, 0, -.03], .012, .016), .025), .03); sdfpart(M, name + 'f', face, K - [.2, .12, .28], K + [.16, .12, .15], 200, 'skin', tris1=40, h=.012)
    face_marks(M, K)
    if full: hl = lambda P: np.maximum(np.sqrt(((P[:, 0] - K[0] + .01) / .145) ** 2 + (P[:, 1] / .125) ** 2 + ((P[:, 2] - K[2] - .01) / .15) ** 2) * .13 - .13, -rb(P, K + [.13, 0, .01], (.09, .10, .045), .03))
    elif helmet: hl = lambda P: np.maximum(np.maximum(np.sqrt(((P[:, 0] - K[0] + .012) / .150) ** 2 + (P[:, 1] / .105) ** 2 + ((P[:, 2] - K[2] - .035) / .105) ** 2) * .11 - .11, K[2] + .045 - P[:, 2] + (P[:, 0] - K[0]) * .1), -np.minimum.reduce([rb(P, (K[0] - .02, y, K[2] + .15), (.12, .009, .03), .008) for y in (-.045, 0, .045)]))
    else: hl = lambda P: np.maximum(np.sqrt(((P[:, 0] - K[0] + .016) / .115) ** 2 + (P[:, 1] / .088) ** 2 + ((P[:, 2] - K[2] - .02) / .122) ** 2) * .1 - .1, np.maximum((P[:, 0] - K[0] - .05) - (P[:, 2] - K[2] - .05) * .6, K[2] - .10 - P[:, 2]))
    sdfpart(M, name + 'hl', hl, K - [.2, .16, .2], K + [.2, .16, .2], 260, 'helmet' if helmet else 'hair', tris1=50, h=.012)
    if pack: c = mid + np.array([-ax[2], 0, ax[0]]) * .20 + ax * .06; sdfpart(M, name + 'p', lambda P: rb((P - c) @ np.stack([ax, [0, 1, 0], [-ax[2], 0, ax[0]]], 1), (0, 0, 0), (.23, .15, .085), .06), c - .32, c + .32, 160, pack, tris1=40)
rb = cm.rbox
def face_marks(M, K, part=0, s=1.):
    for y0, z0, w, h, c in ((.030, .012, .026, .011, (44, 34, 30)), (.031, .034, .034, .007, (70, 50, 40)), (0, -.062, .040, .007, (140, 88, 80))):
        for sd in ((1, -1) if y0 else (1,)):
            y = sd * y0; x = K[0] + s * (.097 * np.sqrt(max(0, 1 - (y / .075) ** 2 - (z0 / .118) ** 2)) + .0025); V = np.array([[x, K[1] + s * (y + i * w / 2), K[2] + s * (z0 + j * h / 2)] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); M.add('body', V, np.tile([1., sd * .3 if y0 else 0, 0], (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]), 'skin', col=c, part=part, flat=.9)
def leg(M, name, mat, shoe):
    k, a, pd = ik(0.); 
    for sd, tl, sl in ((1, 'thighL', 'shinL'), (-1, 'thighR', 'shinR')):
        y = sd * .095; H = np.array([HIP[0], y * .9, HIP[1]]); K = np.array([k[0], y, k[1]]); A = np.array([a[0], y, a[1]])
        sdfpart(M, f'{name}th{sd}', lambda P: cap(P, H, K, .088, .060) + .002 * np.sin(P[:, 0] * 60), np.minimum(H, K) - .12, np.maximum(H, K) + .12, 110, mat, tl, .02, 24); sdfpart(M, f'{name}sh{sd}', lambda P: cap(P, K, A, .058, .040), np.minimum(K, A) - .1, np.maximum(K, A) + .1, 100, mat, sl, .02, 20)
        sdfpart(M, f'{name}fo{sd}', lambda P: np.maximum(cap(P, A + [-.03, 0, -.045], A + [.15, 0, -.06], .042, .034), A[2] - .083 - P[:, 2]), A - [.15, .08, .15], A + [.25, .08, .06], 60, shoe, sl, .016)
def bicycle(name, drop, frame, coat, legs, helmet, pack, basket=False):
    M = Model(name); M.meta.update(len=1.72, wid=.56, ht=1.78, axles=[.53, -.50], R=.34); R = .34; T = lambda P, r, mat=frame, n=6, **k: [M.solid(l, *tube(P, r, n if l == 'body' else 3), mat, 80, **k) for l in ('body', 'body1')]
    for x, p in ((.53, 'front'), (-.50, 'rear')): bikewheel(M, x, R, p)
    b, st, hd, hb = (BB[0], 0, BB[1]), (-.21, 0, .80), (.38, 0, .86), (.42, 0, .70)
    if basket: T([b, (.36, 0, .62)], .019); T([(-.17, 0, .58), (.385, 0, .74)], .015)
    else: T([st, hd], .016); T([b, hb], .020)
    T([b, st], .016); T([hd, hb], .021); T([(hb[0], 0, hb[2]), (.45, 0, .60)], .017)
    for y in (.05, -.05): M.solid('body', *tube([(.45, y, .62), (.50, y, .44), (.53, y, .34)], .010, 5), frame, 80); M.solid('body', *tube([(st[0], y * .3, st[2] - .05), (-.50, y, .34)], .008, 4), frame, 80); M.solid('body', *tube([(b[0], y * .7, b[2]), (-.50, y, .34)], .009, 4), frame, 80)
    M.solid('body', *tube([st, (-.235, 0, .90)], .013, 6), 'black2', 80); sdfpart(M, 'saddle', lambda P: smin(cap(P, (-.33, 0, .925), (-.27, 0, .925), .062, .05), cap(P, (-.27, 0, .925), (-.08, 0, .925), .03, .02), .04), (-.45, -.12, .82), (0, .12, 1.02), 90, 'black2')
    hz = 1.0 if drop else 1.06; M.solid('body', *tube([hd, (.40, 0, hz - .02)], .014, 6), 'black2', 80); bar = [(.44, .21, hz)] if drop else [(.36, .29, hz + .01), (.42, .18, hz + .02)]; M.solid('body', *tube([(.41, 0, hz)] + bar[::-1], .012, 5), 'black2', 80, mirror=True)
    if drop: M.solid('body', *tube([(.44, .21, hz), (.53, .215, hz - .01), (.55, .22, hz - .07), (.50, .225, hz - .13), (.42, .225, hz - .13)], .013, 5), 'black2', 60, mirror=True)
    for sd, th in ((1, 0.), (-1, np.pi)): P = np.array([BB[0] + CR * np.cos(th), sd * .075, BB[1] + CR * np.sin(th)]); M.solid('body', *tube([(BB[0], sd * .06, BB[1]), P], .010, 5), 'steel', 60, part='crank', pivot=BB); M.solid('body', *box(P + [-.045, 0 if sd > 0 else -.09, -.010], P + [.045, .09 if sd > 0 else 0, .010]), 'black2', part='crank', pivot=BB)
    V, F = lathe([(-.055, .09), (-.05, .09), (-.05, .06)], 16); M.solid('body', V + [BB[0], 0, BB[1]], F, 'steel', part='crank', pivot=BB)
    for x0 in (.53, -.50):
        if basket: a = np.linspace(.2, 2.6, 9) if x0 < 0 else np.linspace(.6, 2.6, 8); M.solid('body', *tube([(x0 + np.cos(t) * .362, 0, .34 + np.sin(t) * .362) for t in a], .016, 4), 'black2', 80)
    if basket: V, F = box((.46, -.17, .82), (.76, .17, 1.03)); M.solid('body', V, F[:, ::-1], 'gum'); V, F = box((.455, -.175, .82), (.765, .175, 1.03)); k = V[F].mean(1)[:, 2] < 1.02; M.solid('body', V, F[k], 'gum'); M.solid('body1', V, F, 'gum')
    for x, mt, em, z in ((.47, 'white', 'drl', .92), (-.27, 'redin', 'tail', .84)): V, F = box((x - .025, -.022, z - .02), (x + .025, .022, z + .025), .006); [M.solid(l, V, F, mt, emis=em) for l in ('body', 'body1')]
    if drop: rider(M, name, (-.24, 0, 1.02), (.12, 0, 1.42), (.51, 0, 1.02), (.24, 0, 1.64), coat, legs, (.24, .24, 1.14), helmet, pack)
    else: rider(M, name, (-.25, 0, 1.03), (-.12, 0, 1.50), (.37, 0, 1.08), (-.05, 0, 1.75), coat, legs, (.02, .27, 1.20), helmet, pack, hy=.27)
    leg(M, name, legs, 'black2'); M.meta['extra'] = {'cycle': 1}; return M
def cyclist(): return bicycle('cyclist', True, 'chrome', 'hivis', 'navy', True, 'black2')
def cyclist2(): return bicycle('cyclist2', False, 'cream', 'coat', 'denim', False, None, True)
def moped():
    M = Model('moped'); M.meta.update(len=1.90, wid=.70, ht=1.72, axles=[.66, -.62], R=.265); R = .265
    for x, p in ((.66, 'front'), (-.62, 'rear')):
        V, F = lathe([(-.05, .17), (-.055, .22), (-.03, .262), (.03, .262), (.055, .22), (.05, .17)], 18); V, N, F = smooth_normals(V, F, 70); [M.add(l, V + [x, 0, R], N, F, 'tyre', part=p, pivot=(x, R)) for l in ('body', 'body1')]; V, F = lathe([(-.045, 0), (-.045, .17), (.045, .17), (.045, 0)], 12); V, N, F = smooth_normals(V, F, 40); M.add('body', V + [x, 0, R], N, F, 'alloyd', part=p, pivot=(x, R))
    shell = lambda P: smin(smin(rb((P - [.50, 0, .62]) @ np.array([[.93, 0, .37], [0, 1, 0], [-.37, 0, .93]]), (0, 0, 0), (.035, .20 - .0, .33), .03), rb(P, (.12, 0, .27), (.36, .15, .045), .04), .10), smin(rb(P, (-.40, 0, .52), (.32, .155 , .16), .10), rb(P, (-.12, 0, .42), (.06, .13, .15), .05), .12), .10)
    sdfpart(M, 'mopb', shell, (-.85, -.3, .15), (.85, .3, 1.1), 900, 'paint', tris1=200, h=.018)
    sdfpart(M, 'mopf', lambda P: smin(rb(P, (.68, 0, .50), (.16, .065, .035), .03), rb(P, (.44, 0, .99), (.09, .13, .075), .05), .02), (.4 - .1, -.2, .4), (.95, .2, 1.12), 260, 'paint', tris1=60); sdfpart(M, 'mops', lambda P: rb(P, (-.30, 0, .74), (.36, .135, .055), .05), (-.75, -.2, .65), (.15, .2, .82), 140, 'black2', tris1=40)
    M.solid('body', *tube([(.42, 0, 1.0), (.36, .20, 1.06), (.30, .34, 1.05)], .016, 6), 'black2', 70, mirror=True); M.solid('body', *tube([(.60, .06, .75), (.66, .075, .265)], .022, 6), 'steel', 70, mirror=True); M.solid('body', *tube([(-.2, -.17, .28), (-.75, -.20, .36)], [.03, .05], 8), 'steel', 60)
    for y in (1, -1): V, F = tube([(.40, y * .24, 1.06), (.36, y * .30, 1.20)], .006, 4); M.solid('body', V, F, 'black2'); V, F = box((.345, y * .30 - .05, 1.18), (.365, y * .30 + .05, 1.25), .008); M.solid('body', V, F, 'black2')
    V, F = lathe([(0, .065), (.03, .05), (.04, 0)], 12); V = np.stack([V[:, 1], V[:, 0], V[:, 2]], 1) + [.525, 0, .985]; [M.solid(l, V, F[:, ::-1], 'lens', 60, emis='head') for l in ('body', 'body1')]
    for lo, hi, mt, em in (((.60, .10, .80), (.66, .15, .84), 'amber', 'ind'), ((-.76, .09, .56), (-.70, .14, .60), 'amber', 'ind')): V, F = box(lo, hi, .008); M.solid('body', V, F, mt, mirror=True, **IND)
    V, F = box((-.755, -.08, .55), (-.70, .08, .62), .01); [M.solid(l, V, F, 'redin', emis='brake') for l in ('body', 'body1')]
    n = np.array([-1., 0, 0]); V = np.array([[-.80, -.11, .36], [-.80, .11, .36], [-.80, .11, .50], [-.80, -.11, .50]]); M.add('body', V, np.tile(n, (4, 1)), np.array([[1, 0, 3], [1, 3, 2]]), 'plate', 'plate', uv=np.array([[1, 1], [0, 1], [0, 0], [1, 0]]) + [2, 2])
    for l in ('body', 'body1'): V, F = box((-.96, -.23, .86), (-.50, .23, 1.32), .03 if l == 'body' else 0); M.solid(l, V, F, 'teal', 30); [cm.sign(M, on, (-.73, sd * .236, 1.10), .40, .16, S_(3)) if l == 'body' else 0 for on, sd in (('L', 1), ('R', -1))]
    cm.sign(M, 'rear', (-.966, 0, 1.12), .40, .16, S_(3))
    rider(M, 'mop', (-.22, 0, .84), (-.16, 0, 1.31), (.30, 0, 1.08), (-.10, 0, 1.55), 'black2', 'navy', (-.02, .30, 1.05), True, None, True, .31)
    sdfpart(M, 'mopl', lambda P: np.minimum(*[smin(cap(P, (-.2, y * .10, .82), (.22, y * .15, .76), .088, .064), cap(P, (.22, y * .15, .76), (.16, y * .13, .38), .060, .045), .03) for y in (1, -1)]), (-.35, -.3, .25), (.4, .3, .95), 260, 'navy', tris1=60); sdfpart(M, 'mopo', lambda P: np.minimum(*[cap(P, (.12, y * .13, .35), (.32, y * .14, .345), .045, .038) for y in (1, -1)]), (0, -.25, .27), (.42, .25, .45), 100, 'black2')
    return M

BUILD = {f.__name__: f for f in (supermini, hatch, suvs, suvl, estate, saloon, evx, taxi, van, delivery, tipper, lorry, moped, cyclist, cyclist2)}
LAY = [('near', 'body', 'glass'), ('mid', 'body1', None)]
def export(models, path):
    head = {'models': []}; blobs = []; off = 0
    def put(a): nonlocal off; q = a.tobytes(); pad = (-len(q)) % 4; blobs.append(q + b'\0' * pad); o = off; off += len(q) + pad; return o
    def geo(o, F):
        V, F, N, C, Mt, P, U, A = compact(o['V'], F, o['N'], o['C'], o['M'], o['P'], o['U'], o['A']); n = len(V); assert n < 65536
        pos = np.empty((n, 4), np.int16); pos[:, :3] = np.round(np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1) * 4000); pos[:, 3] = np.round(P[:, 1] * 4000)      # three.js frame, w = axle position
        nor = np.empty((n, 4), np.int8); nor[:, :3] = np.round(np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1) * 127); nor[:, 3] = P[:, 0]
        col = np.empty((n, 4), np.uint8); col[:, :3] = C; col[:, 3] = np.round(A * 255); uv = np.round(np.clip(U, 0, 7.99) * 8191).astype(np.uint16)
        return dict(n=n, i=len(F) * 3, o=[put(pos), put(nor), put(col), put(Mt.astype(np.uint8)), put(uv), put(F.astype(np.uint16).ravel())], r=[int(q) for q in np.unique(np.round(P[P[:, 0] > 0, 2] * 4000))[-1:]])
    for M in models:
        e = dict(name=M.name, **{k: (np.round(v, 3).tolist() if isinstance(v, (list, np.ndarray)) else round(float(v), 3)) for k, v in M.meta.items() if k != 'extra'}, **M.meta.get('extra', {}), lods=[])
        o = M.merged('body'); L0 = {'body': geo(o, o['F'])}; tri = [len(o['F'])]
        g = M.merged('glass')
        if g: L0['glass'] = geo(g, g['F']); tri.append(len(g['F']))
        o1 = M.merged('body1'); L1 = {'body': geo(o1, o1['F'])}; tri.append(len(o1['F'])); o2, F2 = cm.decimate_far(M); L2 = {'body': geo(o2, F2)}; tri.append(len(F2)); e['lods'] = [L0, L1, L2]; head['models'].append(e); print(M.name, 'triangles near/glass/mid/far', tri)
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * ((-len(j)) % 4); raw = np.uint32(len(j)).tobytes() + j + b''.join(blobs); z = gzip.compress(raw, 9, mtime=0); os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(z); print(path, len(raw), '->', len(z))
CACHE = os.path.join(ROOT, 'node_modules/.cache/cars')
def one(n):
    """bakes one vehicle and keeps it in the cache, so a rerun only has to name what changed"""
    M = BUILD[n](); cm.report(M); bake_ao(M, ['body', 'glass'], 48 if cm.FAST else 128); bake_ao(M, ['body1'], 48)
    q = Model(n); q.L, q.meta = M.L, M.meta; pickle.dump(q, open(os.path.join(CACHE, n + '.pkl'), 'wb')); return n
def safe(n):
    try: return one(n)
    except Exception: import traceback; print('FAILED', n, traceback.format_exc()[-700:], flush=True)
def build(names, fast):
    os.makedirs(CACHE, exist_ok=True); names = [n for n in BUILD if (n in names if names else True) or not os.path.exists(os.path.join(CACHE, n + '.pkl'))]
    if '--pack' not in sys.argv:
        from multiprocessing import Pool
        with Pool(min(3, len(names))) as P: P.map(safe, names, 1)
    export([pickle.load(open(os.path.join(CACHE, n + '.pkl'), 'rb')) for n in BUILD], os.path.join(ROOT, 'game/assets/cars/cars.bin.gz'))
