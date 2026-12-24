# Move Dex preview

Open **Menu → Move Dex** or enter the Move Reminder’s house in Fallarbor Town. All 354 moves have native battle captures. Click a move in the list or open it from a learnset to play it automatically. Each move has a distinct opponent assigned once by a seeded shuffle. A separate shuffle distributes the 19 Emerald environments across moves without consecutive repeats in Battle list order. Replay keeps the same scene. Search and keyboard browsing stay silent until you start playback.

Search by name or number with /. Up and down select moves, left and right change group, Page Up and Page Down scroll by a page, and Home and End select the first and last move. C switches between Battle and Contest. A plays or stops a battle preview. B returns to the previous view. While typing, Enter focuses the selected result.

Contest uses the original category, appeal, jam and effect data. It does not simulate a Contest.

## Source and build

The local Pokédex compiler invokes `scripts/move_catalog.py`. It reads the 354 records from the current Pokédex data, then adds targeting, priority, contact, breeding, the Pichu Light Ball exception, Contest descriptions, combos, and the original summary tilemaps. Learnsets cover Emerald level-up, TM/HM, tutors and breeding. They exclude trades, event distribution, Sketch and earlier evolutions' inherited moves. Special fixed and variable damage moves retain the engine's power field.

Run from the repository root with Python 3 and Pillow. Use the same supplied checkout for both steps. The first step also needs the normal atlas asset prerequisites. The second requires GNU Make 4 as make, ARM GNU 14.2.Rel1 for arm-none-eabi, libpng, a native compiler and an mGBA libretro core built for the host. Tested on macOS arm64.

```sh
python3 scripts/pokedex.py /path/to/pokeemerald
python3 scripts/build_move_runtime.py /path/to/pokeemerald /path/to/mgba_libretro.dylib
python3 scripts/test_move_previews.py --scenes --reactions
python3 scripts/map_server.py
```

The build copies Emerald into a temporary directory. Only that copy is instrumented. Each preview runs a prepared encounter through Emerald’s native battle scripts, controllers and sound engine. Some moves need a specific starting state such as rain, Reflect, missing HP or a previous hit. Failed attempts retry with alternate native seeds. No animation-only fallback is used by the build.

All 27 spread moves run in doubles. Helping Hand includes the ally’s attack and Follow Me includes an opposing attack. Other previews omit unrelated actions and menus. The engine advances to delayed impacts, Wish, Yawn and the Perish Song countdown. Weather and residual effects show one end-of-turn cycle. The capture stores RGB565 at 240 × 160 and stereo PCM at the core’s rates.

The file research/move-audit.csv covers one scenario per move. Hit flashes and status or stat animations are controller events, not a record of every battle state change. To regenerate it, run `python3 scripts/audit_move_scripts.py /path/to/pokeemerald ~/Library/Caches/love-letter-to-hoenn/pokedex > research/move-audit.csv` after rebuilding.

The private runtime lives in `~/Library/Caches/love-letter-to-hoenn/move-runtime`. The app serves only the generated move data, art and compressed captures. Never add the runtime, ROM, source checkout or toolchain to the site. The local server's /move-preview route validates the requested move, species and venue. Custom combinations require that server. Static export cannot render them. No publication or redistribution rights are implied.
