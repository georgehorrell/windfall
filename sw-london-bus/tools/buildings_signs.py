"""Shop signs: invented names set in open fonts, packed as distance fields.
usage: python3 tools/buildings_signs.py <font cache dir> game/assets/buildings       (fonts are fetched from github.com/google/fonts, all OFL)
signs.webp: 3 columns x 64 rows of 512 x 48 px. R = lettering, G = tagline, rules and ornament. Last two rows of the right column: icons for hanging signs; the row above them: agents' boards.
signs.json: [name, kind, board colour, letter colour, second colour, finish] ; finish 0 painted, 1 raised letters, 2 light box, 3 gilt"""
import sys, os, json, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt
FD, OUT = sys.argv[1:3]; os.makedirs(FD, exist_ok=True)
FONTS = dict(playfair='playfairdisplay/PlayfairDisplay[wght].ttf', abril='abrilfatface/AbrilFatface-Regular.ttf', bebas='bebasneue/BebasNeue-Regular.ttf', oswald='oswald/Oswald[wght].ttf', lobster='lobster/Lobster-Regular.ttf', pacifico='pacifico/Pacifico-Regular.ttf',
 cinzel='cinzel/Cinzel[wght].ttf', poiret='poiretone/PoiretOne-Regular.ttf', limelight='limelight/Limelight-Regular.ttf', rye='rye/Rye-Regular.ttf', josefin='josefinsans/JosefinSans[wght].ttf', dmserif='dmserifdisplay/DMSerifDisplay-Regular.ttf', garamond='ebgaramond/EBGaramond[wght].ttf',
 poppins='poppins/Poppins-SemiBold.ttf', poppinsl='poppins/Poppins-Light.ttf', archivo='archivoblack/ArchivoBlack-Regular.ttf', fredoka='fredoka/Fredoka[wdth,wght].ttf', vibes='greatvibes/GreatVibes-Regular.ttf', unifraktur='unifrakturcook/UnifrakturCook-Bold.ttf', alfa='alfaslabone/AlfaSlabOne-Regular.ttf',
 bungee='bungee/Bungee-Regular.ttf', caveat='caveatbrush/CaveatBrush-Regular.ttf', baskerville='librebaskerville/LibreBaskerville[wght].ttf', righteous='righteous/Righteous-Regular.ttf', sancreek='sancreek/Sancreek-Regular.ttf', montserrat='montserrat/Montserrat[wght].ttf', anton='anton/Anton-Regular.ttf', yeseva='yesevaone/YesevaOne-Regular.ttf')
def font(k, s):
    p = os.path.join(FD, k + '.ttf')
    if not os.path.exists(p): subprocess.run(['curl', '-sSfg', '-o', p, 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + FONTS[k].replace('[', '%5B').replace(']', '%5D').replace(',', '%2C')], check=True)
    f = ImageFont.truetype(p, s)
    if k in ('oswald', 'josefin', 'montserrat', 'fredoka', 'cinzel'):
        try: f.set_variation_by_axes([600] if k != 'fredoka' else [600, 100])
        except Exception: pass
    return f
K = dict(bake=0, hair=1, estate=2, gift=3, pub=4, charity=5, takeaway=6, cafe=7, grocer=8, florist=9, bike=10, health=11, phone=12, books=13, hardware=14, office=15)
# name | kind | font | board | letters | second | finish | tagline
S = '''The Upper Crust|bake|dmserif|#1f3b34|#f0e2bd|#c9a24d|0|Bakers on the bend since 1911
Proof & Prosper|bake|josefin|#e9e2d3|#2b2a28|#b4562f|1|sourdough, slowly
Bun Intended|bake|pacifico|#d9826b|#fff6e6|#5b2418|0|cakes and worse jokes
Rolling in It|bake|alfa|#f1c84b|#4a2413|#ffffff|0|family bakers
Knead to Know|bake|playfair|#24374c|#f5efe0|#d8a24a|1|artisan bread
Hair Today|hair|limelight|#141414|#e6c26a|#e6c26a|3|unisex salon
The Close Shave|hair|rye|#6e1c1b|#f4e6c8|#f4e6c8|0|gentlemen's barbers
Fringe Benefits|hair|poiret|#f3e7e4|#3a3032|#c08a86|1|hair & beauty
Curl Up & Dye|hair|lobster|#2d2a4a|#f7c7d9|#ffffff|0|colour specialists
Turkish Delight Barbers|hair|bebas|#0c2f63|#ffffff|#d52b2b|2|hot towel shave - walk in
Shear Panic|hair|archivo|#121212|#ff4f38|#ffffff|1|no appointment, no judgement
Lock, Stock & Barnet|hair|sancreek|#263b2d|#ead9a8|#ead9a8|0|est. near the lock
Dreary & Sons|estate|montserrat|#16324f|#ffffff|#8fb3d1|1|sales, lettings, sighs
Bijou & Partners|estate|garamond|#2a2a2a|#f2efe8|#b79a5f|1|estate agents
Deceptively Spacious|estate|josefin|#5b2a86|#ffffff|#e4c8ff|2|property people
Gazump Lettings|estate|poppins|#d9432f|#ffffff|#ffd9c9|2|call before someone else does
Marlow Twigg|estate|baskerville|#103a2b|#e9d9a6|#e9d9a6|1|chartered surveyors
In Need of Modernisation|estate|poppinsl|#e8e6e1|#1e4f5a|#1e4f5a|1|homes with potential
Riverside Moves|estate|montserrat|#0f6f78|#ffffff|#a7e2e0|2|sales and lettings
The Feathered Nest|gift|vibes|#dfe6dc|#4a5a48|#9b7b52|0|gifts & interiors
Bits & Bobs|gift|caveat|#f2d9a7|#28475c|#b2442e|0|cards, gifts, regret
Thames & Thread|gift|playfair|#20333f|#efe7d6|#b98a4e|1|haberdashery
Second Mortgage|gift|cinzel|#101010|#d8c28b|#d8c28b|3|fine jewellery
Heirloom & Daughter|gift|garamond|#3e2f3b|#f0dfcf|#c79f7f|0|jewellers & watch repairs
The Cashmere Moth|gift|yeseva|#cfc6bb|#3b3029|#7c5b46|1|knitwear
Small Fortune|gift|fredoka|#28658a|#ffffff|#f7c948|1|children's outfitters
Sole Mates|gift|righteous|#7a2f3a|#f9ead8|#f9ead8|0|shoe repairs - keys cut
The Swan & Paddle|pub|abril|#16281f|#e2bf6a|#e2bf6a|3|fine ales - riverside garden
The Tide Table|pub|rye|#1d2b44|#eadcb8|#c79a45|3|free house
The Eel & Ferryman|pub|cinzel|#2a1512|#e0b963|#e0b963|3|established 1784
The Reluctant Cox|pub|playfair|#0f2d2d|#f1dfb2|#caa24f|3|ales, wines & oars
The Dog Behind the Bar|pub|dmserif|#3b1820|#eccb86|#eccb86|3|sunday roasts
The King's Excuse|pub|unifraktur|#1a1a1c|#dcb765|#dcb765|3|public house
Paws for Thought|charity|fredoka|#f08a24|#ffffff|#5a2d0c|2|helping animals since tuesday
Nearly New Hope|charity|poppins|#0a7a52|#ffffff|#cdf0df|2|charity shop - donations welcome
The Lost Jigsaw Piece|charity|josefin|#5e3c8f|#ffffff|#ded0f3|2|books, bric-a-brac
Granny's Attic Trust|charity|montserrat|#c02a56|#ffffff|#ffd0dc|2|pre-loved, re-loved
Second Wind|charity|righteous|#1b6fae|#ffffff|#c9e6fb|2|supporting local rowers
Abra-Kebab-Ra|takeaway|bungee|#b01217|#ffe14a|#ffffff|2|kebabs - burgers - magic
The Good Plaice|takeaway|alfa|#12559a|#ffffff|#ffd23f|2|fish & chips
Wok This Way|takeaway|bebas|#c41e1e|#ffe9a8|#ffe9a8|2|chinese takeaway
Fry Hard|takeaway|anton|#1a1a1a|#ffb92e|#ff5a36|2|chicken with a vengeance
Pizza My Heart|takeaway|lobster|#1d6b3a|#ffffff|#ffd8c2|2|wood fired - free delivery
Lord of the Fries|takeaway|bungee|#21402a|#f5d95a|#ffffff|2|burgers & shakes
Tikka Chance|takeaway|righteous|#7b1f55|#ffd36e|#ffffff|2|tandoori takeaway
Thai Tanic|takeaway|oswald|#2c1a4a|#f3c969|#ffffff|2|thai kitchen
Bao Down|takeaway|fredoka|#f1ece1|#d23a2a|#22201d|1|steamed buns
Brewed Awakening|cafe|caveat|#2e2420|#f4e3c8|#c9803c|0|coffee roasters
Flat White Elephant|cafe|poppins|#eceae5|#22252a|#7d8a87|1|coffee - toast - wifi
The Daily Grind|cafe|bebas|#33413c|#f2ead9|#d99b4a|1|espresso bar
Mugs & Kisses|cafe|pacifico|#b9d3d0|#35302e|#b34e3c|0|tea room
Nonna's Overdraft|cafe|playfair|#5e1c16|#f6e4c4|#f6e4c4|0|trattoria
Le Petit Bill|cafe|vibes|#17233b|#f4e8cf|#caa35a|3|bistro francais
The Greasy Oar|cafe|alfa|#e4b81f|#1c2a3a|#b2281e|0|all day breakfast
Saffron & Sons|cafe|cinzel|#40123a|#f0c25d|#f0c25d|1|fine indian dining
Bean There|cafe|josefin|#6b7f62|#fbf7ec|#fbf7ec|1|speciality coffee
Sushi Quite|cafe|poiret|#141414|#ffffff|#e2543e|1|quietly good sushi
Olive & Regret|grocer|garamond|#2f3a24|#efe6c8|#c0a857|3|delicatessen - ask the price
The Eight Pound Olive|grocer|dmserif|#1d1f1c|#e9e2cd|#a8b37a|3|fine foods
Local & Late|grocer|poppins|#1f7a3d|#ffffff|#ffe14a|2|groceries - off licence - news
Riverside Food & Wine|grocer|montserrat|#b3201f|#ffffff|#ffd84a|2|open 7 days till late
Corner Stores|grocer|archivo|#184a8c|#ffffff|#ffcc33|2|newsagent - lottery - top up
Grape Expectations|grocer|playfair|#4b1230|#f2dcc0|#c79a5a|0|wine merchants
Cheese Louise|grocer|sancreek|#e2c878|#3e2a14|#7e3b1c|0|cheesemongers
Meat & Greet|grocer|alfa|#8c1c1c|#fdf6e9|#fdf6e9|0|family butchers since 1926
The Sole Trader|grocer|josefin|#1c5a78|#ffffff|#bfe3ee|1|fishmonger
Peckish & Poor|grocer|yeseva|#5b6b3a|#fbf3dc|#fbf3dc|0|organic grocer
Petal to the Metal|florist|lobster|#dfe8d8|#4b2f52|#5f8a4e|0|florist
Stems & Conditions|florist|garamond|#1f3a2f|#f4efe2|#d9a5a0|1|flowers delivered
Florist Gump|florist|pacifico|#f6d5da|#2f4a38|#2f4a38|0|bouquets - weddings - apologies
The Budding Romance|florist|vibes|#e8e3ee|#51365f|#8a6a9d|0|flowers & plants
Oar Inspiring|bike|bebas|#0b2545|#ffffff|#e5b13a|1|rowing kit & blade repairs
Catch a Crab|bike|righteous|#e6e9ea|#123a5a|#d0452f|1|the rowing shop
Spoke Too Soon|bike|archivo|#1b1b1b|#a8e04a|#ffffff|1|cycles - repairs - excuses
Tyred Out|bike|oswald|#c5331f|#ffffff|#ffffff|2|bike workshop
Lycra Later|bike|montserrat|#25304a|#ff8a3c|#ffffff|1|cycling & coffee
Tooth & Consequences|health|poppins|#f1f5f6|#0d7a86|#0d7a86|1|dental practice
Plaque to the Future|health|montserrat|#e8f1f7|#184f86|#53a7d8|1|dentist - new patients
Teddington Tablets|health|poppins|#0b7a43|#ffffff|#ffffff|2|pharmacy
Pope's Pills|health|josefin|#f4f4f0|#11724b|#11724b|2|dispensing chemist
Specs Appeal|health|righteous|#22313f|#ffffff|#6fd0c5|1|opticians
Knot Today|health|poiret|#e7ddd0|#54433a|#a5785a|1|massage & physiotherapy
Nailed It|health|lobster|#f6c9d5|#7a1840|#ffffff|2|nails - lashes - brows
Cloud Nine Vapes|phone|bungee|#2a1a5e|#7df0e4|#ff6bd6|2|vape - juice - pods
Fone Alone|phone|archivo|#111827|#ffd400|#ffffff|2|screens fixed while you wait
Vape Expectations|phone|bebas|#0e0e10|#b6ff3c|#ffffff|2|vape shop
Dr Screen|phone|poppins|#0a63c9|#ffffff|#ffe14a|2|phone & laptop repairs
Turn the Page|books|baskerville|#234033|#f2e8cf|#c79f56|0|independent booksellers
Prose & Cons|books|dmserif|#7b2d26|#f5e9d3|#f5e9d3|0|new & second-hand books
Plot Twist|books|abril|#f0e4c8|#25303b|#b5462f|1|bookshop
Batteries Not Included|books|fredoka|#e53d3d|#ffffff|#ffe14a|1|toys & games
Fretful Guitars|books|rye|#2f1d12|#e9b665|#e9b665|0|music shop - lessons
The Framing Incident|books|garamond|#3a4148|#efece4|#b9a27a|1|picture framers
Nuts, Bolts & Remorse|hardware|oswald|#244a2b|#f7e8b6|#f7e8b6|0|ironmongers since 1938
Screw It|hardware|anton|#e0a21a|#1b1b1b|#1b1b1b|0|diy & hardware
Tap Dance|hardware|righteous|#dfe7ea|#1d4c63|#c4793a|1|bathrooms & kitchens
Shed Load|hardware|alfa|#36502f|#ffffff|#ffd257|0|garden & home
Tile & Error|hardware|montserrat|#ededea|#2c2c2c|#d05a34|1|tile showroom
Curtain Call|hardware|limelight|#4b1f2c|#ecd6b0|#ecd6b0|0|blinds, curtains & drama
Watts Up|hardware|bebas|#f2c61e|#1a1a1a|#1a1a1a|2|lighting & electrical
Ledger & Lament|office|baskerville|#1f2a3a|#e9e3d3|#a98f5a|1|chartered accountants
Wills & Won'ts|office|cinzel|#22201f|#e4d3a7|#e4d3a7|1|solicitors
Fiddle & Audit|office|garamond|#2f4a47|#f1ece0|#f1ece0|1|bookkeeping
Rest Assured|office|josefin|#1b1b1f|#d9d6cf|#d9d6cf|1|funeral directors
Get Out More Travel|office|pacifico|#0c86a8|#ffffff|#ffe08a|2|holidays & cruises
Wash & Wander|office|righteous|#2a7fc1|#ffffff|#c7e7ff|2|launderette
Press Gang|office|oswald|#5c1f2c|#f6e9d8|#f6e9d8|1|dry cleaners - alterations
The Tutoring Room|office|fredoka|#1d8a7a|#ffffff|#ffe39a|1|maths, english, patience
Yoga Bare|health|poiret|#dcd5c9|#3f4a45|#8c9a86|1|studio
Tan Lines|health|pacifico|#f39a3d|#ffffff|#6a2b12|2|tanning studio
Bark & Ride|gift|fredoka|#2f6f52|#ffffff|#ffd98a|1|dog grooming
Fetch!|gift|lobster|#f2e3c9|#4d2c1a|#b9502f|0|pet boutique
The Parakeet Cafe|cafe|abril|#2f7d3a|#fdf5d9|#f0b63a|0|breakfast - lunch - squawking
Lock Keeper's Larder|cafe|playfair|#31485a|#f5ecd9|#d5a24c|1|brunch by the river
Teddington Tandoori|cafe|oswald|#6b1010|#f5cf77|#f5cf77|2|licensed - open late
Mortar & Pesto|cafe|dmserif|#3f5a36|#fbf4e1|#fbf4e1|0|italian kitchen
Lease of Life|office|montserrat|#e9e9e6|#707070|#707070|0|shop to let'''.split('\n')
S = [s.split('|') for s in S]; N0 = len(S); print(N0, 'signs'); assert N0 == 117 and all(len(s) == 8 for s in S)
# second list, from place 128 on (third column): used only where the data name them, so that places given by chance do not move
S2 = '''The Second Sleeve|gift|garamond|#2e3438|#efeae0|#b79a6a|1|clothes for most weathers
Hem & Haw|gift|yeseva|#f2efe8|#2a2a2c|#2a2a2c|1|womenswear
Oats & Ivory|gift|poppinsl|#e9e4da|#2b2926|#8d7f6c|1|soft furnishings
Larkfield|gift|baskerville|#1c1d20|#f4f2ec|#f4f2ec|1|coats and knitwear
Marrow & Moss|gift|garamond|#3b4738|#f0ead9|#c7b083|0|candles - soap - linen
Quill & Candle|gift|playfair|#6f2a35|#f6eadb|#f6eadb|0|cards and paper
Tuck & Dart|gift|josefin|#ffffff|#1a1a1c|#1a1a1c|1|tailoring
Little Puddles|gift|fredoka|#f3c83c|#23415e|#d9482e|2|children's shoes
Ottoline Blue|gift|poiret|#20407a|#ffffff|#ffffff|1|dresses
Slow Coat Club|gift|montserrat|#101113|#ffffff|#ffffff|1|outerwear
Good Hearth|gift|dmserif|#d8d4c8|#3a2f28|#a2542f|1|for the home
Halfpenny Silver|gift|cinzel|#16302c|#e6d3a1|#e6d3a1|3|jewellers
Wren Parade|gift|abril|#c63f4b|#fff4ec|#fff4ec|1|gifts
Fenwater|gift|montserrat|#f6f6f4|#17324a|#17324a|1|outdoor clothing
Crumb & Kettle|cafe|playfair|#24433a|#f4ead2|#d2a354|1|tea room
The Third Cup|cafe|poppins|#1b1b1c|#ffffff|#c98f52|1|coffee bar
Basil Instinct|cafe|dmserif|#a8231f|#fff3dc|#fff3dc|2|pizza and pasta
Soup of the Evening|cafe|garamond|#4b5a4b|#f7f1e0|#f7f1e0|0|kitchen and bar
Dough Nation|cafe|righteous|#1f6f8b|#ffffff|#ffd27a|2|flatbreads
Ramen Around|cafe|oswald|#151517|#f0483a|#ffffff|1|noodle house
The Burnt Spoon|cafe|rye|#2b211c|#e9c98d|#e9c98d|0|bistro
Tapas the Morning|cafe|lobster|#7a1d2b|#ffe3b3|#ffe3b3|0|small plates
The Upper Deck|cafe|bebas|#d8392b|#ffffff|#ffffff|1|burgers and shakes
Hedge & Row|estate|montserrat|#14523f|#ffffff|#a8d8bf|1|estate agents
Keys to Please|estate|poppins|#ece9e2|#9b1f3a|#9b1f3a|1|lettings
Tide & Tenure|estate|baskerville|#15233c|#e7c987|#e7c987|1|chartered surveyors
Eye Level|health|poppinsl|#ffffff|#1b1c1e|#1b1c1e|1|opticians
Flossophy|health|josefin|#d9ecef|#0f5c6c|#0f5c6c|1|dentist
Kind Skin|health|garamond|#ede2d8|#4c3a31|#4c3a31|1|skin and body
Bower Pharmacy|health|poppins|#0b6b45|#ffffff|#ffffff|2|prescriptions - advice
The Quiet Lens|health|baskerville|#233a36|#f3efe2|#f3efe2|1|eyewear
Signal & Sons|phone|archivo|#e6322e|#ffffff|#ffffff|2|mobile phones
Full Bars|phone|poppins|#5b2a86|#ffffff|#ffffff|2|phones and broadband
Dog-Eared|books|dmserif|#1d3a52|#f4ead0|#f4ead0|0|books old and new
Ink Twice|books|archivo|#1a1a1a|#ffffff|#f2c230|1|stationers
Rind & Reason|grocer|playfair|#e5dcc4|#3a2a1c|#8a3a22|0|cheese and wine
Pear Shaped|grocer|caveat|#6d8a3a|#ffffff|#ffffff|1|greengrocer
The Long Larder|grocer|garamond|#1f2a2a|#efe3c4|#efe3c4|1|food hall
Cocoa Nut Lane|grocer|vibes|#3a1f1a|#f2d9b8|#f2d9b8|3|chocolates
Tidewater Bank|office|poppins|#12518a|#ffffff|#8fc1ea|1|personal and business
Towpath Building Society|office|montserrat|#0f6b52|#ffffff|#ffffff|2|savings - mortgages
Ferry & Mint|office|baskerville|#1d1d1f|#ffffff|#ffffff|1|bankers
Anchorage Savings|office|josefin|#a5182d|#ffffff|#ffffff|1|since 1846
Mane Street|hair|abril|#ececea|#232325|#a03a4c|1|hairdressing
Blunt Cuts|hair|bebas|#1a2a3a|#ffffff|#e14a3c|1|barbers
Pane & Frame|hardware|oswald|#e7e2d6|#2e4a3a|#2e4a3a|1|kitchens
The Lamp Room|hardware|poiret|#1f1f22|#f2dca6|#f2dca6|1|lighting
Twice Round|charity|fredoka|#0e7c86|#ffffff|#ffffff|2|charity shop
Kindly Used|charity|poppins|#8a2f6b|#ffffff|#ffffff|2|good things again
The Idle Heron|pub|abril|#1c2a26|#e6c67c|#e6c67c|3|ales and dinners
The Lamplighter's Rest|pub|cinzel|#30161a|#e4bf76|#e4bf76|3|public house
Spoken Wheel|bike|oswald|#f3f3f0|#c0392b|#1a1a1a|1|bicycles
The Painted Oar|pub|dmserif|#20342c|#e7cf94|#e7cf94|3|ales and pies
The Hare & Anchor|pub|abril|#3a1417|#e8c783|#e8c783|3|family run
The Copper Weathervane|pub|playfair|#1b2230|#dfae6c|#dfae6c|3|free house
The Two Herons|pub|garamond|#2b3a40|#f0e4c4|#c9a765|1|kitchen and bar
The Malt & Mitre|pub|cinzel|#17171a|#d9b463|#d9b463|3|cask ales
The Weir Keeper|pub|baskerville|#4a2a1c|#efd9a8|#efd9a8|3|garden at the rear
The Quarter Moon|pub|yeseva|#1a2747|#ead7a0|#ead7a0|3|wines and spirits
The Cobbler's Dog|pub|rye|#24301f|#e4c987|#e4c987|0|good beer - warm fire
The Last Lamp|pub|limelight|#241a26|#dcb872|#dcb872|3|public house
The Orchard Gate|pub|dmserif|#f0ebdd|#2d4634|#8a5a2c|1|food served all day'''.split('\n')
S2 = [q.split('|') for q in S2]; assert len(S2) <= 64 and all(len(q) == 8 for q in S2)
# words on posters: places 117 on (free rows of the second column)
WORDS = 'NEW SEASON|OPENING SOON|SALE|HALF PRICE|MADE BY HAND|COFFEE TO GO|WINTER EDIT|MEET THE MAKERS'.split('|')
S = S + [[w, 'gift', 'montserrat' if k % 2 else 'archivo', '#ffffff', '#1a1a1a', '#1a1a1a', '0', ''] for k, w in enumerate(WORDS)] + [['', 'gift', 'montserrat', '#ffffff', '#1a1a1a', '#1a1a1a', '0', '']] * 3 + S2
W, H, X = 512, 48, 4; SPREAD = 5.0
def sdf(m, spread=SPREAD): m = np.asarray(m, float) > 127; d = edt(m) - edt(~m); d = d.reshape(H, X, W, X).mean((1, 3)) / X; return np.clip(d / spread * .5 + .5, 0, 1) * 255
A = np.zeros((H * 64, W * 3, 3), np.uint8)
for i, (nm, kind, fk, *_, tag) in enumerate(S):
    if not nm: continue
    word = N0 <= i < 128
    m = Image.new('L', (W * X, H * X)); g = m.copy(); d = ImageDraw.Draw(m); e = ImageDraw.Draw(g); t = nm.upper() if fk in ('bebas', 'cinzel', 'josefin', 'poiret', 'limelight', 'sancreek') or (fk == 'montserrat' and i % 2) else nm
    side = i % 4 == 3 and len(t) < 16 and not word
    maxw, maxh = (W * X * .96, H * X * .8) if word else (W * X * (.46 if side else .74), H * X * (.6 if side else .52)); s = 200
    while True:
        f = font(fk, s); b = d.textbbox((0, 0), t, font=f)
        if b[2] - b[0] <= maxw and b[3] - b[1] <= maxh or s < 20: break
        s -= 4
    tw, th = b[2] - b[0], b[3] - b[1]; tf = font('montserrat' if fk in ('montserrat', 'poppins', 'archivo', 'bebas', 'oswald', 'anton', 'bungee', 'fredoka', 'righteous') else 'garamond' if fk in ('garamond', 'dmserif', 'playfair', 'baskerville', 'cinzel', 'vibes', 'yeseva') else 'josefin', 30)
    tb = e.textbbox((0, 0), tag, font=tf); tgw = tb[2] - tb[0]; cx = W * X / 2
    if side:
        x0 = cx - (tw + 60 + tgw) / 2; d.text((x0 - b[0], H * X / 2 - th / 2 - b[1]), t, font=f, fill=255); e.text((x0 + tw + 60, H * X / 2 - (tb[3] - tb[1]) / 2 - tb[1]), tag, font=tf, fill=255); e.rectangle((x0 + tw + 28, H * X * .25, x0 + tw + 32, H * X * .75), fill=255)
    else:
        d.text((cx - tw / 2 - b[0], H * X * (.5 if word else .40) - th / 2 - b[1]), t, font=f, fill=255); e.text((cx - tgw / 2 - tb[0], H * X * .80 - (tb[3] - tb[1]) / 2 - tb[1]), tag, font=tf, fill=255)
        if i % 3 == 0 and not word:
            for sgn in (-1, 1): a = cx + sgn * (tgw / 2 + 24); e.rectangle((min(a, a + sgn * 150), H * X * .80 - 2, max(a, a + sgn * 150), H * X * .80 + 2), fill=255)
    if i % 5 == 1 and not word: e.rectangle((8 * X, 3 * X, W * X - 8 * X, H * X - 3 * X), outline=255, width=6)
    y, x = i % 64 * H, i // 64 * W; A[y:y+H, x:x+W, 0] = sdf(m); A[y:y+H, x:x+W, 1] = sdf(g, 2.5)
IC = '✂☕❀✚♛☎★♞⚓♫⚘✿☂♜☘♨✉⚙❦⚖'
for k, c in enumerate(IC[:20]):
    m = Image.new('L', (W * X, H * X)); d = ImageDraw.Draw(m); f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 150); b = d.textbbox((0, 0), c, font=f); q = k % 10
    d.text(((q + .5) * 48 * X - (b[0] + b[2]) / 2, H * X / 2 - (b[1] + b[3]) / 2), c, font=f, fill=255); s = sdf(m); r = 126 + k // 10 - 64; o = A[r*H:r*H+H, W:2*W, 0]; A[r*H:r*H+H, W:2*W, 0] = np.maximum(o, s)
# agents' boards, row 61: two words above the agent's name (the shader paints the lowest 30 % in the agent's colour)
AG = ['DREARY\n& SONS', 'GAZUMP', 'MARLOW\nTWIGG', 'RIVER\nSIDE', 'BIJOU']; WD = ['TO\nLET', 'TO\nLET', 'FOR\nSALE', 'LET\nBY', 'SOLD', 'FOR\nSALE', 'SOLD', 'TO\nLET', 'FOR\nSALE', 'TO\nLET']
def fit(d, t, x0, y0, x1, y1):
    s = 160
    while True:
        f = font('archivo', s); b = d.multiline_textbbox((0, 0), t, font=f, align='center', spacing=s * .12)
        if b[2] - b[0] <= x1 - x0 and b[3] - b[1] <= y1 - y0: break
        s -= 2
    d.multiline_text(((x0 + x1 - b[0] - b[2]) / 2, (y0 + y1 - b[1] - b[3]) / 2), t, font=f, fill=255, align='center', spacing=s * .12)
m = Image.new('L', (W * X, H * X)); d = ImageDraw.Draw(m); c = H * X
for k in range(10): fit(d, WD[k], k * c + 16, 12, k * c + c - 16, c * .66); fit(d, AG[k % 5], k * c + 14, c * .73, k * c + c - 14, c * .96)
A[61*H:62*H, W:2*W, 0] = sdf(m, 2.5)
Image.fromarray(A).save(OUT + '/signs.webp', quality=88, method=6); json.dump([[s[0], K[s[1]], s[3], s[4], s[5], int(s[6])] for s in S], open(OUT + '/signs.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(os.path.getsize(OUT + '/signs.webp') // 1024, 'KB')
if len(sys.argv) > 3: Image.fromarray(A).crop((0, 0, 1024, 1536)).save(sys.argv[3])
