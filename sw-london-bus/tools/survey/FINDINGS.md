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

# Lock to Twickenham survey: checked findings

## s 6100 to 6800: 31 photo, 36 inferred, 19 unknown of 82

Mismatches:
- Compared from game shots at three photo viewpoints (drive s 6329, 6351, 6530) on the current build, plus preview shots with these overrides baked in a private copy, since deleted. The live game is unchanged: tools/buildings_data.py only reads sections listed in CHECKED, and 6100 is not in it. I left that sign-off alone.
- 1. Victorian terrace, s 6340 to 6410 left. The game shows a plain dark red brick BACK wall with scattered small windows. The real one is yellow-brown brick with heavy white stucco, a white attic storey of pedimented dormers, tall round-headed windows and raised paired doors. The cause is that the houses stand too far back to count as street fronts; front_wall fixes it, and the preview now reads as the real terrace.
- 2. The southernmost footprint of that row (237_22) is not a Victorian house at all: it is a four-storey flat-roofed 1960s block with balconies. The terrace is seven houses, not eight (seen in two photos, confirmed by laser heights).
- 3. Road width. The game road is 6.8 to 8 m kerb to kerb all through. The aerial photo shows about 9 to 13 m, with cycle lanes both sides (dark red in 2011), white hatching, parking rows and three islands. None of the islands is in the game. This changes the look of every view.
- 4. Lock wharf flats, s 6270 to 6440 right (334_50, 297_71, 274_117). The game has one white block and two brown brick ones. The real ones are a matching set in terracotta-pink render and buff brick, with rows of white-railed balconies and stepped metal roofs.
- 5. Semis, s 6440 to 6570 left. The game has bright red brick with dark slate roofs and gabled bays. The real ones have brown clay-tile hipped roofs, dark brick below the upper sills, white render between the upper windows and canted bays with their own small hipped roofs.
- 6. Square blocks, s 6577 to 6640 right (150_262, 108_307 and one behind). The game gives them the default Victorian yellow brick. They are dark brown brick with a near-black mansard storey.
- 7. Inside of the bend, s 6290 to 6340 left. The game has open lawn with white pickets. The real edge is a 1.8 m weathered grey timber fence with dark conifers and horse chestnuts behind it.
- 8. Manor Road 4 (420_-41). The game has a brown brick Georgian-looking house. The real one is a white modern block with blue-green panels, behind a curved, almost black brick wall.
- 9. The zebra crossing at s 6671 by the Grove Gardens stops is not on the map and does not show in the aerial photo.
- Landmarks that deserve hand-modelling, in order: the seven-house terrace with its dormers, steps and hedge; the three pink and buff wharf flats; Manor Road 4 with its curved wall; the photographed pair of semis with the monkey puzzle tree in front, repeated along the row; the recreation ground entrance with its board, path and big trees. The church at the crossroads belongs to the previous section.

Schema gaps:
- Houses set well back get the back-wall treatment unless front_wall is given. The bake could treat any wall facing the bus road within about 35 m as a front.
- centre (a second wall finish across part of a front) is ignored for style modern, so the buff brick of the wharf flats and the blue-green panels of Manor Road 4 do not appear.
- No stepped single-pitch or butterfly roofs, no glazed corner towers, and no long stacked balcony rows with a railing type and colour. 'balconies' works, but it is undocumented and only switches a standard pattern on.
- Round heads can be set for all floors or the first floor only. The terrace needs them on the ground floor only.
- No recessed door bay and no real flight of front steps with sloping white side walls; steps currently shows as a white block under the door.
- upperWall was meant to start at a floor. I used from: 1.35 to start it near the window sills. It works in the preview but is undocumented.
- No separate hipped roof over a bay, no lean-to porch, and no single end wall in another material (the pink-brown brick ends of the slab at 216.5, 183.4).
- One footprint holding a pair of houses still gets one door; the semis need two.
- The terrace has 20 window bays over seven equal footprints, so windows and doors are evenly spaced in each house rather than exactly placed.
- No field for facts seen only from the river side; I put that in the note and lowered the confidence.
- Street file: the road has no way to hold a cycle lane colour, hatching or parking rows with a width, unless the kerb work now in progress adds one.

Corrected by the checker:
- 435_-93 (corner of Manor Road and Ferry Road, river side): was INFERRED, style 'modern', 'wall finish not known'. Four 2019 KartaView frames (518618917, 921, 925, 929) show it clearly: a three-storey Victorian block in yellow-brown stock brick with a low hipped slate roof, two tall stacks and round-headed top windows. Now PHOTO, 0.92. The five-window Manor Road side that the bus passes is added.
- 427_-100 (listed as left out): it is visible in the same frames. Added as PHOTO, 0.82: a single-storey stock-brick range with a dark slate roof and small high windows, behind a wall with piers and boarded panels. It overrides the shorter entry in overrides_5760.json.
- Garden wall with the MANOR RD name plate: it was on the wrong side of the road. It belongs to the corner block 435_-93 on the river side, where the 2019 frame shows the brick wall, hedge and letter box. Moved in street_6100.json, with height changed from 1.8 to about 1.4 m (estimate). The inland corner (402_-112) has a low timber paling fence instead. Both the building entry and the street file are changed, and the wall beside 427_-100 is added.
- 446_-87 and 451_-83: three frames show this pair, two of them clear, not only the blurred one cited. The two halves now mirror each other with their bays towards the middle. Gables are taller and have an attic window. Confidence raised from 0.65 to 0.70. Door positions are still assumed.
- 150_262, 108_307 and the block at 134.7,292.3: labelled PHOTO, but the camera bearings show the photographed blocks are two others on the river, near (170,285) and (127,333). Relabelled INFERRED with confidence lowered to 0.45 to 0.5.
- Block at 134.7,292.3: laser top is 11.2 to 12 m, not 8.9 m. It has one more storey than its neighbour: now 3 storeys plus the mansard, eaves 8.5 (was 2 storeys, 5.9).
- 153_191: relabelled from PHOTO to INFERRED. Only slivers show behind the monkey puzzle tree, and nearly every field was copied from 162_175.
- 175_243, 168_248, 198_210, 150_262, 108_307, 134.7,292.3 and 71_383: the boundary claimed a wall plus hedge although the road side was never seen. Reduced to hedge, which is what the aerial photo supports.
- 85_339 and 79_347: unsupported front wall removed.
- 311_4: confidence lowered from 0.55 to 0.50, with a note that 330_-6 lies on nearly the same line of sight. 334_50: note now explains four storeys at the ends and five in the middle.
- street_6100.json: letter box evidence is now PHOTO (seen in KartaView 518618929), and a real development's name was removed from a note.

Still doubtful:
- 162_175 rests on one 2011 picture. My camera fit favours it clearly over the houses either side, but not beyond doubt. 174_158 depends on the same match, and the INFERRED semis 195_126, 185_142, 140_205 and 131_220 copy the design.
- 311_4: only one brick corner is seen, and it could be a neighbouring house.
- The three square blocks and the seven other river-side buildings (244_154, 216.5,183.4, 198_210, 175_243, 168_248, 274_117, 71_383) have no photo of their road side. Their road fronts are assumed.
- Schema limits: the wharf flats' buff brick panels and Manor Road 4's blue-green panels are stored in 'centre', which the surveyor reports is ignored for style modern. Undocumented uses remain: 'balconies' and upperWall from 1.35. I did not test these.
- Eighteen buildings still have no entry. 110_242, 48_314 and 65_409 matter most from the bus.
- Road widths and markings come from the 2008 aerial photo; I did not re-measure them. Lamp positions, the lengths of the new corner fence and wall, and their heights are estimates.
- The zebra at s 6671 is called 'not in reality' from the map and the 2008 aerial photo only. No recent picture confirms it, so check before removing it.
- No street picture covers the left side of Manor Road from s 6120 to 6270 or either side from s 6560 to 6800, so wall finishes there are unknown.
- The live game is unchanged: 6100 is still not in CHECKED in tools/buildings_data.py, which I was not allowed to edit.

## s 6800 to 7500: 31 photo, 33 inferred, 17 unknown of 81

Mismatches:
- Junction control: the game puts traffic lights at Cross Deep / Waldegrave Road (drive s 7443 to 7458). The real place is a painted mini roundabout with splitter islands on every arm, a zebra with Belisha beacons on Cross Deep and a second zebra on Waldegrave Road. The game also has a signalled crossing at drive s 7025; none is mapped or visible in the 2008 aerial photo.
- Street edges: with the nature layer off, the game shows open lawn and low walls on the river side. In reality there are 1.5 to 2 m brick walls and 2 to 3 m clipped hedges almost all the way from s 7150 to 7390. Houses there stand about 20 m back and are mostly hidden. The street file gives each stretch.
- West side houses, s 7020 to 7140 and 7200 to 7400: the current game shows random red, brown and stucco terraces. The real ones are repeated white rendered pairs with brown tiled hipped roofs, two front gables close together over bays, and a central brick stack. I baked the overrides in a throwaway copy and the row then clearly resembled the 2011 photo.
- The motor garage at 7403 is a plain flat box with no yard in the game. It is really a white stepped-parapet front with blue edging and a forecourt of parked cars.
- Road width: the game road is 6.8 to 8.0 m. The real one is about 9 to 11 m from s 6965 on, with parking bays on the left, advisory cycle lanes, a hatched centre strip and an island at about s 7212.
- Large trees: evergreen oaks at 7156 to 7180, an 18 m tree belt at Mallard Place (7087 to 7115), purple maples at 7310, 7385 and 7401, and a copper beech over the road at 7486. The game's trees here are ordinary autumn trees.
- Red-brick gabled town houses at the roundabout (7463 to 7480): the game has them as plain houses with no front gables.
- Number 51, the white modernist house (7136): the game has a stock-brick building with a hipped roof.
- Landmarks that deserve hand-modelling, in order: (1) the mini roundabout with its zebras, islands, stone planter and bench, tan curved wall and Radnor Gardens railings; (2) the white garage front at 7403; (3) the white modernist house at 7136 with its set-back terraces, shutters and stair; (4) the four red gabled town houses at 7463 to 7480; (5) the orange-brick corner shop at 7423 with the blue boatyard board; (6) the small tower with a tiled pyramid roof at the Mallard Place entrance, 7070, which is only inferred from the air and laser heights.

Schema gaps:
- To switch these files on, add 6800 to CHECKED in tools/buildings_data.py. In my throwaway copy the bake reported 458 overrides in total and 457 used; I did not trace the unused one.
- No way to add a missing building or extend a footprint; the only operations are drop and cut. Missing or cut short: most of the mock-Tudor pair 42 and 44 (centre -72.8, 772.4, about 14 x 9.5 m, 8.9 m high), the south half of -85_814 (centre -82.7, 803.5, about 11.5 m square), a riverside villa at 59.8, 577.9 (18.5 x 13 m, 10.1 m high) and the south half of 53_605 (centre 53.1, 595.1, 14.1 m high).
- Only one door per building, but most footprints here are pairs with two mirrored doors. The second door is recorded in extra.secondDoor, which the game ignores.
- Only one wall finish and one window colour per footprint. -122_902 is really two pairs, white with dark brown windows to the south and grey pebble dash to the north, split near y 903. A cut operation would solve it.
- No upper floors set back behind terraces, no shutters and no outside stairs, so the white modernist house bakes as a plain white box.
- No swept (catslide) eaves for -195_1005, no porch roof on posts across a whole house end, no round windows, and no rounded corner for -230_1031.
- cornice, finials, bandColour and timber must be colour strings; writing true crashes the building worker for the whole cell. The schema text at the top of buildings_data.py does not say so for cornice or finials.
- Bays default to red brick or hung tile on render houses unless colour and panel are set. I set them on all render and pebble bays in this section.

Corrected by the checker:
- ONE PLOT OUT (picture 169993232080772, corner of Michelham Gardens). The camera really stood about 20 m further south than assumed. The sight-line fit is near perfect in the new position (residual 0.1) and poor in the old one (36). The next three corrections, and the street furniture moves, follow from it.
- -32_809 (number 43): now carries the white stucco house with cornice, tall undivided sashes and pale grey slate hipped roof with three rooflights. PHOTO 0.8, was INFERRED 0.45. The photo gives eaves about 7.5 m and ridge about 10.5 m; the 2022 laser gives a hipped roof with a 10.2 m ridge. Windows changed from sash22 to sash11.
- -37_831: that description was wrongly here. Now INFERRED 0.45 (long gabled house from aerial and laser, wall and roof finish left to default). Only its new red brick wall with white-capped piers is from the photo.
- -85_814: now the white roughcast house with timber porch gables, tiled skirt roof and front rooflight, which had been put on -91_832. One gable and bay instead of two, because the footprint holds only half of the pair. PHOTO 0.7.
- -91_832: lowered from 0.7 to 0.5. Only the roughcast, tiled lean-to and one casement are from a photo. Its gables were moved to the south end, where the aerial photo shows them; the note says the northern 14 m is a guess.
- -78_782 (number 42): the cream north flank with one casement belongs here, not on -85_814, and was added as a side elevation. The yellow brick flank and leaded bays belong to number 44, outside the footprint, so the windows were changed from leaded.
- -122_902: the front is two walls with a 2.8 m step, so four gables on one wall was wrong. Now a white south wall (two bays with gables, plus a third gable over a later wing) and a separate grey-buff pebble-dash north wall with two gables. No cut operation is needed.
- -189_1069 and -189_1073: top floor now has two narrow sashes under each tile-hung gable, not one wide window.
- -66_896: note wrongly quoted 6.7 m as laser eaves. The laser survey calls this roof flat, which the photo disproves; the eaves are now stated as judged by eye.
- -63_881: the note said 2022 laser; the data is from the 2012 flight.
- -43_848 and -48_858: the clipped conifer hedges in picture 305872691607208 stand in front of these two, not number 43. Boundary set and noted.
- street_6800.json: traffic island moved 16 m south, to route s 7215 (drive s 7196). One lamp moved about 19 m south to route s 7215, one about 18 m south to route s 7178, and the young whitebeam about 27 m south to route s 7228.

Still doubtful:
- White pairs -29_655 to -48_695: the 2011 photo fits this set or a set one pair further south about equally well. All look alike, so the visible effect is nil.
- -85_814 is the unseen north house, drawn as a mirror of the south house in the photo. The south half of the pair, and most of 42 and 44, are still missing from the building data.
- -122_902: the south windows are dark brown in reality, but the format allows one frame colour per building, so they stay white.
- -32_809: photo eaves (about 7.5 m) are higher than the laser's (6.9 m). I set 7.4 m.
- -66_896, -27_786 and -63_753 are distant or partial glimpses at confidence 0.5. -10_617 is matched only by its order along the row.
- -63_881 was under scaffolding in 2022; its present look is unknown.
- -26_659 keeps the map's flat roof although the aerial photo shows pitched tiled wings. A courtyard footprint like this needs hand modelling.
- -14_569: the laser reading is unsettled (eaves 5.9 m against 8.3 m in the map data). Low confidence.
- Drive s 6800 to 7000 has no street-level picture, so finishes there remain guesses, correctly labelled INFERRED.
- Moved street items are good to roughly 5 m. The other lamps and walls placed from the 2022 pictures were not all re-solved.
- gap/index.json and data/survey/street_photos.json still list river-side footprints for Commons picture 110244317, which shows the west side. I was not allowed to change them.

## s 7500 to 8150: 41 photo, 21 inferred, 16 unknown of 78

Mismatches:
- How this was checked: game shots at four viewpoints (drive s 7538, 7738, 7862, 8114) before and after a trial bake in a scratch copy, compared by eye with the photos, plus closer after-only shots. All 62 entries matched a footprint. The last edits (Cross Deep House quoins removed, window counts on its wings) were baked but not shot again. Section 7500 still has to be added to CHECKED in tools/buildings_data.py before it shows in the game. The list runs from most to least harmful to recognition.
- 1. Riverside school, s about 7740-7830 right (-79_1320, -85_1330, -79_1342, -59_1345). Real: orange-red brick, half-timbered gables, black-and-white tower with a pagoda roof about 18 m high, low white-balustraded street range and a pedimented brick gateway. Game before: a plain red flat-roofed block. After: better colours and a gable, but still no tower, street range or gateway. HAND-MODEL FIRST.
- 2. Six-house terrace, s about 7585-7625 left (-178_1185). Game before: a flat-roofed brown block of flats. After: six white bays and six white gabled attics, close to the photo. Still missing: attic balconies, the all-white fifth house, orange ridge tiles, mixed front boundaries.
- 3. King Street Parade, s about 8115-8175 right. Game before: red houses with doors and bay windows at the bus stop. After: shops, brown-red brick, three gables. Still missing: blind brick arches in the gables, raised brick bands, one smooth curved front. Garden fences and bushes still stand in front of the southern shops and should go.
- 4. Cross Deep House, s about 7955-7995 right. The five-bay brick centre and lower wings are entered, but the 2.5 m brown brick street wall, pineapple gate piers, lantern arch, white doorcase and Gothic glazing are missing. The street currently looks open there. HAND-MODEL (house, wall and gates).
- 5. Black-and-white lodge opposite the school, s about 7785 left (-103_1345). Game before: a plain red gabled house. After: white upper floor, gables and dark trim, but no curved timbering and wrong small windows. HAND-MODEL.
- 6. Large pub and hotel, s about 7640-7690 left (-178_1246). Game before: a large flat-roofed block. After: red brick with a tiled roof and dormers. Still missing: glass front extension, balustraded bow, layered low roofs of the south wing, forecourt with planters, birch and parasols.
- 7. Heath Road corner block, s about 8150-8175 left (3_1691). Missing the white ground-floor arcade, the timbered corner gable and the teal clock. HAND-MODEL the corner.
- 8. Boundaries. Real: high brick walls, hedges and railings almost all along the river side, including the Radnor Gardens wall with black railings (about s 7480-7600). Game: open grass and pavement by the park.
- 9. Junctions. The map has a zebra with a refuge at the roundabout (s about 7490), where the game has traffic signals. The signalled crossing outside the school (route s 7776) is missing from the game.
- 10. Road surface. Real: painted cycle lanes both sides, a right-turn pocket at Bonser Road and mostly single yellow lines. Game: double yellow lines and no cycle lanes.
- 11. Wine shop and its car park (s about 7550-7580 left), Ryan House (-108_1297, white villa on the footway) and Grove Lodge (47_1633, two white curved pediments) have their main shapes entered. The black timber barrier and big round sign at the wine shop, and the columned porch at Ryan House, are missing.
- Other landmarks worth hand-modelling: Radnor Gardens summer house (-149_1123) and the war memorial with its bronze soldier; the pale stone gate pier with an urn at s about 8088 right.

Schema gaps:
- One footprint with several characters (six-house terrace, pub plus 1990s wing, school) needs per-part walls, colours, roofs and heights.
- Front range and low rear parts in one footprint (parade units, 1 to 4 m high behind) cannot have different heights.
- sides takes a wallColour but always uses the render texture, because the key 'wall' already holds the position. Brick flanks therefore look painted, for example the stock-brick flank of -178_1185.
- dormers.front is applied per roof slope or unit, not as a total: five on the pub gave a continuous row, so 1 is entered and the true count is in extra.
- tower always carries a clock, so the school's pagoda tower could not be entered.
- timber is a plain grid over the whole upper wall, whatever the wall material: no curved braces, no timbering limited to a gable.
- No fields for: glazed octagonal stair turret, balcony on top of a bay, glass conservatory, ground-floor arcade, corner clock, columned porch, balustraded balcony or parapet, solar panels, catslide roof.
- No curtain-wall or spandrel panel colour (school block -136_1331), and no pointed Gothic glazing, blind windows or blind arches.
- front.boundary has no height, material, coping, gate piers, gates or finials. These are recorded in street_7500.json instead.
- bays.panel is a flat colour, so a red brick apron looks like paint.
- Shopfronts have no field for console blocks or for a fascia that follows a curve.

Corrected by the checker:
- ONE PLOT OUT, wine shop: the grey-clad wing with the roller shutter (Mapillary 337931095161432) is footprint -193_1138, not -192_1129. New PHOTO entry -193_1138 added. -192_1129 is the strip behind the shop, seen only from the air, so it is now INFERRED (confidence .35).
- ONE PLOT OUT, school: the single-storey range with balustrade, door and gateway is -79_1342; -85_1330 is the three-storey block with TWO half-timbered gables at the footway; the timbered part and the pagoda tower are on -73_1337. Notes, windows, door and gables rewritten and -73_1337 added. The game draws no timbering on that inner body, so it is entered as school brick, with the real finish in extra.
- -56_1464 (white house): perspective shows the 2026 photo covers only the northern 40 per cent of the front. Porch moved from .84 to .92 and bay from .30 to .73, windows repositioned, unseen southern part marked INFERRED, confidence .9 to .8.
- -49_1478 (half-timbered house): gable narrowed from 5.6 m to 4.2 m and moved to .17. Ground-floor windows moved to .45 and .82 and the door out of the way of one of them. Garage and side porch noted in extra.
- -9_1493 (south outer wing of Cross Deep House): was two storeys, 5.4 m eaves. The photo shows a low pyramid slate roof starting near the top of the street wall, so now one storey with 3.2 m eaves. 5_1519 (north outer wing): eaves raised to 6.0 m.
- -5_1498 and 2_1513 (stock-brick wings): the photo shows a flat parapet with no roof, but the game drew pitched gables. Now a flat roof with a parapet.
- 57_1680, 57_1686, 66_1687 (three gabled parade units): the projecting gable panel hid every upper window in the game. Projection removed; windows now show as in Geograph 4561059.
- The same hidden-window fault was fixed on 47_1633 (Grove Lodge, windows over both entrances), -103_1345 (timbered lodge, whose timbering now shows), -85_1330 and the porch gable of -56_1464.
- 63_1701 and 67_1708: cited Geograph 3699678, which does not show the parade. Now cite Commons 115627749 (2012), which does. 63_1701 is labelled PHOTO for the walls and INFERRED for the shop.
- 3_1691 (Heath Road corner): entered as offices behind the arcade; the 2012 photo and map tags show glazed shops, including sports. Trade and sign type changed, arches described as semicircular, and the different window rows on the Heath Road side recorded.
- 54_1649 (surgery): its sign type would have given it a vape or phone shop sign; changed to the health group. 59_1696: note corrected, since the unit is in the photo but far off.
- -108_1297 (white villa): low second door with a six-pane window above, at the south corner, added to extra.
- Street file: the roundabout zebra, the school crossing and the school-side guard rail were INFERRED but are visible in photos, so now PHOTO. The lamp at s 7939 is dark green, not grey.
- Street file, added from photos: guard rail on the lodge side (s 7752-7800), a grey lamp past the lodge (s about 7800) and three green lamps on the west side (s about 7962, 7981, 8004). It now has 82 features.

Still doubtful:
- -47_1519 (s about 7955 left) and the small building behind it (-53_1533) have nothing standing in the laser survey, but the game still draws -47_1519. Probably both should be dropped; noted in the street file, not changed.
- The southern 60 per cent of -56_1464 is unseen. The front door position on -49_1478 is a guess.
- -27_1549, -9_1595 and 14_1664: sight lines worked out from the 2026 photo agree with these footprints, but they are tiny in the picture, so wall details stay weak. The white wall near 14_1664 looks wider than its footprint should appear, so part of it could belong to -2_1617.
- 3_1691: four storeys fits the Cross Deep side and corner. The Heath Road side shows an arcade, a blank band and two window rows, which one entry cannot hold. Which unit is the sports shop is unknown.
- School: still no pagoda tower, no timbering on the inner part, no quatrefoil balustrade and no gateway. Hand-modelling is needed. White gable panels show no timbering anywhere, because the gable field has none.
- Timbered lodge -103_1345: the upstairs oriel is still drawn wrongly, with a grey wedge at ground level and no oriel windows, and there is no curved bracing. Needs hand-modelling.
- Cross Deep House: the 2.5 m street wall, gates and lantern arch are missing from the checked game views, and the front still looks open.
- Takeaway unit 57_1680: fascia colours are from the 2015 takeaway, while the sign type follows the current map tag (phone shop). Other shop trades also mix 2012-2015 photos with later map tags.
- The river-side houses from -44_1387 to the Georgian pair match the order and materials in the river photos, but their street fronts are still guesses.
- The five added street positions come from perspective or by eye and could be about 8 m out. The added street features were not baked or viewed in the game.

## s 8150 to 8800: 88 photo, 30 inferred, 4 unknown of 122

Mismatches:
- 1. Former bank between King Street, York Street and Church Street (167_1844): really a curved Portland stone front with a clock in a triangular pediment, round-arched ground floor and balustrade. The game shows a plain beige modern block with small dark windows. HAND-MODEL FIRST.
- 2. Corner of London Road and York Street (154_1892) and the range behind it (165_1896 to 190_1930, 148_1905): really orange-red brick with white stone bands and pilasters, a big stepped white parapet panel, white bays and a row of white-edged Dutch gables. The game shows flat plain brick. HAND-MODEL 154_1892.
- 3. King Street south side (89_1727 to 155_1780): really one continuous 1930s brown-red brick parade with red window heads and brown tiled roofs, and a big river and kingfisher mural on the white Wharf Lane gable. The game shows part of it as pale rendered blocks. Use an original mural design.
- 4. York Street south side: 214_1913 (14 m wide, orange brick and cream stone, big gable with round window, stone oriel, three arches) and the three gabled shops 226_1922, 231_1927, 236_1932 are plain flat fronts in the game. HAND-MODEL 214_1913.
- 5. York Street north side: the domed corner turret of 206_1944, the gables and striped brick of 219_1948 to 235_1958 and the round corner of 241_1968 are missing; the game has modern white blocks there. HAND-MODEL 206_1944, then 241_1968.
- 6. King Street itself: no paved median, no rainbow-striped crossing at s 8282, and cream-topped lamps where the real ones are tall black columns with a bracket arm and bell lantern.
- 7. Queen's Road corner and the public house next door (83_1778, 87_1778, 92_1784): the cream curved corner with round pediment, the two first-floor bays, three gabled dormers and old tiled roof should be checked after baking. HAND-MODEL 92_1784 if time allows.
- 8. Clock building at the Heath Road junction (3_1691): white round-arched arcade, half-timbered gables, dark timber top floor and large round clock. HAND-MODEL.
- 9. Six cottages (401_2078 to 420_2097): the game gives red clay roofs, dormers and square lintels; really slate roofs, paired round white arches, white-framed sashes and black railings on low brick walls.
- 10. York House gates at s 8653 (tall black wrought iron with overthrow) and the plum-red house behind them, seen from the road. HAND-MODEL the gates.
- 11. 377_2065 is drawn as modern flats with green balconies; aerial and laser data point to an older building under steep dark roofs.
- 12. Most mapped signal crossings are missing, the game has one at (43.9, 1720.2) that the map does not have, and it puts grass at the paved London Road corner.
- Order is my judgement from five game shots (s 8282, 8312, 8372, 8435, 8700) of the current game, before these overrides. Items 7, 8 and 10 were not directly compared in a shot.

Schema gaps:
- Not tested: the files parse and all ids exist, but I did not run the building bake or take shots with the new overrides.
- No whole-front curve: 167_1844, 154_1892, 83_1778 and 241_1968 are described on one wall only, with the curve in free text under extra.
- Clocks have no field (167_1844, 3_1691, 92_1784); put in extra.clock.
- No ground-floor arcade or arched stone shop openings (3_1691, 214_1913, 127_1886).
- No segmental pediment breaking the eaves with a window under it (89_1727, 155_1780): approximated with a round gable and a negative window height. Same for the window pediment of 121_1821.
- No striped brick-and-stone piers or walls (219_1921, 226_1922, 231_1927, 236_1932, 229_1956), and no vertical white pilasters on brick (the York Street range).
- No multi-light stone mullioned window: approximated with one wide casement.
- Turret has no dome material or shape (206_1944 needs ribbed grey lead) and tower has no cap colour (270_1941 needs pale green copper).
- No painted mural on a flank wall (89_1727, extra.westGable).
- No paired arched porch shared by two houses (401_2078 to 420_2097): given as single recessed porches.
- No partial-width raised parapet (95_1799, 112_1812) and no concave sweeping parapet (154_1892).
- The kinds median, correction, gates, hoarding, forecourt, phoneBox, lampType, busShelter and railing in the street file may not be read by the current street code. The two correction entries ask for things to be removed from the game.

Corrected by the checker:
- Method: I compared 65 entries by eye with the open pictures. All 118 were checked by script for id, footprint, front wall, laser height, map tags and allowed values. I also ran a scratch copy of the bake's override step; it wrote nothing to the game.
- Plot matching: I found no entry that was one plot out among those compared. The order along the row matched the pictures on King Street north, the six cottages, York Street south (188_1885 to 236_1932) and York Street north (206_1944 to 241_1968).
- Main mistake, wrong front wall: 6_1734, -4_1733, -10_1729, -18_1726, -24_1725, 118_1897, 148_1905, 149_1913, 147_1917 and 181_1813 named a party or rear wall as the front. The bake would have put the described front on a hidden wall. All now use the real Heath Road, London Road or Water Lane wall, and the re-run confirmed it.
- 167_1844 (former bank): the front was set to the London Road side. It is now the flat centre facing King Street, which carries the pediment and clock.
- 154_1892: the front was a 1.6 m sliver with windows too wide for it. It now uses the 3.8 m piece facing King Street, with fewer windows, one shop unit and a blank white parapet panel. The parapet wings are described in text.
- 3_1691: the described windows belong to the long Heath Road side but were placed on Cross Deep. Cross Deep now has its own wide three-light windows. Heath Road and the canted clock corner are stored under 'sides', and the second gable was removed from the Cross Deep front.
- 52_1751: changed from 3 storeys to 2, eaves from 9.6 to 7.4 m. The dusk picture shows one brick floor above the shop, then a slate storey with three dormers. The map and laser agree. Confidence raised from 0.55 to 0.65.
- -10_1729: 6 windows per floor instead of 7, one chimney instead of two, and the note corrected (single windows, not twos and threes). Confidence raised from 0.6 to 0.75.
- -18_1726 and -24_1725: flat brick parapet added and the reasoning rewritten. The picture shows the next block differs from -10_1729. Both stay INFERRED.
- 118_1897: 6 windows of 1.8 m did not fit a 10.2 m front. Now 4 of 1.6 m, with the count marked as an estimate.
- 337_2024: the front wall ran on across the neighbour 340_2034. Shortened to its own 12.2 m.
- 477_2065: confidence lowered from 0.7 to 0.55, with a note that the Richmond Road front was never photographed and is copied from the other two sides.
- Street file: the crossing at s 8666.7 was labelled PHOTO, but the cited picture does not show it. Now INFERRED, from map data.
- No change needed: both files parse, there are no duplicate ids, all 118 ids exist, all style, material and window values are ones other sections use, the 117 street positions checked agree with the route line, and I found no real shop names.

Still doubtful:
- Section 8150 is not switched on: the CHECKED list in tools/buildings_data.py does not include it, so none of this reaches the game yet. I did not edit that file. I have not seen these entries drawn in a game shot.
- Fronts drawn in several wall pieces: 67_1708, 6_1734, 92_1784, 95_1799, 112_1812, 121_1821, 214_1913 and 241_1968. The bake puts the whole described front on one piece, so it looks squeezed (214_1913: 14 m onto 7 m) and the rest gets default windows. The bake should join pieces that lie in one line.
- Shop buildings ignore the 'sides' field in game/world/buildings.worker.js, so the Heath Road side and clock corner of 3_1691 will not show until that is added or the building is modelled by hand.
- 167_1844, 154_1892, 3_1691, 206_1944 and 241_1968 still need hand modelling. The curves, clocks and arcade cannot be expressed in the data.
- 3_1691, Cross Deep side: only its north end is visible, so the rest is repeated.
- 139_1856: entered as 4 storeys, but the map says 3 plus one in the roof. Its windows cannot be read in any picture.
- 135_1836: the number of gables is estimated. The match to this plot rests on sight lines, because 129_1851 is hidden from the same viewpoint.
- 34_1747, 41_1746, 46_1749 and 52_1751: brick colours come from one dusk picture under red light and are uncertain.
- King Street south parade (102_1731 to 147_1775): windows per unit are rough counts and shop trades are placed by order only.
- York Street range (165_1896 to 190_1930): which units have the white bays is a guess.
- -18_1726 and -24_1725: the division of the visible block between the two plots is a guess.
- Still no picture of the front: 130_1828, 168_1858 to 178_1873, 252_1942, 313_1968, 295_2004, 316_2016 to 337_2024, 377_2065, 388_2068, 392_2071 and the ten cottages 434_2109 to 468_2138. Their INFERRED reasoning agrees with laser and map, but colours, doors and windows are guesses.
- Not compared again by eye: 65_1760 and the middle units of the two long rows beyond their general look. In the street file, road widths, the median ends, the hoarding extent and the bus shelter position remain estimates.
- 63_1701, 67_1708 and 3_1691 also appear in overrides_7500.json at lower confidence. The entries here win, but the duplicates should be dropped there.
