# Buildings
Footprints and heights: from this project's building data (see SOURCES.md). Shop names, signs and window layouts are invented; none is a real business.

Wall and roof textures, all CC0 1.0 (through the zuujis-cc0 mirrors), scaled to real brick sizes, recoloured and packed by `tools/buildings_tex.py`:
- Poly Haven: yellow_brick, medieval_red_brick, red_brick, factory_brick, plastered_wall, rough_block_wall, roof_slates_02, roof_slates_03, concrete_wall_008, sandstone_blocks_08
- ambientCG: Gravel037, Asphalt031

Shop window interiors: rendered in Blender by `tools/buildings_display.py` from Poly Haven models, CC0 1.0 (through the zuujis-cc0 mirrors): barber's chair, desks, chairs, sofa, shelves, lamps, plants, vases, baskets, cakes, bread, fruit, crockery, crates, tools and other furnishings.

Shop sign lettering, SIL Open Font License 1.1, from Google Fonts, drawn into a distance-field texture by `tools/buildings_signs.py`: Abril Fatface, Alfa Slab One, Anton, Archivo Black, Libre Baskerville, Bebas Neue, Bungee, Caveat Brush, Cinzel, DM Serif Display, Fredoka, EB Garamond, Josefin Sans, Limelight, Lobster, Montserrat, Oswald, Pacifico, Playfair Display, Poiret One, Poppins, Righteous, Rye, Sancreek, UnifrakturCook, Great Vibes, Yeseva One.

Building facts between Teddington and Teddington Lock (materials, floors, bays, gables, colours) were read by eye from street photographs: KartaView, CC BY-SA 4.0, (c) KartaView contributors. No photograph is included in the game. Use, floors and shop types also from (c) OpenStreetMap contributors, ODbL; some heights from the Environment Agency laser survey, (c) Environment Agency copyright and/or database right 2008, 2012, 2022, Open Government Licence v3.0.

Building facts between Teddington Lock and Twickenham, and the hand-made models of the bank, the curved block, the arcaded offices, the school and its lodge, the public houses, the stucco terrace and the white house (`game/world/buildings.town.js`), were read by eye from these photographs. None is included in the game:
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Philip Halling (8281823), Colin Smith (1178932, 1177280), Basher Eyre (8040997), Ruth Sharville (Heath Road from the junction with Cross Deep; 3699629), nick macneill (3238589), Robert Lamb (Cross Deep), Paul Gillett (4169837), Ewan Munro (York Street, 13579656035), Christine Johnstone (Richmond Road)
- Flickr, CC BY 2.0: Matt From London (16521541554), Maxwell Hamilton (5740903450), Jim Linwood (3236777636)
- Mapillary, CC BY-SA 4.0: jethro10 (760747938633293)
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Eirian Evans (Twickenham Road terrace, 2653716)
- the other photographs named in the notes of `tools/survey/overrides_6100.json`, `6800`, `7500` and `8150`

Shapes corrected later (storeys, roofs, gables, bays, windows) from these photographs, page numbers of Wikimedia Commons. None is included in the game:
- Wikimedia Commons / Geograph, CC BY-SA 2.0: David Hillas (158358103), Steve Daniels (130038628), David Howard (125940497), Stacey Harris (106342665, 106342653), Jim Osley (113139840, 113147923), Oast House Archive (13640989), Peter Trimming (105705940, 105713622), Graeme Smith (108920252), Philip Halling (190746434)
- Wikimedia Commons, CC BY-SA 4.0: Paul the Archivist (93752489)

About 1,370 houses and blocks within 150 m of the R68 that the first building data lacked: outlines (c) OpenStreetMap contributors, ODbL 1.0. Their heights and roof shapes, and the eaves, ridges and roof forms of about 3,500 others along the route: Environment Agency laser survey, (c) Environment Agency copyright and/or database right 2012, 2022, Open Government Licence v3.0 (`tools/buildings_lidar.py`).

Richmond (The Square, The Quadrant, Hill Street, Sheen Road; `TOWN.clock` and `TOWN.nose` in `game/world/buildings.town.js`) and Twickenham east of Cross Deep, corrected from these photographs, page numbers of Wikimedia Commons. None is included in the game:
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Oxyman (13791894, 13785874, 13785875), Peter Whatley (32105617), David Martin (72728796), David Howard (106968933, 123143634, 138022995, 138023080), Eirian Evans (110244074), Malc McDonald (126424374, 126424386), Dave Bevis (126983333), Steve Daniels (130038709), Stefan Czapski (135746605), Richard Cooke (140829690), Jim Osley (107625045), Paul Gillett (113305579), Peter O'Connor aka anemoneprojectors (101478636)
- Wikimedia Commons, CC BY-SA 4.0: Stevekeiretsu (62125983), The wub (125289011); CC BY 2.0: Matt Brown (133126602); CC0: Robert-brook (158676307, 159855405)
Colours of about 1,310 tiled roofs, and the roof shapes of the blocks beside the river on Hill Street: Environment Agency vertical aerial photography, 2008, (c) Environment Agency copyright and/or database right, Open Government Licence v3.0.

Richmond (Hill Street, George Street, The Quadrant and the station) and Barnes (Castelnau, Rocks Lane), corrected by eye from street photographs on Mapillary, CC BY-SA 4.0. None is included in the game:
- Richmond, 2014 to 2021: alexanderar, ecatmur, trekviewed
- Barnes, 2024 to 2026: athuler, JTX
About 820 houses and blocks in Barnes: outlines (c) OpenStreetMap contributors, ODbL 1.0; heights and roof shapes from the Environment Agency laser survey, (c) Environment Agency copyright and/or database right, Open Government Licence v3.0 (`tools/survey/lidar_barnes.json.gz`).

George Street, Richmond (R68 10,676 to 11,018), both sides, house by house: party walls, floors, shopfronts, signs, colours and window contents read by eye from street photographs on Mapillary, CC BY-SA 4.0; heights from the Environment Agency laser survey credited above. No photograph is included in the game, and all names on shops are invented:
- alexanderar (2021), 37 photographs: 1035780890282675, 112221630934050, 1134290257091816, 1184720508709495, 1389687671404833, 1764032473777666, 219021606365034, 282585943448536, 290040012705203, 299659398404198, 308410600836092, 309404857229390, 311286307169659, 314163863434533, 363506435140821, 370889441023449, 375730873772144, 3856100997842135, 4267328099984001, 458196738609359, 462985575005357, 496647078243300, 512510940198824, 516308969551097, 5473411919395495, 602879877340083, 603625613935825, 608179506806185, 769030140481160, 769248777296552, 775399493120978, 775912733120707, 777946786442517, 829558537915577, 842680699995469, 924116248382452, 950415185694564
- ecatmur (2014), 9 photographs: 1110704649423425, 141535004647859, 146178120727333, 1462140417480511, 156026066364904, 269523394715060, 2697238990566782, 795855977693111, 867371970482345

Hampton Court, Hampton and Hampton Hill (R68, first 3.8 km), corrected by eye. None of these photographs is included in the game:
- Mapillary, CC BY-SA 4.0: RyanBush (2026), dragma, trekviewed, ecatmur, laye, alexanderar
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (Hampton Hill to Broad Street, 2019)
- Wikimedia Commons / Geograph, CC BY-SA 2.0, page numbers: Basher Eyre (132712312, 144899099, 144899153), Colin Smith (13179489, 13173153, 13174833, 14370536, 14368663, 14370522), Martin Addison (107563509, 15908481, 107563481), N Chadwick (152726012, 152725942, 138503599, 152725912, 152725874, 152725792, 152725672, 152606417, 152606388, 152724715, 138503602, 152724691, 152724627, 152723664, 152657292), Ceri Thomas (109843552), nick macneill (117572614, 115601239, 116937889, 115601245, 115601248), David Howard (109744461, 125940879, 125940831, 125942328, 106970579), Robin Webster (114706424), Stefan Czapski (114789228), Oast House Archive (125923455, 125923442), Jonathan Billinger (135304440, 142020361), Des Blenkinsopp (107196691, 107188289)
- Wikimedia Commons, CC BY 4.0, page numbers: Matt Brown (201224898)
- Wikimedia Commons, CC BY-SA 4.0, page numbers: Sam Tabatabai (154816059), Jonathan Cardy (51612439)

93 houses and blocks beside the 285, 33 and R68 that neither map had: outlines, heights and roof shapes traced from the Environment Agency laser survey, (c) Environment Agency copyright and/or database right, Open Government Licence v3.0 (`tools/survey/lidar_gaps.json.gz`). The looks of eleven of them (285, s 2262-2318) and of the houses near them were read by eye from KartaView photographs, CC BY-SA 4.0, (c) KartaView contributors. No photograph is included in the game.

One low building at the start of route 33 (Castelnau, s 12) was placed by eye from Mapillary photographs by athuler, CC BY-SA 4.0. Estate agents' boards and public house names are invented; their letters are set in Archivo Black and the sign fonts, SIL Open Font License.

Landmarks along the R68 modelled by hand in `game/world/buildings.marks.js` (hotel, gates and lamps at Hampton Court, Garrick's Temple, York House, Richmond riverside, the Quadrant, Hill Street, Lower Mortlake Road, fire station and footbridge at Manor Circus, St John the Divine), read by eye from these photographs. None is included in the game:
- Mapillary, CC BY-SA 4.0: RyanBush (2026), southglos (2025), alexanderar (2021), ecatmur (2014), trekviewed (2021), laye, JTX, peterneubauer
- Wikimedia Commons: The wub, CC BY-SA 4.0 (York House, 109621137); Philip Halling / Geograph, CC BY-SA 2.0 (190749631)
Montpelier Row is modelled without a photograph: its outline is (c) OpenStreetMap contributors, ODbL, and its heights are from the Environment Agency laser survey; windows, doors and ornament are plain guesses.

Which street a house faces: 13,220 addresses along the routes, (c) OpenStreetMap contributors, ODbL 1.0 (`tools/survey/addresses.json.gz`; positions and street names only). Where the shops are: shop points, (c) OpenStreetMap contributors, ODbL 1.0 (`tools/survey/shop_points.json.gz`; positions and kinds only, no names).

The looks of about 240 houses along the 33 (Castelnau, Rocks Lane, Upper Richmond Road, Sheen Road, Stanley Road) and of single buildings on the R68 were read by eye from street photographs. None is included in the game:
- Mapillary, CC BY-SA 4.0, (c) Mapillary contributors (2015 to 2026): athuler, RyanBush, peterneubauer and others
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019)
- Wikimedia Commons / Geograph, CC BY-SA 2.0, page numbers: Stacey Harris (106342582), Robin Webster (114706028), David Howard (125940469, 126404227), Des Blenkinsopp (140142189)

Teddington library, Richmond, East Twickenham and Kew, corrected by eye; hand-made models in `game/world/buildings.marks2.js`. None of these photographs is included in the game:
- Wikimedia Commons / Geograph, CC BY-SA 2.0, page numbers: John S Turner (148426958), Colin Smith (13894978), Richard Rogerson (134478093), Stephen Craven (104809538, 104809667, 105104154), Stephen McKay (136760086), Stacey Harris (109263507, 109263570, 109263643, 109263669), Ian S (157281373), Jim Osley (121902005), Alex McGregor (140567819), Dylan Moore (164565184), N Chadwick (159131939, 161062211, 161062573), James Emmans (135197623), David Howard (141844781, 142179666)
- Mapillary, CC BY-SA 4.0, (c) Mapillary contributors (2014, 2021, 2025)
- Panoramax (2024 and 2025), CC BY-SA 4.0: PanierAvide, Milhouse

Hampton Court Road, St Margarets, Twickenham, Hampton Hill and Lower Richmond Road, single houses and rows, corrected by eye; hand-made models of the old stables, the villa and the library in Garfield Road. None of these photographs is included in the game:
- Wikimedia Commons, CC BY-SA 2.0, page numbers: Colin Smith (13175061, 106794134, 13892752), Jaggery (142173174, 142172999), Stacey Harris (106342611), David Howard (137991394, 120595774, 188271786, 125940535, 122383993), Stephen McKay (203545610), Robin Webster (114705597), N Chadwick (152657250, 152656976, 161062538, 161062260, 161062277)
- Wikimedia Commons, CC BY-SA 4.0, page numbers: Jonathan Cardy (51702064), Paul the Archivist (93739905)
- Wikimedia Commons, CC BY 2.0, page numbers: Matt Brown (145115683)
- Mapillary, CC BY-SA 4.0, (c) Mapillary contributors (2026)

Hampton, Hampton Hill, King Street in Twickenham and the mansion flats at Willoughby Road, corrected by eye; hand-made model of the theatre in Hampton Hill. The wall painting on the gable in King Street is our own drawing, not a copy. None of these photographs is included in the game:
- Wikimedia Commons, CC BY-SA 2.0, page numbers: Stefan Czapski (114789228), Jonathan Billinger (142020361), N Chadwick (138503599), Des Blenkinsopp (107196691), David Howard (188271786), Robin Webster (114705597), Philip Halling (190746434), Ewan Munro (48451784), Basher Eyre (172039132), nick macneill (115601248)
- Wikimedia Commons, CC BY-SA 4.0, page numbers: Jonathan Cardy (51612439), Sam Tabatabai (154816059)

Petrol station at Manor Circus, corrected by eye with the laser heights of 2022. The photograph is not included in the game:
- Wikimedia Commons, CC BY-SA 2.0, page number: Stephen Craven (105106096)

Flats in Red Lion Street, Richmond, corrected by eye. The photograph is not included in the game:
- Wikimedia Commons, CC BY-SA 2.0, page number: Stacey Harris (109263372)

Brick colours compared with white paint in the same picture, and buildings at Manor Circus, corrected by eye. None of these photographs is included in the game:
- Wikimedia Commons, CC BY-SA 2.0, page numbers: Christian K (148023710), N Chadwick (161062723), David Howard (122383983)

Hill Street, King Street corner, The Quadrant, Lower Mortlake Road and Manor Circus in Richmond, corrected by eye with the laser heights of 2022. None of these photographs is included in the game:
- Mapillary, CC BY-SA 4.0: alexanderar (2021): 463949331549928; southglos (2025): 1062251449186195, 4915150352044040, 1426877748418823

Storage building in Lower Mortlake Road, shops in Hampton Road a garden wall in Twickenham, two houses in Teddington and a hall in Mortlake Road, corrected by eye with the laser heights of 2022. None of these photographs is included in the game:
- Mapillary, CC BY-SA 4.0: southglos (2025): 1262050335629116, 720112290635309, 1247107480096819, 1740182616868069
- Mapillary, CC BY-SA 4.0, (c) Mapillary contributors: 1069609103646776
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 515596173, 518618225
- Panoramax, CC BY-SA 4.0 (contributors as named above): d49aa11f

Stone building in York Street in Twickenham, a pub, a corner building and three houses in west Teddington, shops in Teddington High Street and houses in Mortlake Road, corrected by eye. None of these photographs is included in the game:
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 515596237, 518618425, 518618721
- Mapillary, CC BY-SA 4.0: alexanderar (2021): 3874911749211535
- Wikimedia Commons, CC BY-SA 2.0, page numbers: Philip Halling (190746612), Colin Smith (13887105)
- Panoramax (2024), CC BY-SA 4.0, PanierAvide: 9197acdc, 6dc0ea59, 7d391964, d2b8795e, c183fd0a, 0da9a37b, 2f9f4f76, bd778de6, 43671801, 51da42c2

The block by the railway station in Richmond, the corner row at Manor Road, the junction, the flats and the houses in Barnes and East Sheen, and shops in Stanley Road, corrected by eye; heights from the Environment Agency laser survey credited above. None of these photographs is included in the game:
- Mapillary, CC BY-SA 4.0: alexanderar (2021): 1008644853004892, 797856690850368, 807713600169013, 299216218403350
- Mapillary, CC BY-SA 4.0: athuler (2026): 1795644994940991, 1336529831589542, 2508783309635302, 1806677420746008, 1500725652087917
- Panoramax (2024), CC BY-SA 4.0, PanierAvide: dd7652c9, c183fd0a
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 518618229, 518618217, 518618205, 518618193, 518618181, 518618169, 518618157, 518618145, 518618133, 518618121
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Malc McDonald (126424374)

The public house and the car showroom in Barnes, the houses at the north end of Barnes Common, the corner house, the cottage and shops in East Sheen, the petrol station and the flats at Manor Circus, and the long brick block in York Street in Twickenham, corrected by eye; heights from the Environment Agency laser survey credited above. None of these photographs is included in the game:
- Mapillary, CC BY-SA 4.0: athuler (2026): 1336529831589542, 1049537647790750, 1048708511121790, 2246238202839484
- Mapillary, CC BY-SA 4.0: southglos (2025): 689160957436160
- Mapillary, CC BY-SA 4.0: peterneubauer (2015): 3882557205194926, 461708468455607
- Wikimedia Commons / Geograph, CC BY-SA 2.0: David Howard (135650711)

The corner of Hill Street, the white shops on the small square and the office entrance in Richmond, houses, flats and the hall in Stanley Road, shops and the public house in the High Street in Teddington, and the end of a terrace in Hampton Hill, corrected by eye; heights from the Environment Agency laser survey credited above. None of these photographs is included in the game:
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 518618405, 518618381, 518618369, 518618365, 518618349, 518618337, 518618321, 518618309, 518618305, 518618289, 518618709, 518618717, 518618721, 518618729, 518618733, 518618741, 518618765, 518618769, 515596249, 515596253, 515596257
- Mapillary, CC BY-SA 4.0: alexanderar (2021): 218406963069972, 1035780890282675; ecatmur (2014): 3980030215391376; jethro10 (2022): 587626826030537

The corner house and the house with the gallery in Hampton, the sheds in Hampton Court Road, the corner at Hampton Hill, the food store, the white gable and the red corner block in the High Street in Teddington, the corner by the small roundabout and the curved row in Richmond Road, the bank in Richmond, and the brown parade and the flats in Lower Mortlake Road, corrected by eye. None of these photographs is included in the game:
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 515596161, 515596165, 515596177, 518618533, 518618545, 518618549, 518618641, 518618657, 518618669, 518618681, 518618693, 518618697, 518618709, 518618725, 518618737, 518618745, 518618749, 518618757, 518618765, 518618777, 518618781, 518618833, 518618869
- Mapillary, CC BY-SA 4.0, (c) Mapillary contributors (2025, 2026): 860712177857126, 2134073196740599, 1448834893716442, 1247107480096819, 894795559681147, 1893424664670085, 1755547942267582, 1443953706948207, 1752579138984531, 2095626150920921, 1662160320948765
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Des Blenkinsopp (107188289), N Chadwick (152657292), Stacey Harris (109263669), Stephen McKay (203545610), Colin Smith (13892752)
- Wikimedia Commons, CC BY-SA 4.0: Jonathan Cardy (51612439)
- Wikimedia Commons, CC BY 4.0: Matt Brown (201224898)

The terrace and the row of shops in Lower Richmond Road, Putney, the bank and the cream row in Richmond, the corner shop at Crown Road, the workshop, the tower, the brown parade and the flats in Lower Mortlake Road, the low house behind the brick wall on the 33 east of Richmond, and the brown house, the animal practice the block with the pet shop and five brown houses on the 33 in Teddington, corrected by eye. None of these photographs is included in the game:
- KartaView, CC BY-SA 4.0, (c) KartaView contributors (2019): 518618245, 518618257, 518618237, 518618229, 518618217, 518618193, 518618157, 518618021, 518618033, 518618041, 518618073, 518618085, 518618093
- Mapillary, CC BY-SA 4.0: athuler (2026): 1574853467718503, 4514651492093102, 1064430546039627, 1532343534875479, 2815581475479375, 1586651493063991; alexanderar (2020, 2021): 860712177857126, 300604108195739, 210043897598548, 2134073196740599, 181912820480822; southglos (2025): 723895370022249, 1443953706948207, 1662160320948765
- Wikimedia Commons / Geograph, CC BY-SA 2.0: Stephen McKay (203545610)

## Set 57: proved cameras, house heights

Photos were used for reading and measuring only; none is part of the game.

- George Street and The Square, Richmond (R68 10,560-11,190): Mapillary frames of 2021 by alexanderar, CC BY-SA 4.0. Every frame with its position is listed in `tools/survey/cameras.json`.
- Hampton Court Road (R68 431): Mapillary 27566937366278977 by RyanBush (2026), CC BY-SA 4.0.
- R68 4,321 and 4,651: KartaView drive of 2019, CC BY-SA 4.0; frames 515596353 and 515596473.
- House heights along both routes: Environment Agency LIDAR, first and last return 2022, compared with 2012. Contains public sector information licensed under the Open Government Licence v3.0.

## Set 58: houses by the drives of 2022-2026

Photos were used for reading and measuring only; none is part of the game. All Mapillary frames below are CC BY-SA 4.0.

- R68 380-1,850: Mapillary frames of July 2026 by RyanBush: 1015444627515330, 1022177420205235, 1031080599506458, 1036110475442219, 1050418134334349, 1078952677956213, 1316265750618083, 1327129936252711, 1327270156197941, 1329071542663631, 1329385658788680, 1359034629494224, 1376573171052590, 1387678910099062, 1405923314917576, 1547935066973389, 1558948492629880, 1562677752217127, 1575263257425326, 1575353784301751, 1727627138433250, 1729273691648452, 1731480301637737, 1984906775494120, 2119649412230930, 2316252212115095, 2358386804902522, 2527960857632176, 2943966319328707, 3437619576400348, 799916609781142, 847786504826701, 863195553140269, 871883195994032, 978784571823807, 2263483824472626.
- 33, 0-2,851: Mapillary frames of July 2026 by athuler: 1038805329033322, 1048708511121790, 1074320554965746, 1085848124203298, 1336529831589542, 1368180878235881, 1376429580548290, 1393928862803170, 1411521984175081, 1598646574941610, 1604464304644988, 1662907388843831, 1749457676292663, 1769538014754315, 1804142257428967, 1819313242572331, 1828683341836995, 1838970843752987, 1953614785326236, 2213766059481507, 2223222681861174, 2584022858719588, 27701199202884541, 27807686522236234, 4564378567224345.
- R68 7,150-7,451 and 11,310-13,070: Mapillary frames of June 2025 by southglos and May 2022 by jethro10: 1030373582637073, 1032463159038401, 1062251449186195, 1069609103646776, 1112992222588823, 1132939378642292, 1262050335629116, 1365743878012581, 1443953706948207, 164241339395057, 1759945277931581, 1868634393929435, 1915066322576294, 24265407276397863, 2817765628531255, 303916955137587, 576786147077566, 723895370022249, 729500046295580, 734396932472856, 744522504687537, 750697190848794, 568545249464947, 1429978278139919.
- R68 3,996-4,035: KartaView drive of 2019, CC BY-SA 4.0; frame 515596233.
- 33, 13,340: KartaView drive of 2019, CC BY-SA 4.0; frame 518618129.
