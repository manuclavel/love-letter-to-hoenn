"""Build from local pret source trees and Internet Archive metadata. Python 3.10+."""
import csv, json, re, sys
from pathlib import Path


root = Path(sys.argv[1])
item = 'pkmn-rse-soundtrack'
# Archive disc order, including recordings that have no matching game sequence.
names = """
intro intro_battle title route122 littleroot birch_lab encounter_may help vs_wild victory_wild
route101 oldale poke_center heal encounter_male encounter_female vs_trainer victory_trainer level_up petalburg
follow_me route104 petalburg_woods encounter_magma vs_aqua_magma victory_aqua_magma rustboro school sailing dewford
encounter_girl slateport oceanic_museum route110 cycling game_corner slots_win too_bad roulette slots_jackpot
verdanturf route113 encounter_twins fallarbor cable_car mt_chimney encounter_hiker route111 gym vs_gym_leader
victory_gym_leader obtain_badge obtain_tmhm surf
route119 fortree route120 encounter_interviewer safari_zone encounter_rich
lilycove lilycove_museum move_deleted encounter_brendan vs_rival evolution evolved poke_mart mt_pyre encounter_intense
encounter_suspicious mt_pyre_exterior aqua_magma_hideout obtain_item encounter_aqua vs_aqua_magma_leader awaken_legend weather_groudon weather_kyogre underwater
sootopolis cave_of_origin vs_kyogre_groudon encounter_swimmer ever_grande obtain_berry contest_lobby contest contest_results contest_winner
sealed_chamber vs_regi trick_house abandoned_ship b_tower victory_road encounter_cool encounter_elite_four vs_elite_four encounter_champion
vs_champion victory_league hall_of_fame_room hall_of_fame credits end - - -
register_match_call abnormal_weather rayquaza_appears b_frontier b_tower b_factory b_arena b_dome_lobby b_dome b_pike b_palace b_pyramid b_pyramid_top obtain_b_points vs_frontier_brain obtain_symbol vs_mew
littleroot_test gsc_route38 c_comm_center gsc_pewter c_vs_legend_beast radio_tower_takeover link_contest_p1 link_contest_p2 link_contest_p3 link_contest_p4
""".split()

def timing(path):
    data = path.read_bytes()
    assert data[:4] == b'MThd' and data[12:14] == bytes([0,24])
    marks, tempo = set(), {}
    end = 0
    pos = 14
    def vlq():
        nonlocal pos
        value = 0
        while True:
            byte = data[pos]
            pos += 1
            value = value * 128 + (byte & 127)
            if byte < 128:
                return value
    while pos < len(data):
        assert data[pos:pos+4] == b'MTrk'
        limit = pos + 8 + int.from_bytes(data[pos+4:pos+8],'big')
        pos += 8
        tick = status = 0
        while pos < limit:
            tick += vlq()
            if data[pos] >= 128:
                status = data[pos]
                pos += 1
            if status == 255:
                kind = data[pos]
                pos += 1
                length = vlq()
                val = data[pos:pos+length]
                pos += length
                if kind == 81:
                    tempo[tick] = int.from_bytes(val,'big')
                if kind in (1,6) and val in (b'[',b']'):
                    marks.add((tick,val))
            elif status in (240,247):
                length = vlq()
                pos += length
            else:
                assert 128 <= status < 240
                pos += 1 if status >> 4 in (12,13) else 2
        assert pos == limit
        end = max(end,tick)
    def seconds(target):
        prev, rate, total = 0,500000,0
        for t, new in sorted(tempo.items()):
            if t >= target:
                break
            total += (t-prev)*rate
            rate,prev = new,t
        return round((total+(target-prev)*rate)/24000000,6)
    a = b = None
    if marks:
        (a,left),(b,right) = sorted(marks)
        assert left == b'[' and right == b']' and a < b <= end
    return dict(loop='marked' if marks else 'no marker',start_tick=a,end_tick=b,
                start_s=seconds(a) if marks else None,end_s=seconds(b) if marks else None,
                sequence_s=seconds(end),tempo_events=len(tempo))

songs, maps, archive, events = [], [], [], []
lookup = {}
for game,repo in [('RS','pokeruby'),('E','pokeemerald')]:
    base = root/(repo+'-master')
    url = 'https://github.com/pret/'+repo+'/blob/'+(root/(repo+'.sha')).read_text().strip()+'/'
    ids = dict(re.findall(r'#define (MUS_\w+)\s+(\d+)',(base/'include/constants/songs.h').read_text()))
    table = re.findall(r'^\s*song (\w+),',(base/'sound/song_table.inc').read_text(),re.M)
    for path in sorted((base/'sound/songs/midi').glob('mus_*.mid')):
        key = path.stem[4:]
        if key == 'dummy':
            continue
        code = {'radio_tower_takeover':'gsc_radio_tower_takeover'}.get(key,key)
        if game=='E' and key=='route111':
            code='desert'
        code='MUS_'+code.upper()
        assert table[int(ids[code])] == path.stem, (code,path)
        row=dict(game=game,code=code,song_id=int(ids[code]),**timing(path),archive_id=None,source=url+str(path.relative_to(base)))
        lookup[game,key]=row
        songs.append(row)
    for path in sorted((base/'data/maps').glob('*/map.json')):
        m=json.loads(path.read_text())
        music=m['music']
        parts=[('x < 24','MUS_ROUTE110'),('x >= 24','MUS_ROUTE119')] if music in ('MUS_ROUTE118','MUS_ROUTE_118') else [('default',music)]
        if m['name']=='Route111':
            parts.append(('sandstorm','MUS_DESERT' if game=='E' else 'MUS_ROUTE111'))
        for area,code in parts:
            maps.append(dict(game=game,location=m['name'],area=area,code=code,raw_music=music,section=m.get('region_map_section'),source=url+str(path.relative_to(base))))
        def event(condition, code, source='src/overworld.c', version=game):
            events.append(dict(game=version,location=m['name'],condition=condition,code=code,source=url+source))
        loc=m['name']
        if loc in ('LilycoveCity','MossdeepCity','SootopolisCity','EverGrandeCity',*[f'Route{i}' for i in range(124,129)]):
            if game=='RS':
                event('legendary weather','MUS_WEATHER_KYOGRE',version='Sapphire')
                event('legendary weather','MUS_WEATHER_GROUDON',version='Ruby')
            else:
                event('legendary weather unless silenced','MUS_ABNORMAL_WEATHER')
        if game=='E' and loc in ('Route129','Route130','Route131'):
            event('legendary weather and Sootopolis state >= 4','MUS_ABNORMAL_WEATHER')
        if game=='E' and loc=='SootopolisCity':
            event('Sky Pillar state 1, takes priority','MUS_NONE')
        if 'WeatherInstitute_' in loc:
            event('infiltrated','MUS_MT_CHIMNEY')
        if game=='E' and 'SpaceCenter_' in loc:
            event('infiltrated','MUS_ENCOUNTER_MAGMA')
        script=path.with_name('scripts.inc')
        if script.exists():
            for n,line in enumerate(script.read_text().splitlines(),1):
                match=re.match(r'\s*(playbgm|savebgm|playfanfare|fadenewbgm) (MUS_\w+)',line)
                if match:
                    cmd,code=match.groups()
                    src=str(script.relative_to(base))+f'#L{n}'
                    if code=='MUS_EVIL_TEAM':
                        event(cmd,'MUS_ENCOUNTER_MAGMA',src,'Ruby')
                        event(cmd,'MUS_ENCOUNTER_AQUA',src,'Sapphire')
                    else:
                        event(cmd,code,src)
files=json.loads((root/(item+'.json')).read_text())['files']
audio=sorted([f for f in files if f['format']=='Flac'],key=lambda f:f['name'])
assert len(audio)==len(names)==136
for i,(f,name) in enumerate(zip(audio,names)):
    path=f['name']
    disc=int(path[5])
    track=int(path.split('/')[1][:2])
    assert [0,54,109,126][disc-1]+track==i+1
    aid=f'{disc}-{track:02}'
    matches=[]
    for game in ['RS','E']:
        key='b_tower_rs' if game=='E' and i==94 else name
        if game=='RS' and disc==3:
            continue
        if (game,key) in lookup:
            s=lookup[game,key]
            assert not s['archive_id']
            s['archive_id']=aid
            matches.append(s)
    s=matches[-1] if matches else {}
    archive.append(dict(archive_id=aid,title=path.split(' - ',1)[1][:-5],artist=f.get('artist'),duration_s=float(f['length']),codes=' / '.join(x['game']+' '+x['code'] for x in matches),loop=s.get('loop','unmatched'),start_s=s.get('start_s'),end_s=s.get('end_s'),flac_path=path,sha1=f['sha1']))
    notes={3:'Birch intro uses Route 122 in src/main_menu.c',44:'Recording shorter than MIDI timeline',65:'Evolution intro has a separate sequence',94:'Original Battle Tower',113:'Emerald Battle Tower',129:'Archive calls this Viridian. Game labels it Pewter.'}
    status='candidate' if i in (14,15,30,69,70,129,132,133,134,135) else 'inferred'
    if not matches:
        status='bonus recording without direct match'
    archive[-1].update(match=status,notes=notes.get(i,''),timing_game=s.get('game'),audio_alignment='untested')
    assert any(x['name']==path[:-5]+'.mp3' for x in files)
extra=[]
extra_item='pkmn-frlg-soundtrack'
extra_files=json.loads((root/(extra_item+'.json')).read_text())['files']
for key,prefix in [('rg_sevii_cave','Disc 1/30'),('rg_sevii_route','Disc 1/61'),('rg_encounter_deoxys','Disc 2/01')]:
    f, = [x for x in extra_files if x['format']=='Flac' and x['name'].startswith(prefix)]
    seq=lookup['E',key]
    seq['archive_id']='FRLG-'+prefix[5:].replace('/','-')
    extra.append(dict(archive_id=seq['archive_id'],title=f['name'].split(' - ',1)[1][:-5],
                      code=seq['code'],duration_s=float(f['length']),flac_path=f['name'],
                      sha1=f['sha1'],match='candidate',audio_alignment='untested'))
index={(s['game'],s['code']):s for s in songs}
assert len(index)==len(songs)==327
for row in maps+events:
    k=('E' if row['game']=='E' else 'RS',row['code'])
    assert k in index or k[1] in ('MUS_NONE','MUS_DUMMY'),k
    row['archive_id']=index.get(k,{}).get('archive_id')
    row['title']=next((a['title'] for a in archive+extra if a['archive_id']==row['archive_id']),None)
    row['status']='linked' if row['title'] else ('no default' if k not in index else 'no archive match')
for a in archive:
    a['emerald_locations']=' | '.join(m['location'] for m in maps if m['game']=='E' and m['archive_id']==a['archive_id'])
    if row['archive_id'] and row['archive_id'].startswith('FRLG'):
        row['status']='supplementary candidate'
    if 'condition' in row and row['code'] in ('MUS_NONE','MUS_DUMMY'):
        row['status']='control'
assert all(m['status']!='no archive match' for m in maps)
assert len(set((x['game'],x['location']) for x in maps))==912
assert index['E','MUS_LITTLEROOT']['start_tick']==36
assert index['RS','MUS_ROUTE101']['end_tick']==1548
catalogue=dict(tracks=archive,sequences=songs,locations=maps,events=events,supplement=extra)
for file,data in catalogue.items():
    with open(file+'.csv','w',newline='') as out:
        w=csv.DictWriter(out,fieldnames=data[0],lineterminator='\n')
        w.writeheader()
        w.writerows(data)
Path('catalogue.json').write_text(json.dumps(catalogue,ensure_ascii=False,indent=2)+'\n')
