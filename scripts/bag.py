"""Build the Bag catalogue from Emerald data and the atlas layout offsets."""
import ast
import json
import re
from PIL import Image
from atlas_maps import maps

def build(root, out):
    def read(path):
        return (root/path).read_text()
    def clean(s):
        return s.replace('{POKEBLOCK}', 'Pokéblock').replace('{PKMN}', 'Pokémon')
    def sprite(path, palette):
        pic = Image.open(root/path)
        pic.putpalette([int(c) for line in read(palette).splitlines()[3:] for c in line.split()])
        pic.info['transparency'] = 0
        return pic.convert('RGBA')
    sprite('graphics/bag/bag_male.png','graphics/bag/bag.pal').save(out/'bag.png')
    desc = {k: clean(ast.literal_eval('('+v+')')) for k,v in re.findall(
        r'const u8 (\w+)\[\] = _\((.*?)\);', read('src/data/text/item_descriptions.h'), re.S)}
    files = dict(re.findall(r'(gItemIcon\w+)\[\] = INCGFX_U32\("([^"]+)"',read('src/data/graphics/items.h')))
    icons = {k:(files[g],files[p]) for k,g,p in re.findall(
        r'\[ITEM_(\w+)\] = \{(gItemIcon\w+), (gItemIconPalette\w+)\}',read('src/data/item_icon_table.h'))}
    pockets = ['ITEMS','POKE_BALLS','TM_HM','BERRIES','KEY_ITEMS']
    rows = []
    aliases = {}
    sheet = Image.new('RGBA',(24*20,24*20))
    for key,body in re.findall(r'\[ITEM_(\w+)\] =\s*\{(.*?)\n    \}',read('src/data/items.h'),re.S):
        fields = dict(re.findall(r'\.(\w+) = (\w+)',body))
        name = clean(re.search(r'\.name = _\("([^"]+)"',body)[1])
        if name.startswith('?') or key.isdigit() or key=='NONE':
            continue
        id = fields['itemId'][5:]
        aliases[key] = aliases[id] = id
        i = len(rows)
        sheet.paste(sprite(*icons[id]),(i%20*24,i//20*24))
        pocket = pockets.index(fields['pocket'][7:])
        move = key[3:].replace('_',' ').title() if pocket==2 else ''
        rows.append(dict(id=id,name=name,move=move,pocket=pocket,price=int(fields.get('price',0)),
                         description=desc[fields['description']]))
    assert len(set(r['id'] for r in rows))==len(rows)==309
    sheet.save(out/'bag-icons.png')
    scripts = dict(re.findall(r'(\w+)::\s+finditem ITEM_(\w+)',read('data/scripts/item_ball_scripts.inc')))
    sites = []
    for file,parts in maps.items():
        for name,dx,dy in parts:
            path = root/'data/maps'/name/'map.json'
            if not path.exists():
                continue
            m = json.loads(path.read_text())
            for e in m['object_events']+m['bg_events']:
                hidden = e.get('type')=='hidden_item'
                if hidden:
                    key = e['item'][5:]
                elif e.get('graphics_id')=='OBJ_EVENT_GFX_ITEM_BALL':
                    key = scripts.get(e['script'])
                    if not key:
                        # Disguised opponents, rival's ball and gift Pokémon.
                        if not re.search(r'(Voltorb\d|Electrode\d|RivalsPokeBall|Cyndaquil|Totodile|Chikorita|BeldumPokeball)$', e['script']):
                            raise ValueError(e['script'])
                        continue
                else:
                    continue
                sites.append([file,e['x']+dx,e['y']+dy,aliases[key],hidden])
    print('Bag:',[sum(r['pocket']==i for r in rows) for i in range(5)],'sites',len(sites),'hidden',sum(t[-1] for t in sites))
    (out/'bag.json').write_text(json.dumps(dict(items=rows,sites=sites),ensure_ascii=False))
