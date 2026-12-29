"""Dimensions and anchor points shared by the bus generator and the game. Game frame: +X forward, +Y up, +Z offside; origin on the road midway between the axles.
Writes game/assets/bus/bus.json."""
import json, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'game', 'assets', 'bus')
FRONT, REAR, HALF_W, HEIGHT, WB = 5.45, -5.35, 1.275, 4.30, 5.6
AXF, AXR, WHEEL_R, TRACK = 2.8, -2.8, .48, 1.06
FLOOR, FLOOR_R, CEIL, UFLOOR, UCEIL, CABFLOOR = .33, .56, 2.24, 2.42, 4.14, .72
FD, CD = (3.48, 4.66), (-.92, .36)                       # front and centre door openings, x range
SEAT_L, SEAT_U = .44, .43                                 # cushion height above the floor it stands on
EYE = (3.85, 2.05, .62); WHEEL = (4.37, 1.56, .62); WTILT, WRAD = 38, .225
P = math.pi

def seats():
    s = []
    def add(x, y, z, h, deck, **k): s.append(dict(x=round(x, 3), y=round(y, 3), z=round(z, 3), h=h, deck=deck, **k))
    # lower: luggage rack over the nearside front wheel, two priority pairs, a tip-up row in the wheelchair bay, then the raised rear
    for x, f in ((1.72, FLOOR), (.92, FLOOR)):
        for z in (-.98, -.53): add(x, f + SEAT_L, z, 0, 0)
    for x in (-.1, .4, .9): add(x, FLOOR + SEAT_L, .75, P / 2, 0, tip=1)
    for x in (-1.55, -2.33, -3.11, -3.89):
        for z in (-.98, -.53, .53, .98): add(x, FLOOR_R + SEAT_L + (.08 if -3.5 < x < -2 else 0), z, 0, 0)
    for z in (-.96, -.48, 0, .48, .96): add(-4.62, FLOOR_R + SEAT_L, z, 0, 0)
    for i in range(12):
        for z in (-.96, -.51): add(4.18 - i * .73, UFLOOR + SEAT_U, z, 0, 1)
    for x in [4.18] + [4.18 - i * .73 for i in range(5, 12)]:
        for z in (.51, .96): add(x, UFLOOR + SEAT_U, z, 0, 1)
    return s

def spec():
    return dict(
        dims=dict(length=FRONT - REAR, width=HALF_W * 2, height=HEIGHT, wheelbase=WB, frontOverhang=FRONT - AXF, rearOverhang=AXR - REAR, wheelRadius=WHEEL_R, track=TRACK * 2, floor=FLOOR, upperFloor=UFLOOR, mirrorWidth=3.05),
        anchors=dict(
            eye=EYE, wheel=WHEEL, wheelTilt=WTILT, wheelRadius=WRAD, mirrorL=(5.78, 2.02, -1.37), mirrorR=(5.78, 1.95, 1.37), mirrorSaloon=(5.03, 2.27, .02),
            doorFront=dict(x=sum(FD) / 2, y=FLOOR, z=-1.275, width=1.05), doorRear=dict(x=sum(CD) / 2, y=FLOOR, z=-1.275, width=1.15),
            readerCard=(3.98, 1.36, -.06), saloonCam=(4.95, 2.12, -.1), camChase=(-13.5, 4.6, 0),
            wipers=((5.44, 1.012, -.28), (5.36, 1.045, .94)),
            headlights=((5.32, .72, -.93), (5.32, .72, .93)),
            driver=dict(x=3.72, y=1.17, z=.62, h=0, floor=CABFLOOR),
            path=dict(front=[(4.07, FLOOR, -1.6), (4.07, FLOOR, -.62), (3.2, FLOOR, -.05), (1.0, FLOOR, 0), (-.9, FLOOR, 0), (-1.25, FLOOR_R, 0), (-4.2, FLOOR_R, 0)], rear=[(-.28, FLOOR, 0), (-.28, FLOOR, -1.6)],
                      stairs=[(3.2, FLOOR, -.05), (3.15, FLOOR, .75), (1.5, UFLOOR, .75), (1.0, UFLOOR, .1)]),
            seats=seats(),
            stand=[dict(x=x, y=f, z=z, h=h) for x, f, z, h in ((2.95, FLOOR, -.1, 0), (2.35, FLOOR, .02, P), (1.75, FLOOR, .05, 0), (1.35, FLOOR, .3, P / 2), (.7, FLOOR, .02, 0), (.55, FLOOR, .34, -P / 2), (.2, FLOOR, -.12, P), (0, FLOOR, .32, 0), (-.5, FLOOR, .75, -P / 2), (-.75, FLOOR, .1, 0), (-1.7, FLOOR_R, 0, 0), (-2.5, FLOOR_R, .02, P), (-3.3, FLOOR_R, -.02, 0))]))
def write():
    os.makedirs(OUT, exist_ok=True)
    json.dump(spec(), open(os.path.join(OUT, 'bus.json'), 'w'), separators=(',', ':'))
if __name__ == '__main__':
    write(); s = seats(); print(sum(a['deck'] == 0 for a in s), sum(a['deck'] == 1 for a in s))
