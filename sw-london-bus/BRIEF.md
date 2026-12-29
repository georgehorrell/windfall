# South-west London bus simulator: build brief

Status on 29 Dec 2026: map data is built and checked. No game code exists yet.

## What George asked for
- A hyper-realistic London bus simulator covering south-west London, focused on Teddington, Twickenham, Richmond, Kingston and the surrounding area.
- Drive real routes, the R68 and 33 above all.
- Funny encounters, and a rich game.
- Points for driving well, picking up passengers, following the correct route, and so on.
- Played on a big TV, shared from his iPhone, controlled with a Backbone.
- "Make a big effort. A really big effort. Swarm all over this, go absolutely ham." He is asking for parallel agents.
- Polished, high-end visuals from the first draft. Not low-poly, not cartoonish.

## First milestone: on his phone, soon
George wants to play this on his phone soon, so ship a small playable stretch before anything else and grow it from there.

1. **First playable:** R68, Teddington Lock to Twickenham, about ten stops. Drive, stop, open doors, load passengers, score, end screen. It must already look good, work with the Backbone, and work by touch alone.
2. **Publish it straight away**, then republish after each solid step. Never leave the live copy broken.
3. Then the full R68, the 33, encounters, weather, and the other routes.

The repo's live site is https://georgehorrell.github.io/windfall/, which appears to be served from the `gh-pages` branch (Voxel Quarry lives there and not on `main`). Add the game to that branch as a new `bus/` folder and change nothing else in it, so it opens at `/windfall/bus/`. Follow the `quarry/` pattern: plain files, own manifest and icons for the Home Screen, a service worker for offline play. Bump the service worker's cache version on every publish so the phone does not keep an old copy.

From the Quarry notes: a Home Screen copy only gets controller input and sound after the first touch, so open on a "tap to start" screen.

Keep the first load small. Show progress, load the cells around the depot first, and stream the rest.

## What is in data/
World frame: metres, x east, y north, flat projection. Origin and scale are in `terrain.json`. Integers are decimetres (divide by 10). All `.json.gz` files are plain gzip.

| File | Contents |
| --- | --- |
| `routes.json.gz` | 12 entries: 33, R68, 281, 65, 285, 371, each `in` and `out`. `line` is the driven path, `links` is `[distance, ±link id]` (minus = driven against the link's point order), `stops` is `[name, stop letter, x, y, distance along line]` |
| `roads.json.gz` | 9,874 links, 491 km. `[id, from node, to node, tag index, points]`. Tags carry road name, lanes, one-way, real speed limit, bridge, roundabout |
| `surface.json.gz` | True carriageway polygons `[grade, colour band, outer ring, holes...]` within 260 m of a route |
| `buildings.json.gz` | 18,696 real buildings within 110 m of a route, in 250 m cells keyed `floor(x/250)_floor(y/250)`. Each is a list of parts with base, top, roof type, rise, angle, wall finish, roof cover, storey height, tint and footprint |
| `trees.json.gz` | 7,642 council street trees with species (2016 survey; Kingston has none) |
| `terrain.i16.gz` | 20 m height grid, int16 little-endian, 0.02 m units, rows north to south; layout in `terrain.json` |

`data/preview.png` shows the coverage and a close-up of Broad Street. `tools/build_data.py` rebuilds everything; `SOURCES.md` has the inputs and required credits.

Checks already passed: no route drives the wrong way up a one-way street; all inbound lines sit within 30 m of TfL's published line for their whole length; stops are in order along every line.

### Known gaps
- **No traffic signals or crossings.** The road source drops them. Place signals where main roads meet and check the well-known ones.
- **No river, parks or railways.** The Thames can be derived from the height grid: it is a flat, low band with no roads or buildings. Bushy Park, Richmond Green, Marble Hill and Kew need hand-placed outlines.
- **Hampton Court Bridge and the station turnaround** come from the R68 line, not the road source (tag `synthetic`), so they have no surface polygon, and no buildings on the Surrey side.
- **Bus stops** sit on the pavement, so 11 of them are 21 to 42 m from the driven line. Snap the shelter to the kerb nearest the stop's distance along the line.
- **Heights and roof shapes** include estimates. Shop names are not in the data.
- **65 is cut at Kew Bridge and 285 at Hanworth.** The 33 ends at Castelnau, as the real one does.

## Design direction
- Real scale. The R68 is about 14.8 km and the 33 about 13.5 km, so offer shifts: a short hop of 5 or 6 stops, half a route, or the full run, in either direction.
- Cab view first: mirrors, wheel, dashboard, doors, wipers, passengers visible in the saloon mirror. Also a chase view and a roadside view for arrivals.
- The town must be recognisable to someone who lives there: Broad Street, Teddington Lock, Church Street and King Street, Richmond Bridge, George Street, the Kingston one-way system, Hampton Court.
- Light and weather do most of the work for realism: low winter sun, drizzle with wet-road reflections, dusk with lit shop windows, a night bus.
- Use an invented operator, livery and stop flag, and invented shop names. Do not copy the TfL roundel or typeface, or real shop brands.

## Scoring
Earn: smooth pull-away and braking, stopping close to the kerb and level with the flag, doors only when stationary, on time against the timetable, passengers served, signals obeyed, courtesy (letting people out, waiting for the runner), staying on route.
Lose: harsh braking with standing passengers, over the limit (much of this area is 20 mph), clipped kerbs and mirrors, missed stops, bell ignored, red lights, leaving the route. Going wrong should be recoverable: control talks you back.
Passenger mood is the live meter; the end screen is a driver's report with a grade.

## Encounters, starting list
Parakeets boarding at Bushy Park. A stag holding the road with total entitlement. Match day at Twickenham: 80,000 people and one Oyster query. A rower bringing an eight aboard. "Does this go to Richmond?" asked at Richmond. A man paying with a £50 note and a story. The sat-nav lorry under a low bridge. A swan on Richmond Bridge. School run double-parking with hazard lights as a legal defence. Ghost at Hampton Court who has a valid pass. Control asking you to "regulate the service" as everyone groans. Make choices matter to mood, time and score, and write enough lines that a full route never repeats.

## Technical direction
- Three.js, WebGL2, one page plus data files. Stream 250 m cells around the bus; merge by material and instance everything repeated. Target a steady 60 fps on a recent iPhone, with automatic resolution scaling.
- Controller first, via the Gamepad API standard mapping: left stick steer, right trigger accelerate, left trigger brake, A doors, B handbrake, X kneel or ramp, Y horn, bumpers indicators, right stick look, d-pad camera and wipers, menu pause. Every menu must work from the pad. Touch and keyboard as fallbacks.
- TV first: landscape, large type, nothing important near the edges. Mirroring adds delay, so steering needs gentle smoothing and lane help that can be turned off.
- Confirm on the real phone: controller input, sound with the silent switch on, and full screen from a home-screen icon.
- Sound is synthesised or openly licensed: engine under load, doors, bell, rain, chatter, stop announcements.

## Suggested split for parallel agents
Agree the module interfaces first, then: (1) world streaming and roads, (2) buildings and shopfronts, (3) bus model, cab and driving physics, (4) traffic, signals and pedestrians, (5) light, weather and performance, (6) sound, (7) encounters, passengers and script, (8) scoring, menus and controller. One integrator owns the running build and plays it end to end.

## Done means
R68 and 33 can be driven end to end in both directions with only the Backbone; streets are recognisable in screenshots; frame rate holds on the phone, installed to the Home Screen from the live site; a full run has no stuck states; credits screen shows the lines in `SOURCES.md`.
