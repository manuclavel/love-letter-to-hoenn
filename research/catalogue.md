# Love Letter to Hoenn

Research snapshot, 22 December 2026. Emerald defines the geography. RS represents the shared Ruby and Sapphire source tree. No recordings or MIDI files are included.

## Reading the catalogue

* **tracks.csv** covers all 136 FLAC entries in [the RSE collection](https://archive.org/details/pkmn-rse-soundtrack). Each also had an MP3 derivative. Disc and track identify recordings, including both Battle Towers. Artist credits reproduce archive metadata. Match by title, game usage and sequence duration is an inference. Ten less certain candidates include trainer cues, the Pewter/Viridian naming conflict and the four contest arrangements. Three bonus arrangements have no identified direct sequence.
* **sequences.csv** covers every non-dummy mus_ MIDI in the two game trees. Includes unused tracks and the FireRed/LeafGreen library present in Emerald. Rows represent versions, not distinct compositions. Join by game and code. Blank archive IDs indicate no assigned recording. Each row links to the source used.
* **locations.csv** covers every map header including interiors and unused rooms. Route 118 splits at x=24. Route 111 uses its desert theme in sandstorms. MUS_NONE and MUS_DUMMY supply no playable default. Check events for scripted cues such as the Battle Pyramid.
* **events.csv** indexes explicit playbgm, savebgm, fadenewbgm and playfanfare references in local map scripts plus selected overworld story overrides. Ruby and Sapphire rows use RS song IDs. A saved theme need not play immediately. This is not a simulation of every script branch, shared script, battle, movement state or item effect.
* **supplement.csv** lists three candidates from [the FRLG collection](https://archive.org/details/pkmn-frlg-soundtrack) including the Mt. Moon theme used for Sevii caves. These are separate from the 136 entries.
* **catalogue.json** contains the same five tables. Archive file paths are relative to their item. SHA-1 values are archive metadata. No licence for public playback was verified.

## Timing

The converter in [pret's mid2agb](https://github.com/pret/pokeemerald/blob/6794a61d4d2d1efdc5a8002bd0fd05ac2a06f516/tools/mid2agb/midi.cpp#L287) reads bracket markers as loop boundaries. Play from tick zero to end_tick, then repeat from start_tick. The builder integrates each MIDI tempo change at 24 ticks per quarter note. Seconds are estimates from MIDI time, before game engine rounding, recording offsets and encoder delay. The tracks table prefers Emerald timings where available. Use sequences for each version. sequence_s includes any trailing silence. No marker means no explicit loop was found. Never infer a loop from the recording duration.

All audio alignments remain untested. Before playback, compare the actual decoded waveform with the sequence, check intro offsets and drift, then audition the seam. Store verified sample offsets separately per recording and sample rate.

## Rebuild

From data/, run `python3 ../scripts/build.py /path/to/inputs`. Python 3.10+ and the standard library suffice. Supply the following outside the project.

* [pokeruby](https://github.com/pret/pokeruby/tree/5784633ce4ef7ade1a7f2d2d0c288e3d5e6cdd7f) and [pokeemerald](https://github.com/pret/pokeemerald/tree/6794a61d4d2d1efdc5a8002bd0fd05ac2a06f516) in pokeruby-master and pokeemerald-master. Store each revision in pokeruby.sha and pokeemerald.sha respectively.
* Save the [RSE metadata](https://archive.org/metadata/pkmn-rse-soundtrack) and [FRLG metadata](https://archive.org/metadata/pkmn-frlg-soundtrack) as pkmn-rse-soundtrack.json and pkmn-frlg-soundtrack.json. If titles or ordering change, review the manual disc-order mapping before rebuilding.

The exceptional map rules are transcribed from src/overworld.c in each tree. Birch's introductory theme is in src/main_menu.c. Review those rules when updating revisions.
