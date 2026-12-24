"""Render the nine local Berry Blender SE sequences from the supplied Emerald checkout.

This small renderer supports the MIDI events and voices used by these cues only.
It models square/noise channels and sample envelopes, not a full m4a emulator.
"""
import base64
import json
import math
import re
import struct
import wave
from array import array
from functools import lru_cache

RATE = 22050


def events(track):
    stream = iter(track)
    def varlen():
        value = 0
        while True:
            byte = next(stream)
            value = value * 128 + (byte & 127)
            if byte < 128:
                return value
    tick = 0
    while True:
        tick += varlen()
        byte = next(stream)
        if byte >= 128:
            status = byte
            byte = next(stream)
        if status == 255:
            payload = bytes(next(stream) for _ in range(varlen()))
            if byte == 47:
                break
            if byte == 81:
                yield tick, 'tempo', int.from_bytes(payload, 'big')
            continue
        kind = status >> 4
        if kind == 12:
            yield tick, 'voice', byte
        else:
            other = next(stream)
            if kind == 11:
                yield tick, byte, other
            elif kind == 14:
                yield tick, 'bend', other - 64
            elif kind in (8, 9):
                yield tick, 'note', (byte, other if kind == 9 else 0)
            else:
                raise ValueError(status)


@lru_cache(None)
def sample(root, name):
    links = (root/'direct_sound_data.inc').read_text()
    path = re.search(name + r'::\s+\.incbin "sound/(.+?)\.bin"', links)[1]
    wav = root/(path+'.wav')
    raw = wav.read_bytes()
    offset = raw.index(b'smpl') + 8
    loop = struct.unpack_from('<I', raw, offset+44)[0] if raw[offset+28] else None
    with wave.open(str(wav)) as w:
        assert w.getsampwidth() == w.getnchannels() == 1
        return w.readframes(w.getnframes()), w.getframerate(), loop


def render(root, name):
    midi = root/'songs/midi'
    config = (midi/'midi.cfg').read_text()
    group, level = re.search('se_'+name+r'\.mid:.*?-G_(\w+)(?: -V(\d+))?', config).groups()
    voices = (root/'voicegroups'/(group+'.inc')).read_text().splitlines()[1:]
    raw = (midi/('se_'+name+'.mid')).read_bytes()
    division = int.from_bytes(raw[12:14], 'big')
    tracks = [list(events(t[4:])) for t in raw.split(b'MTrk')[1:]]
    dt = next(v for _,k,v in tracks[0] if k=='tempo')/1e6/division
    mix = [0.] * math.ceil((max(t[-1][0] for t in tracks[1:])*dt+.2)*RATE)
    for track in tracks[1:]:
        state = {'bend':0, 7:127, 20:2}
        active = False
        for (tick,key,val), end in zip(track, [t[0] for t in track[1:]]+[len(mix)]):
            state[key] = val
            if key == 'note':
                note, velocity = val
                active = velocity > 0
                if active:
                    voice = voices[state['voice']].replace(',', '').split()
                    kind = voice[0]
                    decay, sustain = map(int, voice[-3:-1])
                    if 'directsound' in kind:
                        pcm, rate, loop = sample(root, voice[3])
                    phase, age, noise = 0., 0, 32767
            if not active:
                continue
            pitch = note + state['bend']*state[20]/64
            hz = 440 * 2**((pitch-69)/12)
            gain = velocity/127 * state[7]/127 * int(level or 127)/127
            for i in range(round(tick*dt*RATE), min(len(mix),round(end*dt*RATE))):
                if 'directsound' in kind:
                    if phase >= len(pcm):
                        if loop is None:
                            break
                        phase = loop+(phase-loop)%(len(pcm)-loop)
                    value = (pcm[int(phase)]-128)/128
                    phase += rate/RATE * 2**((pitch-60)/12)
                    env = max(sustain/255, (decay/256)**int(age*60/RATE))
                else:
                    env = max(sustain/15,1-int(age*64/RATE/max(1,decay))/15)
                    if 'square' in kind:
                        duty = [.125,.25,.5,.75][int(voice[4])]
                        value = .5*((phase%1 < duty)-duty)
                        phase += hz/RATE
                    else:
                        phase += min(1,hz*8/RATE)
                        if phase >= 1:
                            phase -= 1
                            noise = (noise>>1) | (((noise^(noise>>1))&1)<<14)
                        value = .18 if noise&1 else -.18
                mix[i] += value*env*gain
                age += 1
    if name == 'berry_blender':
        pcm, rate, loop = sample(root, voice[3])
        assert loop == 0
        mix = [(v-128)/128 for v in pcm]
        sample_rate = rate*2**((note-60)/12)
    else:
        sample_rate = RATE
        while mix and not mix[-1]:
            mix.pop()
        for i in range(min(len(mix),64)):
            mix[-1-i] *= i/64
    peak = max(map(abs,mix))
    assert peak > 0, name
    data = array('h',(round(v*24576/peak) for v in mix))
    if struct.pack('=H',1) != b'\x01\x00':
        data.byteswap()
    return [sample_rate,base64.b64encode(data).decode()]


def build(root, out):
    names = 'itemfinder select dex_scroll dex_page win_open ball_tray_exit fall truck_door ball_bounce_1 pin berry_blender ice_stairs success failure'
    cues = {name:render(root/'sound',name) for name in names.split()}
    cues['cycling'] = json.loads(open('data/joins.json').read())['1-35']
    (out/'sounds.json').write_text(json.dumps(cues))
