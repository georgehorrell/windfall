"""Street furniture that photographs show at single spots: python3 tools/furniture_places.py      writes game/assets/furniture/places.json.gz, read by furniture() in game/world/net.js
Inside the circles in 'clear' the guesses of the net give way (all but the kinds in 'keep'). Items as in the net: kind, x, y, way it faces, more. Independent of the net bake, so a new net keeps it."""
import gzip,json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import ROOT
G=dict(style='dark',height=10)
PLACES={'1_-1':dict(clear=[[431,-130,27],[409,-146,9],[382.8,-170,1]],keep=['wheelie'],items=[     # the crossroads in Teddington; positions from photographs, good to one or two metres
 ['board',423.8,-126.0,.45,dict(art='arms',w=1.3,t=.95,b=.32,inset=.5,top=.12)],
 ['board',430.6,-150.1,1.05,dict(art='arts',w=1.25,t=1.25,b=1.25,inset=.0,top=.05)],['board',429.2,-150.2,2.05,dict(art='arts',w=1.25,t=1.25,b=1.25,inset=.0,top=.05)],
 ['board',427.2,-148.05,1.6,dict(art='banner',w=1.8,t=.8,b=.45,n=0)],
 ['board',398.6,-152.9,-2.34,dict(art='map',w=1.1,t=1.3,b=1.95,inset=.4)],['board',409.9,-143.0,-2.34,dict(art='cycle',w=.5,t=.5,b=2.15,n=1)],
 ['board',380.6,-171.2,-.85,dict(art='notices',w=1.35,t=.95,b=.85)],['board',429.05,-137.9,.7,dict(art='finger',text='Teddington Lock',w=.95,t=.2,b=3.0,n=0,strip=1)],
 ['lamp',428.95,-138.1,-.2,G],['lamp',434.9,-147.6,1.6,G],['lamp',438.6,-111.9,-1.2,G],['lamp',420.0,-119.2,.64,G],['lamp',411.6,-154.9,2.42,G],
 ['bollard',432.6,-135.4,.9,dict(style='lit')],['bollard',435.6,-141.2,-1.04,dict(style='lit')],['sign',426.3,-140.5,-2.34,dict(type='noentry')],
 ['cabinet',429.8,-147.9,1.57,dict(size=2)],['cabinet',423.9,-107.5,-2.5,dict(size=1)],['cabinet',415.3,-112.6,.64,dict(size=1)],['cabinet',412.6,-108.4,.64,dict(size=0)],
 ['postboxWall',433.4,-113.12,-1.55,{}],['bin',424.6,-148.4,1.9,{}],
 # the eight signal posts, several heads on one, as photographs of 2016 and 2017 show them; id and group are the net's, so the lights are too
 ['signal', 423.6, -125.2, -2.34, {'id': 0, 'group': 0, 'black': 1, 'twin': 1}],
 ['signal', 423.6, -125.2, 0.8, {'id': 0, 'group': 2, 'black': 1, 'far': True}],
 ['signal', 423.6, -125.2, 2.2, {'id': 0, 'group': 1, 'black': 1, 'far': True}],
 ['signal', 437.0, -112.8, -2.34, {'id': 0, 'group': 0, 'black': 1, 'far': True}],
 ['signal', 427.7, -113.2, 2.2, {'id': 0, 'group': 1, 'black': 1, 'twin': 1}],
 ['signal', 444.9, -120.9, 0.8, {'id': 0, 'group': 2, 'black': 1}],
 ['signal', 431.8, -135.2, 0.8, {'id': 0, 'group': 2, 'black': 1, 'far': True, 'twin': 1}],
 ['signal', 431.4, -136.7, -0.5, {'id': 0, 'group': 1, 'black': 1, 'far': True}],
 ['signal', 433.85, -138.05, 2.2, {'id': 0, 'group': 1, 'black': 1, 'far': True}],
 ['signal', 433.85, -138.05, -1.04, {'id': 0, 'group': 1, 'black': 1, 'far': True}],
 ['signal', 445.05, -135.7, -1.04, {'id': 0, 'group': 1, 'black': 1, 'twin': 1}],
 ['signal', 427.5, -146.4, -0.06, {'id': 0, 'group': 1, 'black': 1}],
 ['signalped', 423.6, -125.2, -0.75, {'id': 0, 'group': 'p', 'ph': -0.75, 'black': 1}],
 ['signalped', 423.6, -125.2, 0.95, {'id': 0, 'group': 'p', 'ph': 0.95, 'black': 1}],
 ['signalped', 437.0, -112.8, -1.0, {'id': 0, 'group': 'p', 'ph': -1.0, 'black': 1}],
 ['signalped', 427.7, -113.2, -2.6, {'id': 0, 'group': 'p', 'ph': -2.6, 'black': 1}],
 ['signalped', 444.9, -120.9, 2.3, {'id': 0, 'group': 'p', 'ph': 2.3, 'black': 1}],
 ['signalped', 431.4, -136.7, 2.4, {'id': 0, 'group': 'p', 'ph': 2.4, 'black': 1}],
 ['signalped', 431.4, -136.7, -1.5, {'id': 0, 'group': 'p', 'ph': -1.5, 'black': 1}],
 ['signalped', 433.85, -138.05, 0.4, {'id': 0, 'group': 'p', 'ph': 0.4, 'black': 1}],
 ['signalped', 445.05, -135.7, -2.7, {'id': 0, 'group': 'p', 'ph': -2.7, 'black': 1}],
 ['signalped', 427.5, -146.4, 1.65, {'id': 0, 'group': 'p', 'ph': 1.65, 'black': 1}],
 ['nameplate',429.6,-112.4,-2.1,dict(text='Manor Road',post=True,code='TW11')],['nameplate',416.8,-114.9,.64,dict(text='Manor Road',post=True,code='TW11')],['nameplate',443.9,-123.6,2.9,dict(text='Ferry Road',post=True,code='TW11')],
 ['nameplate',421.6,-131.1,-.75,dict(text='Ferry Road',post=True,code='TW11')],['nameplate',433.4,-147.9,1.3,dict(text='Kingston Road',post=True,code='TW11')]])}
# the islands of the two big roundabouts, photographs of 2025: chevrons and blue arrow facing an entry (Manor Circus: east and west seen, north and south assumed), guard rails on the triangular islands of Richmond Circus
PLACES['11_16']=dict(clear=[],keep=[],items=[
 ["board", 2922.9, 4185.4, 0.12, {"art": "turn3", "w": 2.16, "t": 1.32, "b": 1.45, "n": 2}],["board", 2907.6, 4188.0, 2.75, {"art": "turn2", "w": 1.44, "t": 1.32, "b": 1.45, "n": 1}],["board", 2916.6, 4192.6, 1.35, {"art": "turn2", "w": 1.44, "t": 1.32, "b": 1.45, "n": 1}],
 ["board", 2913.6, 4176.4, -1.75, {"art": "turn2", "w": 1.44, "t": 1.32, "b": 1.45, "n": 1}]])
PLACES['8_15']=dict(clear=[],keep=[],items=[
 ["cabinet", 2116.61, 3907.23, -1.47, {"size": 2}],["cabinet", 2119.07, 3907.74, -1.5, {"size": 1}],["wheelie", 2118.5, 3902.7, -1.3, {"n": 1, "cols": ["black"]}],      # cabinets and a bin before the white gable, photograph of the A307
 ["board", 2068.3, 3864.9, -2.75, {"art": "turn2", "w": 1.44, "t": 1.32, "b": 1.65, "n": 1}],["guardrail", 2170.96, 3893.67, 1.27, {"len": 2.0}],
 ["guardrail", 2172.87, 3893.09, 1.27, {"len": 2.0}],["guardrail", 2174.78, 3892.5, 1.27, {"len": 2.0}],["guardrail", 2176.69, 3891.91, 1.27, {"len": 2.0}],
 ["guardrail", 2171.89, 3885.02, -1.25, {"len": 2.0}],["guardrail", 2170.16, 3886.28, -3.08, {"len": 2.0}],["guardrail", 2170.04, 3888.28, -3.08, {"len": 2.0}],
 ["guardrail", 2169.91, 3890.27, -3.08, {"len": 2.0}],["guardrail", 2169.79, 3892.27, -3.08, {"len": 2.0}],["guardrail", 2157.46, 3905.0, -1.7, {"len": 2.0}],
 ["guardrail", 2155.48, 3905.25, -1.7, {"len": 2.0}],["guardrail", 2153.5, 3905.5, -1.7, {"len": 2.0}],["guardrail", 2149.94, 3905.56, -1.5, {"len": 2.0}],
 ["guardrail", 2147.95, 3905.43, -1.5, {"len": 2.0}],["guardrail", 2142.09, 3904.57, -1.39, {"len": 2.0}],["guardrail", 2140.12, 3904.21, -1.39, {"len": 2.0}],
 ["guardrail", 2065.89, 3849.95, 0.95, {"len": 2.0}],["guardrail", 2067.51, 3848.78, 0.95, {"len": 2.0}],["guardrail", 2070.33, 3847.29, 1.27, {"len": 2.0}],
 ["guardrail", 2074.15, 3846.1, 1.27, {"len": 2.0}],["guardrail", 2076.06, 3845.5, 1.27, {"len": 2.0}],["guardrail", 2068.52, 3840.16, -1.07, {"len": 2.0}],
 ["guardrail", 2065.03, 3839.25, 3.13, {"len": 2.0}],["guardrail", 2065.05, 3841.25, 3.13, {"len": 2.0}]])
# Kew Road north of the bridge at Richmond Station: dark rail along the west kerb, photograph of February 2021 (the far end is read off the perspective)
PLACES['7_14']=dict(clear=[],keep=[],items=[
 ["cyclestand", 1934.5, 3678.6, -0.4, {"n": 3}],["cyclestand", 1936.3, 3682.8, -0.42, {"n": 3}],      # hoops outside the shops, photographs of 2021
 ["guardrail", 1938.96, 3686.05, 2.73, {"len": 2.0, "style": "black"}],["guardrail", 1939.76, 3687.88, 2.73, {"len": 2.0, "style": "black"}],["guardrail", 1940.56, 3689.71, 2.73, {"len": 2.0, "style": "black"}],
 ["guardrail", 1941.35, 3691.55, 2.73, {"len": 2.0, "style": "black"}],["guardrail", 1942.13, 3693.34, 2.74, {"len": 2.0, "style": "black"}],["guardrail", 1942.80, 3695.23, 2.74, {"len": 2.0, "style": "black"}],
 ["guardrail", 1943.46, 3697.12, 2.74, {"len": 2.0, "style": "black"}],["guardrail", 1944.13, 3699.00, 2.74, {"len": 2.0, "style": "black"}],["guardrail", 1944.80, 3700.95, 2.73, {"len": 2.0, "style": "black"}],
 ["guardrail", 1945.60, 3702.81, 2.73, {"len": 2.0, "style": "black"}],["guardrail", 1946.43, 3704.69, 2.72, {"len": 2.0, "style": "black"}],["guardrail", 1947.25, 3706.51, 2.72, {"len": 2.0, "style": "black"}],
 ["guardrail", 1948.08, 3708.34, 2.72, {"len": 2.0, "style": "black"}],["guardrail", 1948.90, 3710.16, 2.72, {"len": 2.0, "style": "black"}],["guardrail", 1949.73, 3711.98, 2.72, {"len": 2.0, "style": "black"}],
 ["guardrail", 1950.55, 3713.80, 2.72, {"len": 2.0, "style": "black"}],["guardrail", 1951.38, 3715.69, 2.71, {"len": 2.0, "style": "black"}],["guardrail", 1952.28, 3717.55, 2.70, {"len": 2.0, "style": "black"}],
 ["guardrail", 1953.18, 3719.39, 2.69, {"len": 2.0, "style": "black"}],["guardrail", 1954.15, 3721.23, 2.67, {"len": 2.0, "style": "black"}]])
# Castelnau: black posts on the line of the cycle lane, read off frames of July 2026 every 15 m between s 92 and 767 of the 33 (Mapillary, athuler), good to about two metres along the road
PLACES['26_24']=dict(clear=[],keep=[],items=[
 ["wand", 6680.10, 6086.15, -0.52, {}],["wand", 6665.22, 6062.46, -0.56, {}],["wand", 6658.81, 6052.29, -0.56, {}],["wand", 6650.77, 6039.65, -0.57, {}],
 ["wand", 6645.92, 6032.08, -0.57, {}]])
PLACES['26_23']=dict(clear=[],keep=[],items=[
 ["wand", 6584.90, 5939.43, -0.58, {}],["wand", 6571.63, 5919.42, -0.59, {}],["wand", 6566.17, 5911.00, -0.54, {}],["wand", 6555.10, 5890.81, -0.49, {}],
 ["wand", 6549.86, 5881.14, -0.50, {}],["wand", 6538.58, 5855.38, -0.36, {}],["wand", 6534.10, 5843.21, -0.36, {}],["wand", 6530.02, 5829.74, -0.28, {}],
 ["wand", 6525.84, 5815.33, -0.28, {}],["wand", 6519.30, 5792.22, -0.27, {}],["wand", 6515.79, 5779.78, -0.27, {}],["wand", 6511.92, 5766.24, -0.27, {}],
 ["wand", 6508.88, 5755.69, -0.27, {}]])
PLACES['26_22']=dict(clear=[],keep=[],items=[
 ["wand", 6507.03, 5748.97, -0.27, {}]])
PLACES['25_22']=dict(clear=[],keep=[],items=[
 ["wand", 6497.33, 5714.28, -0.28, {}],["wand", 6493.94, 5700.75, -0.28, {}],["wand", 6490.78, 5689.06, -0.25, {}],["wand", 6460.12, 5575.16, -0.23, {}],
 ["wand", 6456.05, 5560.76, -0.22, {}],["wand", 6450.39, 5540.65, -0.34, {}],["wand", 6440.12, 5502.03, -0.26, {}]])
PLACES['25_21']=dict(clear=[],keep=[],items=[
 ["wand", 6429.08, 5460.44, -0.26, {}]])
# the way into the riverside recreation ground: a dark notice board on two posts and a bin on the grass (photographs of 2025)
PLACES['1_0']=dict(clear=[],keep=[],items=[["board", 352.0, 11.5, -2.36, {"art": "park", "w": 1.3, "t": 1.0, "b": 0.95, "inset": 0.0, "top": 0.18}],["bin", 357.5, 6.6, -2.36, {}]])
# King Street, Twickenham: dark blue columns with a swan neck and a bell lantern, phone box beside the bin, lit bollard at the end of the central strip, fruit on racks round the corner at Queen's Road (Wikimedia Commons 190746612, 190746434, 172039123; good to about two metres)
PLACES['0_6']=dict(clear=[[53.1,1743.6,.5]],keep=[],items=[["lamp", 53.1, 1743.6, -0.95, {"style": "swan", "height": 10}]])
PLACES['0_7']=dict(clear=[[76.03, 1759.88, 0.5], [112.37, 1778.91, 0.5], [120.52, 1802.24, 0.5], [150.0, 1808.0, 0.5], [150.6, 1861.8, 0.5], [145.5, 1874.6, 0.5]],keep=[],items=[["lamp", 76.03, 1759.88, -0.9, {"style": "swan", "height": 10}],
 ["lamp", 112.37, 1778.91, 2.38, {"style": "swan", "height": 10}],
 ["lamp", 120.52, 1802.24, -0.68, {"style": "swan", "height": 10}],
 ["lamp", 150.0, 1808.0, 2.56, {"style": "swan", "height": 10}],
 ["lamp", 150.6, 1861.8, -0.35, {"style": "swan", "height": 10}],
 ["lamp", 145.5, 1874.6, -2.88, {"style": "swan", "height": 10}],
 ["phone", 145.8, 1807.2, 2.56, {}],
 ["bollard", 140.96, 1815.83, 2.56, {"style": "lit"}],
 ["aboard", 151.6, 1813.2, 2.6, {"bays": 1}],
 ["rack", 88.95, 1772.05, -0.75, {"bays": 0}],
 ["rack", 83.05, 1773.9, -2.43, {"bays": 0}],
 ["rack", 84.0, 1772.75, -2.43, {"bays": 0}]])
# Hill Street, Richmond: bollards where three dash-camera pictures of 2025 show them, .45 m behind the kerb; no lamp columns there; bin, plant tubs, two pavement signs (Mapillary 2813528755438357, 530838898097250, 370473401051879, alexanderar; good to .5 m along the street, a third of them to 1.5 m)
PLACES['6_12']=dict(clear=[[1699,3171,18],[1690,3196,14],[1685,3209,9.5]],keep=['signal','signalped','nameplate','bench','cyclestand','sign','parksign','speed','cabinet','postbox','phone','bin'],items=[["cabinet", 1684.3, 3202.8, 0.42, {"size": 1}],["bench", 1684.1, 3200.5, 0.42, {}],["bin", 1682.4, 3206.9, 0.42, {}],["planter", 1678.4, 3212.7, 0.43, {}],["planter", 1677.4, 3214.9, 0.45, {}],
 ["bollard", 1706.77, 3154.45, 0.43, {"style": "heritage"}],
 ["bollard", 1702.28, 3166.04, 0.43, {"style": "heritage"}],
 ["bollard", 1701.07, 3168.53, 0.43, {"style": "heritage"}],
 ["bollard", 1700.28, 3170.12, 0.43, {"style": "heritage"}],
 ["bollard", 1698.38, 3174.27, 0.43, {"style": "heritage"}],
 ["bollard", 1695.27, 3181.08, 0.43, {"style": "heritage"}],
 ["bollard", 1692.8, 3186.49, 0.43, {"style": "heritage"}],
 ["bollard", 1689.66, 3193.45, 0.43, {"style": "heritage"}],
 ["bollard", 1687.46, 3198.34, 0.43, {"style": "heritage"}],
 ["bollard", 1685.9, 3201.76, 0.43, {"style": "heritage"}],
 ["bollard", 1684.21, 3205.47, 0.43, {"style": "heritage"}],
 ["bollard", 1682.05, 3210.23, 0.43, {"style": "heritage"}],
 ["bollard", 1699.78, 3189.74, -2.72, {"style": "heritage"}],
 ["bollard", 1697.22, 3195.34, -2.72, {"style": "heritage"}],
 ["bollard", 1695.1, 3200.15, -2.72, {"style": "heritage"}],
 ["bollard", 1692.72, 3205.37, -2.72, {"style": "heritage"}],
 ["bollard", 1691.32, 3208.44, -2.72, {"style": "heritage"}],
 ["bollard", 1688.61, 3214.45, -2.72, {"style": "heritage"}],
 ["bin", 1680.0, 3214.0, 0.43, {}],
 ["planter", 1701.56, 3190.77, -2.72, {}],
 ["planter", 1701.96, 3189.91, -2.72, {}],
 ["planter", 1702.35, 3189.05, -2.72, {}],
 ["planter", 1702.75, 3188.18, -2.72, {}],
 ["planter", 1703.14, 3187.32, -2.72, {}],
 ["aboard", 1699.62, 3194.29, -1.14, {"bays": 1}],
 ["aboard", 1697.67, 3198.56, -1.14, {"bays": 0}]])
# Lower Richmond Road, south side by the parade: three black bollards and a bench (Mapillary 1915066322576294, 2025; good to a metre)
PLACES['14_17']=dict(clear=[],keep=[],items=[["bollard",3631.9,4311.0,0,{"style":"heritage"}],["bollard",3633.9,4311.5,0,{"style":"heritage"}],["bollard",3635.5,4312.0,0,{"style":"heritage"}],["bench",3640.0,4313.1,1.75,{}]])
# George Street, Richmond: litter bins, photographs of 2021, good to two metres
PLACES['6_13']=dict(clear=[],keep=[],items=[["bin", 1713.6, 3347.5, 2.24, {}]])
PLACES['7_13']=dict(clear=[],keep=[],items=[["bin", 1781.8, 3414.2, -0.91, {}],["bin", 1813.9, 3428.6, 2.26, {}]])
if __name__=='__main__':
    p=os.path.join(ROOT,'game/assets/furniture/places.json.gz')
    with open(p,'wb') as f: f.write(gzip.compress(json.dumps(PLACES,separators=(',',':')).encode(),9,mtime=0))
    print(p,os.path.getsize(p))
