"""Compile PokéNav assets from a supplied Emerald checkout, after emerald_ui.py."""
import base64, io, json, re, struct, sys
from pathlib import Path
from PIL import Image
from cache import cache

root = Path(sys.argv[1])
nav = root/'graphics/pokenav'

def png(im):
    stream = io.BytesIO()
    im.save(stream, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(stream.getvalue()).decode()

def sprite(name, pal=None, bank=0):
    im = Image.open(nav/(name+'.png'))
    if pal:
        lines = (nav/(pal+'.pal')).read_text().splitlines()[3+16*bank:19+16*bank]
        im.putpalette([int(c) for line in lines for c in line.split()])
    im.info['transparency'] = 0
    return im.convert('RGBA')

def layer(name, table=None, offset=0):
    sheet = sprite(name)
    data = (nav/((table or name)+'.bin')).read_bytes()
    out = Image.new('RGBA',(240,160))
    for n,(v,) in enumerate(struct.iter_unpack('<H',data)):
        y,x = divmod((v & 1023)-offset,sheet.width//8)
        tile = sheet.crop((8*x,8*y,8*x+8,8*y+8))
        if v & 1024: tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if v & 2048: tile = tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        out.paste(tile,(n%32*8,n//32*8))
    return out

def strip(im,h):
    out = Image.new('RGBA',(im.width*(im.height//h),h))
    for i in range(im.height//h):
        out.paste(im.crop((0,i*h,im.width,i*h+h)),(i*im.width,0))
    return out

bg = layer('bg_dots')
bg.alpha_composite(layer('device_outline','device_outline_map'))
bg.alpha_composite(layer('message'))
header = layer('header')
header.paste(header.crop((192,0,200,32)).resize((240,32)),(0,0))
bg.alpha_composite(header)
bg.alpha_composite(strip(sprite('left_headers/main_menu','left_headers/palette'),32),(0,0))
buttons = [strip(sprite('options/'+name,'options/options',bank),16)
           for name,bank in zip(['hoenn_map','condition','match_call','ribbons','switch_off'],[0,1,4,2,3])]
music = buttons[0].copy()
music.paste(music.crop((92,0,93,16)).resize((74,16)),(15,0))
buttons.insert(4,music)
layout = (root/'src/data/region_map/region_map_layout.h').read_text()
grid = [re.findall(r'MAPSEC_(\w+)',line) for line in layout.splitlines() if 'MAPSEC_' in line]
parties = (root/'src/data/trainer_parties.h').read_text()
leaders = []
for name,city in zip('Roxanne Brawly Wattson Flannery Norman Winona TateAndLiza Juan'.split(),
                     'Rustboro Dewford Mauville Lavaridge Petalburg Fortree Mossdeep Sootopolis'.split()):
    party = parties.split('sParty_'+name+'1[]')[1].split('};')[0]
    team = [mon.title()+' Lv.'+lvl for lvl,mon in re.findall(r'\.lvl = (\d+),\s*\.species = SPECIES_(\w+)',party)]
    pic = sprite('../trainers/front_pics/leader_'+name.replace('And','_and_').lower())
    leaders.append(dict(name=name.replace('And',' & '),city=city,team=team,pic=png(pic)))

source = (root/'src/pokenav_ribbons_summary.c').read_text()
gfx = re.findall(r'^    RIBBONGFX_(\w+),',source,re.M)
desc = (root/'src/data/text/ribbon_descriptions.h').read_text()
labels = {k.replace('_',''):v for k,v in re.findall(r'gRibbonDescriptionPart(\w+)\[\] = _\("([^"]*)"',desc)}
ribbons = []
for key,icon,pal in re.findall(r'\[(\w+_RIBBON\w*)\]\s*=\s*\{ RIBBONGFX_(\w+),\s*TO_PAL_OFFSET\(PALTAG_RIBBON_ICONS_(\d)',source):
    top = gfx.index(icon)*32
    image = sprite('ribbons/icons_big','ribbons/icons'+pal).crop((0,top,32,top+32))
    kind,rank = key.title().split('_Ribbon')
    text = (labels.get('1'+kind+'Contest','')+' '+labels.get('2'+rank[1:]+'Rank','') if rank
            else labels.get('1'+kind,'')+' '+labels.get('2'+kind,''))
    ribbons.append(dict(name=kind+' Ribbon'+rank.replace('_',' '),text=text.strip(),pic=png(image)))
assert all(r['text'] for r in ribbons[:25])
assert len(ribbons)==32 and all(l['team'] for l in leaders)
result = dict(bg=png(bg),buttons=list(map(png,buttons)),grid=grid,leaders=leaders,ribbons=ribbons)


def contest_layer(name, width=32):
    folder = root/'graphics/contest'
    results = name.startswith('results_screen/')
    tiles = Image.open(folder/('results_screen/tiles.png' if results else 'interface.png'))
    crowd = Image.open(folder/'audience.png')
    palette = tiles.getpalette()
    words = list(struct.iter_unpack('<H',(folder/(name+'.bin')).read_bytes()))
    image = Image.new('RGBA',(width*8,len(words)//width*8))
    for n,(word,) in enumerate(words):
        index = word & 1023
        sheet = tiles
        if not results and index >= 256:
            sheet, index = crowd, index-256
        y,x = divmod(index,sheet.width//8)
        tile = sheet.crop((x*8,y*8,x*8+8,y*8+8)).point(lambda c:c&15)
        base = (word>>12)*48
        tile.putpalette(palette[base:base+48])
        tile.info['transparency'] = 0
        if word&1024: tile=tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if word&2048: tile=tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        image.paste(tile.convert('RGBA'),(n%width*8,n//width*8))
    return image

# Source rectangles are in the contest background's 32-tile map.
from blender_audio import render
import shutil, subprocess
stage = dict(
    header=png(strip(sprite('left_headers/ribbons','left_headers/palette'),32)),
    summary=png(layer('ribbons/summary_bg')),
    pattern=png(contest_layer('results_screen/bg').crop((0,0,240,160))),
    curtain=png(contest_layer('curtain').crop((148,0,240,160))),
    crowd=png(contest_layer('audience').crop((0,0,168,40))),
    banner=png(contest_layer('results_screen/winner_banner').crop((0,32,240,128))),
    labels={},
    sounds={k:render(root/'sound',k) for k in ('contest_curtain_rise','applause')})
# Fade the original long applause under the short winner excerpt.
from array import array
rate,encoded=stage['sounds']['applause']
pcm=array('h',base64.b64decode(encoded))[:int(rate*1.6)]
fade=int(rate*.35)
for j in range(fade):
    pcm[-1-j]=round(pcm[-1-j]*j/fade)
stage['sounds']['applause']=[rate,base64.b64encode(pcm.tobytes()).decode()]
for i,key in enumerate('cool beauty cute smart tough normal super hyper master'.split()):
    stage['labels'][key]=png(contest_layer('results_screen/title_'+key,5 if i<5 else 10))
# Keep the atlas usable even when the optional soundtrack cache is absent.
for cue,track in [('contest_winner','2-36'),('league','2-50'),('tower','2-41'),
                  ('victory','1-18'),('museum','2-08'),('market','1-32')]:
    recording=cache/(track+'.flac')
    if recording.exists() and shutil.which('ffmpeg'):
        clip=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(recording),'-t','2.3',
            '-af','afade=t=out:st=1.8:d=0.5','-ac','1','-ar','22050','-f','s16le','-'])
        stage['sounds'][cue]=[22050,base64.b64encode(clip).decode()]
# Achievement backdrops use the atlas maps, with separate Tower views for each format.
stage['venues']={}
for cue,file,x,y in [('league','EverGrandeCity_PokemonLeague_1F',32,0),
                     ('tower','BattleFrontier_BattleTowerLobby',0,0),
                     ('victory','BattleFrontier_BattleTowerLobby',160,0),
                     ('museum','LilycoveCity_LilycoveMuseum_2F',56,0),
                     ('market','SlateportCity',0,672)]:
    path=cache/'maps'/(file+'.png')
    if path.exists():
        with Image.open(path) as scene:
            stage['venues'][cue]=png(scene.crop((x,y,x+240,y+160)))
stage['reaction']=png(sprite('../contest/judge_symbols').crop((0,32,16,48)))
for cue in ('m_heal_bell','success','select'):
    stage['sounds'][cue]=render(root/'sound',cue)
# UpdateApplauseMeter writes two stacked tiles at columns 1 through 5.
meter=sprite('../contest/applause')
heart=sprite('../contest/applause_meter').crop((0,16,8,32))
for i in range(5):
    meter.paste(heart,(8+i*8,16))
    if i==3: stage["hyper"]=png(meter)
stage.update(applause=png(meter),judge=png(sprite('../contest/judge')),
             star=png(sprite('../contest/judge_symbols').crop((0,96,16,112))))
result['showcase']=stage

# Emerald's 30x20 trainer card tilemaps use 4-bit pixels and three palette banks.
card = root/'graphics/trainer_card'
tiles = Image.open(card/'tiles.png').point(lambda i:i & 15)
def colors(name):
    return [int(c) for line in (card/(name+'.pal')).read_text().splitlines()[3:] for c in line.split()]

def card_face(name, palette):
    face = Image.new('RGBA',(240,160))
    sheet = tiles.copy()
    for layer_name in ('bg',name):
        entries = struct.unpack('<600H',(card/(layer_name+'.bin')).read_bytes())
        for n,v in enumerate(entries):
            bank = v >> 12
            sheet.putpalette(palette[48*bank:48*(bank+1)])
            y,x = divmod(v & 1023,16)
            tile = sheet.crop((8*x,8*y,8*x+8,8*y+8))
            if v & 1024: tile = tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if v & 2048: tile = tile.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            tile.info['transparency'] = 0
            face.alpha_composite(tile.convert('RGBA'),(n%30*8,n//30*8))
    return png(face)

cards = {}
for color in ('green','bronze','copper','silver','gold'):
    pal = colors(color)
    female = pal[:48]+colors('female_bg')[:48]+pal[96:]
    cards[color] = [card_face('front',pal),card_face('front',female),card_face('back',pal),card_face('back',female)]
star = tiles.crop((120,64,128,72))
star.putpalette(colors('star'))
star.info['transparency'] = 0
result['card'] = dict(faces=cards,star=png(star.convert('RGBA')),badges=png(sprite('../trainer_card/badges')),
                      portraits=[png(sprite('../trainers/front_pics/'+name)) for name in ('brendan','may')])
info = (root/'src/data/object_events/object_event_graphics_info.h').read_text()
for leader in leaders:
    leader['walkers'] = []
    for person in leader['name'].split(' & '):
        block = info.split('gObjectEventGraphicsInfo_'+person+' =')[1].split('};')[0]
        palette = re.search(r'OBJ_EVENT_PAL_TAG_(NPC_\d+)',block)[1].lower()
        walker = sprite('../object_events/pics/people/gym_leaders/'+person.lower(),
                        '../object_events/palettes/'+palette).crop((0,0,16,32))
        leader['walkers'].append(png(walker.crop(walker.getbbox())))
# Match Call uses the rematch table plus the story-only headers.
objects=json.loads((cache/'sprites/objects.json').read_text())
def norm(s):
    return re.sub('[^a-z0-9]','',s.lower().replace('&','and'))
maps={norm(k):k for k in objects}
trainers=(root/'src/data/trainers.h').read_text()
rows=re.findall(r'\[REMATCH_(\w+)\] = REMATCH\((TRAINER_\w+),.*?, MAP_(\w+)\)',(root/'src/battle_setup.c').read_text())
profiles=(root/'src/data/text/match_call_messages.h').read_text()
flavors=dict(re.findall(r'\[REMATCH_(\w+)\] = MCFLAVOR\((\w+)\)',profiles))
profiles=profiles.replace('{POKEBLOCK}','POKéBLOCK')
lines=dict(re.findall(r'gText_MatchCall(\w+)\[\] = _\("([^"]*)"',profiles))
# Each object sheet contains horizontal frames. Cyclists use 32px frames.
frame_sizes = {o['asset']:(o['w'],o['h']) for events in objects.values() for o in events}
def small(im, size=(16,32)):
    im=im.convert('RGBA').crop((0,0,*size))
    return png(im.crop(im.getbbox()))
def cached(asset):
    with Image.open(cache/'sprites'/asset) as sheet:
        return small(sheet, frame_sizes.get(asset,(16,32)))
def battle(t):
    block=trainers.split('['+t+'] =')[1].split('},\n\n')[0]
    name=re.search(r'trainerName = _\("(.+?)"',block)[1].title()
    pic=re.search(r'trainerPic = TRAINER_PIC_(\w+)',block)[1].lower()
    party=parties.split(re.search(r'\.party = \w+\((sParty_\w+)',block)[1]+'[]')[1].split('};')[0]
    team=[mon.title()+' Lv.'+lvl for lvl,mon in re.findall(r'\.lvl = (\d+),\s*\.species = SPECIES_(\w+)',party)]
    assert 1<=len(team)<=6,t
    return dict(name=name,pic=png(sprite('../trainers/front_pics/'+pic)),team=team,
                double='.doubleBattle = TRUE' in block,battleId=t)
contacts=[]
for key,t,m in rows:
    if key in ['ROXANNE','BRAWLY','WATTSON','FLANNERY','NORMAN','WINONA','TATE_AND_LIZA','JUAN']:continue
    entry=battle(t)
    name=entry['name']
    loc=maps.get(norm(m),{'MT_CHIMNEY':'MtChimney-Peak','MT_PYRE_6F':'MtPyre-Peak(1)','MT_PYRE_3F':'MtPyre-Peak(1)'}.get(m))
    assert loc,m
    walkers=[]
    if key in ('SIDNEY','PHOEBE','GLACIA','DRAKE','WALLACE'):
        block=info.split('gObjectEventGraphicsInfo_'+name+' =')[1].split('};')[0]
        pal=re.search(r'OBJ_EVENT_PAL_TAG_(NPC_\d+)',block)[1].lower()
        walkers=[small(sprite('../object_events/pics/people/'+('' if key=='WALLACE' else 'elite_four/')+key.lower(),'../object_events/palettes/'+pal))]
    else:
        for person in name.split(' & '):
            asset={'Wally':'people-wally.png','Valerie':'people-hex_maniac.png','Gabrielle':'people-woman_2.png','Shelby':'people-expert_f.png'}.get(person)
            if not asset:
                asset=next((a['asset'] for a in objects[loc] if norm(a['title'].split(' (')[0]).endswith(norm(person))),None)
            assert asset,(name,loc)
            walkers.append(cached(asset))
        prefix=flavors[key]+'_'
        entry['speech']=[lines[prefix+'Intro1']+' '+lines[prefix+'Intro2'],lines[prefix+'Strategy'],lines[prefix+'Pokemon']]
        entry['profile']=True
        if key=='WALLY_VR':
            entry.pop('speech')
            entry['profile']=False
    contacts.append(dict(entry,walkers=walkers,location=loc))
for name,asset,location in [
 ('Mr. Stone','gentleman','RustboroCity'),('Prof. Birch','prof_birch','LittlerootTown'),
 ('Mom','mom','LittlerootTown'),('Scott','scott','BattleFrontier'),('Steven','steven','MossdeepCity'),
 ('Brendan','brendan','LilycoveCity'),('May','may','LilycoveCity')]:
    if asset in ('brendan','may'):
        walker=small(sprite('../object_events/pics/people/'+asset+'/walking','../object_events/palettes/'+asset))
        entry=battle('TRAINER_'+asset.upper()+'_LILYCOVE_MUDKIP')
    else:
        walker=cached('people-'+asset+'.png')
        entry=battle('TRAINER_STEVEN') if name=='Steven' else dict(pic=walker,team=[])
    entry.update(name=name,walkers=[walker],location=location)
    contacts.append(entry)
result['contacts']=contacts
frame=Image.new('RGBA',(24,24))
window=sprite('match_call/window')
for i,pos in enumerate((0,1,2,3,5,6,7,8)):
    frame.paste(window.crop((i*8,0,i*8+8,8)),(pos%3*8,pos//3*8))
ui=layer('match_call/ui',offset=128)
result['match']=dict(ui=png(ui.crop((0,144,8,160))),panel=png(ui.crop((0,64,96,144))),frame=png(frame),cursor=png(sprite('match_call/options_cursor')),
                    header=png(strip(sprite('left_headers/match_call','left_headers/palette'),32)))
# Join by source map and actor label. Tile coordinates distinguish repeated NPCs.
from npc_names import NpcNames
from placements import position
names=NpcNames(root)
guests={}
portrait_cache={}
for file,events in objects.items():
    source={'MtChimney-Peak':'MtChimney','MtPyre-Peak(2)':'MtPyre_Summit'}.get(file,file)
    path=root/'data/maps'/source/'map.json'
    if not path.exists(): continue
    scripts=names.battles(source)
    for event in json.loads(path.read_text())['object_events']:
        script=event['script']
        if script=='Route111_EventScript_Victor':script='Route111_EventScript_BattleWinstrates'
        key=scripts.get(script)
        if not key or key not in names.trainers: continue
        try: title=names.label(source,event)
        except ValueError: continue
        candidates=[o for o in events if o['kind']=='people' and o['title']==title]
        if len(candidates)>1:
            candidates=[o for o in candidates if (o['x'],o['y'])==position(source,event)]
        if len(candidates)!=1: continue
        o=candidates[0]
        if not o.get('intro'): continue
        entry=battle(key)
        portrait_cache.setdefault(entry['pic'],str(len(portrait_cache)))
        entry['portrait']=portrait_cache[entry.pop('pic')]
        entry.update(location=file,walkers=[cached(o['asset'])],speech=o['intro'],guest=True)
        guests[f"{file}:{o['x']}:{o['y']}"]=entry
for o in objects['PetalburgWoods']:
    if o['title']=='Team Aqua Grunt' and o.get('intro'):
        entry=battle('TRAINER_GRUNT_PETALBURG_WOODS')
        portrait_cache.setdefault(entry['pic'],str(len(portrait_cache)))
        entry.update(name=o['title'],portrait=portrait_cache[entry.pop('pic')],location='PetalburgWoods',
                     walkers=[cached(o['asset'])],speech=o['intro'],guest=True)
        guests[f"PetalburgWoods:{o['x']}:{o['y']}"]=entry
# A single Match Call contact may appear with different teams on each map.
# Resolve the location before the display layer shifts an actor onto stitched terrain.
rivals={'Route103':'ROUTE_103','Route104':'RUSTBORO','RustboroCity':'RUSTBORO',
        'Route110':'ROUTE_110','Route119':'ROUTE_119','LilycoveCity':'LILYCOVE'}
for file,events in objects.items():
    for o in events:
        if not o.get('intro'): continue
        coord=f"{file}:{o['x']}:{o['y']}"
        if coord in guests: continue
        choices={}
        if o['title'] in ('May','Brendan') and file in rivals:
            choices={starter.title():f"TRAINER_{o['title'].upper()}_{rivals[file]}_{starter}"
                     for starter in ('TREECKO','TORCHIC','MUDKIP')}
        elif o['title']=='Wally' and file=='MauvilleCity':
            choices={'Mauville':'TRAINER_WALLY_MAUVILLE'}
        elif o['title'] in ('Cameraman Ty','Reporter Gabby'):
            events=json.loads((root/'data/maps'/file/'map.json').read_text())['object_events']
            for event in events:
                match=re.fullmatch(r'GabbyAndTy_EventScript_(?:Gabby|Ty)Battle(\d+)',event['script'])
                if match and (o['x'],o['y'])==(event['x'],event['y']):
                    n=match[1]
                    choices['Battle '+n]='TRAINER_GABBY_AND_TY_'+n
        if not choices: raise ValueError(('Missing first battle',coord,o['title']))
        entry=battle(next(iter(choices.values())))
        if len(choices)>1:
            entry['variantIds']=choices
            entry['variants']={label:battle(key)['team'] for label,key in choices.items()}
        portrait_cache.setdefault(entry['pic'],str(len(portrait_cache)))
        entry.update(portrait=portrait_cache[entry.pop('pic')],location=file,walkers=[cached(o['asset'])],
                     speech=o['intro'],guest=True)
        guests[coord]=entry
result['guests']=guests
from trainer_details import build as build_details
result['battles']=build_details(root,guests,portrait_cache,lambda name:png(sprite('../trainers/front_pics/'+name)))
result['portraits']=list(portrait_cache)
# Party menu windows use byte tile indices and the ordinary slot palette.
party_dir = root/'graphics/party_menu'
sheet = Image.open(party_dir/'bg.png')
party_palette = sheet.getpalette()
def party_slot(empty):
    indices = (party_dir/('slot_wide_empty.bin' if empty else 'slot_wide_no_hp.bin')).read_bytes()
    out = Image.new('RGBA',(144,24))
    palette = party_palette[144:192]
    if empty:
        for i in (1,11,12):
            palette[i*3:i*3+3] = party_palette[48+i*3:51+i*3]
    for n,index in enumerate(indices):
        y,x = divmod(index,8)
        tile = sheet.crop((8*x,8*y,8*x+8,8*y+8)).point(lambda c:c&15)
        tile.putpalette(palette)
        tile.info['transparency']=0
        out.alpha_composite(tile.convert('RGBA'),(8*(n%18),8*(n//18)))
    return png(out)

banks = dict(re.findall(r'\[SPECIES_(\w+)\]\s*=\s*(\d+),',(root/'src/pokemon_icon.c').read_text()))
icons = {}
for trainer in leaders+contacts+list(guests.values()):
    for member in trainer['team']+sum(trainer.get('variants',{}).values(),[]):
        species = member.split(' Lv.')[0]
        bank = banks[species.upper()]
        icons[species] = png(sprite('../pokemon/'+species.lower()+'/icon','../pokemon/icon_palettes/icon_palette_'+bank).crop((0,0,32,32)))
for battle_data in result['battles'].values():
    for member in battle_data['mons']:
        species=member['species']
        icon=member.get('icon',species)
        if icon not in icons:
            bank=banks[species.upper()]
            icons[icon]=png(sprite('../pokemon/'+icon.lower()+'/icon','../pokemon/icon_palettes/icon_palette_'+bank).crop((0,0,32,32)))
result['party'] = dict(icons=icons,slot=party_slot(False),empty=party_slot(True))
from match_calls import build as build_calls
build_calls(root,result)
(cache/'interface/pokenav.json').write_text(json.dumps(result,ensure_ascii=False))

thumbnail = Image.open(io.BytesIO(base64.b64decode(cards['green'][0].split(',')[1])))
thumbnail.resize((32,22),Image.Resampling.NEAREST).save(cache/'interface/card-icon.png')
