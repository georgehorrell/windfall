**Read CORRECTIONS.md first: some street_photos.json matches and roof forms are wrong.**

# Survey: what the real R68 streets contain

| File | What it is |
| --- | --- |
| `osm_r68.json.gz` | Everything mapped within 150 m of the R68 (both directions): buildings, shops by category, street furniture, trees, walls, paths, signals, listed buildings |
| `net_diffs.json` | Where the game's signals and crossings differ from the mapped ones |
| `README.md` | This file |

Made by `tools/survey_osm.py` (`fetch`, optional `overpass`, `build`; see its header). Downloads stay outside the repository.

## Use it with care
- **A mapped thing is good evidence. A missing thing is not.** Crossings, signals, bus stops, benches, post boxes, house numbers and shops are well mapped. Street lamps, hedges, garden walls, trees in gardens, building material, roof shape and phone boxes are patchy. Street cabinets and parking restrictions are practically absent. Settle doubts with a photo.
- **Real trading names are left out**, because names in the game are invented. `trade: true` marks a building whose name was dropped. Names of landmarks, listed buildings and streets remain; some listed names are also business names, so do not put them on a shopfront.
- Shop opening hours, house names and names of houseboats are left out too.

## Units and place
`osm_r68.json.gz`: decimetres in the world frame (x east, y north; `data/terrain.json` has the origin). `net_diffs.json`: metres.
- `s`: distance along the R68 **inbound line in `data/routes.json.gz`**. It is not the `s` the game shows: `game/data/drives.json.gz` is about 8 to 25 m shorter along the first stretch. `net_diffs.json` gives both (`drive_in`, `drive_out`).
- `off`: distance from that line, + = left of inbound travel, measured to the nearest point of the thing.
- `s_out`, `off_out` instead: things more than 150 m from the inbound line, placed on the outbound line.
- `x, y` for points; `line` = `[[x,y,x,y,...], ...]`; `poly` = `[[outer ring, hole, ...], ...]`; `ring` = the same for buildings. Lines and areas are cut at the edge of the corridor; buildings are whole.

## Ids
- `id`: `n`, `w` or `r` (node, way, relation) and the OpenStreetMap number: `w708076043` is openstreetmap.org/way/708076043. In `listed` it is the National Heritage List entry number.
- **Our buildings: `"cx_cy:i"`** = the `i`th building (from 0) of cell `cx_cy` in `data/buildings.json.gz` (`cells["cx_cy"][i]`). The scheme holds until `buildings.json.gz` is rebuilt; then run `build` again.

## `osm_r68.json.gz`
Fields keep their OpenStreetMap tag names (`building:levels`, `roof:shape`, `surface`...) and are absent when not mapped.

| Key | Contents |
| --- | --- |
| `by_game_building` | `"cx_cy:i"` -> `{osm:[ids], addresses:[ids], places:[ids], listed:[ids], s, off}`. Start here to dress one of our buildings. Only buildings with at least one fact are listed |
| `buildings` | `type`, `game: [[our id, share of ours covered, share of the mapped one covered], ...]` best match first (either share over 0.3), levels, material, colour, roof, address, `nhle` list entries |
| `addresses` | `number`, `street`, `building` (OSM id), `game` |
| `places` | shops, pubs, offices, schools...: `kind` = `shop=hairdresser`, `amenity=pub`...; `cuisine`; `closed: true` for a former use |
| `crossings` | `kind`: `signal`, `zebra`, `marked` (painted, but which type is not recorded), `unmarked` (dropped kerbs or island only), `unknown`; `road`; `crossing_ref` = pelican, puffin, toucan, zebra; `crossing:island`, `tactile_paving`. A road with a central island can have one node per half |
| `signals` | stop-line signal nodes; `traffic_signals:direction` is against the direction of the OSM way |
| `stops` | bus stop posts: `shelter`, `bench`, `bin`, `letter`, `r68: [[dir, stop index in routes.json.gz], ...]` |
| `furniture` | `kind`: bench, waste_basket, bicycle_parking, post_box (`royal_cypher`), telephone, street_lamp, bollard, recycling, information, memorial, charging_station, advertising... |
| `trees`, `tree_rows` | species where known. These are partly the same trees as in `data/trees.json.gz` |
| `barriers`, `gates` | `kind`: wall, fence, hedge, kerb, retaining_wall; `height` (m), `material`, `fence_type` |
| `areas` | `kind`: `landuse=grass`, `leisure=park`, `leisure=garden`, `natural=wood`... |
| `roads`, `paths` | centre lines with `surface`, `sidewalk`, `lit`, `lanes`, `width`, `maxspeed`, cycle lanes |
| `road_nodes` | give-way lines, mini roundabouts, humps and tables, dropped kerbs (`kerb`: lowered, flush, raised) |
| `parking` | car parks and street-side bays |
| `bridges`, `railways`, `water` | as named |
| `listed` | listed buildings: `grade`, `name`, `listed` (date), `url`, `building`, `game`, `match`: `contains` = the list's point is inside the footprint, `near` = within 9 m (check it), `osm_ref` = the map names the entry |

The descriptive text of a list entry (materials, windows, doors) is on the linked page. It is not part of the open data set, so it is not copied here.

## `net_diffs.json`
`items` in order of `s`, `counts` for the whole route, `counts_first_stretch` for s 5000 to 8800 m. `game_signal` and `game_crossing` are positions in `signals` and `crossings` of `game/data/net/index.json.gz`; `osm` lists the mapped nodes. Compared up to 30 m from the ride, so side arms of junctions count (`on_route: false`). Halves of one crossing are joined.

| `type` | Meaning |
| --- | --- |
| `signal_missing_in_game` | mapped signals on the bus's road, none in the game; `real_kind` `crossing` (pelican, puffin, toucan) or `junction` |
| `signal_not_in_reality` | the game has signals, none mapped within 45 m |
| `signal_wrong_kind` | game has a crossing where there is a junction, or the reverse. At Manor Circus this only reflects how the arms are mapped |
| `signal_displaced` | signalled crossing more than 8 m from the real one |
| `signals_split_in_game` | one mapped group, several game signals: normal at Richmond Circus |
| `crossing_missing_in_game`, `crossing_not_in_reality`, `crossing_wrong_kind` | as named; `sure: false` = mapped as painted without a type, check a photo |
| `crossing_displaced` | right kind, more than 4 m out; `shift` is along the road |
| `informal_crossing_missing_in_game` | mapped island or dropped kerbs without markings: furniture, not a priority rule |

A crossing that has signals appears twice when it is missing: once as signal, once as crossing.

## Sources and licences
| Data | Author | Licence | From |
| --- | --- | --- | --- |
| Map data | © OpenStreetMap contributors | ODbL 1.0 (openstreetmap.org/copyright), share-alike for this database | Layercake by OpenStreetMap US, data.openstreetmap.us/layercake, files of 13 Dec 2026 (buildings, highways, addresses, pois); Overture Maps Foundation release 2026-12-16.0, base theme (infrastructure, land, land_use, water), only its OpenStreetMap records; overpass.private.coffee, 29 Dec 2026, s 0 to about 3450 m only |
| Listed buildings | © Historic England 2026. Contains Ordnance Survey data © Crown copyright and database right 2026 | Open Government Licence v3.0 | National Heritage List for England, listed building points, Historic England open data (ArcGIS feature service, address in the tool), read 29 Dec 2026 |
