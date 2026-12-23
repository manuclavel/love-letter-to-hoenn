"""Compile the National Pokédex from a supplied Emerald checkout, entirely offline."""
import json
from pathlib import Path
import sys
import tempfile

from atlas_maps import world
from cache import cache
from dex_ui import graphics
from dex_species import species
from dex_wild import wild, cells
from dex_special import acquisition

from dex_assets import FILES


def compile_dex(root, out):
    entries = species(root, out)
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
    data = dict(entries=entries, glow=glow)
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
