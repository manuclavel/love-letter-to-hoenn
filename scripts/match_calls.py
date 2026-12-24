"""Compile original Match Call text and trainer-specific topic links for the atlas."""
import base64
import io
import json
from PIL import Image
import re
from blender_audio import render


def messages(source, prefix):
    result = {}
    for key, block in re.findall(r'^'+prefix+r'(\w+)::?(\s+(?:\.string\s+"[^"]*"\s*)+)', source, re.M):
        text = ''.join(re.findall(r'\.string\s+"([^"]*)"', block))
        assert text.endswith('$'), key
        result[key] = text[:-1].replace('{KUN}', '').replace('{POKEBLOCK}', 'POKéBLOCK')
    return result


def build(root, result):
    src = (root/'src/match_call.c').read_text()
    raw = (root/'data/text/match_call.inc').read_text()
    texts = messages(raw, 'MatchCall_')
    assert len(texts) == len(re.findall('^MatchCall_', raw, re.M))
    ratings = messages((root/'data/text/pokedex_rating.inc').read_text(), 'gBirchDexRatingText_')
    # Preserve the source's variable functions, including exceptions in personal calls.
    functions = dict(re.findall(r'#define (STRS_\w+)\s+(\{[^}]+\})', src))
    for key, spec in re.findall(r'\.text = MatchCall_(\w+),\s+\.stringVarFuncIds = (\{[^}]*\}|\w+)', src):
        for i, var in enumerate(re.findall(r'STR_(\w+)', functions.get(spec,spec)),1):
            texts[key] = texts[key].replace('{STR_VAR_'+str(i)+'}', '{'+var+'}')
        assert 'STR_VAR' not in texts[key], key
    wild = json.loads((root/'src/data/wild_encounters.json').read_text())['wild_encounter_groups'][0]
    routes = {m['map']:list(dict.fromkeys(mon['species'][8:] for kind in ('land_mons','water_mons')
              for mon in m.get(kind,{}).get('mons',[]))) for m in wild['encounters']}
    duo = dict(re.findall(r'\.trainerId = (TRAINER_\w+), \.text = gText_(\w+)',src))
    tables = dict(re.findall(r'\.trainerId = (TRAINER_\w+),\s+\.unused = \d+,(.*?)\n    \},',src,re.S))
    rematches = re.findall(r'\[REMATCH_(\w+)\] = REMATCH\((TRAINER_\w+),.*?, (MAP_\w+)\)',(root/'src/battle_setup.c').read_text())
    ids = [(t,m) for k,t,m in rematches if k not in ('ROXANNE','BRAWLY','WATTSON','FLANNERY','NORMAN','WINONA','TATE_AND_LIZA','JUAN')]
    names = dict(re.findall(r'\[(TRAINER_\w+)\] =\s*\{[^}]*?\.trainerName = _\("([^"]+)"',(root/'src/data/trainers.h').read_text()))
    seen = set()
    for entry,(t,m) in zip(result['contacts'][:len(ids)],ids,strict=True):
        assert names[t].title() == entry['name'], t
        if t not in tables:
            continue
        seen.add(t)
        table = tables[t]
        def num(key):
            return re.search(key+r'(\d+)',table)[1]
        normal = re.search(r'BATTLE_TEXT_IDS\((\d+)\)',table)
        wild_id,loss,win = [normal[1]]*3 if normal else re.findall(r'TEXT_ID\(B_TOPIC_\w+, (\d+)',table)
        streak = num('RecordStreakTextIndex = ')
        keys = ['PersonalizedText'+num('GEN_TOPIC_PERSONAL, '),'WildBattleText'+wild_id,
                'PositiveBattleText'+win,'NegativeBattleText'+loss,
                'SameRouteBattleRequestText'+num('REQ_TOPIC_SAME_ROUTE, '),
                'DifferentRouteBattleRequestText'+num('REQ_TOPIC_DIFF_ROUTE, ')]
        keys += ['Battle'+topic+'Text'+streak for topic in ('FrontierStreak','FrontierRecordStreak','Dome','Pike','Pyramid')]
        route = re.sub(r'ROUTE(\d+)',r'ROUTE \1',m[4:]).replace('_',' ')
        for prefix, label in [('MT PYRE','MT. PYRE'),('MT CHIMNEY','MT. CHIMNEY'),('ABANDONED SHIP','ABANDONED SHIP'),('METEOR FALLS','METEOR FALLS')]:
            if route.startswith(prefix):
                route=label
        entry.update(callIds=keys,caller=duo.get(t,names[t]).upper(),route=route,wild=routes.get(m,[]))
        assert entry['wild'] or not any('{SPECIES_IN_ROUTE}' in texts[k] for k in keys), t
    assert seen == set(tables), set(tables)-seen
    for entry in result['leaders']+result['contacts']:
        if 'callIds' in entry:
            continue
        prefix = 'Text_'+re.sub('[^A-Za-z]','',entry['name'])
        keys = [k for k in texts if k.startswith(prefix)]
        if entry['name']=='Prof. Birch':
            keys=['Text_BirchRegisterCall','DexRating']
        assert keys, entry['name']
        entry['callIds']=keys
    used = {k for e in result['leaders']+result['contacts'] for k in e['callIds']}
    assert used-{'DexRating'} <= texts.keys()
    # The registration notification and unused Birch line are not phone calls.
    assert set(texts)-used == {'Text_RegisteredBirch','Text_UnusedProfBirch'}
    arrow = Image.open(root/'graphics/fonts/down_arrow.png')
    out = io.BytesIO()
    arrow.save(out, 'PNG', transparency=0)
    result['calls'] = dict(arrow='data:image/png;base64,'+base64.b64encode(out.getvalue()).decode(),
        texts={k:v for k,v in texts.items() if k in used},ratings=ratings,
        sounds={k:render(root/'sound',k) for k in ('pokenav_call','pokenav_hang_up')})
