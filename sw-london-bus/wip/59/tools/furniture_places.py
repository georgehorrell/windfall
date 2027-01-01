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
PLACES['6_12']=dict(clear=[[1698.31, 3170.67, 18], [1688.22, 3195.2, 14], [1683.54, 3208.33, 9.5]],keep=["signal", "signalped", "nameplate", "bench", "cyclestand", "sign", "parksign", "speed", "cabinet", "postbox", "phone", "bin"],items=[["cabinet", 1683.82, 3202.58, 0.42, {"size": 1}],
 ["bench", 1683.88, 3200.4, 0.42, {}],
 ["bin", 1681.97, 3206.7, 0.42, {}],
 ["planter", 1678.26, 3212.64, 0.43, {}],
 ["planter", 1677.26, 3214.83, 0.45, {}],
 ["bollard", 1706.24, 3154.19, 0.43, {"style": "heritage"}],
 ["bollard", 1701.57, 3165.71, 0.43, {"style": "heritage"}],
 ["bollard", 1700.4, 3168.22, 0.43, {"style": "heritage"}],
 ["bollard", 1699.62, 3169.8, 0.43, {"style": "heritage"}],
 ["bollard", 1697.78, 3173.99, 0.43, {"style": "heritage"}],
 ["bollard", 1694.71, 3180.82, 0.43, {"style": "heritage"}],
 ["bollard", 1692.2, 3186.21, 0.43, {"style": "heritage"}],
 ["bollard", 1689.02, 3193.16, 0.43, {"style": "heritage"}],
 ["bollard", 1686.81, 3198.05, 0.43, {"style": "heritage"}],
 ["bollard", 1685.24, 3201.47, 0.43, {"style": "heritage"}],
 ["bollard", 1683.58, 3205.19, 0.43, {"style": "heritage"}],
 ["bollard", 1681.51, 3209.98, 0.43, {"style": "heritage"}],
 ["bollard", 1699.02, 3189.39, -2.72, {"style": "heritage"}],
 ["bollard", 1696.44, 3194.98, -2.72, {"style": "heritage"}],
 ["bollard", 1694.4, 3199.84, -2.72, {"style": "heritage"}],
 ["bollard", 1692.21, 3205.14, -2.72, {"style": "heritage"}],
 ["bollard", 1690.86, 3208.24, -2.72, {"style": "heritage"}],
 ["bollard", 1688.27, 3214.29, -2.72, {"style": "heritage"}],
 ["bin", 1679.55, 3213.8, 0.43, {}],
 ["planter", 1701.27, 3190.64, -2.72, {}],
 ["planter", 1701.66, 3189.78, -2.72, {}],
 ["planter", 1702.06, 3188.92, -2.72, {}],
 ["planter", 1702.47, 3188.06, -2.72, {}],
 ["planter", 1702.87, 3187.2, -2.72, {}],
 ["aboard", 1699.24, 3194.12, -1.14, {"bays": 1}],
 ["aboard", 1697.29, 3198.39, -1.14, {"bays": 0}]])
# Lower Richmond Road, south side by the parade: three black bollards and a bench (Mapillary 1915066322576294, 2025; good to a metre)
PLACES['14_17']=dict(clear=[],keep=[],items=[["bollard",3631.9,4311.0,0,{"style":"heritage"}],["bollard",3633.9,4311.5,0,{"style":"heritage"}],["bollard",3635.5,4312.0,0,{"style":"heritage"}],["bench",3640.0,4313.1,1.75,{}]])
# George Street, Richmond: litter bins, photographs of 2021, good to two metres
PLACES['6_13']=dict(clear=[],keep=[],items=[["bin", 1713.6, 3347.5, 2.24, {}]])
PLACES['7_13']=dict(clear=[],keep=[],items=[["bin", 1781.8, 3414.2, -0.91, {}],["bin", 1813.9, 3428.6, 2.26, {}]])
# Hampton Court Road, left side: cabinet and wheelie bins by the front walls (dash camera July 2026 at 913, 945, 963 and 992; good to a metre)
PLACES['-5_-10']=dict(clear=[],keep=[],items=[["cabinet", -1199.73, -2444.69, 1.03, {"size": 2}], ["wheelie", -1197.57, -2445.97, 1.04, {"n": 1, "cols": ["black"]}], ["wheelie", -1192.92, -2448.61, 1.07, {"n": 1, "cols": ["blue"]}], ["wheelie", -1185.72, -2452.5, 1.07, {"n": 1, "cols": ["green"]}], ["wheelie", -1234.35, -2417.81, 0.89, {"n": 1, "cols": ["blue"]}], ["wheelie", -1236.61, -2415.85, 0.89, {"n": 2, "cols": ["green", "green"]}], ["wheelie", -1240.95, -2412.1, 0.87, {"n": 1, "cols": ["green"]}], ["wheelie", -1248.96, -2405.21, 0.89, {"n": 1, "cols": ["black"]}]])
PLACES['-6_-10']=dict(clear=[],keep=[],items=[["wheelie", -1270.36, -2386.99, 0.89, {"n": 2, "cols": ["green", "green"]}], ["wheelie", -1272.37, -2385.29, 0.87, {"n": 1, "cols": ["blue"]}], ["wheelie", -1281.06, -2377.97, 0.89, {"n": 2, "cols": ["green", "blue"]}], ["wheelie", -1288.25, -2371.9, 0.89, {"n": 1, "cols": ["green"]}]])
# The Quadrant and Kew Road, Richmond, R68-in 11,004-11,278: tall plain dark lamp posts, no old lanterns (Mapillary, twelve photographs of 2021 between 11,001 and 11,255); where they stand is the net's
N=[[1889.5, 3542.89, -0.32], [1906.71, 3561.89, 2.86], [1901.74, 3587.4, -0.32], [1925.99, 3614.92, 2.79], [1936.67, 3641.33, 2.8], [1933.4, 3676.25, -0.36], [1946.99, 3675.27, 2.75], [1952.48, 3720.56, -0.44], [1974.06, 3725.45, 2.53], [1975.01, 3753.49, -0.64], [2005.16, 3763.61, 2.41], [2007.37, 3788.42, -0.8]]      # from 11,084 on read from solved cameras (photographs of 2021), good to 2-5 m along the road
for x,y in [[1890.26, 3542.67], [1906.29, 3561.53], [1902.36, 3587.11], [1919.77, 3605.44], [1927.9, 3628.05], [1925.92, 3652.92], [1940.71, 3690.32], [1949.8, 3712.71], [1973.9, 3725.39], [1975.23, 3752.78], [2000.63, 3761.78], [2008.06, 3787.8]]: PLACES.setdefault('%d_%d'%(x//250,y//250),dict(clear=[],keep=[],items=[]))['clear'].append([x,y,.4])
for x,y,h in N:
    PLACES.setdefault('%d_%d'%(x//250,y//250),dict(clear=[],keep=[],items=[]))['items'].append(['lamp',x,y,h,dict(style='black',height=10)])
for q in [["guardrail", 1954.92, 3723.09, 2.66, {"len": 2.0, "style": "black"}], ["guardrail", 1956.18, 3725.25, 2.66, {"len": 2.0, "style": "black"}], ["guardrail", 1957.05, 3726.72, 2.66, {"len": 2.0, "style": "black"}], ["guardrail", 1958.59, 3729.02, 2.66, {"len": 2.0, "style": "black"}], ["bin", 1958.84, 3730.32, -0.48, {}]]: PLACES.setdefault('%d_%d'%(q[1]//250,q[2]//250),dict(clear=[],keep=[],items=[]))['items'].append(q)      # the railing in Kew Road goes on to 11,202 and ends at a bin (Mapillary, 2021)
# direction signs: Cross Deep before the roundabout, 7,377 left (Mapillary 164241339395057, good to three metres along the road), and the A316 before Chalker's Corner, 12,866 on the central strip (Mapillary 1423355108693926 and 1085488840161083, June 2025)
for c,q in (('-1_3',['board',-146.4,966.9,-1.04,dict(art='roundabout',w=1.6,t=1.25,b=2.1,inset=.75,top=1.2)]),('-1_3',['board',-146.4,966.9,-1.04,dict(art='zone',w=.85,t=1.12,b=3.38,n=0)]),
 ('13_17',['board',3451.2,4272.5,-2.71,dict(art='lanes',w=2.7,t=1.55,b=1.55,inset=.35,top=.06)])): PLACES.setdefault(c,dict(clear=[],keep=[],items=[]))['items'].append(q)
# Kew Road parade: black bollards behind the kerb (Mapillary, set 12,554; good to one or two metres). Hampton Road: tall refuge post with a round arrow (KartaView 515596317). Waldegrave Road: bench before the bed (Mapillary 2817765628531255). St Margarets: bollards between the two beds (Wikimedia Commons 120595686)
for k,L in {'12_16':[['bollard', 3164.04, 4184.79, 0, {}], ['bollard', 3167.01, 4185.19, 0, {}], ['bollard', 3169.98, 4185.59, 0, {}], ['bollard', 3172.96, 4185.99, 0, {}], ['bollard', 3178.97, 4186.8, 0, {}]],
 '-6_-1':[["refugepost",-1308.54,-241.07,2.753,{}]],'-1_4':[["bench",-200.6,1039.2,.35,{}]],'5_10':[["bollard",1271.5,2751.9,0,{}],["bollard",1272.7,2750.8,0,{}]]}.items(): PLACES.setdefault(k,dict(clear=[],keep=[],items=[]))['items']+=L
# Kew Road: dark guard rail along the middle strip, Trinity Road: name boards and bollards at the corner (Mapillary, sets 12,128 and 12,554). Upper Richmond Road West: guard rail at the crossing, cabinet before the fence (Mapillary athuler, July 2026, 98 and 200).
# Hampton Court: sign board on two legs on the island (Mapillary dash camera, 402). 13,908: bench before the green boards (Panoramax)
for k,L in {'12_16':[['guardrail',3159.5,4196.04,1.7,{'len':2.0,'style':'dark'}],['guardrail',3161.48,4196.3,1.7,{'len':2.0,'style':'dark'}],['guardrail',3163.46,4196.57,1.7,{'len':2.0,'style':'dark'}],['guardrail',3165.44,4196.84,1.7,{'len':2.0,'style':'dark'}],['guardrail',3167.42,4197.1,1.7,{'len':2.0,'style':'dark'}],['guardrail',3169.41,4197.37,1.7,{'len':2.0,'style':'dark'}],['guardrail',3171.39,4197.64,1.7,{'len':2.0,'style':'dark'}],['guardrail',3173.37,4197.9,1.7,{'len':2.0,'style':'dark'}],['guardrail',3175.35,4198.17,1.7,{'len':2.0,'style':'dark'}],['guardrail',3177.36,4198.44,1.71,{'len':2.0,'style':'dark'}],['guardrail',3179.35,4198.72,1.71,{'len':2.0,'style':'dark'}],['guardrail',3181.33,4199.0,1.71,{'len':2.0,'style':'dark'}],['guardrail',3183.31,4199.28,1.71,{'len':2.0,'style':'dark'}],['guardrail',3185.29,4199.56,1.71,{'len':2.0,'style':'dark'}],['guardrail',3187.27,4199.84,1.71,{'len':2.0,'style':'dark'}],['guardrail',3189.25,4200.12,1.71,{'len':2.0,'style':'dark'}],['guardrail',3191.23,4200.4,1.71,{'len':2.0,'style':'dark'}],['guardrail',3193.21,4200.67,1.71,{'len':2.0,'style':'dark'}],['guardrail',3195.19,4200.95,1.71,{'len':2.0,'style':'dark'}],['guardrail',3197.17,4201.23,1.71,{'len':2.0,'style':'dark'}],['guardrail',3199.15,4201.51,1.71,{'len':2.0,'style':'dark'}],['guardrail',3201.13,4201.79,1.71,{'len':2.0,'style':'dark'}],['guardrail',3203.12,4202.07,1.71,{'len':2.0,'style':'dark'}],['guardrail',3205.02,4202.33,1.7,{'len':2.0,'style':'dark'}],['guardrail',3206.96,4202.56,1.69,{'len':2.0,'style':'dark'}],['guardrail',3208.95,4202.8,1.69,{'len':2.0,'style':'dark'}],['guardrail',3210.94,4203.04,1.69,{'len':2.0,'style':'dark'}],['guardrail',3212.92,4203.28,1.69,{'len':2.0,'style':'dark'}],['guardrail',3214.91,4203.51,1.69,{'len':2.0,'style':'dark'}],['guardrail',3216.89,4203.75,1.69,{'len':2.0,'style':'dark'}]],
 '26_24':[['guardrail',6627.64,6001.0,-0.58,{'len':2.0,'style':'dark'}],['cabinet',6684.04,6083.25,2.56,{'size':2,'style':'black'}]],
 '26_23':[['guardrail',6626.59,5999.42,-0.56,{'len':2.0,'style':'dark'}],['guardrail',6625.66,5997.84,-0.52,{'len':2.0,'style':'dark'}],['guardrail',6624.75,5996.2,-0.5,{'len':2.0,'style':'dark'}],['guardrail',6623.9,5994.58,-0.46,{'len':2.0,'style':'dark'}]],
 '-4_-12':[['board',-799.8,-2771.6,-0.73,{'art':'roundabout','w':1.6,'t':1.25,'b':1.9,'inset':0.3,'top':0.2}]],
 '11_16':[['nameplate',2765.19,4102.07,3.34,{'text':'Trinity Road','post':True,'code':'TW9'}],['nameplate',2749.21,4093.56,3.34,{'text':'Trinity Road','post':True,'code':'TW9'}],['bollard',2749.74,4094.59,1.98,{'style':'black'}],['bollard',2765.27,4101.22,2.02,{'style':'black'}]],
 '13_19':[['bench',3495.01,4994.96,-2.13,{}]]}.items(): PLACES.setdefault(k,dict(clear=[],keep=[],items=[]))['items']+=L
# Lower Richmond Road by the superstore: lamps with two arms, signs on the reservation, the dark lamp on the buff strip (Mapillary 1032463159038401, 1805404120009279, 689160957436160, 1754050631892099)
_q=PLACES.setdefault('12_16',dict(clear=[],keep=[],items=[])); _q['clear']+=[[3058.8,4186.4,1.2],[3008.4, 4205.9, 1.2], [3036.6, 4203.8, 1.2], [3063.6, 4198.4, 1.2], [3093.0, 4194.2, 1.2], [3123.7, 4192.6, 1.2], [3026.9, 4205.6, 1.2], [3026.0, 4194.7, 1.2]]; _q['items']+=[["lamp", 3008.4, 4205.9, 1.55, {"style": "slim", "height": 12}], ["lamp", 3008.4, 4205.9, -1.59, {"style": "slim", "height": 12}], ["lamp", 3036.6, 4203.8, 1.47, {"style": "slim", "height": 12}], ["lamp", 3036.6, 4203.8, -1.67, {"style": "slim", "height": 12}], ["lamp", 3063.6, 4198.4, 1.4, {"style": "slim", "height": 12}], ["lamp", 3063.6, 4198.4, -1.74, {"style": "slim", "height": 12}], ["lamp", 3093.0, 4194.2, 1.47, {"style": "slim", "height": 12}], ["lamp", 3093.0, 4194.2, -1.67, {"style": "slim", "height": 12}], ["lamp", 3123.7, 4192.6, 1.55, {"style": "slim", "height": 12}], ["lamp", 3123.7, 4192.6, -1.59, {"style": "slim", "height": 12}], ["board", 3036.8, 4203.8, -0.1, {"art": "ring", "w": 0.95, "t": 0.95, "b": 2.7, "n": 0, "top": 0.15}], ["board", 3036.4, 4202.2, 0.8, {"art": "left", "w": 0.9, "t": 0.9, "b": 2.85, "n": 1, "top": 0.15}], ["board", 3035.5, 4203.1, 3.04, {"art": "lights", "w": 0.8, "t": 0.8, "b": 2.5, "n": 1, "top": 0.15}], ["board", 3092.8, 4194.2, 3.04, {"art": "lights", "w": 0.8, "t": 0.8, "b": 2.6, "n": 0, "top": 0.15}], ["lamp", 3026.0, 4194.7, 1.47, {"style": "dark", "height": 12}]]
# stepped island before Hampton Court roundabout: keep-left bollard near the tip, plain lit one on the steps (Mapillary 27700913189543444)
PLACES.setdefault('-5_-11',dict(clear=[],keep=[],items=[]))['clear'].append([-1046.4,-2548.3,.5])      # no bench on the 1.3 m of footway at Hampton Lodge
PLACES['-4_-12']['items']+=[['bollard',-807.6,-2764.8,2.41,{'style':'lit'}],['bollard',-798.95,-2772.0,2.41,{'style':'lit','plain':1}]]
# Broad Street island: the dark green railing goes on towards the lit bollard (Mapillary 1123672751377001)
PLACES.setdefault('-3_-2',dict(clear=[],keep=[],items=[]))['items']+=[['guardrail',-637.63,-433.43,-1.81,{'len':2,'style':'green'}]]
PLACES.setdefault('-4_-1',dict(clear=[],keep=[],items=[]))['items'].append(['postbox',-937.39,-42.52,-2.42,{}])      # 33 at 13,010, KartaView 518618241; good to about 8 m along the road
if __name__=='__main__':
    p=os.path.join(ROOT,'game/assets/furniture/places.json.gz')
    with open(p,'wb') as f: f.write(gzip.compress(json.dumps(PLACES,separators=(',',':')).encode(),9,mtime=0))
    print(p,os.path.getsize(p))
# refit: the points above follow the kerbs of net_width_data.REFIT
