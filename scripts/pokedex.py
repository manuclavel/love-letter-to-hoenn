"""Compile the National Pokédex from a supplied Emerald checkout, entirely offline."""
import json
from pathlib import Path
import sys
import tempfile

from atlas_maps import world
from cache import cache
from dex_ui import graphics
from dex_extra import expand
from dex_species import species
from dex_wild import wild, cells
from dex_special import acquisition

from dex_assets import FILES, CRIES, PACK_SIZE
import re
import wave


def compile_cries(root, out, entries):
    # The cry table is in internal sound order, not National Dex order.
    # Resolve each sample by species, leaving both unused slots behind.
    sound = root / 'sound'
    samples = dict(re.findall(r'(Cry_\w+)::\s*\.incbin "sound/direct_sound_samples/cries/(\w+)\.bin"',
                              (sound / 'direct_sound_data.inc').read_text()))
    table = re.findall(r'^\s*cry (Cry_\w+)', (sound / 'cry_tables.inc').read_text(), re.M)
    available = {samples[key] for key in table}
    assert available - {mon['key'].lower() for mon in entries} == {'unused_265','unused_268'}
    packs = [bytearray() for _ in CRIES]
    for mon in entries:
        index = (mon['id'] - 1) // PACK_SIZE
        pack = packs[index]
        key = mon['key'].lower()
        assert key in available
        path = sound / 'direct_sound_samples/cries' / (key + '.wav')
        with wave.open(str(path)) as clip:
            assert clip.getparams()[:3] == (1, 1, 10512) and clip.getnframes() > 0
        start = len(pack)
        pack.extend(path.read_bytes())
        mon['cry'] = [CRIES[index], start, len(pack)]
    for filename, pack in zip(CRIES, packs, strict=True):
        (out / filename).write_bytes(pack)



def type_badges(root, entries):
    from PIL import Image
    from io import BytesIO
    from base64 import b64encode
    icons = {}
    for kind in sorted({kind for mon in entries for kind in mon['types']}):
        name = kind.lower().replace('fighting', 'fight')
        buf = BytesIO()
        with Image.open(root / 'graphics/types' / (name + '.png')) as icon:
            icon.save(buf, format='PNG', transparency=0)
        icons[kind] = 'data:image/png;base64,' + b64encode(buf.getvalue()).decode()
    return icons

def compile_dex(root, out):
    entries = species(root, out)
    compile_cries(root, out, entries)
    glow = graphics(root, out)
    habitats = wild(root)
    extras = acquisition(root, entries, habitats)
    unknown = (set(habitats) | set(extras)) - {s['key'] for s in entries}
    if unknown:
        raise ValueError(f'Unknown species keys {unknown}')
    targets = {a['file'] for a in world['areas'] + world['extra'] if not a.get('sourceOnly')}
    targets.update(('DayCare', 'Route111Desert', 'MirageIsland', 'SouthernIsland', 'MtChimney',
                    'SkyPillar', 'MewForest', 'BirthIsland', 'NavelRock', 'AbandonedShip',
                    'FarawayIsland', 'MtPyre', 'Sootopolis'))
    for entry in entries:
        name = entry['key']
        rows = [*habitats.get(name, []), *extras.get(name, [])]
        if not rows:
            raise ValueError(f'Missing availability for {name}')
        for row in rows:
            if row.get('target') and row['target'] not in targets:
                raise ValueError(f'Unknown atlas target for {name}: {row}')
            if row.get('related') and not 1 <= row['related'] <= len(entries):
                raise ValueError(f'Bad related entry for {name}: {row}')
            section = row.pop('section', None)
            if section:
                row['cells'] = cells(root, 'MAPSEC_' + section.removeprefix('MAPSEC_'))
            for x, y in row.get('cells', []):
                if not (0 <= x < 28 and 0 <= y < 15):
                    raise ValueError(f'Off-screen highlight for {name}: {row}')
        entry['areas'] = rows
    data = dict(entries=entries, glow=glow, badges=type_badges(root, entries))
    expand(root, data)
    (out / 'entries.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print(f"{len(entries)} entries, {len(habitats)} species with habitat records, "
          f"{sum(len(s['areas']) for s in entries)} location and acquisition records.")


def main(root):
    destination = cache / 'pokedex'
    destination.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination) as folder:
        stage = Path(folder)
        compile_dex(root, stage)
        assert set(p.name for p in stage.iterdir()) == set(FILES)
        for name in reversed(FILES):
            (stage / name).replace(destination / name)


if __name__ == '__main__':
    main(Path(sys.argv[1]).expanduser().resolve())
    import subprocess
    subprocess.run([sys.executable,Path(__file__).with_name('move_catalog.py'),sys.argv[1]],check=True)
