# Teddington survey: checked findings
Biggest mismatches (worst first), schema gaps and doubts per section.

## s 5000 to 5380: 52 of 79

Mismatches:
- Compared by eye with four game shots, viewpoints about s 5018, 5119, 5152 and 5280, taken with the current game data. The overrides have not been baked or tested in the mesher.
- Church at s 5172 (-392_-421): the game shows a two-storey rag-stone house with green balconies. Really a low brown-brick church under a fan of pale zinc roofs with two sharp fins, a brick pylon with a white cross, and an orange-red panelled brick wall running on from it.
- Bank on the Causeway fork (-370_-446): the game shows a plain white rendered block with an orange shopfront. Really honey-coloured Bath-type stone, chamfered corner with pedimented door, balustrade, pedimented windows, 'BANK' carved in the parapet and no shopfront.
- Right side s 5118-5134 (-438, -432, -426, -419): the game shows flat pastel boxes of uneven height. Really four identical red-brick houses with white two-storey oriels under projecting white gables, next to a low tiled pub.
- Railway bridge and wall, s 5245-5305 left: the game shows a hedge or an ordinary brick wall and tower blocks. Really a long dark brick creeper-covered wall, then riveted dark green steel parapets, two mini-roundabouts with lit bollards, and a wide footway cycle track.
- Red-brick terraces at s 5033-5048 and 5077-5088: the game has mixed colours and buff brick. Really matching Edwardian red brick with a continuous cream parapet, ball finials, wide white mullioned windows, a box dormer per unit and bright orange gable ends at North Lane and Elleray Road.
- Zinc-mansard block s 5083-5130 left: the game shows separate red-brick buildings with ordinary sashes. Really one long block: shops, cream band, one floor of orange-brown brick, pale zinc mansard with boxed bays.
- Office group s 5300-5316 left (-288, -271): the game shows a 4-5 storey block with balconies. Really a two- to three-storey buff-brick office with strip windows framed in deep red, wide eaves and brown hipped tile roofs.
- Row s 5217-5245 right (-339 to -316): should be red brick with cream or white blocked stone surrounds, one very wide triangular gable, a projecting round clock and a slate corner turret; the game has plain fronts of mixed colours.
- Carriageway: about 7 m wide in the game. Estimated 10-12 m from the 2007-08 aerial photos, with parking bays and bus bays, so the street reads too narrow.
- Lamp columns: pale grey in the game. Really dark green steel with a short straight arm and flat black lantern, with red flower baskets on some.
- Horse chestnut over the brick wall at s 5199 left is missing. The 10.8 m wall height given to -369_-419 is probably that tree: the photo shows only a hoarding about 4 m high.

Schema gaps:
- Shop buildings ignore 'bays' and 'door': in buildings.worker.js the shop branch returns before they are read. The oriels at -438 to -419, the bank and studio-type fronts and corner bays need this; an oriel that starts at first floor is also not expressible.
- Projecting gable on brackets with bargeboards and finial over an oriel; one wide triangular gable covering a whole front; shaped or Dutch gables; stone-coped twin front gables.
- Mansard roofs: steep black tile or slate with pedimented attic windows (-462 to -453), zinc with cut-in windows and boxed bays, tiled with sloping skylights.
- Zinc or standing-seam metal roofs, and any roof colour: roof is only slate, clay or felt.
- Single-storey shop standing forward of a set-back pitched house (-511 to -490 and the cream shop at -550,-434), including a roof terrace with railing.
- Shopfront details: fascia colour and depth independent of the invented name, stall-riser colour, awning colour and shape, fascia wrapping a corner, projecting signs, flower boxes, or no fascia at all. These are recorded in an extra 'survey' object that the baker ignores.
- Different finish on one flank wall (bright orange gable ends) and different layouts on the second street face of a corner building.
- Parapet types: balustrade, solid parapet with carved lettering, cream parapet with ball finials on piers, stone chimneys, planted parapet.
- Grouped mullioned windows in one shared blocked stone surround, alternating pediments, white segmental hoods, round-headed windows, continuous strip windows with coloured frames.
- Concrete-frame panel facades and white spandrel panels under windows.
- Chamfered corners, turrets with slate cones and projecting clocks.
- One-off landmark shapes such as the church roof fins and pylon: these need a custom model, and the override only approximates them.
- One footprint with two different fronts (glass-topped wall then brick studio, -345_-411).

Corrected by the checker:
- -432_-470, -426_-469, -419_-470 (three of the four white-gabled houses): shops were one plot out. OpenStreetMap has one bakery across -438 and -432 (Nos 60-62), then hairdresser at -426, then bookshop at -419. The 2019 dark-blue stationer's fascia is under the fourth oriel (-419), which agrees. Shopfronts, trades and fascias moved to match.
- -474_-434 and -463_-434 (zinc-mansard block): cafe with the dark red fascia moved from -474 to -463. -474 is now the pharmacy only, fascia not seen. The blue optician fascia belongs to -455 alone (frame 501, checked by bearing).
- -391_-470: the 'glimpse' was a misidentification. By bearing, the brick gablet in frames 517 and 521 is the second gable of -402. Now 3 storeys (OpenStreetMap), eaves 9.4 m (existing laser-based value), confidence 0.2, and the note says it was not seen.
- -504_-430: two round-headed first-floor windows between the downpipes (frame 469), not one.
- -414_-467 and -411_-462: note added that together they look like one house front with one wide bowed window group (frame 509). Geometry unchanged.
- street_5000.json, phone_kiosk: was about 16 m too far west, behind the camera that shows it. Moved from (-449, -443.5) to about (-433, -444), s 5134, off 6.5, between the birch and the cycle hoops; confidence lowered to 0.7.

Still doubtful:
- -391_-470: material, windows and front are guesses; no usable frame shows it.
- -414_-467 and -411_-462 each still carry their own first-floor window and dormer, although the photo shows one shared front. Which hairdresser or beauty shop sits in which half is uncertain.
- -438_-474 and -432_-470 repeat the same bakery name on purpose (one shop over two footprints). The baker may draw two separate shopfronts.
- Oriels on the four gabled houses are entered as three-floor bays from the ground, but really start above the shop. The surveyor reports that shop buildings ignore bays anyway. Round-headed windows, mansards, zinc roofs, the church fins and coloured flank gables are also only approximated by the schema.
- -490_-430 and -483_-432: upper floors and exact fronts are hidden. Close frames for about s 5047-5097 are missing, so these rest on frame 473 at a distance plus OpenStreetMap.
- -462, -459, -453: ground floors and fascias not seen. The shop assignment comes from OpenStreetMap only.
- -337_-377 (Church Lane terrace) is identified only by chimneys and gables above the wall. The bearing is plausible; the 52 m footprint may not be uniform.
- -271_-363: mostly behind trees; three floors come from OpenStreetMap, and the window layout is a guess.
- Trades mix dates: fascia colours are from 2019, shop types from later OpenStreetMap data.
- Lamp positions, carriageway widths and parking bays in street_5000.json were not re-measured, only checked for consistency of s, off and position with the road line. The kiosk position is good to about 3 m.
- The overrides have not been baked or viewed in the game.

## s 5380 to 5760: 68 of 78

Mismatches:
- Right side, x 18 to 62 (21_-330 to 59_-328, eight shops). The real row is matching red brick shops with steep flush brick gables, a saw-tooth skyline. The game shows pastel, cream and brown rendered boxes with flat tops. This hurts recognition most.
- Left side at Wades Lane (0_-305, 4_-305, 8_-304). Really three tall Victorian shops: brown stock with red bands, white triple round-arched windows, white dormers and a blank yellow flank. The game shows a plain red-brick flat-topped block, and beside it house-like fronts with a tiled porch and bay windows where there are shops and a cafe.
- Elmfield Avenue corner (-182_-297, -172_-310, -167_-303). Really a 1930s brown brick bank: splayed corner, red dressings, white 6-over-6 sashes, arched windows and a stone doorcase. Next to it are an estate agent front and a curved pale stone bank front with a half-dome porch. The game shows an anonymous postwar block with casements and pitched roof, set in grass, with no shopfront.
- Left side after Vicarage Road, x -95 to -44 (eight units). Really one-storey shops with bright awnings and chimneys showing behind. The building data gives most of them 8.8 to 9 m two-storey red brick, so the street feels too closed in. This comes from the data, not from a game shot.
- Supermarket parade (89_-296). Really one storey with cream stone pilasters, black fascias and a small timber-clad storey on the roof. The game shows a tall two- to three-storey red brick terrace.
- Right side, x 97 to 128. Really brown stock shops with little dormers, a big blank buff brick flank and a black-and-white timbered pair with a street gable. The game shows pink and white render with flat fronts.
- Right side opposite the bank (-194_-351 to -111_-334). Really three-storey red brick with slate roofs, apart from one grey roughcast house. The game has white render on the corner building and several others, and brighter red brick elsewhere.
- Mansions from Udney Park Road (149_-318 onward). Really dark red brick with gabled slate attics. The building data has 14 m flat-topped render.
- Carriageway. The game road is about 6.8 m wide and empty. The real one is roughly 9 m with lines of parked cars. Near s 5440 the real centre is also about 2.5 m left of the road line.
- Low house with cream veranda, pale yellow house with roof railings, and pub with white shutters, navy awning and flower terrace (26_-294, 38_-302, 130_-288). None of these features is expected in the current build; this was not checked in a game shot.
- Street furniture. The two game shots on High Street east of Wades Lane show wheelie bins on the footway and a grey lamp column. The photos show dark green columns with red flower baskets, bollards, steel bike hoops and paler, warmer slabs. The refuge with keep-left signs and the pelican zig-zags were not visible in the shots.

Schema gaps:
- Flush brick street gable with its own windows, stone band and finial, next to a steep slate slope. The only options are a dormer of kind gable or a gable on a bay. This matters most here (eight shops plus the mansion parade).
- One street gable spanning two footprints (-117_-309 with -111_-308)
- True mansard roof: steep lower slope with flat or shallow top, corner turret dormer, iron cresting
- Bay on the first floor only, above a shopfront
- Round-arched windows, grouped triple arches with white surrounds, gothic heads, circular tracery, segmental relieving arches
- Dressings in a second brick colour (quoins, window surrounds, bands); painted brick with visible coursing
- Recessed cream render panel with arched head running over two floors, and a peaked or wavy parapet
- Parapet details: raised name panel, dentil or console cornice, metal roof railing, stone coping colour
- Shopfront detail: fascia colour, letters, stall riser, awning colour or stripes, pilasters and consoles, curved fascia boards, tall sign boards. Stored as extra keys in the shopfront entry; the loader reads only name and kind.
- Shopfront on part of a front, or wrapped round a splayed corner; shopfront projecting in front of a set-back upper wall
- Lean-to veranda on posts; continuous pub awning; shutters; window boxes; hanging baskets on the wall
- Different descriptions for the front, flank and side-road face. Blank or special flanks are prominent at Wades Lane, Watts Lane and s 5690.
- Concave curved front with half-dome porch; splayed corner bay with its own window
- Mock-Tudor timbering and a jettied first floor
- Small extra storey set back on part of a flat roof, in another material (timber cladding)
- Curtain wall on the long sides with brick end walls (office tower)
- Roof tile colour (orange-red, brown and black tiles all count as clay)

Corrected by the checker:
- 42_-292 (Watts Lane corner): the entry wrongly put two shops on one footprint and flattened the whole 171 m2 plot to one storey. It is now a two-storey white painted brick house (eaves 5.6 m, roof kept, one small casement) with only the one-storey shop with the red and white fascia in front. Confidence 0.65; the 4.5 m set-back is recorded in extra.
- New entry at [47,-303]: the low black barber's shop on the Watts Lane corner is its own footprint (15 m2, 3.0 m high). It was moved there from 42_-292, so the file now has 79 entries.
- Red terrace on the right, -188_-341 to -116_-339 (14 entries): the top floor has three sashes per shop (narrow, wide, narrow), with small arched panes in the head and brick heads. The entries had two plain sashes with stone lintels. This is clearly visible in frame 653 for -122_-341 and -116_-339 and carried over to the other 12, whose low confidence values are unchanged. The first floor is assumed to be the same.
- -111_-308 (Vicarage Road corner): the street front has one window per floor, inside the arched panel, not two (frames 657 and 661). The second window was removed.
- 26_-294 (long low house with veranda): roof changed from gable to hip. The hipped west end is what a driver heading east sees (frame 717).

Still doubtful:
- Right side, -188_-341 to -127_-342 (s 5398 to 5463): still inferred. Trees and the camera mount hide the fronts, so first-floor windows, shopfronts and trades there are guesses.
- First-floor windows of -122_-341 and -116_-339 are also assumed; only their top floor was seen.
- -194_-351 (curved corner): the storey count and the roof or parapet were not confirmed; the frames show only the top edge.
- -218_-298 (tower): only slivers show between the trees in the frame I viewed. Seven storeys comes from the footprint data, not from the photos.
- -79_-305 is behind scaffolding, so its front stays a guess. 80_-340 and 130_-317 are mostly hidden.
- -73_-305: I could not confirm the hairdresser trade. The black fascia has gold script that I could not read clearly.
- 42_-292: the schema cannot set a house back behind its own shop, so the baked house wall may stand at the footway instead of about 4.5 m behind it.
- 26_-294: the hip is applied to the whole 338 m2 footprint including rear wings. Look at the roof shape after baking.
- Flush brick gables (21_-330 to 59_-328 and the mansion parade) are only approximated by gable dormers. The real gables stand flush with the wall. This gap in the schema is still open.
- The street file was checked only for valid JSON, brand names and a few features that show in the frames I viewed. Lamp and tree positions, carriageway widths and the possible zebra near s 5512 were not measured again. A Belisha beacon does show in 2019.
- Nothing was baked or viewed in the game. Several footprints are stacked in two or three height parts in the source data, so check that the new eaves heights apply to the whole stack.

## s 5760 to 6140: 50 of 64

Mismatches:
- 1. South-side parade, s 5750-5822 (149_-318 to 218_-303): the game shows a flat-topped 14 m row in pastel green, pink and grey render. In reality it is one dark red-brick Edwardian parade: three floors, a brick gable per unit in the attic, white paired sashes, slate mansards with iron cresting at the ends, and one taller unit with a round-headed gable.
- 2. The view ahead at the bend, s 5900-6030 (352_-246, 364_-258, 364_-210): the game shows a cream Georgian-looking block, flat-roofed red flats and a long 2-storey row of shops. In reality it is a cream 2-storey link block, an orange-brick wing with a red-framed oriel, and a curved 4-level range in yellow-brown brick with pale pink gabled bays and brown tiled roofs. There are no shops.
- 3. The listed 18th-century row on the bend, s 5915-5955 (304_-250, 311_-245, 319_-238, 323_-232): the game shows bright red brick with takeaway and phone shops. In reality these are houses in dark purple-brown brick with a low clay roof, small lead dormers, wisteria, door hoods and tight clipped hedges, ending in a white-painted house.
- 4. North-side stucco terrace, s 5775-5805 (170_-280 to 193_-274): the game shows brown brick with shops on the end house and red bays beyond. In reality it is a white and dusty-pink villa terrace with bays, stepped arched doors, a central pediment with a roundel, and a blank white flank on Cambridge Road.
- 5. The clock tower and gabled brick offices (297_-284, s 5900) are a flat pale rendered box in the game. The white single-storey convenience store beside them (311_-280, 319_-272) is modelled too tall, and as brick or gabled.
- 6. The timber cottage with the huge steep clay roof (281_-253) and the small brick cottage with a pale blue door (274_-256) do not read in the game. The gable-fronted 3-storey funeral director's (291_-253) is flat-roofed there.
- 7. The north-side Victorian semis and the 3-storey villa (204_-271) have the wrong character in the game. In reality they have white or cream surrounds, arched porches, white quoins, round-headed dormers, very wide chimney stacks with rows of pots, slate gables and different door positions.
- 8. Carriageway: the game road is 6.9 m wide throughout, with no parked cars in the shots (traffic was switched off). In the photos cars are parked nose to tail on both sides from about s 5830 to 5900. I estimate the real width at 10-11 m; this was not measured.
- 9. St Alban's west end is a steep orange-yellow brick gable with a small round window and stone pinnacles, and it is the focal point of the street. The game shows a plain pyramid shape.
- 10. Street details not seen in the game shots: the timber churchyard fence (s 5992 to 6085), square timber bollards at the green, long clipped hedges, restaurant awnings and outdoor tables. The game also has a conifer in a front garden and wheelie bins on the pavement that the photos do not show. The big planes over Ferry Road should be checked too, as no game shot was taken there.

Schema gaps:
- Half-basements: windows, basement doors, steps with sloping balustrades and urns. Only the floor height and number of steps can be given.
- Pediments and gables at the roofline that are not tied to a bay, including one that straddles two footprints (178_-278 and 185_-276), and one shared gable over two buildings (275_-285 and 278_-284).
- Shaped, clipped and round-headed gables, stepped parapets, stone coping and kneelers, roundels, tumbled brick, and different cladding on a gable (weatherboard).
- Oriel windows that start at first floor. 'bays' always start at the ground, so the units at 237_-298, 243_-294 and 249_-292 come out wrong.
- A bay's own wall material, colour and quoins (the pink bays on the brown flats), and bays rising above the eaves.
- Different wall finishes along one facade (cream centre with red ends), painted flanks, and per-elevation overrides for side walls that face a side street.
- Dormer position, round-headed or flat lead dormers, and flush brick gabled attics. Only the count and gable or box are available.
- Window heads: round or segmental arches, arched surrounds, hood moulds, lintel colour, keystones and blind windows. The three-part ground-floor sashes were entered as wide sashes.
- Mansard roofs with cresting, towers and clocks, roof colour, chimney position, stack width and pot colours.
- Juliet balconies, iron balconettes, eaves brackets, window guards, wisteria on walls, flagpoles and hanging signs.
- Shopfronts: the baker reads only the name and kind. Trade, fascia and letter colours, stall riser and awning are recorded per unit in extra fields it ignores, as are the 'extra' and 'confidence' fields on each entry.
- Front boundary height, material and colour, and different boundaries along one plot. Also buildings on corners with two street fronts, chamfered corners and curved fronts.

Corrected by the checker:
- 352_-246 (one plot out): this 17 m footprint carries the orange-brick wing with the red-framed oriel, not the cream block. I calibrated camera bearings on the church gable in frames 841, 849, 853 and 857; the gabled bay then falls on the bend of this front. Its entry now holds the orange-wing data, with the gabled bay added at .56 and the window positions revised.
- 364_-258 (one plot out): was entered as the orange wing. It is the low brick hall with a big steep dark tiled roof and a pointed orange-brick gable, seen beyond the wing. Rewritten with confidence 0.55.
- 364_-210: the cream 2-storey block is the south end of this same footprint and is now recorded in extra.southBlock. The three pink bays were set at .06, .3 and .8 along the wrong wall: the baker's front is the 17.6 m north-east wall, where no pink bay was seen. 'bays' is now empty. The two bays actually seen are in extra.bays as world points [344.8,-230.5] and [350.9,-218.9], within about 3 m. The guessed third bay is removed, and front dormers go from 6 to 2.
- 311_-280: was entered as part of the white shop. OpenStreetMap tags it as an office, and it continues the brick offices at 297_-284. Now 3-storey brown brick with no shopfront, confidence 0.5.
- 319_-272: both white shop volumes stand on this footprint. Now two shop units, eaves 4.8 m as a compromise, with the 4.2 m and 5.4 m parts recorded in extra.volumes.
- 170_-280, 149_-318, 218_-303, 237_-298, 260_-292, 275_-285, 291_-253 and 323_-232: the facade data itself is right, but the baker's front wall for these is a side wall. I added extra.elevation with the end points of the High Street wall and a note. The baker ignores this field for now.
- street_5760.json: the unidentified brick hall listed at [335,-300] is building 364_-258. Position, s and note corrected.

Still doubtful:
- Needs a baker change before these entries are used: for the eight buildings with extra.elevation, floors, bays and door would be drawn on the side wall. For example, the door and bay of 170_-280 would land on its blank Cambridge Road flank, and the windows of 291_-253 on its garage side. The baker must take the front wall from extra.elevation, or these entries should be held back.
- The pink bays and the cream south block of 364_-210 cannot be drawn with the present schema. The baker needs per-wall overrides or the footprint must be split. Until then the most recognisable part of the bend will be plain brown brick.
- 364_-258: height, ridge direction and wall openings are guesses, because a tree and a van hide most of it.
- 311_-280: identified from the OpenStreetMap tag and position only; its windows are copied from the office bay next door. The split between the two white volumes on 319_-272 lies somewhere between 45 and 60 % along the front.
- Parade 149_-318 to 218_-303: counting gables confirms that 184_-310 is the taller seventh unit. Fascia and awning colours of the individual shops remain guesses (0.4-0.7), and units east of 184 are mostly behind trees.
- 456_-121, 446_-87 and 451_-83: seen only from a distance; order and bearing fit, details are uncertain.
- Carriageway widths, lamp positions and eaves heights are still estimates. I did not re-measure them, and I checked little of the street file beyond the brick hall and what showed in the frames I viewed.
- Nothing was baked or viewed in the game.

## s 4600 to 5000: 40 of 54

Mismatches:
- Compared at three viewpoints, before any overrides are baked: KartaView 515596521 (road s about 4767), 518618417 (4910) and 518618437 (4953). Side-by-side image: /tmp/claude-0/s/457095916408/scratchpad/s4600/cmp.jpg
- 1. Supermarket (-570_-479): the game shows a pale rendered four-storey block with rows of small windows. It is really a dark brown 1970s brick building, 34 m long, with a deep dark canopy, a blank first floor, one continuous ribbon window, a steep dark mansard and a white corner fin. It closes the view from the junction.
- 2. The five shops before the supermarket (-614_-460, -609_-463, -603_-456, -595_-457, -589_-458) are single-storey lock-ups with the supermarket's blank brown flank above them. The game puts three-storey cream houses on the last three. OSM also gives one level for -595 and -589.
- 3. Left row, house numbers 1 to 9 (-642_-410, -636_-418, -630_-422, -623_-426): really one three-storey 1980s parade in warm buff brick with white casements, white oriels, a red parapet band and a colonnade at the corner. The game shows dark red brick with grey windows next to a cream block.
- 4. Left row, house numbers 13 to 23: really a uniform three-storey London stock terrace with cream window surrounds and a straight parapet. The game mixes cream render, red brick and different heights. -582, -577 and -555 are two storeys or low pitched-roof buildings in the game and three storeys in reality.
- 5. The tall Victorian pair (-769_-360, -763_-363) lacks its white stucco: arched porches up steps, balustraded bays, tripartite windows and gabled half-dormers. The game paints one half flat pink-white, so it does not read as a pair.
- 6. Trees: the real road from s 4600 to 4870 is a green tunnel, with a huge plane at s 4642, an evergreen belt at 4690 to 4745, a weeping birch, an evergreen magnolia and the tree-covered green. The game street at 4760 is open and urban with a few small orange trees.
- 7. Right side at s 4785 to 4800 (-766_-399, -752_-403): the game shows a long plain red-brick terrace-like block. Really these are two detached houses, a cream gable with a tiled roof and a red-brick house with a slate roof, behind a fence and tall clipped hedge.
- 8. Junction: the game view at 4910 has no dark green post-and-rail guard rails, no yellow or white keep-left bollards, no signal heads and no lamp column in view. It has a red telephone box and cycle stands where the photo shows none. OSM comparison: eight signalled crossings in this section are missing from the game.
- 9. The white two-storey house with two dormers between taller neighbours (-632_-451) is three storeys of red brick in the game, so the step in the roofline is lost.
- 10. Kerbside: the full parking bays on both sides at s 4938 to 4970, the zigzags and signalled crossing at 4998, and the cycle hoops outside the supermarket are absent from the game shots. The game has plain double yellow lines there.

Schema gaps:
- Mansard roofs: roofType has only gable, hip, flat and keep. Needed for the supermarket and the Victorian mansion block (-745_-367). I set the supermarket flat with a 1.6 m parapet as a stand-in.
- Front dormers are always drawn pitched. 'kind: box' has no effect at the front, and a dormer needs an exposed front roof slope, so dormers behind a parapet are not possible (-781_-350, -632_-451, -851_-320).
- On shop buildings the mesher reads only 'floors', 'windows' and 'parapet'. It ignores bays, oriels, quoins, band, upperWall and door, so the oriels on -642_-410 and -623_-426 and the quoins on -555_-428 will not appear. I approximated the oriels as wide windows.
- Oriel bays that start above ground level: a bay always starts at the ground.
- Only one front per building can be described. Corner buildings need window, bay and shop layouts per wall (-642_-410 with a colonnade on one face, -640_-450, -657_-386).
- Shopfronts take only a sign name or kind. I recorded fascia, frame, lettering, stall, awning, trade and closed as extra keys, but the mesher ignores them: colours come from the chosen sign and awnings are random.
- Carriage arch through the ground floor: Stableyard Mews passes through -625_-454.
- Ground-floor colonnades, recessed lobbies with a column, and set-back ground floors under a projecting canopy.
- Lean-to tiled pentice roof along a facade (the Oakhurst Close town houses, -657_-386).
- Round-arched windows and doorways, windows grouped in twos or threes with a wide centre light, and window surrounds richer than the flat 'surround' type.
- Gabled half-dormers that break the eaves, and shaped (Dutch) gables (-793_-390).
- Balconies, Juliet rails, balustrades on bays, external steps with cheek walls, and basement windows.
- Exposed flank walls with their own finish: ochre render on the west side of -616_-428, the bare chimney flank of -618_-455, and the supermarket's white corner fin.
- String bands in a colour different from the trim, and striped brick arches.
- Front boundary has one type per building: no gate piers with stone balls, no wall made of panels between cream piers, and no wall or hedge that belongs to no building.
- Bake note: 'buildings_data.py --r68' rebakes only from game drive s 4900, about road s 4909. Overrides further west need that range widened or a full bake.

Corrected by the checker:
- -555_-428: two windows per floor, not three; the first-floor ones are wide modern lights (frames 518618449, 453, 457). Floors and note changed.
- -632_-451: two tall first-floor sashes, not three (515596585).
- -640_-450: added quoins: true. Cream block quoins show at both ends of the building. The mesher ignores quoins on shop buildings, so this will not appear yet.
- -851_-320: the four evenly spaced upper windows did not line up with the bays. It now has a three-bay main block (bays at 0.13 and 0.61, door at 0.37) plus the lower two-window east wing, with one ground-floor window in the wing. The 3/4 to 1/4 split is an estimate.
- -577_-426: the top-floor windows are the same paired casements as the first floor. Both floors are now 1.4 x 1.4 m (they were 1.7 m wide on the first floor and 1.0 m on the top).
- -610_-424, -606_-431, -600_-430, -595_-432, -588_-431, -582_-425, -573_-433, -568_-435, -562_-431: second-floor windows were too small. They are now the same width as the first floor and 1.65 m high (they were 1.0 x 1.4 m).
- Street file: six point items lay inside the mapped road surface and were moved just outside it, with s and off recomputed. They are the trees at s 4659, 4718 and 4745, the right-hand lamp at s 4882, the direction sign at s 4934 and the street name plate at s 4915. The name plate moved about 5 m to the corner footway and is now low confidence.
- Street file: the railing on a low wall at s 4860 to 4880 crossed the hospital drive mouth and the widening carriageway. It is re-laid from s 4865 to 4880 behind the footway, at off -7 to -11.5.

Still doubtful:
- The supermarket mansard (-570_-479) is still a flat roof with a parapet. The roof schema has no mansard, so the most visible roof on the street will look wrong. Its brown-brick flank is also lighter than the front, and only one wall colour can be given.
- The -745_-367 mansard with pedimented dormers and its raised basement are approximated as a third brick storey.
- The oriels on -642_-410 and -623_-426, the corner colonnade, the carriage arch in -625_-454 and the quoins on shop buildings are recorded only in notes, as wide windows or as keys the mesher does not draw.
- Shopfront colours and trades are extra keys outside the documented schema. The baker uses only name and kind, so the recorded fascia colours will not show.
- Low confidence, not confirmable from these frames: -752_-403 (roof and gable only), -766_-399, -793_-390 (gable top and a little of the ground floor), -817_-333 (one glimpse) and the upper floors and roof of -916_-296.
- All window sizes and positions are estimates from oblique views. The -851_-320 main block and wing split is the least certain.
- Several boundary lines still cross mapped drive mouths for about 1.4 to 3 m each: near s 4664, 4685, 4700, 4717, 4744 and 4826. Whoever builds them must leave gaps there.
- Tree, lamp and sign positions are still only good to about 2 to 4 m. The street name plate position is a guess.
- tools/buildings_r68.json now starts at game drive s 5000, so it lists only one of the 40 ids (-555_-428). I checked the ids against the first surveyor's scratch body list, not a fresh bake. '--r68' starts at drive s 4900, so a full bake or a wider range is needed for the overrides further west.
- I did not bake or render the result in the game, and did not check the aerial images.

## s 4200 to 4600: 16 of 34

Mismatches:
- 1. s 4392-4500 left: the 90 m brown stock-brick wall is missing (white moulded coping, white string band, pyramid-capped piers every 4-5 m, iron gates, wall postbox). The game has open lawn down to the footway.
- 2. Garden walls, hedges and mature trees are missing on both sides almost everywhere. In reality the road is a green corridor with houses glimpsed over 1-2 m walls. The game shows open lawns and bare facades. Key trees: cedar s 4585, leaning Scots pine s 4384, oak s 4557, plane s 4632 (just past the section), and the evergreen belt on the right at s 4425-4490.
- 3. Building -1085_-267 (s 4430-4470) is a plain five-storey flat-roofed block in the game. In reality it is pale buff brick with triplets of round-headed windows, a grey standing-seam mansard with dormers, a glazed link and an older stucco-based wing.
- 4. The villa pair -1212_-244 / -1196_-248 is plain gabled yellow brick in the game. In reality it is brown stock with a white stucco ground floor, white band, bracketed white eaves, paired white-surround sashes and a low hipped slate roof.
- 5. -970_-280 on the Gloucester Road corner is red-brick flats with a flat roof in the game. In reality it is a stock-brick Italianate villa with white bands and a hipped roof.
- 6. The belvedere tower with a pyramid cap (about 14 m) on -1169_-248 is missing, as is the tile-hung mansard block beside it. The tower shows in the frames from about s 4270 to s 4315.
- 7. Road centre: the game has a single dashed line and continuous double yellow lines. In reality there is a hatched centre strip all the way, three refuges (s 4220, 4334, 4407), and no yellow lines before s 4600 except the bus stop cage. The carriageway also looks about 1.5 m wider than the game's (estimated).
- 8. The signal-controlled pedestrian crossing at s 4494 is missing in the game data, with its zigzags and white-edged signal heads.
- 9. s 4510-4592 right: the tall ivy-covered black metal fence, a continuous dark green wall, is an open lawn in the game.
- 10. -948_-285: the red-brick and white-panel 1960s flats with white-railed balconies appear as generic stock brick in the game.
- 11. Lamp columns are silver-white in the game. In reality they are dark green with a short arm and a flat oval lantern.
- 12. s 4506-4597 left: the service road is present, but its verges are paved or leaf-covered in the game. In reality they are grass with setts at the noses, and parked cars line the north side (the comparison shots ran without the traffic module).

Schema gaps:
- Mansard roofs (steep tiled or metal storey with dormers): entered as an extra flat-roofed storey with an upperWall finish
- Towers and belvederes with their own height, plan and cap (-1169_-248)
- Different treatment for parts of one footprint: wings, glazed link, set-back end bays (-1085_-267, -1212_-244)
- Balconies with railings, and white panel or brick spandrel bands (-948_-285, -916_-296)
- Bracketed eaves, deep frieze, corbelled cornice, channelled stucco and arcades
- Round-headed or arched windows, keystones, and window groups or triplets
- Gable detail: half-timbering, bargeboard style, and a gablet over a bay
- Separate wall colours for side elevations and for a cross gable against the main wall
- Front boundary height, colour, coping, white bands, pier spacing and caps, gates and stepped lengths: only a boundary kind exists
- Chimney position, width and colour: only a count exists
- Lean-to tiled porch across part of a front
- Dormers on a chosen slope: only front or rear counts exist
- No confidence field: confidence is written at the start of note

Corrected by the checker:
- -1106_-324 moved to -1144_-319 (conf 0.35). In frame 357 the pale gable lies about 16 degrees right of the road; -1106 would stand at about 11. This was the only wrong footprint id found.
- -1212_-244: `floors` apply only to the 10.2 m main front wall. I removed the end-bay window that would have been drawn on that wall and moved the window pair from 0.55/0.82 to 0.38/0.71, measured in frame 345.
- [-1182,-251] mansard block: it has four top-floor windows, not three (one wide in the set-back part, three in the front plane). First-floor sashes moved to 0.37/0.65/0.89.
- -1210_-308: the bake uses the blank Blandford Road wall as the front, so the bay with gablet would have landed on it. I removed `bays` and set empty floors. The note says where the bay really is.
- -1169_-248: removed `bays`. The bake uses the Anlaby Road wall as the front, but the canted bay faces Hampton Road.
- -1256_-291: removed `bays` for the same reason (front taken as the east wall). The note wrongly put two small windows in the east side wall; they are at the east end of the street front.
- -1027_-276: note now says the gable direction is uncertain. No values changed.
- street_4200.json, right side: the wall at s 4212-4300 ran across the mouth of Bushy Park Gardens. Split it and added the mouth at s 4229-4239.
- street_4200.json, right side: added the Blandford Road mouths at s 4323-4330 and s 4502-4510, and the private road entrance with two cream gate piers at s 4431.
- street_4200.json: added two missing right-hand lamp columns at about s 4368 (frames 353, 357, 361) and s 4486 (frames 405, 409). The first had been merged with the lamp at s 4398, whose frame list I corrected.

Still doubtful:
- -1144_-319 is still a weak match: one distant frame, partly hidden, and it could be a neighbour.
- -1320_-259, -1229_-239, -1027_-276 and -1009_-279 are mostly hidden by trees or the camera mount. Their wall material, storeys and bay positions are partly guesses.
- Bays on the Hampton Road side of -1169_-248, -1210_-308 and -1256_-291 cannot be entered: the bake picks a side-street wall as the front and the schema has no way to choose another.
- -1085_-267: the bake picks a north wall (nearest street Kent Drive) as its front, so any later window layout would land on the wrong side. Its four parts and arched windows are also not expressible.
- [-1182,-251] gets no street-front wall in a trial bake, so its `floors` have no effect until the bake is changed.
- The set-back end bay of -1212_-244, the belvedere tower on -1169_-248, true mansards and the balconies of -948_-285 are not expressible in the schema.
- Position lag is not a constant 11 m: a fit to frame 345 gives about 3 m, and frames 349 and 353 did not fit cleanly. Along-road errors may reach 10 to 15 m around s 4300-4340, more than the 5 to 8 m stated in the file. I left that statement and the existing positions unchanged.
- Inbound stop near s 4243 is unresolved: the photo reading says 4243, game data 4254, OSM 4286. Carriageway width of 8.5 m is an estimate.
- Ground floors, doors and rears are unseen almost everywhere. Frames 301, 305, 309 and 337 are empty files, and I did not retry them.
- I did not view the overrides rendered in the game.

## s 3840 to 4200: 41 of 42

Mismatches:
- Compared as the game was before these overrides: photos 173, 197, 233, 245, 261 against shots at s=3858, 3908, 3991, 4023, 4052 with eye=9,0,1.5,0,5. (eye=0,0,... puts the camera inside the bus saloon.) I also applied the overrides in a scratch copy: all 41 match a building, and five views rendered much closer to the photos. Nothing was applied to the repo's own data.
- 1. -1442_-197, s 4055-4100 south: the game drew a beige concrete office block. It is a terrace of eight Victorian stock-brick houses: white quoins and old shopfronts at Laurel Road, painted ground-floor bays, black railings, and two lower shops at the east end. The override fixes the material and windows, but one footprint still gives one roof height and one colour.
- 2. -1498_-148, the Alpha Road corner pub: the game drew a plain red-brick house. It is coral-red painted brick with a black plinth and fascia band, teal corner door, cream sashes and large flower baskets. With the override the Hampton Road side is red, but the Alpha Road ground floor, which the approaching bus sees first, is still bare brick with an invented bay and porch.
- 3. Junction corner -1634_-104 and three small shops, s 3855-3895 north: the game drew a cream shop and red-brick houses. It is an 1895 red-brick corner building with a slate turret and weathervane and three black-and-white gabled oriels, then three single-storey lock-up shops. The turret is still missing.
- 4. Shop parade s 3893-3921 south (six units): the game drew a cream Victorian terrace with pitched roofs, bays and chimneys. It is a flat-roofed two-storey grey-rendered parade with six shopfronts. The override fixes most of this, but the game picks its own sign colours.
- 5. Terrace of five, s 3959-3980 north: the game drew Victorian houses with bays. It is a 1960s row with a red fish-scale tile-hung first floor, white windows, yellow brick piers and box hedges.
- 6. Grounds on the south side, s 3918-4022: the game showed open lawn with a low red wall. It is a dark brick wall with 2 m piers and black railings, overhanging trees, and one tall bare tree. In the preview a wall and railings now appear there from other data, but without tall piers or heavy tree cover.
- 7. -1483_-178, s 4030-4045 south: the game drew one red-brick block. It is three houses painted white, blue-grey and pinkish beige, with a bare stock-brick west gable. The override can only make the whole block blue-grey.
- 8. North side s 4020-4095: the tall dark lime clump and the large weeping birch behind the bus stop were missing or replaced by small trees. The flats have a slate mansard with dormers, not plain brick storeys.
- 9. Kings Road inbound stop: the game draws a glass shelter. The photo and OSM both show no shelter or bench, only a flag and a black bin.
- 10. Smaller misses: no full row of parked cars at s 3932-3990 north, no wheelie bins on the frontages, no zigzags seen at the signal crossing (s 4122, not checked in a shot), and dark tarmac footways drawn as pale slabs.

Schema gaps:
- Second street face: in the preview, floors, bays, door and shopfront applied only to the main front, so corner buildings (pub, 1895 corner shop, Laurel Road corner) get an invented side elevation. A per-face or per-heading block is needed.
- Splitting one footprint into several houses with their own colour, storeys, eaves and shopfront (-1442_-197, -1483_-178, -1567_-119, -1407_-213).
- Different side or gable material from the front: stock flank with a red or rendered front (-1567_-119, -1483_-178, -1622_-135), or two materials stacked on a flank.
- Corner turrets, spires, weathervanes and date plaques.
- Applied half-timbering (timber colour, infill, pattern) and oriels or bays that start at the first floor.
- Shopfront detail: fascia colour, surround, stall riser, awning, projecting sign and vacant or boarded state. I wrote these as extra keys (trade, fascia, surround, stall, awning, panels); the current code reads only name and kind.
- Pub front: a fascia band over painted brick with sash windows and no shop glazing, plus hanging baskets, picture sign and parapet name panel.
- Shops on only part of a frontage, for example two units at one end of a terrace, or a single-storey wing beside a two-storey part.
- Mansard roofs and a set-back clad top storey. I approximated the mansard with a 45 degree gable and box dormers.
- Brick bands or voussoirs in a second colour, a painted plinth, and projecting party-wall piers. band and quoins use one trim colour.
- Bays with tile hanging between floors, and a continuous lean-to canopy joining bays and doors.
- Balconies, creeper on walls, and lean-to side extensions.
- Boundaries: height, material and colour, tall piers, separate types along one frontage, rails on lawns, panel or concrete-post fences, forecourt parking.
- No confidence field; confidence is written in note as high, medium or low.

Corrected by the checker:
- Footprint match, -1371_-234 / -1354_-242 (s 4164-4183 south): the second half of a house had been recorded as the next house. The black-timbered white half and the beige half with cream timbers share one roof and both stand on -1371_-234. I rewrote both entries. -1354_-242 is now white render over red brick, low confidence, from a small copy of frame 293.
- Footprint match, -1417_-171 / -1410_-170 (s 4097-4103 north): by my bearing estimate, the banded brick front in frame 273 belongs to -1417_-171. I moved the red bands and stock brick there. -1410_-170 is now marked as not clearly seen and assumed to match its neighbour.
- -1586_-148: the roof ridge was turned the wrong way. The narrow gable with one small window faces the road, and the long blank flank with the lean-to porch and board gate faces the drive. The invented street door is removed.
- Tile-hung terrace of five (-1551_-130, -1546_-131, -1540_-133, -1536_-135, -1531_-136): the ground floor was mirrored. The door is on the left and the wide window on the right.
- Shop parade upstairs windows: the two end units (-1622_-135, -1596_-143) have one wide window and no narrow one. Units -1617_-137 and -1606_-140 were mirrored (narrow window left, wide right).
- -1483_-178: all three houses have a ground-floor bay (canted, square, square), not just the west one. The porch is moved to the far west corner.
- -1407_-213: four houses with four bays and gables, not three. Bay, window and door positions are reset.
- street_3840.json lamps: five columns moved, by about 8 to 26 m, using estimated distances from two or more frames: (-1598,-134) to (-1619,-128), (-1545,-152) to (-1557,-149), (-1459,-169.5) to (-1466,-166.5), (-1406,-193) to (-1419,-187.5), (-1372,-216) to (-1396,-206.5). Three missing south-side columns added at (-1503,-166), (-1361,-222.5) and (-1347,-230).

Still doubtful:
- -1403_-177, -1396_-180, -1410_-170, -1355_-189 and -1354_-242 are barely visible in any frame, so their material, windows and roofs are low confidence.
- The east and middle houses of -1483_-178: doors were not seen, and bay positions are good to about 1 m only.
- The west gable of -1407_-213 is behind the camera mount and is assumed.
- The ground-floor layout of -1606_-107 and -1559_-122 is partly guessed because hedges, trees and cars hide it.
- Lamp positions are still estimates, about 4 m. The two new ones near the outbound stop (-1361,-222.5 and -1347,-230) are low confidence, and (-1521.5,-147) may be about 4 m too far east.
- One entry still gives one colour and height where the photos show several: -1483_-178 (three colours), -1442_-197 (eight houses, the last two only two storeys) and now -1371_-234 (two different halves; the game will draw it all white).
- Still not expressible with the documented fields: the corner turret and first-floor oriels of -1634_-104, the pub's black fascia band and its red Alpha Road side, and the stock-brick flank of -1567_-119.
- The mansard of -1437_-164 is still entered as a 45 degree gable. The bake code accepts an undocumented mansard field that would fit better; I did not switch to it because I made no render to check it.
- Not recorded: the cafe building -1647_-130 at the south corner, hidden by the camera mount.
- Trades come from OSM, not from the 2019 photos. The shopfront of -1634_-104 was boarded up, so its fascia colour is unknown.
- Extra keys inside shopfront (trade, fascia, surround, stall, awning, panels) are not in the documented schema. The bake reads fascia, stall and awning; it ignores trade, surround and panels.
