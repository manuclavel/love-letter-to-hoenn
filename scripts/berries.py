"""Extract the Bag art and cues used by the Pokédex."""
import struct
import sys
from pathlib import Path
from PIL import Image
from cache import cache

root = Path(sys.argv[1])
graphics = root/'graphics'
out = cache/'berries'
out.mkdir(exist_ok=True)
def sprite(path,palette=None):
    im=Image.open(graphics/path)
    if palette:im.putpalette(palette)
    im.info['transparency']=0
    return im.convert('RGBA')

def palette(file):
    return [int(n) for row in (graphics/file).read_text().splitlines()[3:] for n in row.split()]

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
from bag import build as build_bag
build_bag(root, out)
from blender_audio import build
build(root, out)

# item_menu.c: pocket name window, scroll arrows and DrawPocketIndicatorSquare.
bag=Image.new('RGBA',(240,160))
menu=Image.open(graphics/'bag/menu.png')
colors=palette('bag/menu_male.pal')
layer(bag,menu,'bag/menu.bin',colors)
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
