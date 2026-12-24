"""Static music artwork decoded from the local Emerald source tree."""
import json
import re
import struct
from functools import lru_cache
from PIL import Image, ImageOps

def words(path):
    raw=path.read_bytes()
    return struct.unpack('<%dH'%(len(raw)//2),raw)

def colors(path):
    return [int(v) for line in path.read_text().splitlines()[3:] for v in line.split()]

def tile(im,n):
    x,y=(n%(im.width//8))*8,n//(im.width//8)*8
    assert y<im.height,(n,im.size)
    return im.crop((x,y,x+8,y+8))

def flipped(im,word):
    if word&1024: im=ImageOps.mirror(im)
    if word&2048: im=ImageOps.flip(im)
    return im

class Artwork:
    def __init__(self,root):
        self.root=root
        self.g=root/'graphics'
        self.layouts={a['id']:a for a in json.loads((root/'data/layouts/layouts.json').read_text())['layouts']}
        base=root/'src/data/tilesets'
        self.headers=dict(re.findall(r'const struct Tileset (\w+)\s*=\s*\{([^}]+)',(base/'headers.h').read_text()))
        self.folders={k:(root/p).parent for k,p in re.findall(r'(gMetatiles_\w+)\[\] = INCBIN_U16\("([^"]+)"',(base/'metatiles.h').read_text())}

    def room(self,name):
        """Read a layout without adding a playable room to the atlas."""
        layout=self.layouts[json.loads((self.root/'data/maps'/name/'map.json').read_text())['layout']]
        dirs=[self.folders[re.search(r'\.metatiles = (\w+)',self.headers[layout[k+'_tileset']])[1]] for k in ('primary','secondary')]
        defs=[words(d/'metatiles.bin') for d in dirs]
        sheets=[Image.open(d/'tiles.png').point(lambda i:i&15) for d in dirs]
        @lru_cache(None)
        def stamp(t,upper):
            idx=t&1023
            pal=t>>12
            im=tile(sheets[idx//512],idx%512)
            im.putpalette(colors(dirs[int(pal>=6)]/'palettes'/f'{pal:02}.pal')[:48])
            if upper: im.info['transparency']=0
            else: im.info.pop('transparency',None)
            return flipped(im.convert('RGBA'),t)
        w,h=layout['width'],layout['height']
        result=Image.new('RGBA',(w*16,h*16))
        for i,cell in enumerate(words(self.root/layout['blockdata_filepath'])):
            idx=cell&1023
            for q in range(8):
                t=defs[idx//512][idx%512*8+q]
                result.alpha_composite(stamp(t,q>=4),(16*(i%w)+8*(q%2),16*(i//w)+8*(q//2%2)))
        return result

    def layer(self,path,layout,pal=None,base=0,bank=None,clear=False,cols=32):
        sheet=Image.open(self.g/(path+'.png'))
        palette=pal or sheet.getpalette()
        out=Image.new('RGBA',(256,256))
        @lru_cache(None)
        def part(t):
            idx=(t&1023)-base
            if idx<0:return None
            pic=tile(sheet,idx).point(lambda i:i&15)
            offset=(bank if bank is not None else t>>12)*48
            pic.putpalette(palette[offset:offset+48])
            if clear:pic.info['transparency']=0
            else:pic.info.pop('transparency',None)
            return flipped(pic.convert('RGBA'),t)
        for i,t in enumerate(words(self.g/(layout+'.bin'))[:1024]):
            im=part(t)
            if im:out.alpha_composite(im,(i%cols*8,i//cols*8))
        return out

    def art(self,path,box=None,pal=None):
        pic=Image.open(self.g/(path+'.png'))
        if pal:pic.putpalette(colors(self.g/(pal+'.pal')))
        pic.info['transparency']=0
        pic=pic.convert('RGBA')
        return pic.crop(box) if box else pic

    def ending(self):
        # credits.c: DrawTheEnd / GetLetterMapTile.
        src=(self.root/'src/credits.c').read_text()
        sheet=Image.open(self.g/'credits/the_end_copyright.png')
        sheet.putpalette(Image.open(self.g/'intro/copyright.png').getpalette())
        result=Image.new('RGBA',(240,112),tile(sheet,1).convert('RGB').getpixel((0,0)))
        for ch,left in zip('THEEND',[3,7,11,16,20,24]):
            values=src.split('sTheEnd_LetterMap_'+ch+'[] =')[1].split('};')[0].split('{')[1]
            for i,val in enumerate(v for v in values.split(',') if v.strip()):
                t=int(val,0)
                if t!=255:
                    im=flipped(tile(sheet,80+(t&63)),(t&192)<<4)
                    result.paste(im.convert('RGB'),((left+i%3)*8,36+i//3*8))
        return result

    def extra(self,key):
        if key in ['artist','trick_master']:
            name,pal=('artist',4) if key=='artist' else ('man_1',3)
            return self.art('object_events/pics/people/'+name,(0,0,16,32),f'object_events/palettes/npc_{pal}').resize((32,64),0)
        if key in ['surf','dive','cycling']:
            name={'surf':'surfing','dive':'underwater','cycling':'mach_bike'}[key]
            im=self.art('object_events/pics/people/brendan/'+name,(0,0,32,32),'object_events/palettes/brendan')
            if key=='surf':
                base=self.art('field_effects/pics/surf_blob',(0,0,32,32))
                base.alpha_composite(im,(0,-5))
                im=base
            return im.resize((64,64),0)
        if key=='credits_may':
            base=self.art('intro/scene_2/bicycle',(0,0,64,64))
            base.alpha_composite(self.art('intro/scene_2/may_credits',(0,0,64,64)),(0,-8))
            return base
        if key.startswith('symbol'):
            y=int(key[-1])*16
            return self.art('frontier_pass/medals',(0,y,16,y+16),'frontier_pass/gold')
        path,box={
          'reel':('slot_machine/reel_symbols/4',None),
          'judge':('contest/judge',None),
          'birch':('birch_speech/birch',None),
          'seven':('slot_machine/reel_symbols/1',None),
          'dynamo':('trainer_card/badges',(32,0,48,16)),
        }[key]
        return self.art(path,box)

    def affine(self,name,w):
        im=Image.open(self.g/(name+'.png'))
        im.info['transparency']=0
        data=(self.g/(name+'.bin')).read_bytes()
        result=Image.new('RGBA',(8*w,8*(len(data)//w)))
        for i,n in enumerate(data):
            result.paste(tile(im,n).convert('RGBA'),(8*(i%w),8*(i//w)))
        return result

    def scene(self,name):
        if name=='end':return self.ending()
        if name=='cable':
            result=self.layer('cable_car/bg','cable_car/bg_mountains',cols=30)
            # cable_car.c: center the car, keeping object offsets and cable slope.
            x,y=88,46
            palette=Image.open(self.g/'cable_car/cable_car.png').getpalette()
            def part(name):
                pic=Image.open(self.g/('cable_car/'+name+'.png'))
                pic.putpalette(palette)
                pic.info['transparency']=0
                return pic.convert('RGBA')
            cable=part('cable')
            for i in range(-5,10):
                result.alpha_composite(cable,(x-8+i*16,y-17+i*8))
            result.alpha_composite(part('cable_car'),(x,y))
            rider=self.art('object_events/pics/people/brendan/walking',(0,0,16,32),'object_events/palettes/brendan')
            result.alpha_composite(rider,(x+24,y+30))
            result.alpha_composite(part('door'),(x+24,y+56))
            return result
        if name=='title':
            pal=colors(self.g/'title_screen/pokemon_logo.pal')[:14*48]+colors(self.g/'title_screen/rayquaza_and_clouds.pal')
            result=self.layer('title_screen/rayquaza','title_screen/rayquaza',pal).crop((0,0,240,160))
            logo=self.affine('title_screen/pokemon_logo',32)
            logo=logo.crop(logo.getbbox())
            result.alpha_composite(logo,((240-logo.width)//2,36))
            return result
        if name=='audience':
            pal=Image.open(self.g/'contest/interface.png').getpalette()
            return self.layer('contest/audience','contest/audience',pal,256).crop((0,0,240,160))
        if name in ('results','winner'):
            p='contest/results_screen/'
            result=self.layer(p+'tiles',p+'bg')
            overlay=self.layer(p+'tiles',p+('winner_banner' if name=='winner' else 'interface'),clear=True)
            result.alpha_composite(overlay if name=='winner' else overlay.crop((0,0,240,24)))
            return result.crop((0,0,240,160))
        if name in ('evolution','evolved'):
            anim=colors(self.g/'evolution_scene/bg_anim.pal')
            src=(self.root/'src/evolution_scene.c').read_text().split('sBgAnim_PalIndexes[][16] = {')[1].split('};')[0]
            frame=re.findall(r'\{([^}]+)\}',src)[12 if name=='evolution' else 24]
            pal=[v for i in map(int,frame.split(',')) for v in anim[3*i:3*i+3]]
            result=self.layer('evolution_scene/bg','evolution_scene/bg_outer',pal,bank=0)
            result.alpha_composite(self.layer('evolution_scene/bg','evolution_scene/bg_inner',pal,bank=0,clear=True))
            return result.crop((0,0,240,160))
        if name=='hall':
            sheet=Image.open(self.g/'misc/japanese_hof.png')
            result=Image.new('RGBA',(240,112))
            for y in range(14):
                for x in range(30):
                    result.paste(tile(sheet,2 if 1<=y<13 else 1).convert('RGB'),(x*8,y*8))
            return result
        if name in ('intro','credits'):
            p='intro/scene_2/'
            if name=='intro':
                result=self.layer(p+'trees',p+'trees_map')
            else:
                result=self.layer(p+'clouds_bg',p+'clouds_bg_map',colors(self.g/(p+'clouds_bg_sunset.pal')))
            result.alpha_composite(self.layer(p+'grass',p+'grass_map',colors(self.g/(p+'grass_sunset.pal')) if name=='credits' else None,bank=0,clear=True))
            return result
        if name=='charge':
            p='rayquaza_scene/scene_4/'
            result=self.layer(p+'bg',p+'bg',colors(self.g/(p+'bg.pal')))
            result.alpha_composite(self.layer(p+'rayquaza',p+'rayquaza',clear=True))
            return result
        return self.room(name)

    def plate(self,name,backdrop):
        if name in ('drought','rain'):
            im=Image.open(backdrop).convert('RGBA')
            x=(im.width-240)//2
            y=(im.height-108)//2
            im=im.crop((x,y,x+240,y+108))
            if name=='drought':
                # field_weather.c: DROUGHT_COLOR_INDEX uses the upper four
                # bits of each RGB channel to look up a 15-bit GBA color.
                lut=words(self.g/'weather/drought/colors_3.bin')
                rgb=[]
                for r,g,b,_ in im.getdata():
                    c=lut[(r>>4)|(g&240)|((b&240)<<4)]
                    rgb.append(((c&31)*8,((c>>5)&31)*8,((c>>10)&31)*8,255))
                im.putdata(rgb)
            if name=='rain':
                src=(self.root/'src/field_weather_effect.c').read_text()
                coords=src.split('sRainSpriteCoords[] =')[1].split('};')[0]
                drop=self.art('weather/rain',(0,0,16,32))
                for x,y in re.findall(r'\{\s*(\d+),\s*(\d+)\}',coords):
                    im.alpha_composite(drop,(int(x),int(y)//2-16))
            return im
        im=self.scene(name)
        if name=='results':
            # contest_util.c LoadContestResultsTitleBarTilemaps, Master Beauty.
            p='contest/results_screen/'
            for suffix,x,cols in [('_master',5,10),('_beauty',15,5),('',20,6)]:
                im.alpha_composite(self.layer(p+'tiles',p+'title'+suffix,bank=1,cols=cols).crop((0,0,8*cols,16)),(x*8,8))
            return im.crop((0,0,240,108))
        # Choose a 20:9 window inside the native screen. Keep map pixels
        # unscaled and retain the important part of each room.
        if name=='charge':return im.crop((0,24,240,132))
        if name=='AbandonedShip_Rooms2_B1F':return im.crop((160,0,320,72))
        if name=='audience':return im.crop((0,0,240,108))
        if name=='title':return im.crop((0,32,240,140))
        if name in ('intro','credits'):return im.crop((0,0,240,108))
        if name=='EverGrandeCity_HallOfFame':return im.crop((0,0,240,108))
        if name=='BattleFrontier_BattlePyramidTop':return im.crop((0,0,240,108))
        if name=='end':return im.crop((0,2,240,110))
        if name=='hall':return im.crop((0,2,240,110))
        if name=='cable':return im.crop((0,24,240,132))
        w=min(320,im.width)
        h=round(w*9/20)
        x=(im.width-w)//2
        y=max(0,(im.height-h)//2)
        return im.crop((x,y,x+w,y+h))
