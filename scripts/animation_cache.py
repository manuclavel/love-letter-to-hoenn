"""Compile the supplied Emerald checkout into local-only browser animation data."""
import json,re,sys,struct
from collections import Counter,defaultdict
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image
from atlas_maps import atlas_layout, maps,world,islands
from cache import cache

root=Path(sys.argv[1])
out=cache/'animations'
out.mkdir(exist_ok=True)
src=(root/'src/tileset_anims.c').read_text()
layouts={l['id']:l for l in json.loads((root/'data/layouts/layouts.json').read_text())['layouts']}
headers=(root/'src/data/tilesets/headers.h').read_text()
sets=dict(re.findall(r'const struct Tileset (\w+)\s*=\s*\{([^}]+)',headers))
folders={k:(root/p).parent for k,p in re.findall(r'(gMetatiles_\w+)\[\] = INCBIN_U16\("([^"]+)"',(root/'src/data/tilesets/metatiles.h').read_text())}
def folder(key):
    return folders[re.search(r'\.metatiles = (\w+)',sets[key])[1]]

@lru_cache(None)
def tiles(path):
    img=Image.open(path)
    assert img.mode=='P'
    return (np.asarray(img)&15).reshape(img.height//8,8,img.width//8,8).transpose(0,2,1,3).reshape(-1,8,8)

@lru_cache(None)
def palette(path):
    return np.array([list(map(int,l.split())) for l in path.read_text().splitlines()[3:19]],dtype=np.uint8)&248

def table(key):
    return re.search(r'gTilesetAnims_'+key+r'\[\] = \{([^}]+)',src)[1]
images=dict(re.findall(r'(gTilesetAnims_\w+)\[\] = INCGFX_U16\("([^"]+)"',src))
def frames(key):
    if key=='Sootopolis_StormyWater':
        return [np.concatenate([tiles(root/'data/tilesets/secondary/sootopolis/anim/stormy_water'/f'{i}_{side}.png') for side in ('kyogre','groudon')]) for i in range(8)]
    return [tiles(root/images[n]) for n in re.findall(r'gTilesetAnims_\w+',table(key))]

# VRAM destinations and staggered updates from src/tileset_anims.c.
@lru_cache(None)
def channels(primary,secondary):
    ch={}
    def add(key,start,period,offset,lag=0):
        seq=frames(key)
        alternate=frames(key+'_B') if key.startswith('Mauville_') else []
        for i in range(len(seq[0])):
            ch[start+i]=(key,period,offset,lag,[f[i] for f in seq],[f[i] for f in alternate])
    if 'InitTilesetAnim_General,' in sets[primary]:
        for offset,(name,start) in enumerate([('Flower',508),('Water',432),('SandWaterEdge',464),('Waterfall',496),('LandWaterEdge',480)]):
            add('General_'+name,start,16,offset)
    callback=re.search(r'\.callback = (\w+)',sets[secondary])[1]
    if callback=='InitTilesetAnim_Pacifidlog':add('Pacifidlog_WaterCurrents',1008,16,1)
    if callback=='InitTilesetAnim_Sootopolis':add('Sootopolis_StormyWater',752,16,0)
    if callback=='InitTilesetAnim_Rustboro':add('Rustboro_Fountain',960,8,0)
    for name in ['Rustboro_WindyWater','Mauville_Flower1','Mauville_Flower2','EverGrande_Flowers']:
        if callback!='InitTilesetAnim_'+name.split('_')[0]:continue
        dest=table(name.replace('EverGrande_Flowers','EverGrande')+'_VDests')
        for lag,start in enumerate(re.findall(r'NUM_TILES_IN_PRIMARY \+ (\d+)',dest)):
            add(name,512+int(start),8,lag,lag)
    return ch

def layer(primary,secondary,t,n):
    ch=channels(primary,secondary)
    idx=t&1023
    if idx in ch:
        c=ch[idx]
        pix=(c[4]+c[5])[n]
    else:
        pix=tiles(folder(primary if idx<512 else secondary)/'tiles.png')[idx%512]
    if t&1024:pix=pix[:,::-1]
    if t&2048:pix=pix[::-1]
    pal=t>>12
    colors=palette(folder(primary if pal<6 else secondary)/'palettes'/f'{pal:02}.pal')
    return colors[pix],pix!=0

atlas=[]
groups=[]
stats=Counter()
@lru_cache(None)
def patch(primary,secondary,lo,hi):
    ch=channels(primary,secondary)
    dynamic=[t for t in (lo,hi) if t&1023 in ch]
    if not dynamic:return None
    key,period,offset,lag,seq,alt=ch[dynamic[0]&1023]
    second=ch[hi&1023] if len(dynamic)==2 and ch[hi&1023][:4]!=(key,period,offset,lag) else None
    extra=len(second[4]) if second else 1
    start=len(atlas)
    for n in range(len(seq)+len(alt)):
        bottom,_=layer(primary,secondary,lo,n)
        for j in range(extra):
            top,opaque=layer(primary,secondary,hi,j if second else n)
            atlas.append(np.where(opaque[:,:,None],top,bottom))
    groups.append([period,offset,lag,len(seq),len(alt),start,key,[*second[1:4],extra,second[0]] if second else None])
    return len(groups)-1

# Render event maps from the supplied blocks, palette banks and tile flips.
def render_map(layout,defs,cells,file):
    width,height=layout['width'],layout['height']
    img=np.empty((height*16,width*16,3),dtype='uint8')
    for mid in np.unique(cells):
        row=defs[mid//512][mid%512]
        ys,xs=np.where(cells.reshape(height,width)==mid)
        for q in range(4):
            lo,_=layer(layout['primary_tileset'],layout['secondary_tileset'],int(row[q]),0)
            hi,mask=layer(layout['primary_tileset'],layout['secondary_tileset'],int(row[q+4]),0)
            y=ys[:,None,None]*16+q//2*8+np.arange(8)[None,:,None]
            x=xs[:,None,None]*16+q%2*8+np.arange(8)[None,None,:]
            img[y,x]=np.where(mask[:,:,None],hi,lo)
    # Use the same still ocean frame as the atlas fill for motion off.
    # Animated water continues to use the original layout and VRAM table.
    ocean=Image.open(cache/'maps/Route109.png').convert('RGB').crop((32,0,48,16))
    sea=cells.reshape(height,width)==0x170
    img.reshape(height,16,width,16,3).transpose(0,2,1,3,4)[sea]=np.asarray(ocean)
    Image.fromarray(img).save(cache/'maps'/(file+'.png'))

# Some captures use a different instant of Emerald's sea animation.
# Only mark plain sea in those captures. Rocks, docks, shorelines, currents
# and dive spots keep their own graphics. Pixel coordinates include the
# offsets for the Frontier's two independently encoded exteriors.
stillOcean=defaultdict(list)
different_sea_frame={'Route103','MauvilleCity','Route104','RustboroCity','BattleFrontier'}
bounds={a['file']:(a['w'],a['h']) for a in world['areas']+world['extra']}
bounds['MirageIsland']=bounds['Route130']
locations={}
variants={}
for file,parts in {**maps,'MirageIsland':maps['Route130']}.items():
    by_group=defaultdict(list)
    for name,ox,oy in parts:
        m=json.loads((root/'data/maps'/name/'map.json').read_text())
        l=layouts[atlas_layout(name,m)]
        # Route 130 switches layouts in place. Compile only changed static cells.
        if file=='MirageIsland':
            original=np.fromfile(root/l['blockdata_filepath'],dtype='<u2')
            l=layouts['LAYOUT_ROUTE130_MIRAGE_ISLAND']
            alternate=np.fromfile(root/l['blockdata_filepath'],dtype='<u2')
            assert len(original)==len(alternate)
            # Every swimmer's possible steps must remain valid in both states.
            for home,r in json.loads(Path('data/motion.json').read_text())['Route130'].items():
                hx,hy=map(int,home.split(','))
                for node in r['graph']:
                    dx,dy=map(int,node.split(','))
                    i=(hy+dy)*l['width']+hx+dx
                    assert alternate[i]==original[i],(home,node)
            variants[file]=[]
            stamps={}
        primary,secondary=l['primary_tileset'],l['secondary_tileset']
        defs=[np.fromfile(folder(k)/'metatiles.bin',dtype='<u2').reshape(-1,8) for k in (primary,secondary)]
        cells=np.fromfile(root/l['blockdata_filepath'],dtype='<u2')&1023
        if any(a['file']==file for a in islands):render_map(l,defs,cells,file)
        indices={}
        for mid in np.unique(cells):
            row=defs[mid//512][mid%512]
            indices[mid]=[patch(primary,secondary,int(row[q]),int(row[q+4])) for q in range(4)]
        for pos,mid in enumerate(cells):
            y,x=divmod(pos,l['width'])
            # Route 103's PNG omits the last two rows of its layout.
            width,height=bounds[file]
            if (ox+x+1)*16>width or (oy+y+1)*16>height:continue
            if file in different_sea_frame and mid==0x170:
                stillOcean[file].extend([(ox+x)*16,(oy+y)*16])
            if file=='MirageIsland' and mid!=(original[pos]&1023):
                if mid not in stamps:
                    row=defs[mid//512][mid%512]
                    stamps[mid]=len(atlas)
                    for q in range(4):
                        lo,_=layer(primary,secondary,int(row[q]),0)
                        hi,mask=layer(primary,secondary,int(row[q+4]),0)
                        atlas.append(np.where(mask[:,:,None],hi,lo))
                variants[file].append([x*16,y*16,stamps[mid]])
            for q,g in enumerate(indices[mid]):
                if g is None:continue
                by_group[g].extend([(ox+x)*16+q%2*8,(oy+y)*16+q//2*8])
                stats[groups[g][6]]+=1
                if groups[g][7]:stats[groups[g][7][-1]]+=1
    locations[file]=by_group
print(stats,len(atlas))
sheet=np.zeros(((len(atlas)+127)//128*8,1024,3),dtype='uint8')
for i,img in enumerate(atlas):
    x,y=i%128*8,i//128*8
    sheet[y:y+8,x:x+8]=img
Image.fromarray(sheet).save(out/'tiles.png')
(out/'tiles.json').write_text(json.dumps(dict(groups=groups,locations=locations,variants=variants,stillOcean=stillOcean),separators=(',',':')))

# Resolve animation commands through each actor's own frame table. Some
# creatures reuse a picture in multiple slots or start partway into a sheet.
obj=root/'src/data/object_events'
commands=(obj/'object_event_anims.h').read_text()
pictures=(obj/'object_event_pic_tables.h').read_text()
movement=(root/'src/event_object_movement.c').read_text()
initial=dict(re.findall(r'\[MOVEMENT_TYPE_(\w+)\] = DIR_(\w+)',movement))
def block(text,key):
    return re.search(r'\b'+key+r'\[\]\s*=\s*\{([^}]+)',text)[1]
objects=json.loads((cache/'sprites/objects.json').read_text())
routes=json.loads(Path('data/motion.json').read_text())
actors={}
def compile_frames(o,width,dirs):
    anim,pic=o['anim'].split(':')
    slots=[int(i) for i in re.findall(r'overworld_frame\([^)]*,\s*(\d+)\)',block(pictures,pic))]
    table_commands=dict(re.findall(r'\[ANIM_STD_(\w+)\] = (\w+)',block(commands,anim)))
    result=actors.setdefault(o['anim'],{})
    for d in dirs:
        direction=dict(U='NORTH',D='SOUTH',L='WEST',R='EAST')[d]
        for prefix in ['FACE','GO','GO_FAST','GO_FASTER']:
            cmd=table_commands[prefix+'_'+direction]
            frameset=[]
            for slot,duration,flags in re.findall(r'ANIMCMD_FRAME\((\d+),\s*(\d+)([^)]*)\)',block(commands,cmd)):
                if int(slot)>=len(slots):break
                index=slots[int(slot)]
                assert (index+1)*o['w']<=width,(pic,index,width)
                frameset.append([index,int(duration),'hFlip = TRUE' in flags])
            if frameset:result[prefix+d]=frameset
    return result

for file,group in objects.items():
    for o in group:
        r=routes[file].get(f"{o['x']},{o['y']}")
        if not r:continue
        with Image.open(cache/'sprites'/o['asset']) as sheet:
            result=compile_frames(o,sheet.width,r['dirs'])
        for d in r['dirs']:
            speed='GO_FASTER' if r['move'].startswith('RUN') else 'GO_FAST' if r['move'].startswith('JOG') else 'GO'
            assert result.get(('FACE' if r['mode'] in ('turn','rotate') else speed)+d),(o['anim'],r['move'],d)

# Source direction lists intentionally repeat some choices.
movement_tables=(obj/'movement_type_func_tables.h').read_text()
choices={}
for name,body in re.findall(r'const u8 g(\w+)Directions\[\] = \{([^}]+)',movement_tables):
    choices[name]=''.join(dict(NORTH='U',SOUTH='D',WEST='L',EAST='R')[d] for d in re.findall(r'DIR_(\w+)',body))
delays={name:list(map(int,re.findall(r'\d+',body))) for name,body in
        re.findall(r'sMovementDelays(\w+)\[\]\s*=\s*\{([^}]+)',movement)}
rules={}
for group in routes.values():
    for r in group.values():
        move=r['move']
        if r['mode'] not in ('turn','wander'):continue
        name=''.join(w.title() for w in move.split('_'))
        steps=''.join(re.findall(r'bool8 MovementType_'+name+r'_Step\d+\([^)]*\)\s*\{(.*?)\n\}',movement,re.S))
        delay=re.search(r'sMovementDelays(\w+)',steps)
        directions=re.search(r'memcpy\(directions, g(\w+)Directions',steps)
        if not directions or not delay:
            raise ValueError((move,name,delay,directions))
        rules[move]=[choices[directions[1]],delays[delay[1]]]

def sheet_url(sheet):
    from base64 import b64encode
    from io import BytesIO
    png=BytesIO()
    sheet.save(png,format='PNG',transparency=0,bits=4)
    return 'data:image/png;base64,'+b64encode(png.getvalue()).decode()

def southern_flight():
    from math import cos,sin,tau
    from collision import Ground
    # In Emerald the story picks one of the two. Both use the same
    # indexed pixels, but their field graphics descriptors load different palettes.
    info=(obj/'object_event_graphics_info.h').read_text()
    graphics=root/'graphics/object_events'
    sheet=Image.open(graphics/'pics/pokemon/latias_latios.png')
    assert sheet.mode=='P' and sheet.size==(96,32)
    guests=[]
    period=352  # 11 complete 32-tick animation cycles per circuit.
    for title,x,phase in [('Latios',9,period//2),('Latias',17,0)]:
        body=re.search(r'gObjectEventGraphicsInfo_'+title+r'\s*=\s*\{([^}]+)',info)[1]
        def field(name):
            return re.search(r'\.'+name+r'\s*=\s*(\w+)',body)[1]
        tag=field('paletteTag').removeprefix('OBJ_EVENT_PAL_TAG_').lower()
        colors=(graphics/'palettes'/(tag+'.pal')).read_text().splitlines()[3:19]
        sheet.putpalette([int(c) for line in colors for c in line.split()])
        guest=dict(title=title,kind='pokemon',anim=field('anims')+':'+field('images'),
                   x=x,y=12,w=int(field('width')),h=int(field('height')),frame=0,flip=False,
                   opening=True,ordinary=True,orbit=phase,sheet=sheet_url(sheet))
        table=compile_frames(guest,sheet.width,'URDL')
        assert all(sum(t for _,t,_ in table['GO'+d])==32 for d in 'URDL')
        guests.append(guest)

    # The orbit is specific to the atlas. Check every 32×32 footprint
    # against the island's grass and pond tiles, excluding flowers and trees.
    ground=Ground(root,layouts['LAYOUT_SOUTHERN_ISLAND_INTERIOR'])
    clear={0x001,0x0c8,0x0c9,0x0ca,0x0d0,0x0d1,0x0d2,0x0d8,0x0d9,0x0da}
    orbit=[]
    for tick in range(period):
        theta=tau*tick/period
        cx=round(216+64*cos(theta))
        cy=round(184+50*sin(theta))
        for y in range((cy-16)//16,(cy+15)//16+1):
            for x in range((cx-16)//16,(cx+15)//16+1):
                assert ground.cell(x,y)&0xfff in clear,(tick,x,y)
        vx,vy=-64*sin(theta),50*cos(theta)
        direction=('R' if vx>0 else 'L') if abs(vx)>abs(vy) else ('D' if vy>0 else 'U')
        orbit.append([cx,cy,direction])
    return dict(objects=guests,orbit=orbit)

# Wild Wynaut have no field event or walking sheet. Pair their actual
# party icon with the wandering Azurill's movement type and range.
def mirage_wynaut():
    from collision import Ground
    from motion import build
    source=json.loads((root/'data/maps/BattleFrontier_BattlePalaceCorridor/map.json').read_text())
    azurill=next(e for e in source['object_events'] if e['graphics_id']=='OBJ_EVENT_GFX_AZURILL')
    assert azurill['movement_type']=='MOVEMENT_TYPE_WANDER_AROUND'
    route=json.loads((root/'data/maps/Route130/map.json').read_text())
    route['layout']='LAYOUT_ROUTE130_MIRAGE_ISLAND'
    ground=Ground(root,layouts[route['layout']])
    guests=[]
    for x,y in [(40,5),(48,8),(36,12)]:
        route['object_events'].append(dict(azurill,x=x,y=y))
        guests.append(dict(title='Wynaut',kind='pokemon',anim='WynautIcon',x=x,y=y,
                           w=32,h=32,frame=0,flip=False,ordinary=True,opening=True))
    paths=build('Route130',0,0,guests,map_data=route)
    for o in guests:
        o['path']=paths[f"{o['x']},{o['y']}"]
        assert o['path']['graph']['0,0']
        for key in o['path']['graph']:
            i,j=map(int,key.split(','))
            u,v=o['x']+i,o['y']+j
            # Only clear ground or tall grass on the upper plateau.
            assert ground.cell(u,v) in (0x3001,0x300d), (u,v)
            assert not ground.foreground(u,v,3,32,24), (u,v)

    # Repack the two vertical frames for the horizontal atlas renderer.
    # Align the opaque feet to the tile baseline without resizing the art.
    icon=Image.open(root/'graphics/pokemon/wynaut/icon.png')
    assert icon.mode=='P' and icon.size==(32,64)
    sheet=Image.new('P',(64,32))
    sheet.putpalette(icon.getpalette())
    for i in range(2):
        frame=icon.crop((0,i*32,32,i*32+32))
        sheet.paste(frame,(32*i,32-frame.getbbox()[3]))
    # Full-health party animation. UpdateMonIconFrame counts the frame
    # load tick as well as the delay, and the final jump takes one tick.
    code=(root/'src/pokemon_icon.c').read_text()
    seq=[(int(f),int(t)+1) for f,t in re.findall(r'ANIMCMD_FRAME\((\d+),\s*(\d+)\)',block(code,'sAnim_0'))]
    assert [f for f,t in seq]==[0,1] and 'ANIMCMD_JUMP(0)' in block(code,'sAnim_0')
    table=actors['WynautIcon']={}
    for d in 'URDL':
        table['FACE'+d]=[[0,1,d=='R']]
        table['GO'+d]=[[f,t+int(f==1),d=='R'] for f,t in seq]
    return dict(sheet=sheet_url(sheet),objects=guests)

mirage=mirage_wynaut()
eon=southern_flight()
(out/'actors.json').write_text(json.dumps(dict(actors=actors,initial=initial,rules=rules,mirage=mirage,eon=eon)))
print(len(actors),'animation tables',len(rules),'random movement types')
