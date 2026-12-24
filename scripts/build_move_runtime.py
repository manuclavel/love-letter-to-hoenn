"""Build the isolated move preview runtime. Requires ARM GNU, GNU Make and mGBA libretro."""
from pathlib import Path
import tempfile,shutil,subprocess,re,json,sys
from cache import cache
from move_service import frames,MOVE_IDS,complete_presets

source,core=map(lambda arg:Path(arg).resolve(),sys.argv[1:])
runtime=cache/'move-runtime'
runtime.mkdir(exist_ok=True,mode=0o700)
with tempfile.TemporaryDirectory() as work:
    game=Path(work)/'game'
    shutil.copytree(source,game,ignore=shutil.ignore_patterns('build','.git','pokeemerald*.gba','*.elf'))
    (game/'.preview-copy').touch()
    subprocess.run([sys.executable,Path(__file__).with_name('move_instrument.py'),game],check=True)
    subprocess.run(['make','-j8','modern'],cwd=game,check=True)
    nm=subprocess.check_output(['arm-none-eabi-nm','pokeemerald_modern.elf'],cwd=game,text=True)
    address=int(re.search(r'^([0-9a-f]+) \w gPreviewStage$',nm,re.M)[1],16)
    (runtime/'offset').write_text(format(address-0x02000000,'x'))
    shutil.copyfile(game/'pokeemerald_modern.gba',runtime/'preview.gba')
    if core != runtime/'mgba_libretro.dylib':
        shutil.copyfile(core,runtime/'mgba_libretro.dylib')

out=cache/'pokedex'
data=json.loads((out/'moves.json').read_text())
complete_presets(data)
for m in data['moves'].values():
    if m['preview']:
        a,b,env=m['preview']
        assert m['id'] in MOVE_IDS
        clip=frames((m['id'],data['mons'][a][2],data['mons'][b][2],env,0))
        target=out/f"move-{m['id']}.bin"
        tmp=target.with_suffix('.rendering')
        tmp.write_bytes(clip)
        tmp.replace(target)
(out/'moves.json').write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False))
