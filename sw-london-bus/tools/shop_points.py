"""Shops, cafes, pubs, banks and offices on the map -> tools/survey/shop_points.json.gz   (needs pyarrow and shapely; input: the OpenStreetMap extracts lc_pois.parquet and lc_addresses.parquet)
python3 tools/shop_points.py <folder with the two files> [repo sw-london-bus dir]
{points: [[x, y, trade, sure, street, ax, ay, osm id]]}: dm; trade = kind in game/assets/buildings/signs.json (-1: any); sure 2 = has a shop window, 1 = may have one (offices, clinics: counts only in a row of shops);
street = the street of its address ('' unknown); ax, ay = where the map puts that street and number (0, 0: nowhere). No trading names are kept."""
import sys, os, json, gzip, collections, re
from shapely import wkb
import pyarrow.parquet as pq
SRC = sys.argv[1]; ROOT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
O = json.load(open(os.path.join(ROOT, 'data/terrain.json')))['origin']
def W(g): c = wkb.loads(g).representative_point(); return (c.x - O['lon']) * O['mPerDegLon'], (c.y - O['lat']) * O['mPerDegLat']
KIND = {}                                                     # trades of the game's signs
for k, v in {0: 'bakery pastry confectionery chocolate', 1: 'hairdresser barber', 2: 'estate_agent', 3: 'clothes gift furniture jewelry shoes interior_decoration houseware antiques bed fashion_accessories boutique bag fabric tailor department_store variety_store pet pet_grooming second_hand leather watches baby_goods sewing wool',
  5: 'charity', 6: 'fast_food', 7: 'cafe restaurant ice_cream coffee tea', 8: 'convenience supermarket alcohol newsagent deli butcher greengrocer health_food frozen_food seafood wine cheese dairy farm general tobacco kiosk beverages', 9: 'florist',
  10: 'bicycle sports outdoor golf scuba_diving boat fishing', 11: 'pharmacy chemist beauty optician massage dentist doctors clinic veterinary cosmetics medical_supply hearing_aids perfumery herbalist', 12: 'mobile_phone e-cigarette computer telecommunication', 13: 'books stationery art frame musical_instrument music photo toys games video hifi copyshop craft collector party',
  14: 'hardware doityourself kitchen electrical flooring carpet paint bathroom_furnishing tiles electronics curtain lighting fireplace appliance window_blind doors glaziery security locksmith', 15: 'bank bureau_de_change post_office dry_cleaning laundry travel_agency funeral_directors bookmaker accountant lawyer insurance employment_agency tattoo shoe_repair money_lender pawnbroker financial_advisor financial tutoring ticket tool_hire', 4: 'pub bar'}.items():
    for t in v.split(): KIND[t] = k
NOT = set('no car car_repair car_parts tyres motorcycle motorcycle_repair storage_rental garden_centre trade caravan fuel builders_merchant truck trailer gas agrarian wholesale'.split())    # yards, workshops and sales grounds, not a row of windows
A = {}; N = collections.defaultdict(list); key = lambda s, n: (re.sub(r'\W', '', s.lower()), n.replace(' ', '').lower())
for r in pq.read_table(os.path.join(SRC, 'lc_addresses.parquet'), columns=['type', 'id', 'addr:housenumber', 'addr:street', 'geometry']).to_pylist():
    s, n = r['addr:street'], r['addr:housenumber']
    if not s: continue
    A[r['type'], r['id']] = (s, n)
    if n: N[key(s, n)].append((W(r['geometry']), (r['type'], r['id'])))
out = []; c = collections.Counter()
for r in pq.read_table(os.path.join(SRC, 'lc_pois.parquet'), columns=['type', 'id', 'amenity', 'shop', 'office', 'access', 'geometry']).to_pylist():
    sh, am, of = r['shop'], r['amenity'], r['office']
    if sh in NOT or am == 'fuel' or r['access'] in ('private', 'no') and not sh: continue
    if sh: t, sure = sh, 2
    elif am in ('cafe', 'restaurant', 'fast_food', 'bank', 'pharmacy', 'post_office', 'bureau_de_change', 'pub', 'bar', 'ice_cream'): t, sure = am, 2
    elif of == 'estate_agent': t, sure = of, 2
    elif of or am in ('dentist', 'doctors', 'clinic', 'veterinary'): t, sure = of or am, 1
    else: continue
    x, y = W(r['geometry']); s, n = A.get((r['type'], r['id']), ('', None)); q = (0, 0)
    if s and n:
        z = [((p[0] - x) ** 2 + (p[1] - y) ** 2, p) for p, i in N[key(s, n)] if i != (r['type'], r['id'])]
        if z and min(z)[0] < 60 ** 2: q = min(z)[1]                                  # the same number further off is another town's
    c['all'] += 1; c['street'] += bool(s); c['number found'] += q != (0, 0); c[f'sure {sure}'] += 1
    out.append([round(x * 10), round(y * 10), KIND.get(t, -1), sure, s or '', round(q[0] * 10), round(q[1] * 10), r['type'][0] + str(r['id'])])
out.sort(key=lambda r: (r[0], r[1])); f = os.path.join(ROOT, 'tools/survey/shop_points.json.gz')
open(f, 'wb').write(gzip.compress(json.dumps(dict(source='OpenStreetMap contributors, ODbL', units='dm', points=out), separators=(',', ':')).encode(), 9, mtime=0)); print(dict(c), os.path.getsize(f) // 1024, 'KB')
