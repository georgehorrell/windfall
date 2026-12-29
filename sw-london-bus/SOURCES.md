# Sources and required credits

Show these on the game's credits screen:

- Roads and buildings: © OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright). Buildings also from Overture Maps and Microsoft ML Buildings.
- Heights: © Environment Agency copyright and/or database right 2021, 2022, 2023, Open Government Licence v3.
- Bus routes and stops: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.
- Street trees: Greater London Authority, London Datastore.

ODbL is share-alike: if the adapted road and building data is published, it stays under ODbL.

## Inputs
| Data | From |
| --- | --- |
| Roads, surfaces | github.com/SRST-by722/london-roads-atlas, release-001 (OSM extract of 12 Dec 2026) |
| Buildings, terrain | github.com/CANOPY-WORLD/canopy-geometry-demo, `london/`. The repo has no licence file: only its open data is used here, none of its code |
| Route lines | github.com/JakeCracknell/TflBusMap, `bus_routes.json` (scraped 15 Sep 2026) |
| Stops | api.tfl.gov.uk Route/Sequence, read 29 Dec 2026, saved in `tools/stops.py` |
| Trees | github.com/wwymak/street-trees, borough tree list of May 2016 |

Rebuild: `pip install shapely pyproj`, clone the inputs, then
`python3 -I tools/build_data.py <atlas>/roads/greater-london/001 <demo>/london bus_routes.json Borough_tree_list_may16.csv data`
