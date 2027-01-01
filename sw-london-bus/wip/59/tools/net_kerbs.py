"""What the real R68 streets have and the source map does not: marked parking bays, refuges and islands, the places of signals and crossings.
Read by World in net_common.py, so drives, lanes, parking, furniture and ground all see the same road.
Measured from tools/survey/street_*.json (photographs, aerials) and data/survey (OpenStreetMap). s = metres along the R68 inbound line of data/routes.json.gz, off + = left of it.
Bays lie outside the running lanes; an island pushes the lanes and the kerbs apart."""
import math,json,gzip,os
import numpy as np, shapely, shapely.ops
from shapely.geometry import LineString,Polygon,Point
from net_minis import MINIS
DEPTH=2.1                                                         # of a bay inside the kerb
def tab(t): return np.array([[float(v) for v in q.split(':')] for q in t.split()]).T
# measured on the vertical photographs (0.2 m a pixel) straightened along the line: s:metres from the line to the kerb, left and right
KERB={1:tab("""4886:3.4 4893:4.3 4910:4.2 4930:3.9 4997:3.9 5003:4.3 5009:4.9 5012:5.4 5033:5.4 5036:4 5057:4 5059:5.5 5077:5.5 5080:4 5135:3.9 5215:3.9 5240:4.2 5256:4.7 5262:4.4 5270:3.9 5282:4.4 5300:4.2 5318:4.4 5330:5.4 5342:5.2 5352:4.4 5362:5.4 5400:5.4 5412:4.4 5425:3.8
 5444:3.8 5447:5.9 5476:5.9 5479:5 5483:5.5 5496:5.5 5500:4.6 5534:4.6 5538:5.2 5570:5.3 5600:5.5 5650:5.6 5654:4.3 5700:4.3 5725:4.4 5760:5 5770:5 5774:5.9 5808:6 5815:6.3 5870:6.6 5902:6 5918:5.4 5934:6.7 5946:6.2 5960:5 6022:5.2 6040:4.6 6090:4.6 6104:4.5 6112:5 6125:4.9 6140:4 6150:3.4
 6185:3.5 6235:3.6 6262:3.8 6280:3.5 6296:4.4 6306:5 6345:5.2 6354:5.2 6357:5.6 6408:5.6 6412:4.2 6440:4 6488:4 6491:6 6511:6 6514:4.4 6536:5 6550:4.6 6565:3.6 6620:3.6 6665:3.8 6700:4.3 6760:4.2 6790:5 6805:4.2 6830:3.5 6985:3.5 7010:4 7030:4.2 7033:5.3 7155:5.3 7158:4.4
 7195:4.5 7203:4.8 7230:4.8 7245:4.6 7255:4.8 7258:5.3 7350:5.3 7353:4.6 7385:4.2 7436:4.2 7440:0 7512:0 7516:3.4 7532:5.6 7550:6.1 7590:6 7636:5.8 7648:4.4 7655:4.6 7670:5.7 7712:5.5 7726:4.3 7840:4.3 7890:4.6 7906:5.2 7975:5.4 8030:5.6 8052:6.2 8090:5.6
 8110:5.4 8126:6.2 8156:6.2 8164:5 8166:0 8210:0 8214:3.4 8232:5.3 8270:5.6 8300:5.6 8330:5 8340:5 8344:0 8392:0 8396:3.4 8408:4.6 8505:4.8 8525:5 8530:0 8676:0 8680:3.4 8695:5.9 8802:6 8835:3.4"""),
 -1:tab("""4862:3.4 4870:4.2 4930:4.2 5044:4.3 5047:5.8 5077:5.8 5082:5.5 5087:6.3 5117:6.3 5122:5.6 5160:5.6 5185:6 5226:6.3 5250:6.2 5264:5.6 5280:5.6 5288:6.4 5300:5.6 5312:6 5322:5 5335:4.7 5345:5.8 5352:6.5 5388:6.6 5396:5.4 5410:4.5 5426:3.8
 5436:3.9 5439:5.6 5470:5.6 5473:4 5534:4.2 5537:5.7 5562:5.7 5575:5.4 5590:5.3 5608:4.9 5650:4.9 5654:3.9 5700:3.7 5745:3.7 5755:4 5770:4.2 5776:4.4 5900:4.3 5916:3.9 5936:4.3 5952:5 5990:4.9 6018:4.4 6030:4.2 6070:4.5 6092:4.7 6104:3.4
 6118:3.6 6135:4.3 6205:4.6 6240:4.8 6262:5.3 6288:6.1 6308:6.2 6345:6.5 6378:6.7 6390:7 6405:6.9 6440:6 6462:4.8 6475:4.5 6510:4.4 6530:5 6552:5 6558:5.4 6561:7.6 6613:7.6 6616:5.4 6640:5 6680:4.4 6770:4.4 6790:5 6812:4.7 6835:4.5 6890:4.8 6935:4.2 6965:4.5 6985:4.7
 7060:4.7 7150:4.4 7180:4.2 7200:5.2 7232:5.2 7250:5 7345:5 7365:4.5 7384:4.4 7388:5.6 7428:5.6 7433:4.2 7436:0 7512:0 7516:3.6 7650:3.6 7690:4 7730:4 7743:3.4 7760:3.4 7772:4 7790:4 7810:3.7 8000:3.6 8045:4 8110:4.2 8126:6.3 8152:6.6 8160:6.2 8162:0 8396:0 8400:3.4 8421:3.6 8424:4.5 8501:4.5
 8505:4.4 8520:4.8 8524:0""")}
# the painted middle of the road, + left of the line (none where the ring roads take over)
MID=tab("""5035:0 5060:-.4 5140:-.6 5240:-.7 5262:0 5318:0 5332:.5 5341:.4 5349:0 5425:0 5445:-.1 5560:-.2 5600:0 5650:.3 5662:.55 5755:.6 5780:1 5945:1 5990:.7 6045:.5 6095:0
 6110:0 6135:-.4 6180:-.7 6240:-.8 6262:-1 6290:-1 6312:-.7 6322:-.2 6346:-.3 6360:-1.6 6405:-1.8 6435:-1.4 6455:-.6 6470:-.4 6530:-.3 6552:-.4 6562:-.8 6610:-.8 6640:-.6 6670:-.2 6690:0 6805:0 6830:-.5 7000:-.5 7016:-.9 7034:-1.2 7154:-1.2 7170:-.4 7200:-.4 7228:-.6 7245:-1
 7259:-1.5 7350:-1.4 7372:-.6 7388:0 7660:0 7700:-.3 7738:0 7764:0 7780:-.2 7800:-.2 8110:-.2 8140:0 8150:0 8405:0 8425:1.1 8500:1.1 8520:.3 8540:0 8680:0 8700:.5 8800:.5 8830:0""")
TWO=[(5035,8145),(8405,8830)]                                     # where that holds: one road with traffic both ways
# side (1 left, -1 right), from, to: marked bays, cars parked in line
BAYS=[(1,5012,5033),(1,5059,5077),(-1,5047,5077),(-1,5087,5112),(-1,5195,5226),(-1,5439,5470),(1,5447,5476),(1,5483,5496),(1,5539,5570),(-1,5539,5562),(-1,5577,5590),(1,5584,5598),(1,5622,5650),(-1,5609,5650),
 (-1,5779,5820),(1,5815,5901),(-1,5836,5900),(-1,5956,6015),
 (1,6357,6408),(1,6492,6510),(-1,6562,6612),(1,7034,7154),(1,7259,7317),(1,7325,7349),(-1,7388,7403),(-1,8425,8500)]      # from s 6150 on read off the straightened 2008 photograph, checked against tools/survey
# s, off, length, width, lit bollards (0 none, 1 at the near end, 2 both), keep-left sign
ISL=[(769.3,0.31,4.5,1.3,2,1),(1650,.08,5,1.4,2,1),(1933,.31,4,1.1,2,1),(2358,.21,5,1.3,2,1),      # Hampton Court Road, Church Street and High Street in Hampton: car frames of July 2026, Commons 152712312, 152725874
 (4641,0,5,1.4,2,1),(5152,-.85,5,1.2,1,0),(5189,-.95,5,1.2,2,0),(5250,-.9,8,1.3,2,1),(5284,-.5,3,1.1,2,1),(5312,-1.7,5,1.6,2,0),(5338,.35,3.6,1.2,2,1),(5386,-.8,5,1.4,2,1),(5519,.1,4,1.2,2,1),(5755,.5,4,1.2,2,1),
 (6334,0,8,1.6,2,1),(6542,0,8,1.8,2,1),(6788,0,7,1.6,2,1),(7215,-.4,5,1.6,2,1),(7459,.1,8,1.8,2,1),(7483,1.5,12,1.8,2,1)]      # 6788 inferred from the map
# side, from, to, metres from the line to the back of the paving, where it is wider than the usual footway
PAVED=[(1,5136,5160,15.),(1,5168,5232,9.8),(1,5232,5292,9.),(1,5296,5352,10.),(-1,5168,5262,8.),(-1,5284,5345,9.3),(1,5384,5420,9.),(-1,5760,5930,8.5),(1,5760,5900,8.),(1,5985,6085,5.6)]
# junctions the game had signals at and the street does not, and the reverse
NOSIG=[(-245,-360),(-2049,-1940),(-182,1038),(812,2376),(1962,3349)]
SIG=[(-398,-441,30,'Broad Street / Church Road'),(1861,3481,22,'George Street / The Square')]
# seen on photographs where the map has only "marked"
SEEN=[(-180.0,-326.0,'signal')]
def load(p):
    with gzip.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),p)) as f: return json.load(f)
# side streets: extra carriageway along a kerb (polygon) with the cars that stand there: first and last car, number
SIDE=[([(443,-120.2),(447,-119.3),(475.5,-89.9),(477,-85.3)],(449.5,-116.0),(472.6,-92.4),6)]      # Ferry Road, south-east side
# carriageway the air photo shows beyond the mapped width: the corner of Hill Street and Bridge Street; the refuge at Poulett Gardens ends at its north bollard
MORE=[[(1672.6, 3277.4), (1673.6, 3271.7), (1675.1, 3266.7), (1676.1, 3259.6), (1677.6, 3251.7), (1676.9, 3244.5), (1674.7, 3251.7), (1672.6, 3261.7), (1671.1, 3266.7), (1671.3, 3271.7)],[(37.6,1693.6),(42.4,1693.6),(42.4,1711.2),(37.6,1711.2)],
 # St Mark's Hill and Ewell Road, Surbiton: the box in the middle of the crossing is road, and the island before it is narrower than the gap between the mapped lanes
 [(2170.6,-3877.2),(2174.6,-3878.6),(2177,-3873.8),(2172.8,-3871.6)],[(2151.6,-3882.6),(2154.8,-3884.6),(2168,-3880.4),(2166.4,-3875.6)],
 # Star and Garter Hill: tip of the triangle; Richmond Road at Dukes Avenue: two lanes, where the map has one
 # Tolworth Broadway slip: nose of the dividing strip
 [(3388.6,-5802.6),(3392.6,-5802.6),(3393.6,-5812.4),(3390.6,-5812.4)],
 [(2203.4,1880.8),(2208.6,1880.2),(2207.4,1876.6),(2204.2,1873.6)],[(1608.2,5),(1615.7,5),(1615.7,-22),(1608.2,-22)]]
# refuges longer than a pair of bollards needs, drawn from the air photo: middle line, half width
LONG=[([(3712.25,4364.4),(3712.85,4376.4),(3713.0,4379.0)],.6),([(-880.6,-3041.9),(-881.7,-3046.4),(-883.05,-3052.8),(-883.9,-3057.05),(-884.3,-3060.25)],.6),([(6003.6,3928.6),(6010.4,3937.8)],1.0),([(5974.5,3916.4),(5985.5,3917.0)],.6),([(40.45,1696.9),(40.0,1704.0)],.62),([(2155.6,-3882.1),(2162.6,-3879.7)],.45)]
# pavement between the road and a forecourt, which the map runs together: Michelham Gardens stop, outbound; the corner house on Hill Street that stands forward
FILL=[[(-143.19, 983.85), (-147.89, 993.35), (-152.87, 1004.26), (-150.77, 1005.21), (-141.17, 984.95)],[(1665.9, 3262.4), (1667.55, 3258.5), (1669.45, 3254.7), (1670.05, 3251.0), (1670.45, 3247.3), (1670.9, 3243.2), (1666.1, 3243.2), (1665.1, 3255.3)]]
BROAD=[(-646.28,-428.73),(-643.54,-429.65),(-642.55,-430.12),(-641.21,-430.92),(-637.96,-432.42),(-634.58,-434.24),(-634.36,-434.5),(-634.6,-434.77),(-642.93,-432.9),(-644.77,-432.41),(-647.61,-431.5),(-648.24,-430.4),(-647.58,-429.2)]; FILL.append(BROAD); LAST=[]; LAST.append([(-652,-429.4),(-648.6,-428.6),(-647.2,-431.4),(-648.2,-432.8),(-652,-432.4)])      # Broad Street at Stanley Road: the island between the carriageways (air photo 2008, photographs 2014 and 2019); its crossing: net_broad.py
REFUGE=[(-274.7, -390.54), (-274.84, -389.93), (-274.58, -389.31), (-269.42, -384.87), (-268.77, -384.71), (-268.19, -384.93), (-268.05, -385.54), (-268.35, -386.12), (-273.5, -390.56), (-274.12, -390.76)]; FILL.append(REFUGE)      # the zebra west of the roundabout in Teddington (crossings 114 and 115): the island its middle beacons stand on (KartaView 2019, air photo 2008)
HAMPTON_RD=[[(-1310.41, -239.61), (-1312.05, -238.87), (-1312.58, -238.84), (-1312.91, -239.08), (-1312.87, -239.48), (-1312.5, -239.87), (-1310.86, -240.62)], [(-1308.95, -240.28), (-1307.31, -241.02), (-1306.94, -241.41), (-1306.9, -241.81), (-1307.23, -242.05), (-1307.77, -242.02), (-1309.41, -241.28)]]; FILL+=HAMPTON_RD      # refuge in two halves in Hampton Road just before Bushy Park Gardens, R68-in 4,217 (KartaView 2019, air photo 2008)
def _half(x,y,h,u0,u1,w,flat=None):
    """outline of a refuge along heading h, from u0 to u1 metres ahead of (x,y), w half wide, rounded at both ends unless flat (-1 or 1) names a straight one"""
    c,s=math.cos(h),math.sin(h); r=[]
    for e,d in((u1,1),(u0,-1)):
        for k in range(7):
            a=-math.pi/2+math.pi*k/6; u,v=(e-w+w*math.cos(a),w*math.sin(a)) if flat!=d else (e,w*math.copysign(1,k-3)) ; u=u if d>0 or flat==d else u0+w-w*math.cos(a); v=v*d; q=(round(x+c*u-s*v,2),round(y+s*u+c*v,2))
            if not r or q!=r[-1]: r.append(q)
    return r
THAMES_ST=[_half(-2071.5,-1937.75,3.056,-.75,.75,.5),_half(-2068.2,-1938.0,3.056,-.75,.75,.55)]; FILL+=THAMES_ST; MORE.append([(-2086,-1933.03),(-2080,-1933.1),(-2063,-1934.77),(-2059.5,-1935.6),(-2060,-1936.6),(-2086,-1934.1)])      # Thames Street, Hampton: two small islands, and half a metre more road along the north kerb (Commons 201224898); tools/net_thames.py
UXBRIDGE_RD=_half(-1993.2,-917.95,-.275,-3.7,2.0,.7); FILL.append(UXBRIDGE_RD)      # refuge in the mouth of Uxbridge Road, Hampton Hill. ESTIMATE: that it is there, and its bollard, come from a photograph (Commons 152723664); there is no air photo on disk, so place and size may be a metre out
STANLEY_RD=[_half(-883.1,-112.09,2.32,1.95,4.2,.45,-1),_half(-883.1,-112.09,2.32,-4.2,-1.95,.45,1)]; FILL+=STANLEY_RD      # the zebra in Stanley Road, Teddington, 33-in 12,921: refuge in two halves (KartaView 518618281, air photo 2008); tools/net_zebra.py moves the lines past it
CASTELNAU_GATE=[(6680.7, 6085.51), (6678.66, 6082.33), (6677.14, 6079.77), (6674.86, 6076.12), (6677.67, 6074.39), (6679.96, 6078.02), (6683.55, 6083.69)]; FILL.append(CASTELNAU_GATE)      # Castelnau, 33-in 101-112 left: a gate in a board fence with the pavement running on before it, no mouth of a road (Mapillary 2584022858719588)
import net_superstore_data as SUPER; FILL+=SUPER.FILL     # Lower Richmond Road by the superstore: the kerb further out
# The Square, Richmond: the triangle between George Street, Duke Street and The Square stands nearer to George Street than the gap between the mapped lanes (vertical photograph 2008, camera 512510940198824 of 2021)
FILL.append([(1862.82,3482.58),(1863.0,3483.1),(1868.9,3489.8),(1869.5,3489.95),(1870.8,3489.6),(1871.15,3489.1),(1871.58,3483.4),(1870.89,3482.44),(1863.1,3482.3)]); LAST.append([(1861.5,3478.5),(1861.5,3483.5),(1869,3491),(1873,3490.5),(1874.5,3483),(1875,3478),(1869,3477)])      # LAST: the gap it leaves, the widths cut it out again otherwise
MORE.append([(1879.48, 3498.15), (1880.5, 3499.92), (1882.01, 3502.67), (1883.33, 3505.46), (1884.61, 3508.27), (1885.8, 3511.03), (1886.99, 3513.79), (1888.24, 3516.57), (1889.55, 3519.34), (1890.85, 3522.15), (1892.03, 3525.01), (1890.18, 3525.78), (1888.97, 3522.99), (1887.66, 3520.24), (1886.33, 3517.53), (1884.95, 3514.84), (1883.58, 3512.17), (1882.2, 3509.51), (1880.78, 3506.84), (1879.32, 3504.18), (1877.77, 3501.57), (1876.72, 3499.85)]); FILL.append([(1879.48, 3498.15), (1880.5, 3499.92), (1882.01, 3502.67), (1883.33, 3505.46), (1884.61, 3508.27), (1885.8, 3511.03), (1886.99, 3513.79), (1888.24, 3516.57), (1889.55, 3519.34), (1890.85, 3522.15), (1892.03, 3525.01), (1894.33, 3524.06), (1893.13, 3521.12), (1891.8, 3518.27), (1890.48, 3515.44), (1889.22, 3512.64), (1888.02, 3509.88), (1886.83, 3507.12), (1885.53, 3504.27), (1884.19, 3501.44), (1882.64, 3498.64), (1881.6, 3496.83)])      # right kerb behind it, one even curve where the outlines of the mapped links left steps
import net_manor_data as MANOR; MORE+=MANOR.MORE; FILL+=MANOR.FILL     # the crossroads in Teddington
# the middle of a large roundabout as the air photo of 2008 shows it, and how much road there is round it at least: the map's ring is one narrow line
ROUNDS=[(  # Manor Circus
[(2923.1, 4192.6), (2921.7, 4193.6), (2920.2, 4194.4), (2918.6, 4194.9), (2916.8, 4195.1), (2914.9, 4194.9), (2913.1, 4194.5), (2911.3, 4193.7), (2909.6, 4192.7), (2908.1, 4191.4), (2906.8, 4189.9), (2905.8, 4188.2), (2905.0, 4186.4), (2904.6, 4184.6), (2904.4, 4182.7), (2904.6, 4180.9), (2905.1, 4179.3), (2905.9, 4177.8), (2906.9, 4176.4), (2908.3, 4175.4), (2909.8, 4174.6), (2911.4, 4174.1), (2913.2, 4173.9), (2915.1, 4174.1), (2916.9, 4174.5), (2918.7, 4175.3), (2920.4, 4176.3), (2921.9, 4177.6), (2923.2, 4179.1), (2924.2, 4180.8), (2925.0, 4182.6), (2925.4, 4184.4), (2925.6, 4186.3), (2925.4, 4188.1), (2924.9, 4189.7), (2924.1, 4191.2)],7.2),
 (  # Richmond Circus
[(2066, 3873.4), (2064.9, 3868.3), (2065.4, 3863.7), (2068.3, 3858.6), (2072.8, 3855.2), (2079, 3853.3), (2085.8, 3853.5), (2094.3, 3856.4), (2100, 3858.6), (2139.3, 3871.3), (2157.3, 3878.3), (2160.4, 3880.6), (2161.2, 3884), (2160.3, 3889), (2157.3, 3891.6), (2146.7, 3891), (2140, 3889.7), (2100, 3883.6), (2088.7, 3881.3), (2080.7, 3880.2), (2071.1, 3877.3)],7.9)]
class Survey:
    NOSIG,SIG,DEPTH=NOSIG,SIG,DEPTH
    def __init__(v,routes):
        a=np.array(routes['R68-in']['line'],float).reshape(-1,2)/10; v.L=LineString(a); n=int(v.L.length); v.P=np.array([v.L.interpolate(i).coords[0] for i in range(n+1)])
        v.ML=shapely.MultiLineString([shapely.ops.substring(v.L,*q) for q in TWO]); v.strips=[]; v.isl=[]; v.bays=[]; v.paved=[v.band(sd,[(a,d),(b,d)]) for sd,a,b,d in PAVED]
        v.bays=list(BAYS)
        for sd,(S,K) in KERB.items():
            for i in range(0,len(S)-1,6): v.strips.append(v.band(sd,list(zip(S[i:i+7],K[i:i+7]))))
        gone={d for m in MINIS for d in m['drop']}
        for s,o,l,w,lit,sign in [i for i in ISL if i[0] not in gone]+[(None,q,*q[3:]) for m in MINIS for q in m['isl']]:
            x,y,h=v.at(s,o) if s is not None else o[:3]; c,q=math.cos(h),math.sin(h); r=w/2-.02
            v.isl.append(dict(x=x,y=y,h=h,len=l,wid=w,lit=lit,sign=sign,s=s,poly=LineString([(x-c*(l/2-r),y-q*(l/2-r)),(x+c*(l/2-r),y+q*(l/2-r))]).buffer(r,quad_segs=4)))
            if s is None: continue
            for sd in(1,-1):                                      # room for a bus on either side
                e=w/2+o*sd+4.05
                if e>3.45: v.strips.append(v.band(sd,[(s-l/2-20,3.3),(s-l/2-4,e),(s+l/2+4,e),(s+l/2+20,3.3)]))
        v.side=[]
        for p,a,b,n in SIDE:
            v.strips.append(Polygon(p).buffer(0)); h=math.atan2(b[1]-a[1],b[0]-a[0]); v.side+=[(a[0]+(b[0]-a[0])*i/(n-1),a[1]+(b[1]-a[1])*i/(n-1),h) for i in range(n)]
        v.strips+=[Polygon(p).buffer(0) for p in MORE+[q for m in MINIS for q in m['more']]]
        v.strips+=[Polygon(p).buffer(w,quad_segs=8).difference(Polygon(p)) for p,w in ROUNDS]
        v.quiet=shapely.union_all([Polygon(p).buffer(2.6) for p,*_ in SIDE]); v.U=shapely.union_all([i['poly'] for i in v.isl]+[LineString(a).buffer(r,quad_segs=5) for a,r in LONG]+[Polygon(p).buffer(0) for p in FILL]); v.IT=shapely.STRtree([i['poly'] for i in v.isl])
    def kerb(v,sd,s): return float(np.interp(s,*KERB[sd]))
    def mid(v,C,h,sgn=1):
        """how far the painted middle lies to the left of points C with headings h (0 off the R68 or across it)"""
        C=np.asarray(C,float).reshape(-1,2); h=np.broadcast_to(h,len(C)); o=np.zeros(len(C)); near=shapely.distance(v.ML,shapely.points(C))<4.5
        for k in np.where(near)[0]:
            s=v.L.project(Point(C[k]),); 
            if not any(a<s<b for a,b in TWO): continue
            c=math.cos(v.at(s)[2]-h[k]); o[k]=np.interp(s,*MID)*(np.sign(c) if abs(c)>.8 else 0)
        return o
    def at(v,s,off=0.):
        """point and heading, corners of the source line eased"""
        f=lambda u:np.array([np.interp(u,np.arange(len(v.P)),v.P[:,0]),np.interp(u,np.arange(len(v.P)),v.P[:,1])]); a,b=f(s-3),f(s+3); h=math.atan2(b[1]-a[1],b[0]-a[0]); p=(f(s-1.5)+f(s)+f(s+1.5))/3; return p[0]-math.sin(h)*off,p[1]+math.cos(h)*off,h
    def band(v,sd,prof):
        S=[p[0] for p in prof]; W=[p[1] for p in prof]; u=np.unique(np.r_[S,np.arange(math.ceil(S[0]),S[-1],2.)]); e=[v.at(q,sd*np.interp(q,S,W))[:2] for q in u]; i=[v.at(q,0)[:2] for q in u]; return Polygon(e+i[::-1]).buffer(0)
    def islands(v,b):
        return [v.isl[i] for i in v.IT.query(shapely.box(*b))]
    def steer(v,C,h,o):
        """offsets o (left of travel) from a centreline C with headings h, moved over so that a vehicle keeps left of every refuge"""
        o=np.array(o,float); o+=v.mid(C,h)
        for q in v.islands((C[:,0].min()-9,C[:,1].min()-9,C[:,0].max()+9,C[:,1].max()+9)):
            c,s=math.cos(q['h']),math.sin(q['h']); dx,dy=C[:,0]-q['x'],C[:,1]-q['y']; u=dx*c+dy*s; t=-dx*s+dy*c; k=int(np.argmin(np.hypot(dx,dy)))
            if abs(u[k])>3 or abs(t[k])>6: continue
            f=1 if math.cos(h[k]-q['h'])>0 else -1; near=np.hypot(dx,dy)<q['len']/2+18; want=q['wid']/2+1.95-f*t; z=np.clip((q['len']/2+18-np.abs(u))/13,0,1)*near; z=z*z*(3-2*z); o+=np.maximum(0,want-o)*z
        return o
    def crossings(v):
        """x, y, kind of every signalled or zebra crossing mapped on or beside the road, halves of a divided road apart"""
        o=[(x,y,k) for x,y,k in SEEN]
        for c in load('data/survey/osm_r68.json.gz')['crossings']:
            if c['kind'] in('signal','zebra') and abs(c.get('off',9999))<(20 if c['kind']=='signal' else 260): o.append((c['x']/10,c['y']/10,c['kind']))
        return o
def main():
    """python3 tools/net_kerbs.py, after net_survey.py: whatever stands on the measured carriageway goes back behind its kerb"""
    import glob
    from net_common import World,load,save
    from net_drives import road,junctions
    W=World(); junctions(W); W.buildings(); Z=shapely.union_all(W.sv.strips).buffer(6); shapely.prepare(Z); n=0
    for f in sorted(glob.glob('game/data/net/t_*.json.gz')):
        d=load(f); hit=False
        for cx,cy,L in d['furn']:
            if not Z.intersects(shapely.box(cx*250,cy*250,cx*250+250,cy*250+250)) and not any(r[0]=='guardrail' for r in L): continue
            R=road(W,(cx*250-20,cy*250-20,cx*250+270,cy*250+270)); shapely.prepare(R); free=shapely.box(cx*250-19,cy*250-19,cx*250+269,cy*250+269).difference(R.buffer(.45)).difference(shapely.union_all([W._b[i] for i in W.btree.query(shapely.box(cx*250-20,cy*250-20,cx*250+270,cy*250+270))]).buffer(.15)).difference(W.sv.U.buffer(3))
            keep=[r for r in L if r[0]!='guardrail' or not R.contains(Point(r[1],r[2]).buffer(.3))]; n+=len(L)-len(keep); hit|=len(L)!=len(keep); L[:]=keep     # rails of islands that are not built
            for r in L:
                p=Point(r[1],r[2])
                if r[0] in('belisha','nameplate') or not Z.contains(p) or not R.contains(p) or W.sv.U.distance(p)<.6: continue
                q=shapely.shortest_line(p,free).coords[1]; print('  back to the kerb:',r[0],r[1],r[2],round(p.distance(Point(q)),1)); r[1],r[2]=round(q[0],2),round(q[1],2); hit=True; n+=1
        if hit: save(f,d)
    poles(W); posts(W); nudge(); print(n,'moved')
# single posts moved by hand after everything else: where from, where to
NUDGE=[('lamp',(2182.45,-3880.64),(2183.2,-3880.35))]      # Ewell Road, Surbiton: the nearside mirror of the 281 swings over it
def nudge():
    import glob
    from net_common import load,save
    for f in sorted(glob.glob('game/data/net/t_*.json.gz')):
        d=load(f); hit=False
        for *_,L in d['furn']:
            for r in L:
                for k,a,b in NUDGE:
                    if r[0]==k and math.hypot(r[1]-a[0],r[2]-a[1])<.4: r[1],r[2]=b; hit=True; print('  by hand:',k,a,b)
        if hit: save(f,d)
def posts(W):
    """lamps, signals, signs, bollards and the like that body or mirrors of a route would touch: back on to the pavement by up to 1.2 m, else away (signals stay and are listed)"""
    import glob
    from net_common import load,save
    from net_drives import swept,road,LEN,WID
    M=.42; SW=[]
    for r in load('game/data/drives.json.gz').values():
        _,Q,H=swept(r['line']); c,z=np.cos(H),np.sin(H); e=WID/2+M; g=e+.42; P=[(-LEN/2,e),(LEN/2-.4,e),(LEN/2-.2,g),(LEN/2+.6,g)]; P=P+[(a,-b) for a,b in P[::-1]]        # the mirror arms stand out ahead of the body
        SW+=list(shapely.polygons(np.stack([np.stack([Q[:,0]+c*a-z*b,Q[:,1]+z*a+c*b],1) for a,b in P],1)))
    T=shapely.STRtree(SW); n=out=0; STAY=('hatch','zebra','cover','gully','drain')
    for f in sorted(glob.glob('game/data/net/t_*.json.gz')):
        d=load(f); hit=False
        for cell in d['furn']:
            keep=[]
            for r in cell[2]:
                p=Point(r[1],r[2]); q=T.query(p.buffer(.06),'intersects') if r[0] not in STAY else []
                if len(q):
                    U=shapely.union_all([SW[i] for i in T.query(p.buffer(9),'intersects')]).buffer(.08); R=road(W,(r[1]-6,r[2]-6,r[1]+6,r[2]+6))
                    free=p.buffer(1.25).difference(U).difference(R.buffer(.15)); free=free.difference(shapely.union_all([W.btree.geometries[i] for i in W.btree.query(p.buffer(1.5),'intersects')]).buffer(.15)) if W.btree.query(p.buffer(1.5),'intersects').size else free
                    if free.is_empty:
                        if r[0] in('signal','signalped','belisha'): print('  post stays: no room',r[0],r[1],r[2])
                        else: out+=1; hit=True; print('  post taken away',r[0],r[1],r[2]); continue
                    else: a=shapely.shortest_line(p,free).coords[1]; r[1],r[2]=round(a[0],2),round(a[1],2); n+=1; hit=True
                keep.append(r)
            cell[2]=keep
        if hit: save(f,d)
    print(n,'posts moved back',out,'taken away')
def poles(W):
    """stop flags where a bus swings close: further back on the pavement, up to 1.3 m, until body and mirrors of every route pass with half a metre (the same sweep as nature_swept.py)"""
    from net_common import load,save
    from net_drives import swept,road,LEN,WID
    M=.5; SW=[]
    for r in load('game/data/drives.json.gz').values():
        _,Q,H=swept(r['line']); k=np.abs(np.gradient(np.unwrap(H))); k=np.max([np.roll(k,i) for i in range(-6,7)],0); e=WID/2+M+np.minimum(.7,9*k); c,z=np.cos(H),np.sin(H)
        P=[(-LEN/2,WID/2+M),(0,WID/2+M),(LEN/2-.4,e),(LEN/2+.5,np.maximum(e,WID/2+.58))]; P=P+[(a,-b) for a,b in P[::-1]]
        SW+=list(shapely.polygons(np.stack([np.stack([Q[:,0]+c*a-z*b,Q[:,1]+z*a+c*b],1) for a,b in P],1)))
    T=shapely.STRtree(SW); I=load('game/data/net/index.json.gz'); m=0
    for p in I['poles']:
        x,y,h=p[3],p[4],p[5]; lx,ly=-math.sin(h),math.cos(h); hit=lambda d:len(T.query(Point(p[6]+lx*d,p[7]+ly*d).buffer(.09),'intersects'))
        if not hit(0): continue
        R=road(W,(p[6]-6,p[7]-6,p[6]+6,p[7]+6)); ok=lambda d:not hit(d) and not W.btree.query(Point(p[6]+lx*d,p[7]+ly*d).buffer(.15),'intersects').size and not R.intersects(Point(p[6]+lx*d,p[7]+ly*d).buffer(.2))
        d=next((d for d in np.arange(.05,1.35,.05) if ok(d)),None); m+=d is not None; print('  stop flag',p[1],p[2],'back %.2f m'%d if d else 'stays: no room')
        if d: p[6],p[7]=round(p[6]+lx*d,2),round(p[7]+ly*d,2)
    save('game/data/net/index.json.gz',I); print(m,'stop flags moved')
if __name__=='__main__': main()
