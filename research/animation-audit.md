# Hoenn animation audit

This review covers 74 source maps and Route 130’s alternate Mirage Island layout. It compares the local atlas after the Lavaridge fix with the supplied Emerald checkout. Counts refer to original map positions. Cropping and moving a landmark can change which tiles are visible in the regional view.

## Lavaridge Town

Emerald draws four steam spots above the pool and two above the sand. The compiler now reads the original four frames in order, updating every 16 GBA ticks. The second group starts two frames ahead. Both groups repeat after 64 ticks, about 1.07 seconds. The pool stays still underneath. The two bathers already turn toward each other and back. The separate hot springs waterline is a single frame attached to characters on qualifying tiles.

## Missing outdoor tile animations

| Location | Missing effect | Source timing | What to watch for |
| --- | --- | --- | --- |
| Slateport City | 7 balloon positions | Every 16 ticks | Animate only the balloon tiles. |
| Battle Frontier | 35 flags in the west and 21 in the east | Every 8 ticks | Each half has its own frame table. Some flags sit above animated water. |
| Pacifidlog Town | 103 log bridge tiles | Frames 0, 1, 2, 1 every 16 ticks | Preserve the separate water clock. The bridge sinking under a step is a different effect. |
| Mt. Chimney | 44 source tiles containing lava | Frames 0 through 3 every 16 ticks, starting at tick 1 | The peak capture is cropped and the atlas moves the pool down three rows. Map the animated pixels through the same cuts as the crater rim before enabling the effect. |

Emerald defines a Dewford flag animation, but the represented maps never use its tiles. The Sootopolis storm belongs to the legendary battle layout. Rustboro’s fountain already animates every eight ticks. Sampling it every 16 ticks previously showed the same frame each time.

## Other visible gaps

- **Berry trees.** All 80 ripe trees on 16 routes, including Mirage Island, are fixed on frame 4. Emerald holds frames 4, 4, 5, 5 for 48 ticks each. Growth and the sparkle when a stage changes are separate.
- **Opening scene.** Birch and Zigzagoon on Route 101 have in-place jogging commands. The atlas holds their encounter poses. Their full chase depends on story events.
- **Weather.** Mt. Chimney has falling ash and the Mt. Pyre summit has drifting fog. Ash also reaches part of Route 113 and upper Jagged Pass. Upper Mt. Pyre has fog. The Route 111 desert has a sandstorm. Parts of Route 120 use rain or clouds and Faraway Island’s landing has clouds. Routes 119 and 123 have four-day weather cycles. A continuous map needs local boundaries for these effects.
- **Contact with terrain.** The Opening layer has 31 actors starting on shallow-water tiles. Emerald can loop small splashes even when an actor stands still. Reflections, sand tracks, sinking in deep sand and grass movement depend on the terrain and the actor. Check the original behavior flags and the final ground under each actor before drawing them.

Keep step, encounter and story effects separate from continuous motion. Examples include Fortree’s moving bridges, Route 119’s mimics, disguised trainers, Mew reacting to the player, the cable car trip and Mirage Tower’s collapse.

## Repeat the checks

After rebuilding the local animation cache, run `python3 scripts/audit_animations.py /path/to/pokeemerald`. It traces the outdoor tileset callbacks and video memory destinations in `src/tileset_anims.c`, then compares each used 8×8 tile against the compiled positions. Both layers count, so moving water cannot hide a missing bridge. The script reports coverage before regional layout edits. It does not infer weather, event scripts or actor behavior.

Run `node scripts/test-motion.cjs` with the local map server running to check visible changes, including the steam timing, still background and timer rollover. The audit also checked the compiled graphics independently against Emerald’s source art. All 25,112 compiled 8×8 frames matched, including palettes, flipped tiles and layered frames.

Other source references include `src/data/object_events/object_event_anims.h`, `src/data/object_events/berry_tree_graphics_tables.h`, `src/event_object_movement.c`, `src/field_effect_helpers.c`, `src/field_weather_effect.c`, `src/field_tasks.c` and the individual map headers and scripts under `data/maps`.
