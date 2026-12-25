# Credits

Voxel Quarry's code, sound effects, generated music and machine art were written for this game. Two things come from other people.

## Textures: Pixel Perfection

Block and item textures are adapted from **Pixel Perfection**, created by XSSheep and kept up as
[Pixel Perfection Community Edition](https://github.com/Athemis/PixelPerfectionCE) by StonePendant, freejusticehere,
Stingraych, Nova_Wostra, lazerl0rd and other contributors (taken from commit `28e38ca`).

Licence: [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).

Changes made here, all by `tools/build_pack.py`:

- about 80 of the pack's 16×16 textures are packed into `js/pack.js`
- grey grass, leaves and tall grass are tinted green, as the pack expects the game to do
- animated water and lava are cut to their first frame
- holes in leaves are filled, because leaves are drawn as full cubes here
- copper and tin ores and ingots are recoloured from iron; the four dusts are recoloured from glowstone dust
- the chest uses the pack's barrel; the torch is stretched to fill a tile

`js/pack.js` is therefore an adaptation of Pixel Perfection and is shared under the same licence, CC BY-SA 4.0.
Machines, creatures and anything the pack does not cover are drawn by the game. Settings → Textures switches
back to the game's own textures.

## Music: Terasology soundtrack, Volume 1

*Peaceful World*, *Shooting Stars*, *Heaven*, *Snowflakes* and *Night Theme* by **Chris Köbke**, from
[Terasology/ChrisVolume1OST](https://github.com/Terasology/ChrisVolume1OST), the official soundtrack of the open
source game [Terasology](https://github.com/MovingBlocks/Terasology).

Licence: that repository carries the Apache License 2.0 (copy in `music/LICENSE.txt`). Terasology also states that
its artwork, sound and music are under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).

Changes: converted from Ogg Vorbis to MP3 (80 kbit/s) so they play on iPhone; tags replaced with title and artist.

When the tracks cannot load, for example offline, the game plays its own generated music instead.
