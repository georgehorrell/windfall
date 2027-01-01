# Paused on 1 January 2027

Live and in `game/`: version 58. Everything in this folder is unfinished and not part of the game. Files keep their path relative to `sw-london-bus/`.

## Order for picking it up
1. Lay `59/` over the tree, then `59-drive/` on top.
2. Recalculate `data/shops.json` for the cells named under FOR 60 in `todo59.txt` (the houses went in, this step was interrupted).
3. Check the new garden fronts at Hampton Court Road (R68-in 583-732, houses 6 and 11) for a doubled wall; if so, the nature wall goes.
4. Work out the walking paths again (`tools/people_paths.py`, kerbs of this tree), as they keep clear of house walls.
5. Check on the changed shop cells whether baskets and shop furniture still sit right; if not, furniture bake with the new `baskets.json`.
6. Closing list: net_test, sweep_test, gap_test, nature checks, `ground_plots.py`, `ground_paths.py`, `ground_walls.py` (compare with 58), then build, `driver_head_test.mjs --dir dist`, whole drives on the R68 and 33 both ways with people logged, page tests.

## What is here
- `59/`: wider Hampton Court Road and Hampton Hill, new markings, corrected front gardens, walking paths, traffic without the long stands on Hampton Road, new houses in the first 2 km of the R68. Traffic is tested without people on the road; the houses only for two starts. Paths are from before the houses.
- `59-drive/`: self-driving: no contact at 33-in 12,528, and the bus waits when a junction exit is full. Final test round not finished; the time limit of the waiting rule is not proven.
- `60-traffic/`: trial against a car and the bus blocking each other at a stop (R68-out 3,330). Not proven. Based on the traffic in `59/`.
- `60-smooth/`: about 60 MB less memory, cars seen close up swapped only out of sight, earlier street loading, and the start of "Carry on" after the phone closes the page (`play/game.js`, `play/menu.js`, unfinished). Based on 58.
- `todo59.txt`: the road agent's notes; paths starting with `$S` or `nx/` were on a machine that no longer exists.

## Known in 58
- Junction jam at R68-in 11,930; two opposite lanes share one track there for 18 m.
- 281-out 19,080: the bus slides off once.
- Three short places where people walk on the road: 371-out 176, R68-out 2,010, 285-in 6,300 (gone in 59).
- Houses still unlike the photos: R68-in 875 and 910 (gables), 1,127 (timber house), 1,674-1,723 (inn, long wall).
