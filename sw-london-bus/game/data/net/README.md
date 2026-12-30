# Road network data (module `net`)

Baked by `python3 tools/net_drives.py && python3 tools/net_bake.py`. Use it through `ctx.mods.net`, not by reading the files.
All coordinates below are metres in the world frame and headings `h` are radians anticlockwise from east. For anything that stands on the ground, **`h` is the way its front faces** (local +X), so `rotation.y = h` as for every model.

## Runtime API
- `net.stops(routeId)` -> `[{i, name, letter, s, stopS, x, y, h, flag:{x,y,h}, shelter, waitArea:{x,y,h,len,depth}, cage, key}]`. `x,y` is on the kerb line level with the flag, `h` the way the road runs. `s` is on the drive line **level with the flag**; `stopS = s - 4.3` is where the bus origin (mid wheelbase) should be so that the front door meets the flag. `waitArea` is a rectangle on the footway, centred on x,y, `len` along `h`. The same pole in several routes has the same `key` (draw it once): `net.poles(cx,cy)` lists each pole once per cell, same fields plus `routes:[...]`. Shelter: centred on waitArea, open side to the road.
- `net.signals` -> `[{id, name, x, y, heads:[{x,y,h,group,ped,far}], state(group), stopLines:[{x,y,h,group,width}]}]`. Groups `0..n-1` are vehicles, `'p'` the pedestrian phase (state `r`, `g`, or `f` = flashing/clearing). Vehicle states `r`, `ra`, `g`, `a`. `h` of a head is the way the lens faces (towards the driver); `h` of a stop line is the way traffic runs.
- `net.crossings` -> `[{id, x, y, h, width, len, kind:'zebra'|'signal', signal, busy, state()}]`. `h` is the way the ROAD runs, `width` is along the road (2.8 to 4), `len` across it, kerb to kerb. `state()` of a signal crossing is what the walking figure shows. Set `busy = true` while someone is on it or waiting (people module does this).
- `net.nextSignal(routeId, s)` -> `{s, state, dist, id, group}`, `net.nextCrossing(routeId, s)` -> `{s, dist, crossing}`; null when none within 400 m. `s` is the stop line; compare with the FRONT of the bus (origin + 5.4).
- `net.lanes` -> Map id -> lane, for the tiles loaded so far; `await net.ensure(x, y, r)` loads; `net.lanesNear(x, y, r)`; `net.laneAt(x, y, h)`.
  Lane: `{id, line:Line, next:[id...], limit (mph), width, kind:'road'|'turn', name, cls, turn:'s'|'l'|'r'|'u', yield:'none'|'give'|'oncoming'|'signal'|'ring', signal:{id,group,s}, conflicts:[id...], crossings:[{id,s}], stops:[{s,key}], left, right (neighbour lane ids), oneway, route:bool}`. Junction movements are lanes of kind `turn`, so a journey is simply a chain of `next`. `conflicts` are turn lanes whose path crosses or merges; with `yield:'give'` or `'oncoming'` let vehicles on conflicting lanes of higher `prio` go first; `'ring'` gives way to traffic already on the roundabout.
- `await net.furniture(cx, cy)` -> items below. `await net.parking(cx, cy)` -> `[{x, y, h, kind:'kerb'|'bay'|'drive', len}]`. Both return promises; cells are 250 m.
- `?netdebug` draws everything on the ground in colour.

## Furniture kinds
Every item: `{kind, x, y, h, ...}`. Everything is on the footway, clear of buildings, waiting areas and the carriageway.
| kind | extra fields | meaning |
| --- | --- | --- |
| `lamp` | `style: 'led'|'old'|'heritage'`, `height` 5 to 10 | column; `h` points to the road (the way the arm reaches) |
| `signal` | `id`, `group`, `ped` bool, `far` bool, `arm` bool | traffic signal post. `h` = lens faces this way. `ped`: also has a push-button and figure unit facing across the road. Read `net.signals[id].state(group)` |
| `signalped` | `id`, `group:'p'`, `ph` | post with a figure unit and push button only; `ph` is the way the figure faces (across the road) |
| `belisha` | `id` (crossing) | black and white post with amber globe at a zebra |
| `bollard` | `style: 'black'|'heritage'|'wood'` | |
| `guardrail` | `len` | centre of a straight run along the kerb; `h` faces the road, the run is at right angles to it |
| `bin` | | litter bin |
| `cabinet` | `size: 0|1|2` | green telecom cabinet, back to the wall |
| `postbox` | | red pillar box |
| `phone` | | phone kiosk, rare |
| `bench` | | faces `h` |
| `parksign` | `text` | small parking plate on a post, faces the road |
| `nameplate` | `text`, `post` bool, `borough`, `code` | street name plate; `post:true` on two short legs near the kerb, else low on a wall |
| `dirsign` | `lines: [[text, arrow]]`, `arrow: 'l'|'r'|'s'`, `ref`, `style: 'primary'|'local'` | direction sign facing oncoming drivers; primary = green, local = white |
| `speed` | `mph`, `small` bool | speed limit roundel; `small` = repeater |
| `sign` | `type: 'giveway'|'stop'|'noentry'|'zebra'|'bend'|'keepleft'|'oneway'|'school'` | regulatory or warning sign facing oncoming drivers |
| `wheelie` | `n` 1 to 3, `cols: ['black','blue','green'...]` | wheelie bins outside a house |
| `cyclestand` | `n` | Sheffield stands in a row along the kerb, 0.9 m apart |
| `kiosk`, `ticket`, `fingerpost`, `flagpole`, `memorial` | | one-off things from the survey; surveyed items carry `sv: 1` |

## Road cross-sections
`surface.json` polygons are centrelines widened by a width from the tags; `tools/net_common.py` has `width(tags)`, `split(tags, dir)` (lanes each way) and `laneoff(tags, dir, k)` (offset of a lane centre from the centreline), so markings, traffic and the drive line agree. Small islands (< 70 m2) inside a roundabout ring are painted mini-roundabouts that a bus may overrun. Sharp junction corners have a kerb radius of at least 3 m. `patch.json.gz` lists extra carriageway polygons `[[x_dm, y_dm, ...], ...]` where the source widths are too small for a bus to turn: **union these into the road surface**.

## Notes
- About 64 lanes run out at the edge of the mapped area (`next` is empty): remove or turn round vehicles there.
- Signals and crossings are not in the source data. They are placed by hand and by rule; timings are fixed-time (88 to 147 s cycles) with offsets along the route. Lone crossings run on demand from `crossing.busy`, with an occasional call of their own.
- Rebuild: `python3 tools/net_drives.py [route ids]`, `python3 tools/net_bake.py`, `python3 tools/net_survey.py` (lays the surveyed lamps, benches, kiosks over the guesses, removes shelters that are not there), `python3 tools/net_kerbs.py` (moves things off the measured carriageway), then `python3 tools/net_verify.py` and `node tools/net_test.mjs`. Look at it with `python3 tools/net_plot.py out.png x0 y0 x1 y1 [px] [route,...|-]`.

Mini-roundabouts: `net.minis` = `[{x, y, r, post?}]` (centre, radius of the dome, radius of a bollard standing on it). Every turn there has yield `ring` and its own points, clockwise with the dome on the right; there are no ring lanes. A turn in a tile may carry a fifth value: the points of its path in cm, first point then steps. Measured data: `tools/net_minis.py`. Order after `net_drives.py`: `net_nudge.py`, `net_manor.py`, `net_rings.py`, then `net_beside.py` and `ground_bake.py`.

`furniture(cx, cy)` applies `game/assets/furniture/places.json.gz`, what photographs show at single spots, by cell: `{"cx_cy": {"clear": [[x, y, r]], "keep": [kinds], "items": [[kind, x, y, h, {...}]]}}`. Baked furniture inside a circle goes unless its kind is kept, then the items are added. Drawing, people's obstacles and road light all see the result. Signal posts there only move what is drawn: stop lines, stages and `signals` come from the index.

Signalled roundabout (Richmond Circus): each of its lights is a junction signal with a stage for people on foot. The way out that this light feeds has a stop line and heads of group `'x'` of the same signal: red while people cross, green otherwise (`state('x')`, `wait('x')`; there is no `start` or `green` for it). Manor Circus has no lights on the ring: entries yield `ring`, and signals of kind `crossing` stand on the arms.
Last step of the bake, once on a net that has not had it: `python3 tools/net_cross.py` (after `net_rings.py` and `net_manor.py`; positions and their evidence in `tools/net_cross_data.py`), then `python3 tools/net_beside.py`.

Measured widths: `python3 tools/net_width.py` runs after `net_cross.py`, once on a net that has not had it (rows, sources and what the extra width is used for in `tools/net_width_data.py`: parked cars, hatching, cycle lane, bus bay). It moves kerbs, lanes, bus lines, stops and furniture together; where a road had a bus lane that is gone it drops that lane. The 2008 aerial is only used where no newer photograph shows the road. Afterwards: `net_beside.py`, `nature_swept.py --fix`, then `ground_bake.py` for the cells it prints.
In `net_beside.py` a line "crossed ... with" at a stop is the bus's own lane, not a second one.
