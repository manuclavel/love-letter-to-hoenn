# Hoenn animation audit

The current comparison covers 313 source layouts including Mirage Island. All 294,309 animated 8×8 tile layer assignments in the audit matched the compiled positions. This measures the original layouts before regional cropping and placement. Separate rendering checks cover representative corners, coastlines and projections.

## Lavaridge Town

Emerald draws four steam spots above the pool and two above the sand. The compiler now reads the original four frames in order, updating every 16 GBA ticks. The second group starts two frames ahead. Both groups repeat after 64 ticks, about 1.07 seconds. The pool stays still underneath. The two bathers already turn toward each other and back. The separate hot springs waterline is a single frame attached to characters on qualifying tiles.

## Restored tile animations

The compiler now includes Slateport’s balloons, both Battle Frontier flag tables, the Battle Pyramid torches and statue shadows, and Pacifidlog’s log bridge cycle. Where two layers move at different speeds, the renderer samples each clock separately. Interior coverage includes Mauville Gym’s gates and Sootopolis Gym’s waterfall.

Mt. Chimney’s four lava frames change every 16 ticks starting at tick 1. The source capture starts partway through a tile and its crop changes by a pixel at the join. The compiler remaps the lava frames to that grid and preserves the surrounding rock. The regional renderer then moves the basin and its animation down three rows together. Run `node scripts/test-mountains.cjs` to check the shifted crater.

Emerald defines a Dewford flag animation, but the represented maps never use its tiles. The Sootopolis storm belongs to the legendary battle layout. Rustboro’s fountain already animates every eight ticks. Sampling it every 16 ticks previously showed the same frame each time.

## Other visible gaps

- **Berry trees.** All 80 ripe trees on 16 routes, including Mirage Island, are fixed on frame 4. Emerald holds frames 4, 4, 5, 5 for 48 ticks each. Growth and the sparkle when a stage changes are separate.
- **Opening scene.** Birch and Zigzagoon on Route 101 have in-place jogging commands. The atlas holds their encounter poses. Their full chase depends on story events.
- **Weather.** Mt. Chimney has falling ash and the Mt. Pyre summit has drifting fog. Ash also reaches part of Route 113 and upper Jagged Pass. Upper Mt. Pyre has fog. The Route 111 desert has a sandstorm. Parts of Route 120 use rain or clouds and Faraway Island’s landing has clouds. Routes 119 and 123 have four-day weather cycles. A continuous map needs local boundaries for these effects.
- **Contact with terrain.** The Opening layer has 31 actors starting on shallow-water tiles. Emerald can loop small splashes even when an actor stands still. Reflections, sand tracks, sinking in deep sand and grass movement depend on the terrain and the actor. Check the original behavior flags and the final ground under each actor before drawing them.

Keep step, encounter and story effects separate from continuous motion. Examples include Fortree’s moving bridges, Route 119’s mimics, disguised trainers, Mew reacting to the player, the cable car trip and Mirage Tower’s collapse.

## Repeat the checks

After rebuilding the local animation cache, run `python3 scripts/audit_animations.py /path/to/pokeemerald`. It traces the tileset callbacks and video memory destinations in `src/tileset_anims.c`, then compares each used 8×8 tile against the compiled positions. Both layers count, so moving water cannot hide a missing bridge. The script reports coverage before regional layout edits. It does not infer weather, event scripts or actor behavior.

Run `node scripts/test-motion.cjs` with the local map server running to check visible changes, including the steam timing, still background and timer rollover. Run `node scripts/test-coast-joins.cjs`, `node scripts/test-forest-edges.cjs` and `node scripts/test-cliff-corners.cjs` to check regional terrain joins.

Other source references include `src/data/object_events/object_event_anims.h`, `src/data/object_events/berry_tree_graphics_tables.h`, `src/event_object_movement.c`, `src/field_effect_helpers.c`, `src/field_weather_effect.c`, `src/field_tasks.c` and the individual map headers and scripts under `data/maps`.
