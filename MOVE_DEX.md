# Move Dex preview

Open **Menu → Move Dex**. Search by name or number. Press A or Play for one of the ten available previews.

## Source and build

The local Pokédex compiler invokes `scripts/move_catalog.py`. It reads the 354 records from the current Pokédex data, then adds targeting, priority, contact, breeding, the Pichu Light Ball exception, Contest descriptions, combos, and the original summary tilemaps. Learnsets cover Emerald level-up, TM/HM, tutors and breeding. They exclude trades, event distribution, Sketch and earlier evolutions' inherited moves. Special fixed and variable damage moves retain the engine's power field.

Run from the repository root with Python 3 and Pillow. Use the same supplied checkout for both steps. The first step also needs the normal atlas asset prerequisites. The second requires GNU Make 4 as make, ARM GNU 14.2.Rel1 for arm-none-eabi, libpng, a native compiler and an mGBA libretro core built for the host. Tested on macOS arm64.

```sh
python3 scripts/pokedex.py /path/to/pokeemerald
python3 scripts/build_move_runtime.py /path/to/pokeemerald /path/to/mgba_libretro.dylib
python3 scripts/test_move_previews.py --scenes
python3 scripts/map_server.py
```

The build copies Emerald into a temporary directory. Only that copy is instrumented. The preview sets up a wild encounter, waits for the action prompt and uses the native player controller to print the move text and run the animation. Fly sends both phases. No damage calculation, enemy AI turn or battle outcome is simulated. The native driver, sprites, palette effects and sound engine produce the preview. The runtime drops the encounter intro. It captures RGB565 at 240 × 160 and stereo PCM using the rates returned by the core. The web player synchronizes the frames to the audio clock.

The private runtime lives in `~/Library/Caches/love-letter-to-hoenn/move-runtime`. The app serves only the generated move data, art and compressed captures. Never add the runtime, ROM, source checkout or toolchain to the site. The local server's /move-preview route validates the requested move, species and venue. Custom combinations require that server. Static export cannot render them. No publication or redistribution rights are implied.
