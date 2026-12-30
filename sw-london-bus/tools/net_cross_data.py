"""What stands on the roads of the R68 and the 33 where the bake guessed wrong: signalled crossings, one junction, priorities. Positions in world metres.
Evidence per line: P photograph (Mapillary, KartaView) with year, A aerial 2008 (Environment Agency: stop lines or zig-zags visible), M OpenStreetMap 2026 alone."""
# a road that is narrower than the net has it: middle line, half width between the kerbs before and now, middle of the lane before and now, lanes that go -> the lane beside them that stays
NARROW=[dict(fit='Sheen Road, Kings Road to Manor Road',half=(6.55,3.9),lane=(4.9,1.95),before=[(2493,3578),(2512,3581)],after=[(2881,3521),(2899,3521.6)],ease=(28,20),
 drop={7504:7503,7506:7505,7508:7507,7510:7509,7512:7511,7514:7513,7516:7515,7518:7517,7694:7693,7696:7695,7698:7697,7700:7699})]      # A
# name, middle of the road, slot in index crossings / signals that is reused (None = new)
PELICANS=[
 dict(name='Waldegrave Road crossing',at=(-457,621)),                                    # M A
 dict(name='Waldegrave Road crossing',at=(-489,89),cross=172,sig=102),                   # M A, stood at (-450,23)
 dict(name='George Street crossing',at=(1697,3339)),                                     # M A P2021
 dict(name='Sheen Road crossing',at=(1951,3471),sig=86,cross=144),                       # M A; slot from (2583,3577), where there is nothing: P2015 A
 dict(name='Sheen Road crossing',at=(2790,3534)),                                        # M A
 dict(name='Sheen Road crossing',at=(3226,3652),cross=175),                              # M A, was a zebra at (3279,3678)
 dict(name='Upper Richmond Road West crossing',at=(3868,3805),sig=107,cross=183),        # M; slot from (5879,3912), nothing there: P2026
 dict(name='Upper Richmond Road West crossing',at=(5223,3910)),                          # M
 dict(name='Upper Richmond Road West crossing',at=(5332,3913),cross=165,sig=98),         # M, stood at (5369,3912)
 dict(name='Rocks Lane crossing',at=(6160,4124),cross=146),                              # M, was a zebra at (6127,4085)
 dict(name='Rocks Lane crossing',at=(6477,4640),cross=140,sig=84),                       # M P2026, stood at (6439,4741)
 dict(name='Castelnau crossing',at=(6386,5314),cross=132),                               # M, was a zebra at (6371,5258)
 dict(name='Castelnau crossing',at=(6471,5626),cross=134),                               # M A P2026, was a zebra at (6465,5605)
 dict(name='Castelnau crossing',at=(6625,6003),cross=138,sig=83),                        # M A P2024, stood at (6572,5925)
 dict(name='Hammersmith Bridge crossing',at=(6745,6190),sig=106,cross=180),                 # M P2024-26; slot from (6335,4988), nothing there: P2026
 # Manor Circus gives way; lights stand only at the crossings on its arms (M P2025). At the ways out 14 to 17 m from the ring, so that a bus can wait there. Slots of the lights the ring never had
 dict(name='Manor Circus crossing, west, in',at=(2883.5,4177),sig=62,back=3.2,quiet=1),
 dict(name='Manor Circus crossing, west, out',at=(2879.5,4165.5),sig=61,back=3.0,quiet=1),
 dict(name='Manor Circus crossing, east, in',at=(2948,4190.5),sig=59,back=3.2,quiet=1),
 dict(name='Manor Circus crossing, east, out',at=(2948.5,4203),sig=60,back=3.0,quiet=1),
 dict(name='Manor Circus crossing, Manor Road',at=(2921,4148),back=3.2,quiet=1),
 dict(name='Manor Circus crossing, Sandycombe Road',at=(2915,4222),back=3.2,quiet=1),
]
ZEBRAS=[dict(at=(-1052,131)),dict(at=(-1103,399)),                                       # M A P2019: Stanley Road, stripes and beacons, were missing
 dict(at=(2553,3582)),                                                            # M A: Sheen Road by Kings Road, was missing
 dict(at=(-883,-112),cross=176,drop=104)]                                         # M A: zig-zags, no stop lines; was signalled at (-897,-97)
# Chalkers Corner: crossings and stop lines stand at the junction, not 30 m up the road (M A)
MOVES=[dict(sig=14,cross=25,at=(3714.6,4373.5),stop={6286:4.2,6287:4.2},off=(6286,6287),also=[(3711,4373.8)]),
       dict(sig=14,cross=29,at=(3705.0,4320.5),stop={6279:4.2,6280:4.2},off=(6279,6280))]
# Castelnau / Trinity Church Road (M P2024-26): group, lanes that stop, metres before the lane's end
JUNCTIONS=[dict(name='Castelnau / Trinity Church Road',at=(6694.,6110.),green=[26,13],arms=[(0,(7978,7979),.4),(0,(7717,),.4),(1,(95,),.4)])]
# one carriageway that runs on into another: nobody gives way (A); turns back round the island go
ON=[(7314,7358),(6587,6665),(6588,6666),(4505,3138),(4506,3139)]
DROP=[(7314,7360),(7360,7314)]
# cars on front drives that reach into a lane (4.2 x 1.8 m, found by the traffic tests)
DRIVES=[(451.4,-103.5),(439.4,-115.1),(498.1,-94.0),(492.6,-88.3)]
# roundabouts. give: lanes that come in and yield to the ring; ring: lanes on it, which have priority
RINGS=[dict(name='Manor Circus',give=(4156,4157,4158,6585,6586,7072,7621),ring=(3431,3432,3615,4650,6194,6580))]
# Richmond Circus keeps its lights (M A P2025; stages guessed). Per signal: green times, arms (group, {lane: point its stop line runs through}, crossing before it), ways out (lanes, stop line, crossing): group x, red while everybody at that signal is, for people on foot
CIRCUS=[dict(sig=55,green=[26,26],arms=[(0,(3405,),(2075,3852),None),(1,(251,),(2062,3841),(2062,3846))],out=[((237,238),(2045,3871.5),(2041,3872))]),
 dict(sig=56,green=[20,36],arms=[(1,(6591,6592,6593),(2183,3884),(2178,3882))],out=[((252,),(2078,3842),(2074,3840))]),
 dict(sig=57,green=[26,26],arms=[(0,(3411,3412,4140),(2146,3899),None),(1,(3674,3675),(2159,3923.4),(2159,3919))],out=[((6594,6595),(2181,3895),(2185,3894))]),
 dict(sig=58,green=[26,26],arms=[(0,(6101,),(2060,3875.6),None,(2053.5,3878.6)),(1,(7040,7041,7042),(2048.5,3885),(2053,3885))],out=[((7099,),(2143.3,3912.8),(2146,3916))])]
GIVE=[(4467,None),(4468,None)]          # the ring gives way to the A316 from the east (M: give way)
TURN=[(4467,[3407,2,1,1])]              # this lane ended there
