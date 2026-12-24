"""Cache the Emerald surface maps from VGMaps."""
import subprocess
from atlas_maps import compiled_maps, world
from cache import cache
folder=cache/'maps'
folder.mkdir(exist_ok=True)
for area in world['areas']+world['extra']:
    name=area['file']
    if name in compiled_maps:continue  # Compiled by animation_cache.py
    dest=folder/(name+'.png')
    if dest.exists():continue
    url=f'https://www.vgmaps.com/Atlas/GBA/Pokemon-EmeraldVersion-{name}.png'
    raw=subprocess.check_output(['curl','-fsSL',url])
    if not raw.startswith(b'\x89PNG'):
        raise ValueError(url)
    dest.write_bytes(raw)
