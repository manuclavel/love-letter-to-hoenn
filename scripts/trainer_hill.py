"""Compile Emerald's four active Trainer Hill courses into the local actor pack."""
import base64
from functools import lru_cache
import io
import json
import re
import struct
from PIL import Image
from collision import Ground, tileset
from field_graphics import FieldGraphics


def png(image):
    buf = io.BytesIO()
    image.save(buf, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


@lru_cache(None)
def palette(folder, n):
    lines = (folder/'palettes'/f'{n:02}.pal').read_text().splitlines()[3:19]
    return [int(v) & 248 for line in lines for v in line.split()]


@lru_cache(None)
def block(paths, mid):
    # The low four tiles form an opaque base, the upper four overlay it.
    image = Image.new('RGB', (16, 16))
    for k, t in enumerate(tileset(paths[mid//512])[1][mid%512]):
        tile, pal = t & 1023, t >> 12
        _, _, stride, pixels = tileset(paths[tile//512])
        row, col = divmod(tile%512, stride//8)
        colors = palette(paths[int(pal >= 6)], pal)
        for y in range(8):
            for x in range(8):
                idx = pixels[(row*8+(7-y if t&2048 else y))*stride+col*8+(7-x if t&1024 else x)] & 15
                if k < 4 or idx:
                    image.putpixel((k%2*8+x, k%4//2*8+y), tuple(colors[idx*3:idx*3+3]))
    return image


def picture(ground, cells):
    img = Image.new('RGB', (ground.w*16, ground.h*16))
    for i, cell in enumerate(cells):
        img.paste(block(ground.paths, cell & 1023), (16*(i%ground.w),16*(i//ground.w)))
    return png(img)


def compile_hill(root):
    import motion
    graphics = FieldGraphics(root)
    tower = (root/'src/battle_tower.c').read_text()
    courses = (root/'src/data/battle_frontier/trainer_hill.h').read_text()
    gfx = {}
    for sex in ['Male','Female']:
        def entries(name, prefix):
            body = re.search('gTower'+sex+name+r'\[\d+\]\s*=\s*\{(.*?)\};',tower,re.S)[1]
            return re.findall(prefix+r'(\w+)',body)
        for cls, key in zip(entries('FacilityClasses','FACILITY_CLASS_'), entries('TrainerGfxIds','OBJ_EVENT_GFX_'),strict=True):
            gfx.setdefault(cls,key)

    sheets = {}
    def actor(key, title, x, y, facing):
        path,w,h,anim = graphics.resolve(graphics.ids[key])
        if path not in sheets:
            im = Image.open(root/'graphics/object_events/pics'/path)
            im.info['transparency'] = 0
            sheets[path] = png(im.convert('RGBA'))
        return dict(asset=path,w=w,h=h,anim=anim,x=x,y=y,title=title,kind='people',
                    frame={'UP':1,'LEFT':2,'RIGHT':2}.get(facing,0),flip=facing=='RIGHT')

    rooms, doors, stages = {}, {}, []
    modes = ['Normal','Variety','Unique','Expert']
    for suffix in ['Entrance','1F','2F','3F','4F','Roof','Elevator']:
        name = 'TrainerHill_'+suffix
        data = json.loads((root/'data/maps'/name/'map.json').read_text())
        g = Ground(root,motion.layouts[data['layout']])
        room = rooms[suffix] = dict(w=g.w*16,h=g.h*16,warps=[],variants=[])
        for warp in data['warp_events']:
            target = warp['dest_map'].removeprefix('MAP_TRAINER_HILL_')
            target = {'ENTRANCE':'Entrance','ROOF':'Roof','ELEVATOR':'Elevator','MAP_ROUTE111':'Outside'}.get(target,target)
            room['warps'].append([warp['x'],warp['y'],target])
        if suffix.endswith('F'):
            index = int(suffix[0])-1
            for mode in modes:
                course = courses.split('sFloors_'+mode+'[]')[1].split('\n};')[0]
                floor = re.split(r'\[\d\]\s*=\s*\{\s*\.trainerNum1\s*=',course)[index+1]
                def binary(field):
                    return (root/re.search(r'\.'+field+r' = INCBIN_U\d+\("([^"]+)"',floor)[1]).read_bytes()
                tiles = binary('metatileData')
                collision = struct.unpack('<16H',binary('collisionData'))
                assert len(tiles)==256 and (g.w,g.h)==(16,21)
                cells = list(g.cells[:80])+[512+t for t in tiles]
                # TRAINER_DIRS packs trainer 0 into the low nibble (second argument).
                directions = re.search(r'TRAINER_DIRS\(DIR_(\w+), DIR_(\w+)\)',floor).groups()[::-1]
                coords = re.findall(r'COORDS_XY\((\d+),\s*(\d+)\)',floor)
                trainers = re.findall(r'\.name = _\("([^"]+)"\),\s*\.facilityClass = FACILITY_CLASS_(\w+)',floor)
                assert len(trainers)==2
                people = []
                for (title,cls),(x,y),direction in zip(trainers,coords,directions,strict=True):
                    x,y = int(x),int(y)
                    assert not collision[y] & (1 << (15-x)), (mode,index,x,y)
                    face = dict(SOUTH='UP',NORTH='DOWN',WEST='LEFT',EAST='RIGHT')[direction]
                    people.append(actor(gfx.get(cls,'BOY_1'),title.title(),x,y+5,face))
                room['variants'].append(dict(pic=picture(g,cells),people=people))
            continue
        people = []
        for e in data['object_events']:
            key = e['graphics_id'].removeprefix('OBJ_EVENT_GFX_')
            title = {'TEALA':'Attendant','NURSE':'Nurse','MART_EMPLOYEE':'Clerk','GIRL_3':'Girl','MAN_3':'Man','GENTLEMAN':'Gentleman'}[key]
            x,y = e['x'],e['y']
            o = actor(key,title,x,y,e['movement_type'].split('_')[-1])
            o['cover'] = g.foreground(x,y,g.elevation(x,y,e),o['w'],16)
            people.append(o)
        if suffix=='Entrance':
            paths = motion.build(name,0,0,people)
            assert len(paths)==2
            for o in people:
                o['path'] = paths.get(f"{o['x']},{o['y']}")
        room['variants'].append(dict(pic=picture(g,g.cells),people=people))
        if suffix=='Elevator':
            for stage in [0,2,1]:
                cells = list(g.cells)
                for y in range(3):
                    for x in range(1,4):
                        cells[y*g.w+x] = 0x329 + 8*y + stage
                stages.append(picture(g,cells))
        else:
            lobby = suffix=='Entrance'
            kind = 'lobby' if lobby else 'roof'
            src = Image.open(root/f'graphics/door_anims/trainer_hill_{kind}_elevator.png')
            for n in range(3):
                img = Image.new('RGB',(16,32))
                for i in range(4):
                    tile = src.crop((0,n*32+8*i,16,n*32+8*i+8))
                    tile.putpalette(palette(g.paths[1],9 if not lobby and i==0 else 7))
                    img.paste(tile,(0,i*8))
                doors.setdefault(suffix,[]).append(png(img))
    return dict(rooms=rooms,modes=modes,sheets=sheets,doors=doors,stages=stages)


if __name__ == '__main__':
    from cache import cache
    import sys
    from pathlib import Path
    path = cache/'animations/actors.json'
    data = json.loads(path.read_text())
    data['trainerHill'] = compile_hill(Path(sys.argv[1]))
    for o in data['trainerHill']['rooms']['Entrance']['variants'][0]['people']:
        if o['path']:
            assert all('GO'+d in data['actors'][o['anim']] for d in o['path']['dirs'])
    tmp = path.with_suffix('.hill.tmp')
    tmp.write_text(json.dumps(data))
    tmp.replace(path)
