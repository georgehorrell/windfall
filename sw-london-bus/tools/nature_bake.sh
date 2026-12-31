#!/bin/bash
# Everything nature and street furniture place, in the right order. usage: tools/nature_bake.sh [net]     about 6 minutes
# After a buildings bake: no argument. After net_bake.py: "net" (lays the surveyed furniture on the fresh tiles first). Stops at the first thing that fails.
set -euo pipefail; cd "$(dirname "$0")/.."
if [ "${1:-}" = net ]; then nice python3 tools/net_survey.py | grep '^lamps'; nice python3 tools/net_kerbs.py | tail -1; fi
nice node tools/furniture_shops.mjs > data/shops.json.new; mv data/shops.json.new data/shops.json
nice node tools/nature_paths.mjs; nice python3 tools/nature_place.py | tail -2; nice python3 tools/nature_hand.py; nice python3 tools/nature_belts.py; nice python3 tools/nature_crowns.py; nice python3 tools/nature_front.py; nice python3 tools/nature_gaps.py --fix | tail -1; nice python3 tools/furniture_works.py | tail -1; nice python3 tools/furniture_wares.py
for i in 1 2; do nice python3 tools/nature_footway.py --fix | tail -1; done      # front walls that stood at the kerb go back to the measured footway, tools/survey/footways.json
for i in 1 2 3 4 5 6; do nice node tools/nature_check.mjs --fix | tail -1 | tee data/.nature_fix; grep -q '^fixed 0' data/.nature_fix && break; done      # what a cut leaves behind is looked at again
python3 tools/riverside_ferry_hide.py --nature      # last: what still stands where the Ferry Road module builds
nice python3 tools/nature_forecourts.py --fix      # nothing growing on the tarmac of a petrol station
nice python3 tools/nature_paving.py --fix      # no shrub straight out of open paving, by the ground under it
rm -f data/.nature_fix
nice python3 tools/nature_stops.py --fix | tail -1      # no shelter, bench or waiting area in a hedge or wall
for i in 1 2 3; do nice python3 tools/nature_swept.py --fix | tail -1; nice node tools/nature_check.mjs --fix | tail -1; nice python3 tools/nature_swept.py > /dev/null && break; done
nice python3 tools/nature_swept.py > /dev/null || nice python3 tools/nature_swept.py --fix --last | tail -1
nice python3 tools/nature_paving.py --fix      # again: a wall cut back above can leave a shrub in the open
for i in 1 2 3; do nice python3 tools/nature_drives.py --fix; nice python3 tools/nature_gaps.py --fix | tail -1; done      # a 3 m opening before every car on a driveway (tools/cars_drives.py first)
nice python3 tools/nature_push.py --fix; nice python3 tools/nature_paving.py --fix | tail -1; nice python3 tools/nature_slabs.py --fix; nice python3 tools/nature_drives.py --fix      # an opening can leave a shrub in the open
nice python3 tools/nature_sight.py --fix | tail -1      # signals, signs and stop flags stay in view
nice python3 tools/nature_stops.py | tail -4; nice python3 tools/nature_swept.py | tail -1; nice node tools/nature_check.mjs | tail -1; nice node tools/net_test.mjs | tail -1
