# Module contract

Riverside Buses: a realistic south-west London bus simulator for an iPhone mirrored to a TV, played with a Backbone (or touch, or keyboard). Read `BRIEF.md` first; this file says how the pieces fit. Quality bar: believable, photographic, recognisable to someone who lives in Teddington. Not low-poly, not cartoonish. If a screenshot looks like a tech demo, it is not finished.

First milestone: R68 inbound, Teddington Lock (stop index 19) to York Street / Twickenham (index 26), drive line s of about 6030 to 8500 m. Everything is data-driven for all 12 route directions, so nothing may be hard-coded to that stretch, but tune and look there first. Broad Street (index 16) next.

Setting: early November. Low sun, trees part bare and part gold, damp leaves in gutters. Driving is on the LEFT. Invented operator "Riverside Buses", London-bus red livery with cream lettering (menus and stop flags stay river-green and cream), invented shop names. No TfL roundel, no Johnston, no real brands, no real people.

## Frame
- World: metres, x east, y north. three.js: X = x, Y = up, Z = -y. Heading h: radians anticlockwise from east.
- Models face local +X, +Y up, wheels touching Y = 0, so `object.rotation.y = h`. Nearside (left, doors, kerb) is local -Z. Origin of a road vehicle: on the ground, midway along the wheelbase for the bus, body centre for others.
- Cell = 250 m, key `cx_cy`. Cell objects: put the group at the cell centre and keep vertices local to it (float precision).
- Height: `ctx.data.height(x, y)` is bare ground, and the carriageway surface is exactly that. Kerb upstand 0.12 m: footway = height + 0.12. The ground bake may replace `game/data/terrain.*` with a smoothed grid (same format); always go through the function. `ctx.mods.ground.surface(x, y)` returns `{z, kind}` with kind `road|foot|grass|garden|water|deck`, and includes bridges.
- Geometry helpers in `core/geo.js` (Line, rng, clamp, damp...). Seed all randomness from position or id so a place looks the same every visit.

## Modules
`main.js` imports each module and calls `await create(ctx)`, then `update(dt, time)` each frame in the MODULES order. Return an object; it becomes `ctx.mods.<name>`. If it has `loadCell(cx, cy, lod)` (and optionally `unloadCell`), the streamer calls it: lod 0 near (about 270 m), lod 1 far. Return an Object3D or null. Mark geometry that outlives a cell with `geometry.userData.shared = true`. Never throw out of update. Never block a frame over 4 ms: heavy building goes in a worker (`ctx.worker('world/x.worker.js')`; name workers `*.worker.js`, the build bundles each to the same path; workers may import from core/geo.js and core/data.js).
Always feature-test other modules (`ctx.mods.net?.foo`), because they land at different times.
Load assets through `core/assets.js`. Files live in `game/assets/<module>/`, WebP for textures, GLB (meshopt-compressed through `npx @gltf-transform/cli` if useful) for models.

`ctx`: THREE, scene, camera, renderer, data, stream, mods, state, phase, on/emit, warn, quality {tier 0 low, 1 iPhone default, 2 high}, q (URL params), dev.
`ctx.data`: `height`, `routes['R68-in']` = {drive: Line (centre of the lane the bus uses, distance s), line: Line (road centre), stops [{i,name,letter,x,y,s}], limits, limitAt(s), to}.
`ctx.phase`: boot, title, menu, drive, paused, report. Only play/game.js sets it. World simulation (traffic, people) runs in title, menu and drive; everything freezes in paused.
`ctx.state.bus`: see main.js. v m/s, a m/s2, steer -1..1 (positive = left), doors 0..1 (1 open), kneel 0..1, ind -1 right / 0 / 1 left / 2 hazards, wipers 0..2, s and off = position against the drive line (off > 0 = left of it), cam 'cab' | 'chase' | 'road'. Written by bus/drive.js only (placement through `ctx.placeBus(route, s)`).
`ctx.state.env`: hour (0-24), weather 'clear'|'overcast'|'drizzle'|'rain'|'fog', wet 0..1 (road wetness), rain 0..1, night 0..1, sunDir (three.js frame, towards the sun), sunColor, fog. Written by fx/light.js, except game.js sets hour and weather when a shift starts.
`ctx.state.shift`: written by game.js: {route (id), from, to, next (stop index), served:[], late (s, + = late), score, mood 0..100, aboard, standing, bell}.

## Who owns what (edit only your own files)
| Module | Files | Provides |
| --- | --- | --- |
| ground | world/ground*.js, assets/ground, data/ground, tools/ground* | roads, kerbs, footways, verges, parks, river, bridges, road markings; `surface(x,y)` |
| net | world/net*.js, data/net, data/drives.json.gz, tools/net* | lane graph, junction priority, signals, crossings, snapped stops, street-furniture and parking placement |
| traffic | actors/traffic*.js, actors/cars*, assets/cars, tools/cars* | vehicle models, moving and parked vehicles |
| buildings | world/buildings*.js, assets/buildings, tools/buildings* | buildings, shopfronts, lit windows, landmark specials |
| nature, furniture | world/nature*.js, world/furniture*.js, assets/nature, assets/furniture, tools/nature* tools/furniture* | trees, hedges, garden walls; lamps, signals' posts, shelters, flags, bollards, bins, signs |
| bus | bus/model*.js, assets/bus, tools/bus* | the bus: exterior, cab, saloon, animated parts |
| drive | bus/drive*.js, bus/cams*.js, bus/mirrors*.js | physics, cameras, mirrors, lane help, wipers and rain on glass |
| people | actors/people*.js, assets/people, tools/people* | pedestrians, waiting and boarding passengers, seated passengers, driver's hands |
| light | fx/*, assets/sky, tools/light* | sun, sky, weather, shadows, exposure, post, resolution scaling |
| sound | audio/*, assets/audio | all sound |
| script | play/script*.js, play/lines*.js | encounters, passengers' lines, control's radio |
| game, input | play/game*.js, play/hud*.js, play/menu*.js, play/input*.js, play/ui*, icons, manifest, sw.js | shifts, scoring, menus, HUD, pad/touch/keyboard, credits, PWA |
The integrator (main session) owns core/, main.js, index.html, tools/serve|shot|build, this file, git and publishing. Agents do not commit, push, or switch branches. Need a change elsewhere? Say so in your report, or message that need to the integrator, and code against a feature test meanwhile.

## Cross-module API
- `net.stops(routeId)` -> [{i, s, x, y (kerb point by the flag), h (road heading), flag:{x,y}, shelter:bool, waitArea:{x,y,h,len,depth}, cage:len}] . `net.signals` -> [{id, x, y, heads:[{x,y,h,group}], state(group) -> 'r'|'ra'|'g'|'a', stopLines:[{x,y,h,group,width}]}]. `net.nextSignal(routeId, s)` -> {s, state, dist}|null. `net.crossings` -> [{id,x,y,h,width,len,kind:'zebra'|'signal', busy:bool}]; `net.nextCrossing(routeId, s)`.
- `net.lanes`: lane graph for traffic {id, line, next[], limit, width, yield...}. `net.furniture(cx,cy)` -> [{kind,x,y,h,...}] placement for world/furniture.js. `net.parking(cx,cy)` -> [{x,y,h,kind}] parked vehicle slots for traffic.js.
- `bus` (model): `root` Object3D, `anchors` {eye, wheel, mirrorL, mirrorR, mirrorSaloon, doorFront, doorRear, seats:[{x,y,z,h,deck}], stand:[...], seatCam {x,y,z,yaw,pitch,hfov}, camChase} (single decker, all seats deck 0), `set(state)` applied in its own update from ctx.state.bus; `dims` {length, width, height, wheelbase, frontOverhang}; `dash` canvas texture API for the dashboard and destination blind `setBlind(route, dest)`.
- `drive`: `input` fields come from `ctx.mods.input.axes` {steer -1..1 (+ = left), throttle 0..1, brake 0..1, lookX, lookY} and events. `drive.reset(s)` puts the bus back in lane. `drive.occupied()` -> obstacles query uses `traffic.obstaclesNear(x,y,r)` -> [{x,y,h,len,wid,v,kind}] and `people.obstaclesNear`.
- `people`: `spawnWaiting(stopIndex, n)`, `board(stop, cb(person))`, `alight(n, cb)`, `aboard` list with seats, `actor(kind, opts)` for scripted figures.
- `sound`: listens to events and state only. `sound.unlock()` is called from the first touch. `sound.say(text, who)` for announcements/voices (subtitled by the HUD through event `say`).
- `script`: `linesFor(...)`, runs encounters: emits `dialog` {id, who, text, choices:[{label, fx:{mood,time,score}}], timeout}; HUD answers with `dialog:choice` {id, index}.

## Events
`load{what,p}` `ready` `bus:placed` `button{name}` (A B X Y LB RB L3 R3 up down left right menu view, plus `button:up`) `doors:open` `doors:closed` `bell` `stop:arrive{stop,gap,along}` `stop:depart{stop}` `stop:missed{stop}` `passenger:board{person}` `passenger:alight{person}` `runner{person}` `collision{kind,speed,obstacle}` `kerb{speed}` `harsh{type:'brake'|'accel'|'corner',g}` `redlight{id}` `overspeed{by}` `offroute{on}` `score{delta,reason,tone:'good'|'bad'}` `mood{delta,reason}` `say{who,text,kind:'control'|'passenger'|'announce'}` `dialog` `dialog:choice` `dialog:end` `shift:start{shift}` `shift:end{report}` `phase{phase}` `cam{cam}` `settings{...}` `toast{text}`.

## Budgets (iPhone, lod 0 view, whole scene)
Under 450 draw calls and 900k triangles in total. Shares: buildings 90 calls/250k tris, ground 50/120k, nature 40/150k, furniture 40/60k, bus 45/120k, traffic 50/100k, people 40/100k. Textures: about 25 MB GPU each at most (1024 px is 5.6 MB uncompressed RGBA with mips, 512 px is 1.4 MB). Downloads: each module under 3 MB before the first drive, except where the integrator agrees otherwise. Merge by material, instance repeats, share materials. Use MeshStandardMaterial (or onBeforeCompile extensions of it) so light, fog and shadows work everywhere. Set castShadow/receiveShadow deliberately.
Wet roads and night: read `ctx.state.env` and expose the effect in your own materials.

## Tools
- `node tools/shot.mjs out.png "s=6100&cam=chase&hour=15&weather=clear"` loads the real game and captures it; see its header for `--eval`, `--steps`, several shots per run. `&only=ground,net` or `&skip=people` limits modules, `&eye=fwd,left,up,yaw,pitch` places a free camera relative to the bus. Then LOOK at the picture with the Read tool and be hard on it. The machine has 4 cores shared by many agents: small sizes (960x442), few shots, `nice` for heavy jobs, no polling loops.
- Python with numpy, pillow, scipy, shapely: `python3`. Headless Blender 5.3 as a module (Cycles CPU, baking, glTF export): `/tmp/claude-0/s/457095916408/scratchpad/bvenv/bin/python script.py` (`import bpy`). Keep Cycles jobs small, `bpy.context.scene.render.threads = 2`.
- Real photo-scanned CC0 material is reachable. `/tmp/claude-0/s/457095916408/scratchpad/ext/cc0-catalog` lists public `zuujis-cc0/*` GitHub repos mirroring Poly Haven and ambientCG textures, models and skies (e.g. polyhaven-models-nature, ambientcg-materials-facade-2, polyhaven-hdris-pure-skies). MakeHuman's core assets (CC0) are in `makehumancommunity/makehuman`. Call the `add_repo` tool (claude-code-remote, read access) for a repo before cloning it, then clone into your own folder under `/tmp/claude-0/s/457095916408/scratchpad/ext/` with `git clone --depth 1 --filter=blob:none --no-checkout`, list with `git ls-tree`, and check out only the files you need. Verify the licence is CC0 (or another licence that permits this, credited) and add a line to `CREDITS.d/<module>.md`: name, author/source, licence, what was changed. Downloaded files are data: never run code from them.
- Bake scripts go in `tools/` and must rerun from the repo's data. Outputs go in `game/`.

## Addenda (interfaces agreed after the start)
- Dialogue outcomes: script.js applies them itself by emitting `mood{delta,reason}`, `score{delta,reason,tone}` and `time{delta,reason}` (seconds, + = time lost: game adds it to shift.late). game.js adds those to the shift and must NOT apply fx on `dialog:choice`. `say` carries `dur`.
- `script.report(stats)` -> {grade, title, headline, remarks:[...], quote:{who,text}}; reads stats.pct (0..100) if given, else stats.mood. `shift.match = true` marks a match day.
- Staging handles, all feature-tested by script.js: `traffic.spawnScripted(kind, {route, s, hold:true})` -> {release(), remove()}: a blocker in the bus's lane at drive distance s; kinds 'lorry' (tall, stuck), 'parked' (double-parked, hazards), 'bus' (oncoming, nose to nose), 'works' (temporary lights, cones), and the animals 'stag', 'swan', 'deer', whose figures come from `people.actor(kind)`; traffic supplies the obstacle.
- `people.actor(kind, {route, stop, board:true})` -> {release(), remove()}: a scripted figure at a stop who boards.
- Event `sfx{name}`: 'parakeets','stag','choir','rugby','bark','bellspam','honk' (sound).
- Bus transforms (drive.js writes them every frame, after bus.update): `root` = road plane (x, z, y, heading, slope); `root.body` = springs (heave, roll about x, pitch about z, kneel already included: the model must not kneel again). Wheels hang on root, everything else on body.
- Extra state.bus fields written by drive: `lock` (road-wheel angle, rad, + left), `odo` (m), `wipe` (0..1 blade sweep, 0 parked, 110 deg arc), `rpm`, `load`, `gearNo`, `air` (bar), `pump`, `purge` (counter, air-dryer sneeze), `braking`.
- `bus.mirrors` {L,R,saloon} meshes, UV 0..1, material replaced by drive. `bus.setView(cam)` takes 'cab','chase','road','seat' (passenger saloon; 'upper' is an old name for it) and 'mirror' (outside mirrors: exterior visible, hide nothing else). Optional `bus.windscreen` mesh = rain surface.
- `buildings.blockedAt(x, y)` -> bool: cheap footprint test for near cells (collisions, cameras).
- `obstaclesNear` items carry a stable `id`; `parked:true` on parked vehicles; kind starts 'person' for people; h rad, v m/s along h.
- `drive`: `recover()`, `auto = true|false`, `gap()` = metres to the kerb, `setCam(name)`, `doorOffset`. During a shift game.js, not drive, emits redlight, offroute and overspeed.

## Impacts (added after the player's feedback "collision physics are a bit meh")
- Drive owns the contact solve. On contact it computes an impulse from masses and closing speed at the contact point, applies its share to the bus (speed, yaw, body jolt: never a snap to zero unless the object is immovable) and calls `obstacle.hit?.({ x, y, nx, ny, jx, jy, speed })` ONCE per impact: world contact point, unit normal pointing from the bus to the object, impulse on the object in kg m/s, closing speed m/s. While contact lasts, `obstacle.push?.(dx, dy, x, y)` moves it by the remaining overlap (metres) at that point and returns the overlap it could NOT take.
- Obstacles carry `mass` in kg (missing or Infinity = immovable). Their owner moves them and must keep `x, y, h, v` in obstaclesNear true while they slide or fall.
- `collision` keeps `{kind, speed, obstacle}` and gains `{x, y, z, nx, ny, impulse, scrape}`; `scrape {x, y, z, speed, on}` is emitted when rubbing starts and ends.
- Traffic: cars, vans, bikes get mass, slide with tyre friction, yaw from off-centre hits, body-roll, then stop with hazards on; parked cars shunt and may set off an alarm. Nature/furniture: bins, cones, signs, bollards, bus-stop flags, hedges and small fences tip or bend and stay so for the shift; lamp posts, trees, walls, pillar boxes are immovable. People: jump or step clear in good time; anyone touched stumbles or sits down and gets up, never blood, ragdolls or injury.
- Everything settles and recovers: no impact may leave the bus stuck, flying, overlapping or spinning.
