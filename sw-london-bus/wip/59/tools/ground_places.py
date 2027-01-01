"""Hand-placed outlines for the ground bake (world metres), traced over the road and river data from memory of the map.
name -> (kind, outline). 'park' = rough grass, 'lawn' = mown green"""
PARKS={
 'Bushy Park':('park',[(-1714, -1637), (-1753, -1401), (-1793, -1086), (-1694, -732), (-1458, -653), (-946, -712), (-631, -673), (-356, -850), (-80, -928), (314, -1244), (786, -1558), (826, -1913), (1180, -2188), (865, -2314), (471, -2484), (156, -2602), (-356, -2614), (-631, -2563), (-749, -2661), (-1025, -2484), (-1301, -2267), (-1616, -2031), (-1714, -1874)]),
 'Hampton Court Park':('park',[(-592, -2641), (-277, -2681), (471, -2543), (1180, -2267), (1416, -2228), (1456, -3134), (1397, -3330), (1180, -3567), (786, -4039), (392, -4216), (117, -4177), (-80, -3960), (-238, -3685), (-513, -3173), (-730, -2858)]),
 'Marble Hill':('park',[(904, 2326), (1278, 2366), (1574, 2248), (1593, 2090), (1062, 1952), (991, 1992)]),
 'Richmond Green':('lawn',[(1529, 3521), (1674, 3632), (1813, 3521), (1654, 3376)]),
 'Old Deer Park':('park',[(1342, 3721), (1688, 3777), (2000, 3944), (2173, 4334), (1965, 4779), (1446, 4946), (926, 4668), (1030, 4111)]),
 'Kew Gardens':('park',[(1495, 4964), (2046, 4846), (2519, 4452), (2617, 4807), (2696, 5201), (2775, 5437), (2853, 5653), (2893, 5909), (2519, 6059), (2086, 5949), (1338, 5319)]),
 'Kew Green':('lawn',[(2658, 6026), (2866, 6104), (3060, 6070), (3143, 5981), (2901, 5937)]),
 'Twickenham Green':('lawn',[(-792, 1462), (-515, 1573), (-404, 1551), (-564, 1384)]),
 'Radnor Gardens':('lawn',[(-119, 1107), (-41, 1107), (58, 883), (137, 666), (54, 725), (-41, 942)]),
 'York House Gardens':('lawn',[(274, 1913), (550, 1952), (570, 1834), (294, 1775)]),
 'Udney Park':('lawn',[(-41, -397), (215, -377), (294, -574), (38, -633)]),
 'Ham Lands':('park',[(30, 1276), (255, 1119), (511, 1040), (550, 725), (708, 450), (944, 174), (963, -23), (826, -3), (511, 76), (314, 272), (215, 528), (117, 883)]),
 'Richmond Park':('park',[(2302, 2090), (2369, 2208), (2479, 2444), (2676, 2720), (2893, 3035), (3149, 3212), (3700, 3114), (5275, 2956), (5275, 594), (3700, -194), (2479, 909), (2223, 1814)]),
 'Petersham Meadows':('park',[(1928, 2444), (2066, 2248), (2164, 1932), (1928, 1893), (1771, 2051), (1987, 2248)]),
 'Fairfield':('lawn',[(2208, -2256), (2381, -2234), (2395, -2435), (2208, -2457)]),
}

# Barnes: Barnes Common, Barn Elms, the wetland and the recreation grounds, from the map (tools/ground_barnes.py)
import os as _o,json as _j
_f=_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'ground_barnes.json')
if _o.path.exists(_f): PARKS.update({'Barnes %d'%i:(k,[(a/10,b/10) for a,b in zip(q[::2],q[1::2])]) for i,(k,q) in enumerate(_j.load(open(_f))['parks'])})

# ground laid by hand where photos and the air photo show it (Teddington Lock): kind, slab direction (radians), outline
PAVED=[('TARMAC',.79,[(463,-13),(478,-34),(490,-47),(497,-56),(516,-47),(530,-42),(547,-38),(553,-30),(537,-10),(527,-17),(514.5,-12.5),(507,-6),(497.7,-25.2),(465.1,-4.4)]),      # boathouse yard, down to the slip
 ('FLAGS',.79,[(491,-75.5),(497.3,-81.3),(503.1,-75.5),(505.1,-74.2),(512.3,-67),(523.8,-56.1),(527,-53),(520,-49),(506,-62)]),                                                  # in front of the pub and its neighbours
 ('FLAGS',-.32,[(-168,1280.1),(-167.1,1280.5),(-166.1,1280.6),(-161.4,1278.8),(-160.4,1278.2),(-159.8,1277.1),(-152,1274),(-151,1273.3),(-149.5,1270.9),(-149.2,1269.7),(-149.5,1265.9),(-151.7,1261.5),(-153.9,1262.4),(-151.8,1266.6),(-151.6,1269.8),(-152.9,1271.8),(-161.7,1275.3),(-162.2,1276.6),(-166.5,1278.2),(-166.4,1277),(-179.5,1281.4),(-178.7,1283.7)]),      # Cross Deep and Popes Grove: footway up to the pub's wall
 ('BRICK',-.147,[(-162.9,1261.4),(-153.9,1262.4),(-153.5,1263.4),(-151.8,1266.6),(-151.6,1269.8),(-152.9,1271.8),(-156.9,1273.4),(-161.2,1275.1),(-161.7,1275.3),(-162.2,1276.6),(-166.5,1278.2),(-166.4,1277),(-179.5,1281.4),(-177.3,1273.2),(-171.4,1271.6),(-172.2,1267.9),(-166.2,1266),(-167.4,1262.4)]),      # and its paved forecourt (photo 2011)
 ('FLAGS',-.06,[(-2097,-1937),(-2067,-1939.5),(-2060,-1939),(-2056,-1929),(-2060,-1918),(-2066.5,-1907.5),(-2070.6,-1909.2),(-2070.4,-1917.4),(-2077.5,-1918.2),(-2077.5,-1920.8),(-2068.8,-1920.9),(-2068.8,-1931),(-2089.4,-1931),(-2089.4,-1924.9),(-2097,-1924.9)]),      # Thames Street and Church Street, Hampton: paved up to the pub and the house beside it (photo 2026)
# Hampton Court station: roads from the map (net_molesey.py), surfaces from the frames of 2 July 2026: pale brown tarmac on every footway, up to the hoarding of the building site
 ('TARMAC',1.3,[(-862.5,-2984),(-852,-2984),(-853,-3000),(-861,-3000)]),('TARMAC',1.3,[(-862,-3005),(-856.5,-3006),(-857.5,-3012),(-858.8,-3022),(-859.2,-3034),(-859,-3046),(-868.5,-3046),(-868.5,-3030),(-865,-3018)]),
 ('TARMAC',1.3,[(-862,-3004),(-869,-3030),(-874,-3036),(-880,-3065),(-873,-3065),(-870,-3040),(-866,-3022),(-863,-3010)]),
 ('TARMAC',1.45,[(-869,-3051),(-857,-3052),(-860.5,-3062),(-861,-3110),(-871,-3110),(-870,-3075),(-868.5,-3062)]),
 ('FLAGS',1.3,[(-874,-2992),(-892,-2996),(-895,-3012),(-896,-3030),(-880,-3031),(-876,-3016)]),      # wide paving before the steps at the bridge end (photos 2026)
 ('FLAGS',-1.36,[(-1980,-812),(-1964,-812),(-1960,-795),(-1956,-775),(-1980,-775)]),      # paved court with trees in brick beds
 ('FLAGS',0,[(3653,3789),(3693,3789),(3693,3807),(3653,3807)]),
 ('TOWN',0,[(2526.4,3579.5),(2519.5,3579.7),(2507.5,3578.9),(2483.7,3576.1),(2465.9,3573.4),(2434.5,3567.0),(2432.1,3578.7),(2463.5,3585.2),(2481.9,3588.0),(2506.3,3590.8),(2519.8,3591.7),(2526.8,3591.5)]),
 ('TOWN',0,[(1775.5, 3408.4),(1773.1, 3411.3),(1778.0, 3416.5),(1782.4, 3421.3),(1785.4, 3418.2),(1786.5, 3416.8),(1780.7, 3412.3)]),      # The front steps back beside the corner house, bus shelter in front (photographs 2021, laser 2022)
 ('TOWN',0,[(1722.5,3150.0),(1726.0,3150.4),(1717.9,3168.1),(1713.6,3182.0),(1709.5,3180.2)]),      # Hill Street, before the slanted front of the red block (laser survey)
 ('FLAGS',.19,[(2110.5,3897.9),(2110.5,3913.4),(2113.4,3913.8),(2116.2,3914.2),(2126.0,3906.6),(2129.0,3904.2),(2125.3,3900.0),(2118.5,3899.0)]),      # A316 at Kew Road: slabs up to the white gable (February 2021)
 ('TOWN',.124,[(1940.5,3478.6),(1948.6,3479.4),(1948.6,3481.6),(1938.8,3480.4)]),('FLAGS',.124,[(1948.6,3479.3),(1960.5,3479.3),(1965.5,3479.0),(1965.5,3480.8),(1960.6,3483.1),(1948.6,3481.6)]),      # Sheen Road, forecourt up to the front (laser survey, air photo)
  ('FLAGS',.99,[(6722.4,6180),(6723.9,6179),(6733,6193),(6729,6195.5),(6722.6,6191.2),(6717.3,6183.2)])]      # paving up to the shops at 33-in s 6116-6190      # light paving before the corner building (air photo)
if _o.path.exists(_f): PAVED+=[(k,a,[(x/10,y/10) for x,y in zip(q[::2],q[1::2])]) for k,a,q in _j.load(open(_f)).get('paved',[])]      # in front of Barnes' shops

# footways and kerbside lines as photos of 2026 show them, along a drive line: (route, from, to metres, side l/r/b as driven, kind)
# MIXED: slabs in pale grey, buff and near-black, on both pavements and the strip between the carriageways of King Street, Twickenham (Commons 190746434 and 190746612, 2026; 172039123, 2025)
FOOT=[('R68-in',13160,13450,'l','BRICK'),('R68-in',13450,13860,'l','TARMAC'),('R68-in',13640,13832,'l','ROUGH',4),('R68-in',13838,13862,'l','BRICK'),
 ('R68-out',2914,2997,'l','TARMAC'),('R68-out',2603,2914,'l','BRICK'),('R68-out',2428,2603,'l','TARMAC'),('R68-out',2288,2428,'l','BRICK'),('R68-out',1454,1855,'l','TARMAC'),('R68-out',916,1336,'l','TARMAC'),
 ('R68-in',4070,4320,'l','TARMAC'),('R68-in',4530,4592,'l','LAWN',12),('R68-in',4592,4640,'l','LAWN',4),('R68-in',8208,8385,'b','MIXED',27),('R68-in',0,140,'b','TARMAC'),('R68-out',14600,14700,'b','TARMAC'),('R68-out',12950,13040,'l','BRICK'),('R68-out',13040,13205,'l','FLAGS'),('R68-out',12860,14395,'r','TARMAC'),('R68-out',13205,13830,'l','TARMAC'),('R68-out',13830,13900,'l','FLAGS'),('R68-out',13900,14395,'l','TARMAC'),
 ('R68-in',868,1141,'r','BANK'),('R68-in',1157,1183,'r','BANK'),('R68-in',1188.5,1512,'r','BANK'),      # Bushy Park: a stone bank right behind the kerb, no footway (July 2026)
 ('R68-out',2030,2100,'l','BRICK'),('33-in',1535,1600,'l','TARMAC'),('33-in',2060,2460,'b','TARMAC'),('33-in',2585,2755,'l','TARMAC')]
YESYELLOW=[('33-in',90,1150,'l'),('33-in',1240,1560,'l')]              # double lines right through (photographs July 2026)
ADVISORY=[('R68-in',2700,2900,'b',1.35),('R68-in',7160,7560,'b',1.5),('R68-in',8216,8238,'l',1.5),('R68-in',8276,8324,'l',1.5),('R68-out',6500,6538,'l',1.5),('R68-out',6425,6462,'l',1.5)]        # advisory cycle lanes (Mapillary 2022 at s 7202, 7259, 7556); King Street in the four stretches of the map (Commons 190746612, 172039123)
DASHED=[[(1946.4,3696.9),(1947.8,3700.8),(1949.4,3704.4),(1951.1,3708.1),(1952.7,3711.7),(1954.4,3715.4),(1956.2,3719.1),(1958.1,3722.8),(1960.3,3726.3),(1962.7,3729.7),(1965.0,3732.9)]]      # dashed line round the taxi bay in Kew Road (February 2021)
DOUBLE=[('33-in',2262,2345,'b')]                  # double white line over the railway bridge (July 2026)
DRIVES=[('33-in',90,1160,'b')]                      # carriage drives of the villas on Castelnau (July 2026)
REDROUTE=[('33-in',2490,4830,'b'),('R68-in',11330,14400,'b'),('R68-out',141,3172,'b')]      # South Circular (photographs 2014, July 2026) and A316 and Mortlake Road (Mapillary 2025, frames from s 11574 to 14370): double red lines
NOYELLOW=[('R68-in',118,272,'b'),('R68-out',13830,13856,'l'),('R68-out',14272,14395,'l'),('R68-out',13190,13800,'l')]          # none painted here
EDGE=[('R68-out',13205,13800,'l',.32,.1)]           # a solid white line this far from the kerb: the cycle lane; Hampton Court Road's edge line is a thin one
def reserve(rows=None):
    """[(kind, outline)] for RESERVE, or for other rows of the same form"""
    import numpy as np
    from shapely.geometry import LineString,Point,Polygon
    from shapely.ops import substring
    along([]); L=lambda id:LineString((np.array(_D[id]['line'],float).reshape(-1,2)/10).tolist()); out=[]
    for id,a,b,k in RESERVE if rows is None else rows:
        g,o=L(id),L(id.replace('-in','-out')); p=substring(g,a,b); u,v=(o.project(Point(p.coords[i])) for i in(-1,0)); out.append((k,Polygon([*p.coords,*substring(o,u,v).coords]).buffer(0)))
    return out
def MIDL(): return [(e[0],e[1],e[2],'r') for e in MIDDLE]+[(e[0],e[1],e[2],'r') for e in LANES]      # MIDDLE in the form along() takes
def along(it,w=14):
    """[(entry, outline)] of the strip beside a drive line on the entry's side"""
    import gzip,numpy as np
    from shapely.geometry import LineString
    from shapely.ops import substring
    global _D
    try: _D
    except NameError: _D=_j.load(gzip.open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'../game/data/drives.json.gz')))
    out=[]
    for e in it:
        l=substring(LineString((np.array(_D[e[0]]['line'],float).reshape(-1,2)/10).tolist()),e[1],e[2]).simplify(.1)
        w_=w if len(e)<6 or not isinstance(e[5],int) else e[5]
        out.append((e,l.buffer(w_,cap_style='flat') if e[3]=='b' else l.buffer(w_ if e[3]=='l' else -w_,single_sided=True)))
    return out

# laid over footways and service lanes too, up to the kerb of the through road (1: and over its kerb, flush; 2: up to the back of the footway). Hampton Court: hotel forecourt and the way to the gates, read by eye from photos of 2021 and 2026, good to 2 m
OVER=[('CONC',.15,0,[(3246,4229.5),(3262,4231),(3273,4231),(3273,4221),(3246,4217)]),        # forecourt at Lower Mortlake Road, concrete in the aerial photo
 ('FLAGS',1.17,0,[(1950,3683),(1968,3685),(1973,3696),(1983,3716),(1977,3728),(1988,3735),(2003,3754),(1994,3757),(1980,3740),(1968,3722),(1958,3706),(1950,3692)]),        # forecourt of Richmond Station (Commons 164565184, 140567819)
 ('TARMAC',0.,0,[(361.1, 11.0), (369.2, 18.1), (374.7, 24.0), (374.7, 24.0), (381.0, 30.6), (381.1, 30.7), (388.1, 37.0), (388.2, 37.1), (398.0, 44.8), (399.6, 42.6), (389.9, 35.0), (382.9, 28.7), (376.7, 22.2), (371.1, 16.2), (371.0, 16.1), (362.9, 9.0), (362.8, 8.9), (355.4, 3.3), (353.8, 5.5), (361.1, 11.0)]),        # path into the recreation ground (photos, aerial)
 ('TARMAC',0.,1,[(3134.5,4167.5),(3160.0,4171.3),(3160.0,4178.0),(3157.5,4187.0),(3142.0,4187.0),(3135.5,4181.0)]),      # Richmond Fire Station: forecourt down to the road (photo, aerial)
 ('TARMAC',0.45,2,[(-843.9,-2852.0),(-835.3,-2843.4),(-831.2,-2841.8),(-826.5,-2834.6),(-818.8,-2826.8),(-813.3,-2821.0),(-809.5,-2826.0),(-799.5,-2832.5),(-801.5,-2839.5),(-805.5,-2850.0),(-809.5,-2858.0),(-814.0,-2865.0),(-819.0,-2870.0),(-836.0,-2862.5),(-841.5,-2856.0)]),
 ('GRAVEL',1.1,0,[(-796.0,-2867.5),(-791.5,-2847.0),(-788.0,-2837.0),(-780.0,-2837.5),(-773.0,-2834.0),(-772.5,-2826.0),(-770.0,-2826.0),(-765.5,-2832.5),(-769.5,-2841.5),(-775.0,-2846.5),(-787.0,-2860.0),(-792.0,-2869.5)]),
 ('GRAVEL',.26,0,[(-1953.4,-1473.5),(-1954.2,-1475.0),(-1954.75,-1478.5),(-1954.2,-1478.7),(-1954.7,-1485.0),(-1932.2,-1485.0),(-1929.6,-1474.9),(-1929.2,-1473.5)]),      # villa's forecourt behind the gate (Commons 152725792)
 ('SETTS',1.1,1,[(-788.0,-2837.0),(-784.0,-2828.0),(-779.5,-2818.0),(-776.0,-2811.0),(-773.5,-2818.0),(-772.5,-2826.0),(-773.0,-2834.0),(-780.0,-2837.5)]),
 ('LAWN',0,0,[(-790.0,-2846.0),(-787.5,-2838.5),(-784.0,-2837.8),(-780.5,-2839.5),(-783.0,-2843.0)]),
 ('LAWN',0,0,[(-776.0,-2811.0),(-773.0,-2803.0),(-770.0,-2803.0),(-770.0,-2815.0),(-772.0,-2821.0)]),
 ('LAWN',0,0,[(-775.0,-2846.5),(-770.0,-2842.5),(-790.5,-2871.5),(-792.0,-2869.5),(-787.0,-2860.0)])]
# coloured road surface: route, from, to, half width at most: the bus road at Hampton Court Station is dark red from the bridge down to the stops (frames of 2 July 2026)
# hatched strips read off the frames of 2 July 2026: route, from, to, middle to the left of the drive line, width
HATCH=[('R68-in',118,268,-4.5,1.)]
# the ground between the two bus lines of a road in two halves, up to the kerbs: rough grass at Kew (Mapillary 2025), rows of rust-brown setts north of Hampton Court Bridge (2 July 2026)
# A316 and Mortlake Road, read off Mapillary 2025 and Panoramax 2024, s good to about 5 m
NOLINE=[('R68-in',11938,13135,'')]                     # no lines along the kerbs between the two carriageways
LEAVES=[([(-1953.3,-1455.4),(-1954.0,-1469.0)],.5,2.2)]      # fallen creeper leaves at a wall's foot: line, full width, where they end (Commons 152725672)
INSET=[('R68-out',1466,1494,1.75),('R68-out',1556,1658,1.75),('R68-out',1679,1719,1.75),('R68-out',1729,1757,1.75),('R68-out',1775,1824,1.75)]      # those bays are cut into the footway (net_width_data.FIRM): broken line where the kerb would run, that far left of the drive line
REDGAP=[('R68-out',1775,1824,'l'),('R68-out',1729,1757,'l'),('R68-out',1679,1719,'l'),('R68-out',1556,1660,'l'),('R68-out',1466,1494,'l')]      # bays: the red lines stop
# painted middle: route, from, to, width, red surface from-to, lanes for turning right in it (from, to)
MIDDLE=[('R68-in',11580,11934,1.4,[(11580,11934)],[(11696,11716),(11904,11924)]),('R68-in',12040,12246,1.4,[(12232,12246)],[(12108,12128)])]
# a strip behind the kerb: route, from, to, side, nearest and farthest edge from the kerb, surface, line on its far edge (0 none, 1 solid, 2 broken), cycle symbols every so many metres
TRACK=[('R68-in',10852,10884,'r',0.3,2.4,'SETTS',0,0),('R68-in',11040,11066,'r',0.3,2.4,'SETTS',0,0),      # cars and motorcycles stand on setts behind the kerb (Mapillary 177313850923734, 860712177857126)
 ('R68-in',2980,3003,'l',0.3,2.4,'TARMAC',0,0),('R68-in',868,1141,'r',0.0,0.3,'TARMAC',0,0),('R68-in',1157,1183,'r',0.0,0.3,'TARMAC',0,0),('R68-in',1188.5,1512,'r',0.0,0.3,'TARMAC',0,0),      # the gutter between that kerb and the bank
 ('R68-in',11398,11474,'l',.3,1.5,'TARMAC',2,24),('R68-out',2144,2203,'l',0.0,1.0,'BRICK',0,0),('R68-out',2144,2203,'l',1.0,3.6,'TARMAC',1,22),
 ('R68-out',2100,2124,'l',0.0,2.2,'BRICK',0,0),('R68-out',2100,2121.5,'l',2.2,4.9,'TARMAC',1,0),('R68-out',2121.5,2130,'l',-.6,1.7,'TARMAC',1,0)]      # buff blocks, cycle track and footway (Mapillary June 2025, tools/net_superstore.py)
_r=_j.load(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'survey/parked_rows.json')))      # parked cars read off photographs: paved strips behind the kerb with the footway behind them, and no yellow lines under a row at the kerb
NOYELLOW+=[(e['line'],e['from'],e['to'],'rl'[e['side']>0]) for e in _r['rows'] if e.get('off') is None]
# route, s, to the left of the drive line, what: words (with height and width) and arrows s l r, 20 for the roundel; read along the route
# painted by hand in place of the road's own middle line: route, from, to, lines as [points (s, metres left of the drive line), mark, gap]
LANES=[('33-in',4745,4809,[([(4745,-3.35),(4759,-4.6),(4809,-4.6)],2,0),([(4760,-1.45),(4808.5,-1.45)],1,5)])]      # two lanes before Clifford Avenue (air photo 2008; tools/net_sheen.py)
LANES+=[('R68-out',11730,11766,[([(11728,-2.8),(11737,-4.4),(11742,-4.55),(11759.5,-4.55)],4,2),([(11734,-1.55),(11741,-1.7),(11759,-1.7)],2,3)])]      # two lanes before Uxbridge Road (Commons 152723664; tools/net_uxbridge.py)
MARKS=[('R68-out',11738,0,'s'),('R68-out',11738,-3.0,'r'),('R68-in',11457,-3.1,'s'),('R68-out',11752,0,'s'),('R68-out',11752,-3.2,'r'),('R68-in',10584,0,'20'),('R68-in',11101,-2.2,'20'),('R68-out',3396,0,'20'),('R68-out',13510,-2.66,'r'),('R68-out',13530,-2.66,'r'),('R68-out',12396,0,'SLOW',2.8,2.2),('R68-in',13210,-.3,'20'),('R68-in',13455,0,'SLOW',2.8,2.2),('R68-in',13555,0,'SLOW',2.8,2.2),('R68-in',13808,0,'20'),('R68-in',13926,0,'s'),('R68-in',14284,0,'20'),('R68-in',14329,0,'s'),('R68-out',527,-2.2,'20'),('R68-out',238,0,'20'),
 ('R68-in',12565.3,-11.,'ENTRY',1.1,2.6),('R68-in',12567.2,-11.,'NO',1.1,1.3),('R68-in',12565.3,-14.3,'ENTRY',1.1,2.6),('R68-in',12567.2,-14.3,'NO',1.1,1.3)]
BOXED=[('R68-out',1978,1989,2.6)]                      # yellow box over one carriageway, kerb to kerb: route, from, to, spacing
REDSTOP=[('R68-out',2952),('R68-out',453)]                    # bus stops on dark red surface: route, s of the pole
# a kerb nearly black with age below the stone bank of Bushy Park; brown surfacing on Hampton Court Bridge (dash camera, July 2026)
DARKKERB=[('R68-out',13190,13870,'l')]
BROWN=[('R68-in',118,268,'b')]
RESERVE=[('R68-in',12395,12625,'BRICK'),('R68-in',12690,13085,'ROUGH'),('R68-in',276,392,'BRICK')]
REDROAD=[('R68-out',14648,14672,4.2)]
# no zigzags along the island where a crossing leads over one carriageway of two: middle of the crossing
# signal crossings in one-way shopping streets: zigzags at the kerbs only, eight before and two after, nothing written, pale blisters (photographs 2021)
# one lane each way now, whatever the map says: Castelnau, 45 frames of July 2026 (cycle lane at each kerb, broken line in the middle)
ONELANE=[('33-in',85,800,'b')]
# one-way streets without a lane line (photographs 2021)
NOLANES=[('R68-in',10640,10850,'b')]
ONEWAYZIG=[(1697.0,3339.0)]
# broad granite kerbs, 0.3 m (photographs 2021)
WIDEKERB=[('R68-in',10470,11160,'b','K',16)]
NOZIG=[(-886.74,-3051.83),(-879.0,-3053.3)]
ROUNDELS=[(-861.9,-3010.5,-1.72)]        # '20' on the red bus road
# a crossing painted in rainbow stripes: middle, heading (red comes first), width, from and to across the road
RAINBOW=[(98.61,1773.07,.75,3.,-15.,4.2)]
# no step between footway and lane within these circles
FLUSH=[(3149,4183.5,8.5),(-780,-2824,11),(-776,-2834,5),(-821,-2862,5),(-817,-2852,6),(-813,-2841,6),(-808,-2831,6),(-824,-2850,8),(-826,-2838,7)]

# yellow boxes: two corners along the middle of the road, width to the left of it, spacing of the hatching. Castelnau at Trinity Church Road: the half towards Hammersmith Bridge (photo 2026)
BOXES=[((3139.0,4170.4),(3159.4,4173.0),6.5,2.6,1),((6686.4,6098.3),(6703.0,6128.1),3.75,2.7),((6477.2,5665.3),(6472.7,5651.7),7.2,2.6),((6007.5,3914.3),(5984.5,3914.8),6.3,2.6)]      # Washington Road (photo 2026); Rocks Lane / Upper Richmond Road, the half against the south side (aerial 2008, photo 2026)
from net_kerbs import ROUNDS as _R, BROAD as _B, REFUGE as _F, HAMPTON_RD as _H, UXBRIDGE_RD as _X, STANLEY_RD as _S
OVER+=[('TARMAC',.3,0,[(-1998.5,-920),(-1985,-920),(-1985,-933),(-1989.9,-933),(-1989.7,-928),(-1990.2,-925.3),(-1992.3,-924.1),(-1998.5,-922.5)]),      # corner of Uxbridge Road and High Street (Commons 152723664)
 ('BRICK',.25,0,[(-201.0,1036.4),(-196.5,1036.5),(-197.5,1039.5),(-200.0,1041.6),(-203.4,1041.8),(-203.6,1040.3)]),      # paved point of the fork
 ('TARMAC',.2,0,[(-201.5,1021.5),(-188,1027.3),(-178.5,1031.2),(-178.5,1028.6),(-187.5,1018.5),(-196,1015.5)]),('FLAGS',.45,0,[(-201.2,1023.3),(-188.3,1029.9),(-178.5,1031.6),(-178.5,1029.9),(-187.9,1028.2),(-200.4,1021.8)]),      # opposite: tarmac with a strip of slabs (Mapillary 2817765628531255)
 ('BRICK',.95,0,[(6001.5,3926.5),(6004.5,3926.5),(6011.4,3937.2),(6011.0,3938.8),(6009.6,3938.9),(6001.0,3929.5)])]      # the long island at Rocks Lane, block paving (Mapillary 1520738213105339)
OVER+=[('SOIL',0.,0,[(2297.4, 3911.8), (2310.5, 3916.4), (2322.7, 3920.3), (2326.7, 3920.9), (2344.9, 3927.0), (2364.0, 3933.4), (2365.0, 3930.3), (2345.9, 3923.9), (2327.7, 3917.8), (2323.4, 3918.1), (2311.3, 3914.2), (2298.2, 3909.5)]),('SOIL',0.,0,[(2765.5, 4102.4), (2767.1, 4104.3), (2771.7, 4106.4), (2774.5, 4106.6), (2775.1, 4105.2), (2773.1, 4103.2), (2768.5, 4101.1), (2766.1, 4101.1)])]      # shrub beds on the A316 side, R68-in 11,636-11,706 and at Trinity Road (Mapillary 1869245073924820, 1060516226028763)
NOPAINT=[[(6004.4,3928.5),(6010.7,3937.3),(6010.9,3938.3),(6010.1,3938.7),(6009.2,3938.3),(6002.6,3929.4),(6002.6,3928.3),(6003.5,3927.9)]]      # the same island: no hatching across it
GREYBLOCK=[[(6001.5,3926.5),(6013,3938),(6010,3940.5),(6000.5,3930)]]      # grey-brown blocks instead of red ones
BLISTER=[(-1800.82,-2028.96,2.66,2.4,0.8,1),(-1805.89,-2038.66,2.66,2.4,0.8,1),(6006.75,3933.25,.95,2.6,1.75)]      # pink blisters laid by hand: x, y, heading of the island, length along it, width
WEDGE=[[(6004.26, 3933.37), (6005.83, 3935.57), (6002.65, 3937.84), (6001.08, 3935.64)]]      # the dark red surface between the studs of the crossing at Rocks Lane, half beside the way out (Mapillary 1520738213105339)
NOGIVE=[(2062.4,3857.2,4.),(-813,-2760.5,9.)]      # no give-way lines within this circle: the arm has signals, none in the photographs
FOOTDASH=[[(1257.5,2744.6),(1268.0,2748.4),(1271.3,2746.6),(1271.6,2739.5)]]      # edge of the bays before the flats in St Margarets (Commons 120595686)
LOOKLEFT=[(2063.35,3846.0),(6008.58, 3931.94),(6005.41, 3934.21)]      # 'LOOK RIGHT' as drawn by rule, but the traffic comes from the left (Mapillary 2574795579480963)
LOOKS=[(-1802.65,-2032.46,1.09,1),(-1804.02,-2035.07,-2.05,1),(6005.41,3934.21,2.52,1)]      # LOOK LEFT laid by hand: x, y, the way the reader looks
CYCLE=[(2061.96,3836.5,1.54,4.35,4.5),(-1976.8,-905.34,-1.74,5.9,4.5)]      # cycle boxes: the cars' stop line and heading, width, depth; the cyclists' line stands at the far edge (tools/net_stopback.py puts the cars' line there)
GREENBOX=CYCLE[:1]      # with pale green surfacing
BOXPOLY=[([(34.0,1712.0),(34.0,1718.6),(40.6,1721.9),(43.2,1716.6),(41.9,1711.5)],.35,2.4),      # Cross Deep / King Street (Commons 121853801)
 ([(2018.9,3796.9),(2026.6,3803.4),(2032.3,3798.0),(2024.6,3791.6)],.78,2.4)]      # Kew Road / Church Road (Commons 104809667): outline, heading, spacing
BARE=[_B,_F,*_H,_X,*_S]      # islands without yellow lines round them (photographs)
OVER+=[('LAWN',0,0,p) for p,_ in _R]          # grass up to the kerb, nobody walks there
OVER+=[('FLAGS',.28,0,[(2274.8, 3926.7), (2282.5, 3928.9), (2289.2, 3930.8), (2292.7, 3929.3), (2296.6, 3930.5), (2295.5, 3934.0), (2291.5, 3933.6), (2281.9, 3931.0), (2274.2, 3928.9)]),('ROUGH',0.,0,[(2268.6, 3923.2), (2269.7, 3923.0), (2274.5, 3924.3), (2281.2, 3926.1), (2288.9, 3928.1), (2290.3, 3928.9), (2290.2, 3930.3), (2289.2, 3930.8), (2282.5, 3928.9), (2275.8, 3927.1), (2269.0, 3925.5), (2267.9, 3924.7)])]      # Lower Mortlake Road: grass between the kerb and the footway along the gardens (air photo 2008)
OVER+=[('FLAGS',-.1,0,[(3009,4190.6),(3020,4189.7),(3034,4188.1),(3042,4187.2),(3042,4185.0),(3034,4186.0),(3020,4187.5),(3009,4188.5)]),('SOIL',0.,0,[(3009.0,4188.5),(3020,4187.5),(3034,4186.0),(3039.0,4185.4),(3038.6,4182.9),(3031.2,4182.2),(3019.7,4181.8),(3009.9,4180.3)])]      # planted wedge beside the filling station at Manor Circus (air photo 2008, Mapillary 2025)
def _strip(e,a,b):
    """outline between a and b metres to the side of the drive line"""
    from shapely.geometry import LineString
    from shapely.ops import substring
    along([]); L=_D[e['line']]['line']; l=substring(LineString([(x/10,y/10) for x,y in zip(L[::2],L[1::2])]),e['from'],e['to']).simplify(.1); s=e['side']; p=list(l.offset_curve(a*s).coords) if a else list(l.coords); q=list(l.offset_curve(b*s).coords); return p+q[::-1]
OVER+=[(k,0.,0,_strip(e,a,b)) for e in _r['strips'] for k,a,b in(('TARMAC',0.,e['paved']),('FLAGS',e['paved'],e['slabs']))]
# ground held up by a low wall: outline (the middle of the wall), height in cm above the road, surface. Manor Circus: a bed behind pale rubble stone; Richmond Circus: lawn under trees behind weathered brick (photos 2025; heights and the wall's line on the east side are estimates)
RAISED=[([(2922.4, 4191.9), (2923.3, 4190.7), (2924.0, 4189.3), (2924.5, 4187.9), (2924.6, 4186.3), (2924.5, 4184.6), (2924.1, 4182.9), (2923.4, 4181.2), (2922.4, 4179.7), (2921.2, 4178.3), (2919.8, 4177.1), (2918.3, 4176.1), (2916.6, 4175.4), (2914.9, 4175.0), (2913.2, 4174.9), (2911.6, 4175.0), (2910.2, 4175.5), (2908.8, 4176.2), (2907.6, 4177.1), (2906.7, 4178.3), (2906.0, 4179.7), (2905.5, 4181.1), (2905.4, 4182.7), (2905.5, 4184.4), (2905.9, 4186.1), (2906.6, 4187.8), (2907.6, 4189.3), (2908.8, 4190.7), (2910.2, 4191.9), (2911.7, 4192.9), (2913.4, 4193.6), (2915.1, 4194.0), (2916.8, 4194.1), (2918.4, 4194.0), (2919.8, 4193.5), (2921.2, 4192.8)],45,'ROUGH'),
 ([(2071.4, 3876.6), (2080.9, 3879.5), (2088.8, 3880.6), (2100.1, 3882.9), (2140.1, 3889.0), (2146.8, 3890.3), (2157.0, 3890.8), (2159.6, 3888.6), (2160.4, 3884.0), (2160.2, 3882.8), (2158.5, 3882.6), (2131.8, 3872.6), (2132.2, 3869.8), (2099.8, 3859.3), (2094.0, 3857.1), (2085.7, 3854.2), (2079.1, 3854.1), (2073.1, 3855.9), (2068.9, 3859.1), (2066.1, 3863.9), (2065.7, 3868.3), (2066.7, 3873.0)],60,'LAWN')]
RAISED.append(([(-245.26, -342.27), (-242.96, -346.43), (-242.48, -347.58), (-242.1, -348.12), (-240.47, -346.81), (-226.15, -336.64), (-223.8, -339.94), (-238.13, -350.12), (-240.6, -352.15), (-241.61, -352.67), (-242.17, -352.78), (-242.74, -352.79), (-243.83, -352.47), (-244.31, -352.16), (-244.85, -351.63), (-245.17, -351.15), (-245.55, -350.23), (-246.11, -349.43), (-246.54, -348.32), (-247.64, -346.21), (-248.71, -344.39)],28,'SOIL'))      # the roundabout in Teddington: shrub bed up to the carriageway, no footway, edged with low stone courses (street photos 2019); height estimated
RAISED+=[([(-201.2,1037.2),(-203.6,1040.3),(-210.5,1040.6),(-210.2,1036.6),(-205.5,1034.8)],45,'SOIL'),      # Waldegrave Road, the point of the fork: shrub bed in a low wall (Mapillary 2817765628531255, 458883215910798)
 ([(1259.25,2748.0),(1270.25,2752.5),(1269.75,2753.7),(1258.75,2749.2)],45,'SOIL'),([(1273.8,2739),(1275.2,2739),(1275.2,2750),(1273.8,2750)],45,'SOIL')]      # St Margarets, before the flats: two hedge beds in low walls (Commons 120595686, air photo 2008)
OVER+=[(k,0,0,p) for p,_,k in RAISED]
# words on the road: x, y, the way the driver looks, text, height, width. Richmond Circus, photos 2025
WORDS=[(2113.1,3895.5,.13,'A307',2.8,1.7),(2114.8,3892.6,.13,'A316',2.8,1.7),(-1801.4,-2030.07,-2.05,'LOOK RIGHT',0.38,2.3),(-1805.31,-2037.56,1.09,'LOOK RIGHT',0.38,2.3),(3437.2,4258.5,-1.14,'LOADING ONLY',.38,3.1),(2061.8,3850.6,1.8,'KEEP CLEAR',1.7,4.3),(2060.8,3856.6,1.85,'KEEP CLEAR',1.7,4.3),(1946.4,3700.3,1.16,'TAXIS',1.5,1.9),(2196.2,3886.7,-2.66,'A307',2.8,1.7),(2194.6,3889.0,-2.66,'A316',2.8,1.7),(2193.2,3892.0,-2.66,'A316',2.8,1.7),
 (2128.2,3861.9,-2.78,'RICHMOND',2.8,2.5),(2127.0,3865.0,-2.78,'A316',2.8,1.7),(2125.8,3868.0,-2.78,'A316',2.8,1.7)]
# front gardens begin closer to the kerb than the usual paving: from, to, side, metres of footway behind the kerb (air photo 2008, street photos; R68-in 2456 is an estimate)
NARROW=[('33-in',1290,1512,'r',2.4),('33-in',1512,1556,'r',2.4),('33-in',1557,1572,'r',2.4),('33-in',2784,2850,'l',2.8),('33-in',3104,3127,'r',3.6),('33-in',3450,3496,'r',2.4),('33-in',3504,3542,'r',2.4),('33-in',4407,4421,'r',2.9),('33-in',4655,4697,'l',2.5),('33-in',4900,4950,'r',2.9),('33-in',5203,5219,'r',3.6),('33-in',11175,11230,'r',2.3),('33-in',11260,11279,'l',2.0),('33-in',11360,11423,'l',2.1),('33-in',11409,11462,'r',2.0),('33-in',11423,11485,'l',2.2),('33-in',11472,11520,'r',2.0),('33-in',11504,11546,'l',2.0),('33-in',11674,11709,'r',2.2),('33-in',11711,11723,'r',2.0),('33-in',11803,11830,'l',1.6),('33-in',11985,12000,'l',2.0),('33-in',13350,13446,'r',2.1),('R68-in',1784,1800,'r',2.5),('R68-in',2408,2434,'r',2.0),('R68-in',2456,2480,'l',2.6),('R68-in',2612,2904,'l',1.7),('R68-in',3656,3692,'l',2.0),('R68-in',6336,6387,'l',2.4),('R68-in',8696,8727,'l',3.0)]

# more paint laid by hand: lines as points and width; give-way triangle in Church Street, Hampton (Mapillary 894795559681147), the bay line past Duke Street (860712177857126)
B_,A_,W_=(-2049.1,-1931.6),(-2050.5,-1928.1),(.88,.33)
LINES=[([(B_[0]+W_[0],B_[1]+W_[1]),(B_[0]-W_[0],B_[1]-W_[1]),A_,(B_[0]+W_[0],B_[1]+W_[1])],.16)]
BARE.append([(6001.5,3926.5),(6004.5,3926.5),(6011.4,3937.2),(6011.0,3938.8),(6009.6,3938.9),(6001.0,3929.5)])      # the island at Rocks Lane: no red lines round it
NOCAGE=[(2327.3,3539.4,5.2)]      # mouth of Dunstable Road: the bus stop box begins beyond it (Mapillary 1370126903363605, 814354859220296)
# A second pair of arrows north of the first before Uxbridge Road: Mapillary 931502841014188; A307 and A316 before Richmond Circus: 2267594350039015; brown block footway by the superstore: 9854894154636697, 1805404120009279
# Thames Street, Hampton, west of Church Street: hatching before and behind the two islands, a 20 in the westbound lane (Commons 201224898)
from net_kerbs import THAMES_ST as _T
BARE+=_T
_tp=lambda u,v:(-2070.-u*.9952-v*.0977,-1937.87+u*.0977-v*.9952)      # u metres west, v metres to the left (south) of the middle of the road
_hw=lambda u:.5-(abs(u)-2.6)*.04
NODASH=[[_tp(*q) for q in((-9.5,-.9),(-9.5,.9),(13.5,.9),(13.5,-.9))]]
LINES+=[([_tp(-2.7,-.55),_tp(-9,-.12)],.1),([_tp(-2.7,.55),_tp(-9,.12)],.1),([_tp(2.6,-.5),_tp(13,-.1)],.1),([_tp(2.6,.5),_tp(13,.1)],.1)]
LINES+=[([_tp(u+.4,-_hw(u)),_tp(u-.4,_hw(u))],.14) for u in(-3.8,-5.6,4.2,6.2,8.2,10.2)]
ROUND=[(*_tp(-1.4,1.9),3.044)]
OVER+=[('BRICK',.3,0,[(-2090,-1930.9),(-2068.8,-1930.9),(-2068.8,-1921),(-2061.5,-1921),(-2055.5,-1930),(-2056.5,-1936.5),(-2062,-1936),(-2090,-1934)])]      # brown block paving before the white house and round the corner (Mapillary 1755547942267582, Commons 201224898)
GREYBLOCK+=[[(-2092,-1936),(-2054,-1938.5),(-2054,-1918),(-2069.5,-1918),(-2092,-1930)],[(2978,4188),(3060,4184),(3066,4174),(3150,4160),(3225,4150),(3225,4192),(3100,4205),(3040,4206),(2978,4209)]]      # brown blocks: Thames Street corner (Commons 201224898), footway and reservation by the superstore (Mapillary 9854894154636697, 689160957436160)

# Lower Richmond Road by the superstore: two lanes where the map has three (Mapillary 1805404120009279, 689160957436160, June 2025; tools/net_superstore.py)
NODASH.append([(3129.3, 4181.4), (3123.2, 4181.7), (3117.2, 4182.0), (3111.2, 4182.3), (3105.1, 4182.7), (3099.0, 4183.2), (3092.8, 4184.0), (3086.9, 4185.0), (3081.1, 4185.7), (3075.2, 4186.4), (3069.2, 4187.0), (3063.2, 4187.8), (3057.2, 4188.6), (3051.3, 4189.4), (3045.3, 4190.2), (3039.4, 4191.0), (3033.5, 4191.7), (3027.5, 4192.4), (3021.5, 4193.1), (3015.7, 4193.8), (3009.8, 4194.4), (3003.9, 4194.8), (2998.1, 4195.1), (2992.2, 4195.1), (2986.4, 4195.1), (2980.7, 4194.7), (2975.1, 4193.9), (2969.4, 4192.9), (2964.1, 4191.5), (2958.5, 4189.6), (2952.9, 4187.6), (2947.8, 4185.7), (2943.4, 4182.9), (2937.7, 4190.9), (2943.5, 4194.4), (2949.6, 4196.8), (2955.3, 4198.9), (2961.1, 4200.8), (2967.4, 4202.4), (2973.5, 4203.6), (2979.8, 4204.4), (2986.0, 4204.9), (2992.2, 4204.9), (2998.4, 4204.9), (3004.6, 4204.6), (3010.6, 4204.2), (3016.7, 4203.6), (3022.8, 4202.8), (3028.7, 4202.1), (3034.6, 4201.4), (3040.6, 4200.7), (3046.6, 4199.9), (3052.6, 4199.1), (3058.6, 4198.3), (3064.4, 4197.5), (3070.3, 4196.8), (3076.3, 4196.1), (3082.2, 4195.5), (3088.3, 4194.7), (3094.3, 4193.7), (3100.0, 4193.0), (3105.8, 4192.4), (3111.7, 4192.1), (3117.7, 4191.8), (3123.7, 4191.5), (3129.5, 4191.2)]); ONEWAYZIG.append((2947.24, 4192.49)); MIDZIG=[(2947.24, 4192.49)]
LANES+=[('R68-out',2006,2184,[([(2007,-1.7),(2163,-1.7)],4,2)])]
MARKS+=[('R68-out',2090,0,'sl'),('R68-out',2090,-3.3,'sr'),('R68-out',2108,0,'sl'),('R68-out',2108,-3.3,'sr')]
LINES+=[([(3016.2, 4194.5),(3007.0, 4195.8),(2998.2, 4196.8)],.16),([(3013.5, 4196.8),(3011.5, 4195.4)],.55),([(3008.6, 4197.2),(3006.6, 4196.0)],.55),([(3003.6, 4197.5),(3001.6, 4196.6)],.5)]      # flush wedge with bars beyond the buff strip (Mapillary 1754050631892099)
def _late(t):
    """the R68-out is 2.1 m longer since that change: what was measured along it further on keeps its place"""
    return type(t)(_late(v) if isinstance(v,(tuple,list)) else v+2.1 if isinstance(v,(int,float)) and v>2210 else v for v in t)
for _t in(FOOT,NOYELLOW,INSET,REDGAP,MIDDLE,TRACK,MARKS,LANES,BOXED,REDSTOP,HATCH,RESERVE,DRIVES): _t[:]=[_late(e) if e and e[0]=='R68-out' else e for e in _t]

# the long grass along Barn Elms, straw-coloured ground between the blades: 33-in 1,262-1,526 left (Mapillary 1574853467718503, 1064430546039627, 2815581475479375, 1953614785326236)
DRY=[[(6333.4, 5003.24), (6338.65, 4992.58), (6344.13, 4981.86), (6349.26, 4970.91), (6354.13, 4959.86), (6358.8, 4948.84), (6363.58, 4937.79), (6368.16, 4926.67), (6372.71, 4915.57), (6377.26, 4904.51), (6381.82, 4893.41), (6386.44, 4882.34), (6390.93, 4871.16), (6395.42, 4860.07), (6399.86, 4848.88), (6404.36, 4837.76), (6408.79, 4826.61), (6413.29, 4815.49), (6417.73, 4804.34), (6422.31, 4793.32), (6427.09, 4782.36), (6431.69, 4771.19), (6436.09, 4759.94), (6445.85, 4763.55), (6441.33, 4775.11), (6436.61, 4786.56), (6431.88, 4797.39), (6427.39, 4808.17), (6422.95, 4819.34), (6418.45, 4830.46), (6414.02, 4841.61), (6409.52, 4852.73), (6405.04, 4864.03), (6400.6, 4874.99), (6396.02, 4886.37), (6391.42, 4897.43), (6386.85, 4908.53), (6382.36, 4919.45), (6377.81, 4930.54), (6373.2, 4941.75), (6368.35, 4952.95), (6363.72, 4963.89), (6358.74, 4975.19), (6353.43, 4986.51), (6347.88, 4997.37), (6342.84, 5007.61)]]
# stepped kerbs: the island before Hampton Court roundabout, five courses one on the other, old brick on top (Mapillary 27700913189543444, July 2026). Outline, inset of the first step, tread, heights in cm above the road; the crossing's flat end stays out
STEPS=[([(-802.0,-2766.0),(-794.3,-2768.0),(-793.1,-2769.2),(-792.5,-2771.0),(-792.8,-2772.9),(-793.9,-2774.0),(-796.6,-2774.4),(-804.1,-2769.9)],.36,.2,(20,28,36,44))]
OVER.append(('TOWN',-.28,0,[(-808.6,-2764.1),(-801.0,-2766.2),(-803.5,-2770.5)]))
# the long island between the carriageways north of the bridge, narrow courses as on the other (Mapillary 2601345756963303, July 2026)
STEPS.append(([(-809.59, -2872.79), (-809.6, -2872.81), (-809.61, -2872.84), (-809.58, -2872.94), (-809.49, -2872.99), (-809.4, -2872.94), (-808.61, -2872.01), (-808.59, -2871.99), (-800.1, -2853.8), (-800.1, -2853.8), (-800.0, -2853.6), (-800.0, -2853.6), (-784.7, -2821.2), (-780.2, -2811.7), (-780.2, -2811.7), (-776.0, -2801.61), (-776.0, -2801.59), (-774.9, -2797.11), (-774.9, -2797.09), (-774.8, -2793.74), (-774.84, -2793.65), (-774.94, -2793.61), (-777.8, -2793.9), (-777.8, -2793.9), (-778.59, -2793.9), (-778.61, -2793.9), (-782.2, -2793.2), (-782.2, -2793.2), (-782.61, -2793.06), (-782.69, -2793.07), (-782.75, -2793.12), (-782.76, -2793.2), (-782.2, -2796.19), (-782.2, -2796.21), (-782.2, -2796.9), (-782.2, -2796.9), (-782.7, -2807.5), (-782.7, -2807.5), (-782.8, -2808.0), (-782.8, -2808.0), (-784.6, -2817.2), (-784.6, -2817.2), (-784.8, -2817.9), (-784.8, -2817.9), (-788.3, -2826.39), (-788.31, -2826.41), (-788.38, -2826.48), (-788.41, -2826.52), (-792.0, -2834.6), (-792.0, -2834.6), (-800.0, -2852.1), (-800.7, -2853.6), (-800.7, -2853.6)],.1,.11,(19,26,33,40)))
from shapely.geometry import Polygon as _P
for _o,_a,_t,_z in STEPS:
    for _i,_h in enumerate(_z):
        _g=_P(_o).buffer(-_a-_i*_t,join_style='mitre')
        for _g in getattr(_g,'geoms',[_g]):
            if _g.is_empty or _g.area<.15: continue
            _q=[(round(x,2),round(y,2)) for x,y in _g.exterior.coords[:-1]]; RAISED.append((_q,_h,'BRICK')); OVER.append(('BRICK',.5,0,_q))
    GREYBLOCK.append(_o)

# Broad Street, Teddington: grey-buff blocks on the island at the lights, hatching behind it (Mapillary 1123672751377001)
LINES+=[([(-634.2, -434.21), (-625.5, -438.1)], 0.1), ([(-634.6, -435.29), (-625.5, -438.1)], 0.1), ([(-634.13, -435.44), (-633.46, -434.53)], 0.14), ([(-632.98, -435.8), (-632.36, -435.01)], 0.14), ([(-631.83, -436.17), (-631.26, -435.5)], 0.14), ([(-630.69, -436.53), (-630.16, -435.98)], 0.14), ([(-629.54, -436.89), (-629.06, -436.47)], 0.14), ([(-628.4, -437.25), (-627.96, -436.95)], 0.14), ([(-627.25, -437.61), (-626.86, -437.43)], 0.14)]
OVER.append(('BRICK',-.32,0,[(-646.28, -428.73), (-643.54, -429.65), (-642.55, -430.12), (-641.21, -430.92), (-637.96, -432.42), (-634.58, -434.24), (-634.36, -434.5), (-634.6, -434.77), (-642.93, -432.9), (-644.77, -432.41), (-647.61, -431.5), (-648.24, -430.4), (-647.58, -429.2)])); GREYBLOCK.append([(-646.28, -428.73), (-643.54, -429.65), (-642.55, -430.12), (-641.21, -430.92), (-637.96, -432.42), (-634.58, -434.24), (-634.36, -434.5), (-634.6, -434.77), (-642.93, -432.9), (-644.77, -432.41), (-647.61, -431.5), (-648.24, -430.4), (-647.58, -429.2)])

# the filling station's exit: edge line and bars before the swept corner, double broken line across the way out (Mapillary 1805404120009279)
LINES+=[([(3049.01, 4192.84), (3045.44, 4193.32)], 0.15), ([(3047.51, 4192.94), (3048.4, 4191.31)], 0.15), ([(3046.02, 4193.14), (3046.91, 4191.51)], 0.15), ([(3045.14, 4193.31), (3044.54, 4193.39)], 0.2), ([(3044.19, 4193.44), (3043.6, 4193.51)], 0.2), ([(3043.25, 4193.56), (3042.66, 4193.64)], 0.2), ([(3042.31, 4193.69), (3041.72, 4193.77)], 0.2), ([(3041.37, 4193.81), (3040.78, 4193.89)], 0.2), ([(3044.81, 4192.75), (3044.21, 4192.83)], 0.2), ([(3043.87, 4192.87), (3043.27, 4192.95)], 0.2), ([(3042.93, 4193.0), (3042.33, 4193.08)], 0.2), ([(3041.98, 4193.12), (3041.39, 4193.2)], 0.2), ([(3041.04, 4193.25), (3040.45, 4193.33)], 0.2)]
# paving flush with the road: x, y, radius. The flat end of the stepped island, between its two zebras
FLUSH.append((-805.3,-2766.7,4.2))
# studs at zebras whose photographs show them buff or grey; red elsewhere, as the guidance has it. Hampton Court, both halves (Mapillary 27700913189543444), Waldegrave Road (Commons 164848090)
BUFFTACT=[(-808.17,-2771.33),(-802.74,-2763.13),(-206.31,1026.65)]

# Sheendale Road: the double broken line reaches the near corner (Mapillary 723895370022249)
LINES+=[([(2569.43, 4004.07), (2569.98, 4004.32)], 0.2), ([(2569.67, 4003.57), (2570.21, 4003.82)], 0.2), ([(2568.57, 4003.67), (2569.12, 4003.92)], 0.2), ([(2568.8, 4003.17), (2569.35, 4003.42)], 0.2), ([(2567.71, 4003.27), (2568.26, 4003.52)], 0.2), ([(2567.94, 4002.77), (2568.49, 4003.02)], 0.2)]

# Broad Street: right-turn arrow beside the hatching (Mapillary 1123672751377001); no lane dash on the red lines at the filling station's nose
MARKS+=[('R68-out',9823.8,-3.36,'r')]
NODASH.append([(3054.3,4191.5),(3054.3,4192.8),(3057.2,4192.8),(3057.2,4191.5)])
NOLANES+=[('R68-out',2004,2186,'b')]      # LANES paints the two lanes there
# planted strip behind the low timber rail, Lower Mortlake Road, R68-in 11,762-11,870 right (Mapillary 724114267227811, 1443530083343118)
OVER+=[('SOIL',0.,0,q) for q in [[(2424.59, 3953.49), (2436.44, 3957.42), (2448.09, 3961.4), (2459.79, 3965.4), (2471.42, 3969.29), (2483.08, 3973.21), (2484.06, 3970.27), (2472.41, 3966.36), (2460.8, 3962.47), (2449.08, 3958.46), (2437.45, 3954.48), (2425.57, 3950.55)], [(2500.56, 3979.1), (2518.39, 3985.01), (2519.37, 3982.07), (2501.52, 3976.15)]]]

# fire station, Lower Mortlake Road: a broken line and no red lines along its open front, the words right behind the yellow box (Mapillary 1759945277931581)
LINES+=[([(3158.0, 4185.98), (3157.1, 4185.93)], 0.14), ([(3156.5, 4185.89), (3155.59, 4185.84)], 0.14), ([(3154.99, 4185.8), (3154.09, 4185.75)], 0.14), ([(3153.49, 4185.72), (3152.6, 4185.67)], 0.14), ([(3152.0, 4185.63), (3151.1, 4185.58)], 0.14), ([(3150.5, 4185.55), (3149.6, 4185.49)], 0.14), ([(3149.0, 4185.46), (3148.1, 4185.41)], 0.14), ([(3147.5, 4185.37), (3146.6, 4185.32)], 0.14), ([(3146.0, 4185.29), (3145.1, 4185.24)], 0.14)]
REDGAP.append(('R68-out',1978.5,1993,'l'))

# bus stand by Manor Circus (Commons 161062573, Mapillary 739837678499495): brown blocks, tarmac footway behind; the kerb line is in net_width_data.FIRM
BAYS=[([(2823.2, 4134.6), (2825.4, 4133.2), (2827.2, 4133.2), (2829.2, 4134.1), (2847.7, 4142.95), (2851.3, 4144.9), (2857.7, 4149.2), (2862.7, 4153.2), (2861.3, 4154.9), (2860, 4153.6), (2858, 4152.1), (2856, 4151.2), (2846, 4146.2), (2834, 4140.6), (2822.6, 4135.27)],.44,5)]
FOOT+=[('R68-out',2290,2343,'l','TARMAC')]
PAVED+=[('TARMAC',0,[(2816,4130.5),(2822,4133.6),(2825.4,4133.2),(2829.2,4134.1),(2847.7,4142.95),(2851.3,4144.9),(2857.7,4149.2),(2862.7,4153.2),(2866.8,4156.2),(2871,4157.2),(2871,4152.6),(2865,4147.6),(2855,4141.0),(2848,4138.3),(2831,4130.6),(2826,4129.0),(2818,4126.6)])]

# Richmond Circus, the approach from Lower Mortlake Road: three lanes from the bus cage on, words and arrows in them (Mapillary 1391856385417537); two pairs of words in the cage (1028431126150354)
NOLANES+=[('R68-out',2951,3006,'b')]
LANES+=[('R68-out',2950,3005,[([(2950,-1.95),(2985,-1.1),(3005,-1.1)],4,2),([(2950,-4.3),(2985,-3.75),(3005,-3.9)],4,2)])]
MARKS+=[('R68-out',2983.5,.3,'bl'),('R68-out',2983.5,-2.4,'s'),('R68-out',2983.5,-5.05,'br'),('R68-out',2979,.25,'A307',2.3,1.9),('R68-out',2975.4,.2,"R'MND",2.3,2.3),('R68-out',2979,-2.55,'A316',2.3,1.9),('R68-out',2979,-5.2,'A316',2.3,1.9)]
CAGETEXT=[(2250.8,3898.6,[6.8,-10.4])]      # bus cages with their words in other places than the middle: near the pole, metres past it

# Lower Mortlake Road, south side (Mapillary 751682117195768, 4036382263315855, 737006142060557): one broad red line instead of two; a course of pale stone runs on across the mouths of the side streets and along the bus stand
SINGLERED=[('R68-out',2640,2872,'l'),('R68-out',1935,2070,'l'),('R68-out',1600,1800,'l')]
COURSE_AT=[('R68-out',2345,2900)]
COURSES=[([(2822.6, 4135.27), (2826.5, 4137.09), (2830.4, 4138.91), (2834.3, 4140.74), (2838.2, 4142.56), (2842.1, 4144.38), (2846.0, 4146.2), (2851.0, 4148.7), (2856.0, 4151.2), (2858.0, 4152.1), (2860.0, 4153.6), (2861.3, 4154.9)],.28)]
WORDS+=[(3316.0,4213.8,-1.28,'ELECTRIC VEHICLE',.34,2.5)]      # first bay in Lower Richmond Road, read from the road (Mapillary 2025)
# bay before the fire station, its line and its two end marks (Mapillary 1005267395020321, 744522504687537)
INSET.append(('R68-out',2005,2027,1.75)); REDGAP.append(('R68-out',2004.3,2027.3,'l'))
LINES+=[([(3110.55,4185.4),(3110.5,4184.6)],.1),([(3110.47,4184.1),(3110.42,4183.3)],.1),([(3132.4,4184.4),(3132.37,4183.3)],.1)]
# Hampton Court Road, bus lane towards the bridge (Mapillary, July 2026): concrete before the second pole, words, its slanting end and broken beginning
PADS=[([(-862.71, -2699.54), (-863.97, -2698.03), (-865.23, -2696.56), (-866.47, -2695.08), (-867.69, -2693.53), (-868.97, -2691.99), (-870.25, -2690.5), (-871.53, -2689.01), (-872.86, -2687.51), (-874.24, -2686.07), (-875.63, -2684.63), (-877.01, -2683.19), (-878.51, -2681.85), (-880.0, -2680.45), (-881.56, -2679.06), (-883.12, -2677.74), (-884.65, -2676.44), (-886.18, -2675.09), (-887.76, -2673.75)], [(-862.66, -2699.49), (-864.26, -2698.31), (-865.85, -2697.17), (-867.43, -2696.02), (-868.96, -2694.77), (-870.51, -2693.48), (-872.05, -2692.24), (-873.6, -2691.0), (-874.93, -2689.5), (-876.31, -2688.06), (-877.7, -2686.62), (-878.96, -2685.06), (-880.21, -2683.48), (-881.46, -2681.86), (-882.76, -2680.24), (-884.0, -2678.61), (-885.23, -2677.01), (-886.44, -2675.35), (-887.71, -2673.7)])]
WORDS+=[(-1037.14, -2540.23, -0.74, 'LANE', 1.9, 2.6), (-1034.97, -2542.22, -0.74, 'BUS', 1.9, 2.1), (-916.43, -2650.0, -0.77, 'LANE', 1.9, 2.6), (-914.27, -2652.09, -0.77, 'BUS', 1.9, 2.1), (-870.02, -2695.8, -0.8, 'LANE', 1.7, 2.3), (-868.01, -2697.95, -0.79, 'BUS', 1.7, 1.9), (-875.93, -2686.3, -0.81, 'BUS', 1.3, 1.9), (-874.26, -2688.03, -0.81, 'STOP', 1.3, 2.2)]
LINES+=[([(-832.65, -2734.64), (-828.24, -2737.3), (-822.63, -2740.07)], 0.2), ([(-1048.17, -2532.79), (-1049.53, -2531.31)], 0.15), ([(-1050.88, -2529.81), (-1052.29, -2528.31)], 0.15), ([(-1053.7, -2526.81), (-1055.09, -2525.28)], 0.15), ([(-1056.54, -2523.75), (-1057.93, -2522.28)], 0.15), ([(-1109.18, -2490.26), (-1107.7, -2487.84)], 0.1)]
NOCAGE+=[(-896.92, -2667.22, 6.5,1), (-902.93, -2661.93, 6.5,1), (-908.74, -2656.43, 6.5,1), (-914.5, -2650.89, 6.5,1)]
MARKS+=[('R68-in',827.8,-3.08,'r')]
# Hampton Court Road as on the frames of 2 July 2026: kerbs of dark grey granite; tarmac footway, by the park as dark as the road, by the houses reddish brown. TONE: (route, from, to, side, kind, width, tint), tints of tarmac read in ground_shade.js
FOOT+=[('R68-in',404,880,'r','TARMAC',19),('R68-in',404,880,'l','TARMAC',14)]
GREYKERB=[('R68-in',404,880,'r',None,19),('R68-in',404,880,'l',None,14)]
TONE=[('R68-in',404,880,'r','TARMAC',19,1),('R68-in',404,735,'l','TARMAC',14,2),('R68-in',735,880,'l','TARMAC',14,1)]
# the long grass along the fence of the park gone to straw, in patches further in; kerb line of tools/net_width_data.py, strip after the frames of July 2026
import os as _os
_f=_os.path.join(_os.path.dirname(_os.path.abspath(__file__)),'survey/ground_dry_hcr.json')
if _os.path.exists(_f): _q=[[tuple(p) for p in q] for q in _j.load(open(_f))]; PAVED+=[('ROUGH',0,q) for q in _q]; DRY+=_q
# Castelnau 118 to 122: bare earth under the belt of trees between the drives (Mapillary 1393928862803170); flats on Upper Richmond Road: planting behind the railings, with a path to the gate (37857377690573551)
OVER+=[('SOIL',0.,0,q) for q in [[(6552.4,5877.9),(6565.4,5872.3),(6564.5,5870.3),(6552.4,5875.6)],[(6552.0,5874.9),(6563.8,5869.3),(6561.9,5865.9),(6549.3,5871.5)],[(6547.1,5868.5),(6560.9,5862.6),(6559.5,5859.1),(6545.9,5864.5)],[(6545.0,5861.4),(6558.2,5855.9),(6556.8,5852.6),(6543.6,5858.3)],
    [(5726.0,3888.1),(5732.2,3888.6),(5732.3,3884.3),(5726.0,3884.5)],[(5733.5,3888.7),(5740.1,3889.3),(5740.2,3884.2),(5733.6,3884.3)]]]
RAINBOW+=[(1941.11,3678.83,-1.98,3.,-4.5,4.6)]      # the crossing at Richmond station, violet towards the town (Mapillary 807713600169013)
BUFFTACT+=[(1703.55,3171.33),(1941.11,3678.83)]      # Hill Street and the station: no red paving at the kerb (Mapillary 2813528755438357, 807713600169013)
