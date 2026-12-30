"""Dimensions and anchor points shared by the bus generator and the game. Game frame: +X forward, +Y up, +Z offside; origin on the road midway between the axles.
Writes game/assets/bus/bus.json."""
import json, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'game', 'assets', 'bus')
FRONT, REAR, HALF_W, HEIGHT, WB = 5.45, -5.35, 1.275, 3.20, 5.6          # height over the roof pods
AXF, AXR, WHEEL_R, TRACK = 2.8, -2.8, .48, 1.06
FLOOR, FLOOR_R, CEIL, HEAD, CABFLOOR = .33, .56, 2.62, 2.555, .72                # HEAD: where the sloping cove panel meets the window heads
FD, CD = (3.48, 4.66), (-.92, .36)                       # front and centre door openings, x range
SEAT_L = .44                                             # cushion height above the floor it stands on
ROWS = ((-1.55, FLOOR_R), (-2.33, .70), (-3.11, .88), (-3.89, .70))   # rear rows: x, floor under the feet; the third stands on the wheel boxes
BACK = .70
EYE = (3.85, 2.05, .62); WHEEL = (4.37, 1.56, .62); WTILT, WRAD = 38, .225
P = math.pi

def seats():
    s = []
    def add(x, y, z, h, **k): s.append(dict(x=round(x, 3), y=round(y, 3), z=round(z, 3), h=h, deck=0, **k))
    # low floor: priority pairs behind the front wheel boxes, a tip-up row in the wheelchair and buggy bay; then the raised rear
    for x, zs in ((1.72, (-.98, -.53)), (.92, (-.98, -.53)), (1.72, (.53, .98))):
        for z in zs: add(x, FLOOR + SEAT_L, z, 0, **(dict(cam=1) if x == 1.72 and z < 0 else {}))      # cam: the passenger's-seat camera sits here, nobody else does
    for x in (-.1, .4, .9): add(x, FLOOR + SEAT_L, .75, P / 2, tip=1)
    for x, f in ROWS:
        for z in (-.98, -.53, .53, .98): add(x, f + SEAT_L, z, 0)
    for z in (-.96, -.48, 0, .48, .96): add(-4.62, BACK + SEAT_L, z, 0)
    return s

def spec():
    return dict(
        dims=dict(length=FRONT - REAR, width=HALF_W * 2, height=HEIGHT, wheelbase=WB, frontOverhang=FRONT - AXF, rearOverhang=AXR - REAR, wheelRadius=WHEEL_R, track=TRACK * 2, floor=FLOOR, mirrorWidth=3.05),
        anchors=dict(
            eye=EYE, wheel=WHEEL, wheelTilt=WTILT, wheelRadius=WRAD, mirrorL=(5.78, 2.02, -1.37), mirrorR=(5.78, 1.95, 1.37), mirrorSaloon=(5.03, 2.27, .02),
            doorFront=dict(x=sum(FD) / 2, y=FLOOR, z=-1.275, width=1.05), doorRear=dict(x=sum(CD) / 2, y=FLOOR, z=-1.275, width=1.15),
            readerCard=(3.98, 1.36, -.06), saloonCam=(4.95, 2.12, -.1), seatCam=dict(x=2.10, y=1.62, z=-.53, yaw=0, pitch=-.03, hfov=82), camChase=(-13.5, 4.6, 0),
            wipers=((5.44, 1.012, -.28), (5.36, 1.045, .94)),
            headlights=((5.32, .72, -.93), (5.32, .72, .93)),
            driver=dict(x=3.72, y=1.17, z=.62, h=0, floor=CABFLOOR),
            path=dict(front=[(4.07, FLOOR, -1.6), (4.07, FLOOR, -.62), (3.2, FLOOR, -.05), (1.0, FLOOR, 0), (-.9, FLOOR, 0), (-1.25, FLOOR_R, 0), (-4.2, FLOOR_R, 0)], rear=[(-.28, FLOOR, 0), (-.28, FLOOR, -1.6)]),
            seats=seats(),
            stand=[dict(x=x, y=f, z=z, h=h) for x, f, z, h in ((2.95, FLOOR, -.1, 0), (2.35, FLOOR, .02, P), (1.75, FLOOR, .05, 0), (1.35, FLOOR, .3, P / 2), (.7, FLOOR, .02, 0), (.55, FLOOR, .34, -P / 2), (.2, FLOOR, -.12, P), (0, FLOOR, .32, 0), (-.5, FLOOR, .75, -P / 2), (-.75, FLOOR, .1, 0), (-1.7, FLOOR_R, 0, 0), (-2.5, FLOOR_R, .02, P), (-3.3, FLOOR_R, -.02, 0))]))
def write():
    os.makedirs(OUT, exist_ok=True)
    json.dump(spec(), open(os.path.join(OUT, 'bus.json'), 'w'), separators=(',', ':'))
if __name__ == '__main__':
    write(); print(len(seats()), 'seats')
