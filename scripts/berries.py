"""Build the Berry Dex from the local Emerald source and its original tilemaps."""
import ast
import json
import re
import struct
import sys
from pathlib import Path
from PIL import Image
from cache import cache

root = Path(sys.argv[1])
graphics = root/'graphics'
out = cache/'berries'
out.mkdir(exist_ok=True)
source = (root/'src/berry.c').read_text()
items = (root/'src/data/text/item_descriptions.h').read_text()
trees = (root/'src/data/object_events/berry_tree_graphics_tables.h').read_text()
descriptions = dict(re.findall(r'sBerryDescription(\w+)\[\] = _\("([^"]*)"',source))
effects = {name:ast.literal_eval('('+body+')').replace('\n',' ').replace('{POKEBLOCK}','Pokéblock')
           for name,body in re.findall(r's(\w+)BerryDesc\[\] = _\((.*?)\);',items,re.S)}
tree_names = dict(re.findall(r'\[ITEM_(\w+)_BERRY - FIRST_BERRY_INDEX\]\s*=\s*sPicTable_(\w+)BerryTree',trees))
names = ['spicy','dry','sweet','bitter','sour']
def sprite(path,palette=None):
    im=Image.open(graphics/path)
    if palette:im.putpalette(palette)
    im.info['transparency']=0
    return im.convert('RGBA')

def palette(file):
    return [int(n) for row in (graphics/file).read_text().splitlines()[3:] for n in row.split()]

rows=[]
fruit=Image.new('RGBA',(48*43,48))
icons=Image.new('RGBA',(24*43,24))
growth=Image.new('RGBA',(160,32*43))
for key,body in re.findall(r'\[ITEM_(\w+)_BERRY - FIRST_BERRY_INDEX\]\s*=\s*\{(.*?)\}',source.split('const struct BerryCrush')[0],re.S):
    fields=dict(re.findall(r'\.(\w+)\s*=\s*(\w+)',body))
    name=key.title()
    num=len(rows)
    rows.append(dict(name=name,description='\n'.join(descriptions['Part'+i+'_'+name] for i in '12'),
        effect=effects[name],firmness=fields['firmness'][15:].replace('_',' ').capitalize(),
        flavors=[int(fields[n]) for n in names],**{n:int(fields[n]) for n in ['smoothness','size','minYield','maxYield','stageDuration']}))
    icons.paste(sprite('items/icons/'+key.lower()+'_berry.png'),(num*24,0))
    fruit.paste(sprite('berries/'+key.lower()+'.png'),(num*48,0))
    def tree(file):return sprite('object_events/pics/berry_trees/'+file+'.png')
    growth.paste(tree('dirt_pile').crop((0,0,16,16)),(0,32*num+16))
    growth.paste(tree('sprout').crop((0,0,16,16)),(16,32*num+16))
    sheet=tree(tree_names[key].lower())
    growth.paste(tree('sprout').crop((16,0,32,16)),(96,32*num+16))
    for stage in range(3):
        for frame in range(2):
            x=stage*32+frame*16
            growth.paste(sheet.crop((x,0,x+16,32)),(32+stage*16+frame*80,num*32))
icons.save(out/'items.png')
assert len(rows)==43
(out/'entries.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
fruit.save(out/'berries.png')
growth.save(out/'growth.png')
blocks=Image.new('RGBA',(8*14,8))
for i,color in enumerate('red blue pink green yellow purple indigo brown liteblue olive gray black white gold'.split()):
    blocks.paste(sprite('pokeblock/pokeblock.png',palette('pokeblock/'+color+'.pal')),(8*i,0))
blocks.save(out/'blocks.png')

def tile(sheet,index):
    x=index%(sheet.width//8)*8
    y=index//(sheet.width//8)*8
    return sheet.crop((x,y,x+8,y+8))
def layer(image,sheet,file,pal=None,base=0):
    for i,(word,) in enumerate(struct.iter_unpack('<H',(graphics/file).read_bytes())):
        if (word&1023)<base:continue
        block=tile(sheet,(word&1023)-base)
        if word&1024:block=block.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if word&2048:block=block.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        if pal:
            start=(word>>12)*48
            block.putpalette(pal[start:start+48])
        block.info['transparency']=0
        image.alpha_composite(block.convert('RGBA'),(i%32*8,i//32*8))
tag=Image.new('RGBA',(240,160))
tiles=Image.open(graphics/'bag/check_berry.png')
pal=palette('bag/check_berry.pal')
bg=tile(tiles,0x42)
bg.putpalette(pal[192:240])
for i in range(600):tag.paste(bg.convert('RGBA'),(i%30*8,i//30*8))
for file in ['berry_tag','berry_tag_title']:layer(tag,tiles,'bag/'+file+'.bin',pal)
tag.save(out/'tag.png')
# CreateBerryFlavorCircleSprite uses a 64 x 64 sprite with the Berry Check palette.
sprite('bag/check_berry_circle.png',pal[:48]).save(out/'circle.png')
disc=Image.new('RGBA',(256,256))
center=Image.open(graphics/'berry_blender/center.png')
for i,id in enumerate((graphics/'berry_blender/center_map.bin').read_bytes()):
    block=tile(center,id)
    block.info['transparency']=0
    disc.paste(block.convert('RGBA'),(i%32*8,i//32*8))
disc.crop(disc.getbbox()).save(out/'disc.png')
outer=Image.new('RGBA',(240,160))
layer(outer,Image.open(graphics/'berry_blender/outer.png'),'berry_blender/outer_map.bin')
outer.save(out/'outer.png')
print(len(rows),'berries and',blocks.width//8,'Pokéblock palettes')

# Pack the native sprite strips and the partial progress and RPM tiles.
game=Image.new('RGBA',(192,128))
for x,name in [(0,'arrow'),(32,'countdown_numbers'),(64,'start'),(128,'score_symbols'),(144,'particles')]:
    game.paste(sprite('berry_blender/'+name+'.png',None if not x else palette('berry_blender/misc.pal')),(x,0))
sheet=Image.open(graphics/'berry_blender/outer.png')
for i in range(9):
    for y in range(2):
        game.paste(tile(sheet,0xe1+16*y+i).convert('RGBA'),(64+8*i,72+8*y))
for i in range(10):game.paste(tile(sheet,0x72+i).convert('RGBA'),(64+8*i,96))
game.save(out/'game.png')

from bag import build as build_bag
build_bag(root, out)
from blender_audio import build
build(root, out)

# item_menu.c: pocket name window, scroll arrows and DrawPocketIndicatorSquare.
bag=Image.new('RGBA',(240,160))
menu=Image.open(graphics/'bag/menu.png')
colors=palette('bag/menu_male.pal')
layer(bag,menu,'bag/menu.bin',colors)
strip=bag.crop((0,0,108,32))
# Mirror the left cap so the adjacent item-list frame doesn't leak into the strip.
strip.paste(bag.crop((23,0,27,32)).transpose(Image.Transpose.FLIP_LEFT_RIGHT),(101,0))
strip.paste(bag.crop((0,0,3,32)),(105,0))
for x in range(40,80,8):
    strip.paste(bag.crop((8,24,16,32)),(x,24))
for name,index in [('empty',0x17),('active',0x2b)]:
    marker=tile(menu,index)
    marker.putpalette(colors[48:96])
    marker.save(out/('pocket-'+name+'.png'))
strip.save(out/'pocket.png')
bag.crop((0,32,8,40)).save(out/'pocket-bg.png')
sprite('interface/scroll_indicator.png',palette('interface/red.pal')).crop((0,0,16,16)).save(out/'pocket-arrow.png')
sprite('bag/rotating_ball.png').save(out/'pocket-ball.png')

# The Bag list, condition screen and Case all use different native palettes.
# The pocket title joins the Bag frame on the left. Restore the uninterrupted
# edge from the right and exclude the surrounding stripes before nine-slicing.
inventory=bag.crop((108,4,236,156))
inventory.paste(inventory.crop((124,0,128,152)).transpose(Image.Transpose.FLIP_LEFT_RIGHT),(0,0))
for x in (0,127):
    for y in (0,151):
        inventory.putpixel((x,y),(0,0,0,0))
inventory.save(out/'inventory.png')
def screen(name,path,pal=None):
    im=Image.new('RGBA',(240,160))
    layer(im,Image.open(graphics/(path+'.png')),path+'.bin',pal)
    im.save(out/(name+'.png'))
screen('case','pokeblock/menu',palette('pokeblock/menu.pal'))
graph=Image.new('RGBA',(240,160))
layer(graph,Image.open(graphics/'pokeblock/use_screen/graph.png'),'pokeblock/use_screen/graph.bin',base=640)
graph.save(out/'graph.png')
sprite('pokeblock/device.png').save(out/'device.png')
sprite('interface/scroll_indicator.png',palette('interface/red.pal')).crop((0,16,16,32)).save(out/'scroll.png')
# Use the same clean, object-free maps as the atlas.
route=Image.open(cache/'maps/Route104.png')
route.crop((33*16,5*16,36*16,7*16)).save(out/'garden.png')
lobby=Image.open(cache/'maps/LilycoveCity_ContestLobby.png')
events=json.loads((root/'data/maps/LilycoveCity_ContestLobby/map.json').read_text())['object_events']
tables=Image.new('RGBA',(96*4,64))
for col,(x,y) in enumerate([(27,5),(27,9),(23,9),(27,5)]):
    left,top=x*16-40,y*16-40
    table=lobby.crop((left,top,left+96,top+64)).convert('RGBA')
    for o in events:
        if abs(o['x']-x)>1 or abs(o['y']-y)>1:continue
        if y==5 and o['graphics_id']!=('OBJ_EVENT_GFX_EXPERT_M' if col==0 else 'OBJ_EVENT_GFX_OLD_MAN'):continue
        if y==9 and 'BLENDER_' not in o.get('local_id',''):continue
        name=o['graphics_id'].removeprefix('OBJ_EVENT_GFX_').lower()
        sheet=sprite('object_events/pics/people/'+name+'.png')
        frame=2 if o['x']!=x else 0
        pic=sheet.crop((16*frame,0,16*frame+16,32))
        if o['x']<x:pic=pic.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        table.alpha_composite(pic,(o['x']*16-left,o['y']*16-top-16))
    tables.paste(table,(col*96,0))
tables.save(out/'tables.png')

from dex_wild import cells
routes={f'Route{i}' for i in range(101,135)}|{'BattleFrontier','SootopolisCity'}
from atlas_maps import world
routes.update(a['file'] for a in world['areas']+world['extra'])
glow=json.loads((cache/'pokedex/entries.json').read_text())['glow']
(out/'areas.json').write_text(json.dumps(dict(routes={k:cells(root,k) for k in routes},glow=glow)))
