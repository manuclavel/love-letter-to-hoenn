"""Compile Emerald battle previews, including scaled Trainer Hill parties."""
import re


def build(root, guests, portrait_cache, picture):
    def read(path):
        return (root/'src'/path).read_text()

    classes = read('battle_main.c').split('gTrainerMoneyTable[] =')[1].split('};')[0]
    rates = {k:int(v) for k,v in re.findall(r'\{(\w+),\s*(\d+)\}',classes)}
    moves = dict(re.findall(r'\[(MOVE_\w+)\]\s*=\s*_\("([^"]+)"',read('data/text/move_names.h')))
    items = dict(re.findall(r'\[(ITEM_\w+)\]\s*=\s*\{\s*\.name = _\("([^"]+)"',read('data/items.h')))
    pointers = dict(re.findall(r'\[SPECIES_(\w+)\]\s*=\s*(\w+)',read('data/pokemon/level_up_learnset_pointers.h')))
    learnsets = {name:re.findall(r'LEVEL_UP_MOVE\(\s*(\d+),\s*(MOVE_\w+)',body)
                 for name,body in re.findall(r'u16 (\w+)\[\] = \{(.*?)\};',read('data/pokemon/level_up_learnsets.h'),re.S)}
    trainers = dict(re.findall(r'\[(TRAINER_\w+)\]\s*=\s*\{(.*?)\n    \},',read('data/trainers.h'),re.S))
    parties = dict(re.findall(r'(sParty_\w+)\[\] = \{(.*?)\n\};',read('data/trainer_parties.h'),re.S))
    rematches = {}
    for body in re.findall(r'= REMATCH\((TRAINER_[^)]*)\)',read('battle_setup.c')):
        ids = re.findall(r'TRAINER_\w+',body)
        rematches[ids[0]]=ids[1:]

    def member(block,scaled=False):
        species = re.search(r'\.species = SPECIES_(\w+)',block)[1]
        level = None if scaled else int(re.search(r'\.lvl = (\d+)',block)[1])
        held = re.search(r'\.heldItem = (ITEM_\w+)',block)
        held = items[held[1]] if held and held[1]!='ITEM_NONE' else None
        custom = re.search(r'\.moves\s*=\s*\{([^}]*)\}',block)
        if custom:
            chosen = [k for k in re.findall(r'MOVE_\w+',custom[1]) if k!='MOVE_NONE']
        else:
            # pokemon.c GiveBoxMonInitialMoveset: in source order, skip known
            # moves and forget the oldest when a fifth move is learned.
            chosen=[]
            for at,key in learnsets[pointers[species]]:
                if int(at)>level: break
                if key not in chosen:
                    chosen=(chosen+[key])[-4:]
        assert 1<=len(chosen)<=4,(species,chosen)
        mon=dict(species=species.title(),level=level,held=held,moves=[moves[k] for k in chosen])
        if species=='UNOWN' and scaled:
            # GET_UNOWN_LETTER in include/pokemon.h
            pid=int(re.search(r'\.personality = (\w+)',block)[1],0)
            form=sum(((pid>>(i*8))&3)<<(2*i) for i in range(4))%28
            mon['icon']='unown/'+(list('abcdefghijklmnopqrstuvwxyz')+['exclamation_mark','question_mark'])[form]
        return mon

    def regular(key):
        block=trainers[key]
        cls=re.search(r'\.trainerClass = (\w+)',block)[1]
        party=parties[re.search(r'\.party = \w+\((sParty_\w+)',block)[1]]
        mons=[member(mon) for mon in re.split(r'\.iv\s*=',party)[1:]]
        double='.doubleBattle = TRUE' in block
        # GetTrainerMoneyToGive: unboosted reward for this trainer alone.
        prize=4*mons[-1]['level']*rates.get(cls,rates['0xFF'])*(2 if double else 1)
        return dict(mons=mons,prize=prize,double=double)

    records={}
    for entry in guests.values():
        key=entry['battleId']
        ids=[key,*rematches.get(key,[])]
        if len(ids)>1: entry['rematches']=ids
        for t in ids+list(entry.get('variantIds',{}).values()):
            if t not in records: records[t]=regular(t)
        assert [f"{m['species']} Lv.{m['level']}" for m in records[key]['mons']]==entry['team'],key

    pics=dict(re.findall(r'\[FACILITY_CLASS_(\w+)\] = TRAINER_PIC_(\w+)',read('data/pokemon/trainer_class_lookups.h')))
    courses=read('data/battle_frontier/trainer_hill.h')
    slots=read('trainer_hill.c').split('sTrainerPartySlots[')[1].split('};')[0]
    positions=[list(map(int,re.findall(r'\d+',s))) for s in re.findall(r'\{([\d, ]+)\}',slots)]
    for mode in ('Normal','Variety','Unique','Expert'):
        course=courses.split('sFloors_'+mode+'[]')[1].split('\n};')[0]
        floors=re.split(r'\[\d\]\s*=\s*\{\s*\.trainerNum1\s*=',course)[1:]
        assert len(floors)==4
        for floor,body in enumerate(floors,1):
            people=re.split(r'\.name\s*=\s*_\("',body)[1:]
            assert len(people)==2
            for i,person in enumerate(people):
                name=person.split('"')[0].title()
                cls=re.search(r'\.facilityClass = FACILITY_CLASS_(\w+)',person)[1]
                portrait=picture(pics[cls].lower())
                portrait_cache.setdefault(portrait,str(len(portrait_cache)))
                blocks=re.split(r'\[\d\]\s*=\s*\{\s*(?=\.species)',person)[1:]
                mons=[member(blocks[j],True) for j in positions[i]]
                key=f'Hill:{mode}:{floor}F:{i}'
                records[key]=dict(mons=mons,prize=None,course=mode,name=name,portrait=portrait_cache[portrait])
    return records
