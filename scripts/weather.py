"""Build the weather sprite, palette, location and sound pack from a local Emerald tree."""
import base64
import io
import json
import re
import sys
from pathlib import Path
from PIL import Image
from atlas_maps import maps
from blender_audio import events, render
from cache import cache


def encode(data):
    return base64.b64encode(data).decode('ascii')


def menu_icons(graphics):
    def sprite(path, palette):
        pic = Image.open(graphics/'pokemon'/path)
        colors = (graphics/'pokemon'/palette).read_text().splitlines()[3:19]
        pic.putpalette([int(v) for row in colors for v in row.split()])
        pic.info['transparency'] = 0
        return pic.convert('RGBA')

    images = {}
    for key, form in [('regional','normal'), ('drought','sunny'), ('rain','rainy')]:
        pic = sprite(f'castform/{form}/front.png', f'castform/{form}/normal.pal')
        images[key] = pic.crop(pic.getbbox())

    # Party icons use the palette indices in src/pokemon_icon.c.
    pair = Image.new('RGBA', (58, 32))
    for name, palette, x in [('groudon', 0, 0), ('kyogre', 2, 26)]:
        pic = sprite(f'{name}/icon.png', f'icon_palettes/icon_palette_{palette}.pal')
        pair.alpha_composite(pic.crop((0,0,32,32)), (x,0))
    images['crisis'] = pair.crop(pair.getbbox())

    result = {}
    for key, image in images.items():
        stream = io.BytesIO()
        image.save(stream, 'PNG')
        result[key] = 'data:image/png;base64,'+encode(stream.getvalue())
    return result


def build(root):
    folder = root/'graphics/weather'
    sprites = {}
    for key in ('rain', 'ash', 'sandstorm', 'cloud', 'fog_horizontal', 'bubble'):
        image = Image.open(folder/(key+'.png'))
        image.info['transparency'] = 0
        stream = io.BytesIO()
        image.convert('RGBA').save(stream, 'PNG')
        sprites[key] = 'data:image/png;base64,'+encode(stream.getvalue())
    drought = [encode((folder/'drought'/f'colors_{i}.bin').read_bytes()) for i in range(6)]
    effects = (root/'src/field_weather_effect.c').read_text()
    cycles = {}
    for route in ['Route119', 'Route123']:
        body = effects.split('sWeatherCycle'+route+'[')[1].split('};')[0].split('{')[1]
        cycles[route] = re.findall(r'WEATHER_(\w+)',body)
    climate = {}
    crisis = []
    for file, parts in maps.items():
        name = parts[0][0]
        area = root/'data/maps'/name
        if not (area/'map.json').exists():
            continue
        data = json.loads((area/'map.json').read_text())
        scripts = (area/'scripts.inc').read_text() if (area/'scripts.inc').exists() else ''
        if 'Common_EventScript_SetAbnormalWeather' in scripts or 'setweather WEATHER_ABNORMAL' in scripts:
            crisis.append(file)
        climate[file] = [data['weather'][8:],data['map_type'][9:]]
    sounds = {name:render(root/'sound',name) for name in ('rain','downpour','thunderstorm','thunder','thunder2')}
    # These three songs have an introductory volume swell before the [ marker.
    for key in ('rain','thunderstorm','downpour'):
        midi = (root/'sound/songs/midi'/('se_'+key+'.mid')).read_bytes()
        meta = midi.split(b'MTrk')[1][4:]
        tick = next(v for _,k,v in events(meta) if k == 'tempo') / int.from_bytes(midi[12:14], 'big') / 1e6
        markers = re.search(rb'(.)\xff\x06\x01\[(.)\xff\x06\x01\]',meta,re.S)
        start, length = (v[0] for v in markers.groups())
        sounds[key].extend([tick*start, tick*(start+length)])
    out = cache/'interface/weather.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(dict(icons=menu_icons(root/"graphics"),sprites=sprites,drought=drought,cycles=cycles,
        climate=climate,crisis=crisis,sounds=sounds),separators=(',',':')))
    print(len(climate),'locations;',len(crisis),'crisis maps;',out.stat().st_size,'bytes')


if __name__ == '__main__':
    build(Path(sys.argv[1]))
