"""Build the local GUI from a user-supplied Emerald checkout. No network access."""
from pathlib import Path
import struct
import re
import sys
import json
from PIL import Image
from cache import cache

root=Path(sys.argv[1])
graphics=root/'graphics'
out=cache/'interface'
out.mkdir(parents=True,exist_ok=True)

def palette(name):
    lines=(graphics/(name+'.pal')).read_text().splitlines()
    return [int(v) for row in lines[3:] for v in row.split()]

def asset(name,pal=None,offset=0,transparent=True):
    image=Image.open(graphics/(name+'.png'))
    if pal:
        colors=image.getpalette()
        data=palette(pal) if isinstance(pal,str) else pal
        colors[offset*3:offset*3+len(data)]=data
        image.putpalette(colors)
    if transparent:image.info['transparency']=0
    return image.convert('RGBA')

def tile(sheet,i):
    x=i%(sheet.width//8)*8
    y=i//(sheet.width//8)*8
    assert y<sheet.height
    return sheet.crop((x,y,x+8,y+8))

def layout(name,table=None,affine=False):
    data=(graphics/((table or name)+'.bin')).read_bytes()
    if affine:
        # region_map.c loads 8-bit tiles into palette banks 7 and 8.
        sheet=asset(name,name,112,False)
        entries=data
        width=64
    else:
        sheet=asset(name)
        entries=struct.unpack('<%dH'%(len(data)//2),data)
        width=32
    result=Image.new('RGBA',(width*8,len(entries)//width*8))
    for n,v in enumerate(entries):
        t=tile(sheet,v&1023)
        if v&1024:t=t.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if v&2048:t=t.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        result.paste(t,(n%width*8,n//width*8))
    return result

def save(name,image):
    image.save(out/(name+'.png'))

nav='pokenav/'
region=nav+'region_map/'
header=layout(nav+'header')
save('dots',tile(asset(nav+'bg_dots'),1))
overview=layout(region+'map',affine=True).crop((0,0,240,160))
save('region',overview)
save('frame',layout(region+'frame').crop((0,0,240,144)))
save('arrow',asset('interface/arrow_cursor','interface/red'))
save('nav-strip',asset(nav+'nav_icon'))
save('nav',asset(nav+'nav_icon').crop((0,0,32,32)))
save('cursor',asset(region+'cursor_small',region+'cursor'))
save('down',asset(nav+'list_arrows').crop((16,0,32,8)))
save('ball',asset('battle_interface/ball_caught_indicator'))
for name,index in [('empty',3),('full',11)]:
    save('meter-'+name,tile(asset('battle_interface/hpbar'),index))

# Header sprites are offset by 56 pixels for the map menu, not 64.
labels=asset(nav+'left_headers/hoenn_map',nav+'left_headers/palette')
for row,name in [(1,'full'),(2,'zoom')]:
    image=Image.new('RGBA',(120,32))
    image.alpha_composite(labels.crop((0,0,64,32)))
    image.alpha_composite(labels.crop((0,row*32,64,row*32+32)),(56,0))
    save(name,image.crop(image.getbbox()))

# Decode sKeypadIcons using the same tile offsets and widths as text.c.
keypad=asset('fonts/keypad_icons')
source=(root/'src/text.c').read_text()
for name,idx,w,h in re.findall(r'\[CHAR_(\w+_BUTTON|DPAD_\w+)\]\s*=\s*\{\s*(0x\w+),\s*(\d+),\s*(\d+)\s*\}',source):
    if name.startswith('DPAD_'):continue
    i=int(idx,16)
    x,y=i%16*8,i//16*8
    part=keypad.crop((x,y,x+int(w),y+int(h)))
    save(name.lower().replace('_button','').replace('_','-'),part.crop(part.getbbox()))

# map_name_popup.c assembles a twelve-tile top, three pairs of sides,
# and a twelve-tile base around an 80x24 panel.
popup=(root/'src/map_name_popup.c').read_text()
themes={section.replace('_','').lower():style.lower() for section,style in
        re.findall(r'\[MAPSEC_(\w+)(?: - KANTO_MAPSEC_COUNT)?\]\s*=\s*MAPPOPUP_THEME_(\w+)',popup)}
(out/'themes.json').write_text(json.dumps(themes))
for style in set(themes.values()):
    name='map_popup/'+style
    colors=Image.open(graphics/(name+('' if style=='wood' else '_outline')+'.png')).getpalette()
    edge=asset(name+'_outline',colors)
    image=Image.new('RGBA',(96,40))
    image.paste(asset(name,colors),(8,8))
    for j in range(12):
        image.paste(tile(edge,j),(8*j,0))
        image.paste(tile(edge,j+18),(8*j,32))
    for j in range(6):
        image.paste(tile(edge,12+j),((j%2)*88,(1+j//2)*8))
    save('sign-'+style,image)

# Menu options use four 32x16 subsprites. Keep the end caps, repeating
# the unlettered column between them for variable-width browser actions.
def option(name):
    parts=asset(nav+'options/'+name)
    label=Image.new('RGBA',(128,16))
    for j in range(4):
        label.paste(parts.crop((0,j*16,32,j*16+16)),(j*32,0))
    return label

save('ocean',overview.crop((0,0,8,8)))
save('stripe',header.crop((192,0,200,32)))
save('help-stripe',header.crop((0,176,8,192)))

# Compile double-size borders at integer scale. This also keeps CSS border
# slices sharp on engines that smooth border-image independently of img.
def border(name,image):
    save(name,image.resize((image.width*2,image.height*2),Image.Resampling.NEAREST))

border('dialog',layout(nav+'message').crop((20,133,220,155)))
# menu.c WindowFunc_DrawDialogueFrame surrounds a 27 x 4 tile text area.
box = asset('text_window/message_box')
message = Image.new('RGBA',(240,48))
for x,index in enumerate([1,3]+[4]*26+[5,6]):
    top = tile(box,index)
    message.paste(top,(x*8,0))
    message.paste(top.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(x*8,40))
    side = tile(box,7 if x==0 else 10 if x==29 else 9)
    for y in range(8,40,8):
        message.paste(side,(x*8,y))
save('message',message)
border('panel',asset('text_window/1').crop((1,1,23,23)))
button=option('hoenn_map')
for name in ['gold','green']:
    frame=Image.new('RGBA',(16,16))
    frame.paste(button.crop((0,0,4,16)),(0,0))
    frame.paste(button.crop((100,0,108,16)),(4,0))
    frame.paste(button.crop((124,0,128,16)),(12,0))
    if name=='green':
        # The map menu uses the same three-tone palette for its status square.
        bank=palette(nav+'options/options')
        mapping={tuple(bank[i*3:i*3+3]):tuple(bank[(i+4)*3:(i+4)*3+3]) for i in [4,5,6]}
        for y in range(frame.height):
            for x in range(frame.width):
                r,g,b,a=frame.getpixel((x,y))
                frame.putpixel((x,y),(*mapping.get((r,g,b),(r,g,b)),a))
    border(name,frame)


# Native pointer images. Preserve the exact Storage hand indices and normal palette.
def pointer(name, image, size=None):
    if size:
        image=image.resize((size,size),Image.Resampling.NEAREST)
    image.save(out/('pointer-'+name+'.png'))

pointer('arrow',asset('frontier_pass/cursor').crop((0,0,16,16)).transpose(Image.Transpose.FLIP_TOP_BOTTOM),32)
hands=asset('pokemon_storage/hand_cursor',Image.open(graphics/'pokemon_storage/waveform.png').getpalette()[:48])
for name,frame in [('point',0),('open',2),('closed',3)]:
    hand=hands.crop((0,32*frame,32,32*frame+32))
    hand=hand.crop(hand.getbbox())
    if name=='point':hand=hand.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    pointer(name,hand.resize(tuple(v*2 for v in hand.size),Image.Resampling.NEAREST))
pointer('ball',asset('balls/poke').crop((0,0,16,16)),32)
pointer('berry',asset('items/icons/cheri_berry'))
spinner=asset('bag/rotating_ball')
for frame in range(8):
    pointer('wait'+str(frame),spinner.rotate(45*frame,resample=Image.Resampling.NEAREST),32)
