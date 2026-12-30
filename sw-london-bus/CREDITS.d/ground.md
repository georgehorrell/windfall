# Ground
Roads, footways, parks and river: from this project's map and lidar data (see SOURCES.md). Markings and ironwork (covers, gullies, tactile paving) are drawn by `tools/ground_paint.py` and `tools/ground_tex.py`.

Surface textures by ambientCG, all CC0 1.0 (through the zuujis-cc0 mirrors), scaled to real sizes, recoloured and packed by `tools/ground_tex.py`: Asphalt015, Asphalt020S, PavingStones002, PavingStones003, PavingStones004, PavingStones017, Grass004, ScatteredLeaves001, ScatteredLeaves009.
- Kerb lines, bays, refuges and crossings of the R68 in Teddington (tools/net_kerbs.py): measured from Environment Agency vertical aerial photography (Open Government Licence v3.0), checked against street photographs by KartaView contributors (CC BY-SA 4.0, reference only) and map data by OpenStreetMap contributors (ODbL 1.0).
- Road heights along the bus routes (tools/ground_heights.py, game/data/terrain.i16.gz): Environment Agency LIDAR Composite DTM and last return DSM 2022, 1 m, Open Government Licence v3.0, https://environment.data.gov.uk/survey.
- Buildings of Barnes, at the east end of the 33 (tools/ground_missing.py, tools/survey/lidar_barnes.json.gz): footprints and uses © OpenStreetMap contributors, ODbL 1.0, from the OpenStreetMap US Layercake files; heights measured from Environment Agency LIDAR Composite DTM and last return DSM 2022, 1 m, and LIDAR DSM 2012, 0.5 m, Open Government Licence v3.0.
- Greens, woods, pitches and gardens of Barnes (tools/ground_barnes.py, tools/ground_barnes.json): © OpenStreetMap contributors, ODbL 1.0, through Overture Maps, release 2026-12-16.
- Paving of the Hampton Court station forecourt (tools/ground_places.py): laid out by eye from Mapillary photographs by RyanBush, 2026 (CC BY-SA 4.0, reference only).
- Greens, woods, pitches and gardens beside route 285 (tools/ground_greens.py, tools/ground_greens.json): © OpenStreetMap contributors, ODbL 1.0, through Overture Maps, release 2026-12-16.
