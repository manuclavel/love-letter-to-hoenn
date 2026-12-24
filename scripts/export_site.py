"""Assemble the static site from the project sources and verified local caches."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct

from atlas_maps import compiled_maps, world
from dex_assets import dex_assets
from cache import cache, FRLG_TRACKS, recordings


def save_json(path, data):
    path.write_text(json.dumps(data, sort_keys=True, separators=(',', ':')) + '\n')


def export_catalogue(site, areas):
    """Emit the same metadata as map_server.py and lab.py. Leave FLACs in the cache."""
    points = json.loads(Path('data/joins.json').read_text())
    keys = {area['key'] for area in areas if area['key']} | {world['east'], world['desert'],'3-02','3-03'}
    tracks, joins, audio = [], {}, set()
    for track in recordings():
        key = track['archive_id']
        if not re.fullmatch(r'(?:FRLG-)?[1-4]-\d{2}', key):
            raise ValueError(f'Unexpected recording ID {key}')
        path = cache / f'{key}.flac'
        if path.name in audio or path.is_symlink() or hashlib.sha1(path.read_bytes()).hexdigest() != track['sha1']:
            raise ValueError(f'Expected a unique verified recording at {path}')
        audio.add(path.name)
        if key in keys:
            joins[key] = dict({} if key=='3-03' else points[key], title=track['title'], artist=track['artist'])
        if key not in FRLG_TRACKS:
            if track['loop'] == 'marked' and key not in points:
                raise ValueError(f'No loop points for {key}. Run scripts/align.py first.')
            status = 'Bonus' if track['loop'] == 'unmatched' else 'One-shot'
            join = points.get(key, dict(start=0, period=0, status=status))
            tracks.append(dict(id=key, title=track['title'], artist=track['artist'],
                               duration=float(track['duration_s']), locations=track['emerald_locations'], **join))
    if len(tracks) != 136 or not FRLG_TRACKS.issubset(joins) or joins.keys() != keys:
        raise ValueError('Incomplete library or missing map music')
    save_json(site/'tracks.json', tracks)
    save_json(site/'join.json', joins)
    return sorted(audio)


def export_pages(site):
    # Both local servers become one origin. Keep links root-relative, including
    # the atlas URL that the music library uses to build location hashes.
    pages = {'layers.js':'layers.js', 'layers.css':'layers.css', 'map.html': 'index.html', 'index.html': 'library/index.html',
             'player.js': 'player.js', 'motion.js': 'motion.js', 'southwest.js': 'southwest.js',
             'habitats-west.js':'habitats-west.js', 'habitats-east.js':'habitats-east.js',
             'habitats-ocean.js':'habitats-ocean.js',
             'pokenav.js': 'pokenav.js', 'pokenav.css': 'pokenav.css',
             'sites.js': 'sites.js', 'pilot-inland.js': 'pilot-inland.js', 'pilot-sea.js': 'pilot-sea.js',
             'emerald.css': 'emerald.css', 'emerald.js': 'emerald.js'}
    (site / 'berries').mkdir()
    (site / 'pokedex').mkdir()
    for url, (_, source) in dex_assets():
        if source.is_symlink() or not source.is_file():
            raise ValueError(f'Missing Dex asset {source}. Run the Pokédex and Berry Dex builders first.')
        shutil.copyfile(source, site / url.lstrip('/'))
    interface = set(re.findall(r'/interface/([\w-]+\.png)', Path('src/pokedex.css').read_text()))
    for source, target in pages.items():
        text = (Path('src')/source).read_text()
        # The local terrain inspector is not part of the static atlas.
        if source == 'map.html':
            # Pages inserts Web Analytics at the explicit closing body tag.
            if '<body' not in text.lower():
                text = text.replace('<main>', '<body>\n<main>', 1)
            if '</body>' not in text.lower():
                text = text.replace('</html>', '</body></html>', 1)
            text = re.sub(r"^if\(location\.hostname==='127\.0\.0\.1'&&new URLSearchParams\(location\.search\).has\('debug'\)\).*?$", '', text, flags=re.M)
        text = text.replace('http://127.0.0.1:8765/', '/library/').replace('http://127.0.0.1:8767/', '/')
        for name in ('world', 'objects', 'join', 'tracks'):
            text = text.replace(f"fetch('/{name}')", f"fetch('/{name}.json')")
        text = text.replace("a.img.src='/'+a.file", "a.img.src='/maps/'+a.file")
        text = text.replace('Check the local cache and retry in Chrome.', 'Reload the page and retry.')
        if '127.0.0.1' in text or 'localhost' in text:
            raise ValueError(f'Local URL left in {source}')
        interface.update(re.findall(r'/interface/([\w-]+\.(?:png|ttf|json))', text))
        (site/target).write_text(text)
    themes = json.loads((cache/'interface/themes.json').read_text())
    interface.update(f'sign-{name}.png' for name in set(themes.values()) | {'wood'})
    return interface


def export_site(site):
    for folder in ('library', 'animations', 'interface', 'sprites', 'maps'):
        (site/folder).mkdir(parents=True)
    areas = world['areas'] + world['extra']
    sizes = {a['file']+'.png': (a['w'], a['h']) for a in areas if a['file'] in compiled_maps}
    objects = json.loads((cache/'sprites/objects.json').read_text())
    assets = {
        'interface': export_pages(site),
        'animations': {'actors.json', 'tiles.json', 'tiles.png'},
        'sprites': {obj['asset'] for group in objects.values() for obj in group},
        'maps': {a['file'] + '.png' for a in areas},
    }
    # Never publish a whole cache directory. It can contain unrelated files.
    for folder, filenames in assets.items():
        for name in filenames:
            path = cache/folder/name
            if not re.fullmatch(r'[\w()-]+\.(?:png|ttf|json)', name) or path.is_symlink():
                raise ValueError(f'Unexpected site asset {path}')
            # Older caches contain a wider capture of Petalburg Woods.
            if folder == 'maps' and name in sizes:
                with path.open('rb') as f:
                    header = f.read(24)
                if header[16:24] != struct.pack('>II', *sizes[name]):
                    raise ValueError(f'Unexpected dimensions for {name}. Rebuild with scripts/animation_cache.py.')
            shutil.copyfile(path, site/folder/name)
    shutil.copyfile('data/motion.json', site/'motion.json')
    save_json(site/'world.json', world)
    save_json(site/'objects.json', objects)
    return export_catalogue(site, areas)
