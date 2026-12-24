"""Launch a private, instrumented Emerald battle in an isolated libretro process."""
from ctypes import *
from pathlib import Path
import struct,sys,zlib,os
root=Path(os.environ.get('HOENN_PREVIEW_RUNTIME',Path.home()/'Library/Caches/love-letter-to-hoenn/move-runtime'))
lib=CDLL(str(root/'mgba_libretro.dylib'))
ptr=c_void_p
u=c_uint
n=c_size_t
class Game(Structure):
    _fields_=[('path',c_char_p),('data',ptr),('size',n),('meta',c_char_p)]
class AV(Structure):
    _fields_=[('w',u),('h',u),('mw',u),('mh',u),('ratio',c_float),('fps',c_double),('rate',c_double)]
fmt=0
@CFUNCTYPE(c_bool,u,ptr)
def environment(cmd,p):
    global fmt
    if cmd==10:
        fmt=u.from_address(p).value
        return fmt==2
    return False
video=[]
audio=[]
@CFUNCTYPE(None,ptr,u,u,n)
def draw(p,w,h,stride):
    if p and 'stage' in globals() and stage.value:
        assert (w,h)==(240,160)
        raw=string_at(p,stride*h)
        video[:]=[raw if stride==480 else b''.join(raw[i:i+480] for i in range(0,len(raw),stride))]
@CFUNCTYPE(n,ptr,n)
def batch(p,size):
    if 'stage' in globals() and stage.value:audio.append(string_at(p,size*4))
    return size
@CFUNCTYPE(None,c_short,c_short)
def sample(l,r):
    audio.append(struct.pack('<hh',l,r))
poll=CFUNCTYPE(None)(lambda:None)
state=CFUNCTYPE(c_short,u,u,u,u)(lambda port,device,index,key:int(key==8 and i%6<3 and not stage.value))
lib.retro_set_environment(environment)
lib.retro_set_video_refresh(draw)
lib.retro_set_audio_sample_batch(batch)
lib.retro_set_audio_sample(sample)
lib.retro_set_input_poll(poll)
lib.retro_set_input_state(state)
lib.retro_init()
rom=bytearray((root/'preview.gba').read_bytes())
off=rom.index(struct.pack('<II',0xC0DEFEED,0xF5A0DA7A))
struct.pack_into('<5I',rom,off+8,*map(int,sys.argv[1:6]))
mem=(c_char*len(rom)).from_buffer(rom)
game=Game(b'preview.gba',addressof(mem),len(mem),None)
lib.retro_load_game.restype=c_bool
if not lib.retro_load_game(byref(game)):raise RuntimeError('load')
av=AV()
lib.retro_get_system_av_info(byref(av))
lib.retro_get_memory_data.restype=ptr
addr=lib.retro_get_memory_data(2)
stage=u.from_address(addr+int((root/'offset').read_text(),16))
frames=[];pcm=[];end=0
for i in range(4000):
    audio.clear()
    lib.retro_run()
    if stage.value and video:
        frames.append(video[0]);pcm.extend(audio)
        if (stage.value & 15)==4:
            end+=1
            if end>=24:break
else:raise RuntimeError('preview timed out')
events=stage.value
if '--trace' in sys.argv or os.environ.get('HOENN_MOVE_TRACE'):
    print(hex(stage.value),len(frames),file=sys.stderr)
lib.retro_unload_game()
lib.retro_deinit()
# Exit 3 asks the parent to retry a missed or blocked move.
if events & 0x100 and (not events & 0x10 or
        (int(sys.argv[1]) in (248,353) and not events & 0x200000)):
    sys.exit(3)
# Doubles controller masks use bits 1 and 3 for opponents and 2 for our ally.
move=int(sys.argv[1])
if events & 0x400000 and move not in (266,270):
    required=0xe if move in (89,120,153,222,298) else 0xa
    recipients=((events >> 12) | (events >> 16)) & 15
    if recipients & required != required:
        sys.exit(3)
sound=b''.join(pcm)
if not sound or fmt!=2:raise RuntimeError('invalid audio/video')

sys.stdout.buffer.write(zlib.compress(struct.pack('<Idd',len(frames),av.fps,av.rate)+b''.join(frames)+sound,2))
