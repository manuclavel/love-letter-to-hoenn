# Love Letter to Hoenn

An interactive atlas of Pokémon Emerald with location-based music from Ruby, Sapphire and Emerald. The browser renders the map with Canvas 2D and handles playback with the Web Audio API. Python scripts build the map data, animation sheets and audio catalogue.

[Live map](https://lovelettertohoenn.pages.dev/) · [Music Library](https://lovelettertohoenn.pages.dev/library/) · [Run locally](#run-locally) · [Deployment guide](DEPLOYMENT.md)

[![Littleroot Town in the atlas, with the map controls and music player](docs/screenshots/littleroot.png)](https://lovelettertohoenn.pages.dev/#LittlerootTown)

## From this repository to the live site

**GitHub stores the source. Cloudflare Pages serves a build I generate locally.** Pushing to `main` updates the repository. The public site stays on the previous release until I upload a new build with Wrangler.

```text
Git checkout                         Local asset cache
src/     HTML, CSS, JavaScript       map images, sprites, fonts
data/    map and music metadata      animation sheets, FLAC recordings
worker/  bug reporting endpoint      generated reference data
              │                                │
              └───────────────┬────────────────┘
                  scripts/export_pages.py
                              │
                       dist/pages/site/
                              │
                        Wrangler CLI
                              │
                 lovelettertohoenn.pages.dev
```

During development, I run two Python servers. The [map server](scripts/map_server.py) serves the atlas on port 8767 and the [playback lab](scripts/lab.py) serves the library on port 8765. Both read from the same [local cache](scripts/cache.py).

For production, [the exporter](scripts/export_site.py) combines both apps under one origin. It rewrites local URLs, generates JSON files for the browser and copies the assets the release needs. Here’s where the main pieces end up.

| Source | Published path | Purpose |
| --- | --- | --- |
| [src/map.html](src/map.html) | `/` | Map, camera, menus and location-based playback |
| [src/index.html](src/index.html) and [src/player.js](src/player.js) | `/library/` and `/player.js` | Searchable music library and loop testing |
| [scripts/atlas_maps.py](scripts/atlas_maps.py) and cached object data | `/world.json` and `/objects.json` | Map positions, dimensions and objects |
| [data/joins.json](data/joins.json) and [track metadata](data/tracks.csv) | `/join.json` and `/tracks.json` | Loop positions, track titles and credits |
| [worker/bugs.mjs](worker/bugs.mjs) | `/api/bugs*` | Bug reports and attached screenshots |

The map and library run from static files. The one server-side feature is bug reporting. A Cloudflare Worker verifies submissions with Turnstile, stores optional screenshots in Workers KV and opens issues through the GitHub API. The GitHub token stays in the Worker’s environment.

## How the map works

I started with [three map studies](research/map-studies/) and a five-stop route from Littleroot to Petalburg. The first technical problem was placing separate map captures in one coordinate system.

[The world builder](scripts/world.py) starts at Littleroot and follows Emerald’s map connections, converting each offset from 16-pixel tiles to pixels. It checks that different paths to the same map produce the same coordinates. The original 49 connected surface maps span **12,800 × 6,128 pixels**.

One useful example is Route 103. Emerald’s layout is 22 tiles tall, but the [VGMaps capture](https://www.vgmaps.com/Atlas/GBA/index.htm#PokemonEmeraldVersion) is 20. Using the layout height shifted adjoining routes by 32 pixels. Using the image height made all 56 connections agree without stretching the artwork.

[The terrain code](src/southwest.js) fills gaps between routes using the PokéNav as a geographic reference. The added coastline, forests and island placements are interpretations. **Hide custom map** lets you compare the result with the source maps.

| [Fortree City](https://lovelettertohoenn.pages.dev/#FortreeCity) | [Sootopolis City](https://lovelettertohoenn.pages.dev/#SootopolisCity) |
| --- | --- |
| [![Fortree tree houses connected by rope bridges](docs/screenshots/fortree.png)](https://lovelettertohoenn.pages.dev/#FortreeCity) | [![Sootopolis lake during the Story Event](docs/screenshots/sootopolis.png)](https://lovelettertohoenn.pages.dev/#SootopolisCity) |
| The map combines fixed terrain with independently positioned sprites. | **Story Event** combines separate Emerald sequences so the camera stays interactive during the encounter. |

The browser draws the visible portion of the map. [The animation compiler](scripts/animation_cache.py) prepares sprite and tile frames from a local Emerald checkout. [Motion code](src/motion.js) selects frames during playback, and [the weather layer](src/layers.js) draws effects over the scene. The [animation audit](research/animation-audit.md) documents coverage and limitations.

## How the music loops

The [first playback test](research/pilot-loops.csv) covered five locations with four recordings. Routes 101 and 102 both use the Route 101 theme. I kept [location mappings](data/locations.csv) separate from [recordings](data/tracks.csv) so several places can share a track. A single route can also change music partway through, as Route 118 does at tile column 24.

The game sequences give an expected loop duration. To find the corresponding points in the album recording, [the alignment script](scripts/align.py) searches near that duration and compares 40-millisecond windows in both stereo channels. It stores the loop start and period as frame counts at 44,100 Hz.

The player decodes the FLAC in the browser, blends the audio near the join and sets the loop boundaries on a Web Audio buffer source. The introduction plays once. **Test loop** in the [Music Library](https://lovelettertohoenn.pages.dev/library/) starts playback three seconds before the join so you can check the result by ear.

[Catalogue methodology](research/catalogue.md) · [Sequence data](data/sequences.csv) · [Combined JSON catalogue](data/catalogue.json)

## Linking the Pokédex to the map

[![National Pokédex entry for Ralts](docs/screenshots/ralts.png)](https://lovelettertohoenn.pages.dev/#pokedex/280/info)

The [Pokédex](src/pokedex.js) covers 386 species. Its **Area** tab links encounter data to map locations. Clicking a Pokémon on the map opens its entry. Both views use URL fragments, so [Ralts’s entry](https://lovelettertohoenn.pages.dev/#pokedex/280/info) and [its encounter map](https://lovelettertohoenn.pages.dev/#pokedex/280/area) can be shared directly.

## Run locally

A fresh clone includes the source and research data. The build also needs a local Emerald checkout and prepared assets in `~/Library/Caches/love-letter-to-hoenn/`. The soundtrack recordings are outside Git.

Once the cache is ready, run these commands from the repository root in separate terminals.

```sh
python3 scripts/map_server.py  # http://127.0.0.1:8767/
python3 scripts/lab.py         # http://127.0.0.1:8765/
```

To build the production directory locally, run `python3 scripts/export_pages.py`. This checks the recordings and package limits and writes `dist/pages/site/`. Publishing is a separate step described in [DEPLOYMENT.md](DEPLOYMENT.md).

<details>
<summary><strong>Build instructions, map notes and tests</strong></summary>

To regenerate the early sketches on macOS with Pillow installed, run `python3 ../scripts/map.py` from `assets/`.

## Emerald interface

The atlas and playback lab use a shared browser interface. Build it once from the same local Emerald checkout as the map, with Pillow and fontTools installed. Run these commands from the repository root before starting either server.

```sh
python3 scripts/emerald_ui.py /path/to/pokeemerald
python3 scripts/pokenav_assets.py /path/to/pokeemerald
python3 scripts/emerald_fonts.py /path/to/pokeemerald
```

The generated PNGs, location themes and fonts stay in `~/Library/Caches/love-letter-to-hoenn/interface` outside Git. The compiler reads the PokéNav tilemaps, palette banks, key icons, map signs and menu frames. It uses the location assignments in `src/map_name_popup.c`. The font builder preserves each Latin glyph’s spacing and both pixel layers. Playback controls adapt the original menu buttons, battle meter and ball icon to the browser. The screen layout adapts to the viewport.

On the map, A toggles playback, L and R navigate view history, + and - zoom, and B or Escape returns to the region. Press / to see Controls. In the library, L and R move between tracks and A toggles playback. The controls also work with a mouse or touch. With both servers running, `node scripts/test-interface.cjs` checks the desktop and phone layouts in Chrome.

## National Pokédex

Open **Pokédex** on the map, press D or tap a Pokémon while zoomed in. The map player keeps its current playback state. Search by name or number, choose National or Hoenn numbering, or sort by name, height or weight. Up and Down move one species at a time, as do L and R. With the list focused, Left and Right jump seven places. The frame stays still while the wheel or a swipe moves the list. Area links focus the atlas and Back returns to the entry. **Show special encounters** reveals event, gift and other conditional notes for the current Pokémon. In Size, press the trainer name to switch between May and Brendan.

Rebuild from the same user-supplied Emerald checkout with Pillow installed. This runs offline. The server and Pages exporter share the asset allowlist in `scripts/dex_assets.py`. Generated data and sprite sheets live in the local cache, outside Git.

```sh
python3 scripts/pokedex.py /path/to/pokeemerald
python3 scripts/berries.py /path/to/pokeemerald
python3 scripts/test-dex-data.py /path/to/pokeemerald
```

With the local map server running, use `node scripts/test-pokedex.cjs` to test navigation, screen fit, filters, sprite taps, trainer comparisons, audio and location targets. Share an entry with `/#pokedex/280/info`, `/#pokedex/280/area` or `/#pokedex/280/size`. Shared links always use the National number.

Open [Pikachu’s Cry tab](http://127.0.0.1:8767/#pokedex/025/cry) and press Play or A. The 386 original WAV files are packed in groups of up to eight and fetched on demand. Switching species, leaving the tab or closing the Pokédex stops the cry. The meter and trace respond to the decoded audio. Run `node scripts/test-cries.cjs` to check playback and decode every entry.

Emerald’s text, sprite palettes, size offsets and Pokédex tilemaps come from the supplied source. The atlas uses explicit representative forms for first-seen Pokémon such as Unown A and a fixed Spinda personality. Wild tables and scripts determine habitats independently of the small selection of Pokémon drawn on the map. Percentages describe encounters for a method or rod. Interior links marked “via” take you to the exterior. No save data is needed. The site gives conditions for roaming, moving caves and Feebas fishing spots without trying to reconstruct an individual save.

## Local playback lab

Build the 136 Music Library covers with `python3 scripts/library_covers.py /path/to/pokeemerald` after building the maps and interface. Run `python3 scripts/lab.py` from the repository root and open http://127.0.0.1:8765 in Chrome. The server binds to loopback only. It expects 136 verified FLACs in `~/Library/Caches/love-letter-to-hoenn` on macOS. If the cache is missing, `python3 scripts/cache.py` fetches the Archive files for local testing. No audio belongs in Git.

Select a track, then press **Test loop** to hear the last three seconds before the join. Restart includes the original introduction. Switching tracks blends them over 650 ms.

Search by title, composer or Emerald location. The Pilot filter shows the four original tracks. One-shot cues and bonus arrangements play once. Review indicates a weaker automatic match.

The server supplies frame positions for these exact recordings. We compared repeated passages near the MIDI period, then searched for a close stereo match over 40 ms. The player blends that window into the corresponding audio before the return frame. The return can be later than the musical downbeat. These offsets are specific to the cached files.

With Playwright and Chrome installed, run `node scripts/test-loop.cjs` while the server is running. It checks both channels for one second on either side of each join against the prepared buffer. This checks rendering continuity, not musical perception.


The local lab uses data/joins.json in addition to the research catalogue. To regenerate weaker joins, run `python3 scripts/align.py --refine` with NumPy and ffmpeg installed. Start and period are stereo frame counts at 44,100 Hz. Error is normalized RMS difference over the 40 ms join. Spectral is the relative difference between repeated spectra. If the coarse spectral score exceeds 0.85, the checker searches for a better 40 ms join one sample at a time and measures the spectra again at the actual repeat offset. Review flags error above 0.22 or spectral above 0.85. These are heuristics. Render tests cannot replace listening.

## Continuous Hoenn map

With the recordings cached, run `python3 scripts/fetch_maps.py`, then build the local assets and start the server as described under Emerald animation preview. Visit http://127.0.0.1:8767/. Click a place to focus and listen, drag to pan, pinch or scroll to zoom, and press Escape or Hoenn to fit. Joins shows the edges and opens a selector for inspecting each connection. Separate maps are in the location menu. The optional library runs on port 8765.

The 49 connected [VGMaps Emerald](https://www.vgmaps.com/Atlas/GBA/index.htm#PokemonEmeraldVersion) surface PNGs span 12,800 × 6,128 pixels. The browser draws only the visible viewport. The preview places the Battle Frontier island south of Route 130. The Safari Zone sits north of Route 121. The surface also includes Sky Pillar and four event islands. Sootopolis City sits inside the expanded Route 126 crater. The separate views include the original city capture and three encounter maps. All downloaded artwork remains in the local cache. No public usage permission has been verified.

To rebuild data/world.json run `python3 scripts/world.py /path/to/pokeemerald` after caching the images. The [game connections](https://github.com/pret/pokeemerald/tree/6794a61d4d2d1efdc5a8002bd0fd05ac2a06f516/data/maps) use 16-pixel metatiles. Placement starts at Littleroot. All 56 horizontal and vertical connections agree using image dimensions. The builder checks for conflicting placements and overlapping rectangles. Route 118 changes themes at column 24. Click the sandstorm area on Route 111 or choose [Route 111 · Desert](http://127.0.0.1:8767/#Route111Desert) for its desert theme. The rest of the route keeps the Route 110 theme. The map uses Emerald’s sandstorm boundaries for regional weather.

### Alignment notes

Route 103 measures 80 × 20 metatiles in the PNG and 80 × 22 in Emerald's layout. Keeping the original 320-pixel image height resolves conflicting placements at Route 116 / Verdanturf, Route 114 / Fallarbor and Route 107 / Dewford. The image was neither stretched nor padded. Terrain and palette changes remain untouched.

Before the decorative layer, five enclosed holes exist inside the connected footprint, measured by four-way flood fill in metatiles. Other empty areas are open to the outer edge.

| Surrounding landmarks | Blank metatiles |
|---|---:|
| Fallarbor, Lavaridge, Routes 114–117 | 12,000 |
| Rustboro, Verdanturf, Petalburg, Route 110 | 12,500 |
| Littleroot, Slateport, Routes 105–109 | 15,600 |
| Fortree, Routes 119–123 | 7,200 |
| Route 110, Lilycove, Route 126, Pacifidlog | 40,400 |

### Regional terrain

Open http://127.0.0.1:8767/ or http://127.0.0.1:8767/#BattleFrontier. The PokéNav places the Frontier at (22,12), two rows below Route 130. Its 128 × 72 exterior sits at (544,324) on the stitched grid. The island position and the cap assembled from the tower facade are atlas choices. The two exterior maps retain their own objects and music.

The six Safari Zone sections use their native 120 × 80 layout at (404,−20). The northern margin extends 40 tiles beyond the original origin. A fenced path links the two gatehouses. Open http://127.0.0.1:8767/#SafariZone to focus the park.

The fill covers 219,952 otherwise blank metatiles inside the 800 × 456 atlas and another 2,410 along the outer edges of Route 115, Rustboro, Route 104 and Ever Grande. Its contours interpret the illustrated reference and PokéNav. Source map tiles supply the palette, foliage, cliffs, water and shores. The regional mountains, crater, Petalburg Woods, Abandoned Ship and Day Care have actors and music triggers. The rest of the generated terrain is scenery. Hide custom fill reveals the source footprints. Use `node scripts/test-terrain.cjs` to check coverage, animation bounds, sampled joins, viewport edges and Frontier selection against the running preview.

### Buildings

Zoom in and hover over a building to see its name. Click or tap the building to open its interior. Try the [Pretty Petal Flower Shop](http://127.0.0.1:8767/#Route104_PrettyPetalFlowerShop), [Game Corner](http://127.0.0.1:8767/#MauvilleCity_GameCorner) or [Petalburg Gym](http://127.0.0.1:8767/#PetalburgCity_Gym). In Petalburg Gym, click the branching doors to reach Norman. Outside takes you back to the same building. These rooms are for exploring the atlas. Battles, puzzles and story events are outside the scope of the viewer.

`scripts/buildings.py` combines Emerald’s door coordinates with the visible footprint of each building. Run `node scripts/test-buildings.cjs` with the preview open to check hover labels, room navigation, all eight Gyms and mobile return.

### Caves and hideouts

Rusturf Tunnel stays visible on the regional map. The other cave interiors and New Mauville open only when you click the structure or dive spot. Location links, including Pokédex links, first center the map on the entrance. The cursor marks the spot. Outside returns to the same entrance. Lilycove's rooftop stays visible and Trainer Hill's roof still opens in place.

[Terra Cave](http://127.0.0.1:8767/#TerraCave) starts on Route 116 and [Marine Cave](http://127.0.0.1:8767/#MarineCave) on Route 105. The atlas has no save clock, so it displays one of Emerald's scripted entrances for each cave at a time. Choose another route from Groudon's or Kyogre's special encounters, then use the direction button to switch between that route's two possible sites. Clicking the entrance opens the legendary chamber. The adjoining rooms are available through the buttons above the map.

[Team Magma](http://127.0.0.1:8767/#MagmaHideout) has eight rooms on Jagged Pass and [Team Aqua](http://127.0.0.1:8767/#AquaHideout) has three in Lilycove. Inside a room, scroll or drag to pan, use the arrow keys to move and pinch or use the zoom buttons to change scale. Emerald’s border tiles extend beyond the room. Enclosed buildings use a shaded copy of their floor where the source uses a blank backdrop. Run `node scripts/test-room-camera.cjs` to check the borders and scrolling. Click a cave mouth, ladder, warp pad or exit tile to follow its connection. Hover to see the destination. The header shows the current room and an Outside button. [Shoal Cave](http://127.0.0.1:8767/#ShoalCave) has a manual tide switch in the location picker and [Artisan Cave](http://127.0.0.1:8767/#ArtisanCave) has both floors. There are seven Shoal Cave layouts across both tides, five at Meteor Falls and four at Granite Cave. [Seafloor Cavern](http://127.0.0.1:8767/#SeafloorCavern) opens from the dive spot immediately south of the Route 128 reef. Run `node scripts/test-sites.cjs` with the map preview running to check doors, navigation and Pokémon links.

### Petalburg Woods

[Open Petalburg Woods](http://127.0.0.1:8767/#PetalburgWoods) or choose it under Landmarks. Emerald places the northern and southern gates 33 tiles apart inside the forest, but only 8 to 12 tiles apart on Route 104. The atlas places the playable forest immediately east of the route and adds three separate trails through the trees. The eastern path still leads to its own clearing. The forest and trails play Petalburg Woods. The rest of Route 104 keeps its own music.

The 48 × 44 layout under Separate maps preserves Emerald’s original borders and shade. Rebuild older caches with `python3 scripts/animation_cache.py /path/to/pokeemerald` to replace the wider capture. Run `node scripts/test-woods.cjs` to check the interior, paths, music, sprites and Pokédex links.

### Abandoned Ship

[Open the Abandoned Ship](http://127.0.0.1:8767/#AbandonedShip) and click the original Route 108 wreck to board. Click doors, stairways and the gangway to navigate. In the middle B1F cabin, dive through the flooded floor, take the underwater passage and surface in the hidden corridor. The atlas lets visitors explore without collecting keys.

Click deep water on Routes 124, 126–128, 134, the eight Marine Cave weather pools and in Sootopolis. Use the underwater openings to explore, click a valid surfacing tile to rise, or use Outside to return to the entry point. The moved Route 126 trenches use the nearest valid underwater tile. Run `node scripts/test-ship.cjs` to check the round trips.


### Pokémon Day Care

[Open the Day Care](http://127.0.0.1:8767/#DayCare) or choose it under Landmarks. The outdoor yard uses Route 117’s music, listed as Route 110 in the soundtrack. The extra space north of the gate is an original layout made from Emerald tiles. The fence goes around a second hut and pond and meets the posts beside Mauville. Hide custom fill restores the original routes.

The four Pokémon on Route 117 keep their original positions. The new yard borrows Azurill from Fallarbor Town, Poochyena from Mt. Chimney and Zigzagoon from Route 109. Each keeps its source movement and has an independent animation state. Run `node scripts/test-day-care.cjs` to check the fence, ponds, guests, selection and music.

### Waterways

With custom fill on, the [Route 119 river](http://127.0.0.1:8767/#Route119) starts in a [high lake north of Fortree](http://127.0.0.1:8767/#NorthRiver). The northern branch drops eight tiles to the sea in a single waterfall adapted from Ever Grande City. The southern branch follows Emerald’s original falls and bridges through Route 119 to Route 118. The [Route 114 pond](http://127.0.0.1:8767/#Route114) opens west and the [Safari Zone pond](http://127.0.0.1:8767/#SafariZone) opens east. The atlas extends the banks with Emerald tiles and replaces six blocking rocks with water and bank tiles. Hide custom fill restores the original maps.

Run `node scripts/test-waterways.cjs` against the local map server to trace the waterways in still mode and through eight wave phases. The check allows water beneath the bridge decks and treats each visible waterfall row as one step down. Both outlets must reach sea level, with no route around the falls at a different height. Run `node scripts/test-ledges.cjs` to check that generated cliffs have space for each tier. These edits affect the regional artwork only. Emerald’s movement data stays unchanged.

### Sootopolis City

[Open Sootopolis City](http://127.0.0.1:8767/#SootopolisCity) or select it under Towns and cities. The 60 × 60 city begins at (544,164) on the stitched grid. The crater extends west and south of Route 126 toward Sky Pillar. Its position leaves the original northern headlands and eastern approach to Routes 124 and 127 intact. Select the crater for Sootopolis music or the surrounding sea for Route 126.

Four of the eight swimmers use new starting positions. Their movement graphs and animations are unchanged. Hide custom fill restores the original Route 126 and swimmer positions. Sootopolis City · Original under Separate maps shows the city alone.

Run `node scripts/test-sootopolis.cjs` against the local server to compare the city and both approaches in still and moving views, verify all 56 swimmer positions on water, and check music, selection and mobile framing.

### Mountains on the map

Open [Mt. Chimney](http://127.0.0.1:8767/#MtChimney), [Jagged Pass](http://127.0.0.1:8767/#JaggedPass) or [Mt. Pyre](http://127.0.0.1:8767/#MtPyre) with custom fill enabled. The maps use Emerald’s original pixels at native scale. The continuous layout is an atlas interpretation. The complete individual maps remain under Separate maps.

The crater sits west of the upper station to clear Route 113. A ridge links the two. Jagged Pass bends east to reach Route 112’s stairs beside Lavaridge. It replaces 72 blocked tree tiles on Route 112. Five actors retain their original placements within the pass. The camper and item at the shortened bend appear only in the complete map.

On Route 122 the summit altar, side graves and part of the exterior fit above the original cave. Open water keeps Route 122’s music. The full mountain exterior and summit do not fit together at this scale. Where alternative story events would overlap in the same cell, the regional view draws one sprite. Run `node scripts/test-mountains.cjs` to check placement, motion, music, selection and the original views.

### Static object layer

Before running the map server, run `python3 scripts/objects.py /path/to/pokeemerald` with the same revision as the map build. It reads map events, graphics tables, sprite sheets and new-game berry assignments from the checkout. The generated index and PNGs stay in the local cache outside Git.

Sprites appear at zoom 0.42 and above. The atlas combines everyday residents and wildlife with selected story moments, including Birch’s rescue on Route 101, Wally outside Mauville Gym and Steven with Kecleon on Route 120. It shows a single occupant per event tile. The exporter checks NPC and Pokémon feet against local collision blocks before applying atlas offsets. It uses scripted stops for the rescue, Mom, Scott, the Route 104 and Lavaridge rivals and the Rustboro scientist. The falling player from Mirage Tower’s collapse is omitted. Four Route 109 trainers and a Route 110 cyclist stand one tile clear of parasols or railings. It omits three alternate Winstrates sharing Victor’s position and two unresolved Southern Island story slots. Hover to inspect names. Variable rivals use May. Static frames use the sheet palettes. The atlas does not simulate save flags, harvesting or random battles.

### Emerald animation preview

Use the same local Emerald checkout for each step. The sprite and movement exporters require Pillow. The tile compiler also requires NumPy. The generated graphics, frame tables and tile locations live in the local cache outside Git.

```sh
python3 scripts/world.py /path/to/pokeemerald
python3 scripts/objects.py /path/to/pokeemerald
python3 scripts/motion.py /path/to/pokeemerald
python3 scripts/check_motion.py /path/to/pokeemerald
python3 scripts/animation_cache.py /path/to/pokeemerald
python3 scripts/pokedex.py /path/to/pokeemerald
python3 scripts/berries.py /path/to/pokeemerald
python3 scripts/weather.py /path/to/pokeemerald
python3 scripts/map_server.py
```

Open **Weather** with V. Use the arrow keys to choose a condition, A to apply it and B to cancel. Regional weather uses the local calendar day for Emerald’s four-day cycles on Routes 119 and 123. The atlas blends weather across map edges and reduces particle density when zoomed out. Weather Crisis alternates every 601 game ticks on the 13 maps with crisis scripts. Settings are per visit. Run `node scripts/test-layers.cjs` against the local server for the browser checks.

Map animations follow your device’s reduced-motion preference. Sprite animation starts at zoom 0.42 and terrain at 0.14. Reduced motion uses a matching still frame on plain ocean tiles and open-water quadrants beside banks where the captured phases differ. Regenerate the local animation cache after updating the compiler. The regional fill reuses the animation assignments of each source tile, including the staggered shoreline updates. Reduced motion keeps the fill visible as a static layer.

The compiler reads the object picture tables, animation commands, directions and delays, then resolves the two layers of each animated tile from local layout blocks, tile indices, flips and palettes. Water and shoreline layers can change on separate ticks. The preview uses a shared terrain clock and independent random seeds for actors. The movement exporter checks solid blocks, elevation changes, one-way edges, warps and occupied positions. Walkers avoid foreground pixels across the width of their feet, including bicycles. Fixed actors behind foliage use the original foreground as a mask. These checks and the reserved routes can shorten walks. It does not simulate player interaction, game flags, encounters or cutscenes.

Lavaridge’s four pool vents and two sand vents use Emerald’s original steam frames on the terrain clock. Open [Lavaridge Town](http://127.0.0.1:8767/#LavaridgeTown) with reduced motion disabled. Run `python3 scripts/audit_animations.py /path/to/pokeemerald` to check tile coverage across the region. The [animation audit](research/animation-audit.md) lists the remaining gaps, including weather and object effects.

Run `node scripts/test-motion.cjs` with Playwright and Chrome against the running preview to verify frame bounds, directions, land and water updates and changes to the reduced-motion preference. Run `node scripts/test-collision-overlays.cjs` to check Boy 2, foreground masks and the ground under the regional routes against the original maps.

### Hoenn habitats

Choose one of 23 views under **Hoenn habitats** in the location picker. Try [the Fallarbor ash fields](http://127.0.0.1:8767/#Habitat-AshnearFallarbor), [Fortree palms](http://127.0.0.1:8767/#Habitat-PalmsbelowFortree), [Mossdeep shelf](http://127.0.0.1:8767/#Habitat-Mossdeepshelf) or [Pacifidlog currents](http://127.0.0.1:8767/#Habitat-Pacifidlogcurrents). The original [forest](http://127.0.0.1:8767/#ForestPilot) and [sea](http://127.0.0.1:8767/#SeaPilot) links still work. Open the [local debug view](http://127.0.0.1:8767/?debug) and press **H** or use **Hide custom map** in the toolbar or Options to hide the custom terrain and habitats together. **Show custom map** restores both.

The new scenery uses Emerald’s tiles, animation tables and sprites. There are 24 extra berry trees and 135 additional Pokémon sightings. Click a Pokémon to open its Pokédex entry. These placements leave the recorded encounter locations and probabilities unchanged. Run `node scripts/test-pilots.cjs` to check animation phases and wildlife paths, and `node scripts/test-habitats.cjs` to compare terrain pixels and camera views.

### Wild Pokémon

The base atlas has 125 wild sightings across 94 species. Look for Plusle and Minun on Route 110, Skitty on Route 116 and Whismur inside Rusturf Tunnel. Each sighting has a fixed starting point. Rare species appear on every visit, regardless of encounter odds or levels.

Each entry in `data/wildlife.json` records a species and its starting tile in local Emerald coordinates. The animation compiler checks the species against `src/data/wild_encounters.json` in the supplied Emerald checkout. It checks land, Surf and fishing encounters separately and uses each Safari Zone section’s own table. Land Pokémon stay in encounter grass, ash, deep sand or designated cave and indoor encounter tiles. Water Pokémon stay on open water. The Mirage Island group can also step onto the grass beside its encounter patch.

Wild Pokémon use Emerald’s overworld sprites and directional frame tables when available. Wingull flaps and Poochyena has a full walking cycle. Pikachu, Zigzagoon, Skitty and Kecleon reuse one pose per direction. The remaining species use their two-frame party icons. All use Emerald’s Azurill wandering routine.

Refresh the local cache with `python3 scripts/animation_cache.py /path/to/pokeemerald`. Run `python3 scripts/test-wildlife.py /path/to/pokeemerald` to verify every reachable tile against Emerald’s encounter flags, other walkers and scripted cave entrances. Run `node scripts/test-collision-overlays.cjs` with the preview open to check the walks and rendered terrain. Reduced motion freezes the Pokémon at their starting tiles.

### Mirage Island

Mirage Island is always visible on Route 130. Choose Mirage Island under Islands and Sky Pillar or open http://127.0.0.1:8767/#MirageIsland. The Route 130 link opens the same island with the same Route 119 music. The layout and shoreline animation come from animation_cache.py. Run `node scripts/test-mirage.cjs` to verify the overview, both links, animated terrain and wandering Pokémon.

The three Wynaut are atlas additions. Emerald has wild encounters on the island but no overworld Wynaut walking sheet. The atlas uses both frames of the original party icon and the wandering Azurill’s movement routine from the Battle Palace corridor. The compiler checks their routes against the island layout and keeps the sprites in the local animation cache. Rebuild with `python3 scripts/animation_cache.py /path/to/pokeemerald` after updating.


### Southern Island

[Open Southern Island](http://127.0.0.1:8767/#SouthernIsland) or choose it under Islands and Sky Pillar. Emerald puts Southern Island at PokéNav cell (12,14), south of Route 133. Both areas use the Abandoned Ship theme.

Latios and Latias circle the pond together in the regional view and the original clearing. Emerald normally sends one of them straight toward the player. The shared flight path is an atlas addition. The three overworld frames, their timing and the two palettes come from Emerald. The local animation compiler checks each frame’s footprint against the pond and surrounding grass. Rebuild the animation cache to see them. Run `node scripts/test-southern-flight.cjs` to check the full loop and sprite controls.

The dock, stairs, sailor, ship and forest clearing come from the two original maps. The atlas joins their two-tile entrances with grass and extends the forest and cliffs to close the island. The [exterior](http://127.0.0.1:8767/#SouthernIsland-1) and [interior](http://127.0.0.1:8767/#SouthernIsland-2) remain available under Separate maps. Run `node scripts/test-southern-island.cjs` to check the joins, animation, selection, music and phone layouts.

### Event islands and Sky Pillar

Open [Birth Island](http://127.0.0.1:8767/#BirthIsland), [Navel Rock](http://127.0.0.1:8767/#NavelRock), [Faraway Island](http://127.0.0.1:8767/#FarawayIsland) or [Sky Pillar](http://127.0.0.1:8767/#SkyPillar). The menu and the buttons above the map let you explore the islands. Deoxys and Ho-Oh appear after their scripted approaches. Mew and Lugia appear at their map positions. These are encounter snapshots. There are no battles, puzzles or ticket checks.

The [Mew Forest](http://127.0.0.1:8767/#MewForest) clearing sits at the north end of Faraway Island. The atlas extends the coast around the original forest and adds a path through the trees where Emerald switches maps. Forest · Mew zooms into the clearing without interrupting the music. Hide custom fill or open the [original forest](http://127.0.0.1:8767/#FarawayIsland_Interior) to see it separately.

Sky Pillar sits at (514,234) facing Route 131. The atlas builds a three-dimensional tower from octagonal sections, using the exterior wall, summit floor and trim from the local Emerald maps. It draws the tower once from a fixed angle. The roof shows the original sleeping Rayquaza sprite. The summit artwork is used only on the regional tower. Old links to `#SkyPillar_Top` open that same view. Hide custom map shows the original exterior. Run `node scripts/test-sky-pillar.cjs` to check the tower, Rayquaza, music and phone layouts.

The atlas places Faraway Island north of Route 124, Birth Island northeast of Mossdeep City and Navel Rock south of Ever Grande City. These three positions are atlas choices. To move them, edit `data/islands.json` and rebuild `data/world.json`. The forest, cliffs and small reef move with the Faraway Island landing. The caps, connecting terrain and shoreline extensions reuse existing tiles. Forty maps, including Petalburg Woods and the Abandoned Ship deck, are built from the supplied local Emerald layouts by `animation_cache.py`. If the source maps change, rerun the animation preview steps too. Emerald leaves Birth Island silent until the encounter. The atlas shows Deoxys and plays “Deoxys’ Appearance” when you select the island. Navel Rock plays “Sevii Islands” outside and “Mt. Moon” at both the summit and the depths. Run `python3 scripts/cache.py` and restart the map server to add these three [FireRed and LeafGreen recordings](https://archive.org/details/pkmn-frlg-soundtrack) to an older cache. They use the loop points in `data/joins.json` and stay separate from the 136-track playback lab. Run `node scripts/test-islands.cjs` to check navigation and audio loops.

### Rendering checks

The renderer groups identical animated 16-pixel tiles into rectangles and prepares a repeating pattern from the original four frame indices. Each quadrant retains its own timing. Partial tiles keep the individual 8-pixel draws. Run `node scripts/test-rendering.cjs` to compare the grouped renderer with separate draws at three points on the animation clock.

### Bag

The existing berries.py build also runs scripts/bag.py. It reads item descriptions, prices, sprite palettes, finditem scripts and hidden background events from the local Emerald source. The Bag is a reference catalogue, including compatibility items. Only mapped pickups appear as location links. Prices are base values, not verified shop stock.

Press G for the Bag, left or right to switch pockets, up or down to browse and / to search across pockets. A follows the action or focuses the list of locations. B goes back.

</details>

[Cloudflare Pages deployment](DEPLOYMENT.md) · [Move Dex notes](MOVE_DEX.md)

## Credits and rights

Built by [Manuel Clavel](https://github.com/manuclavel). Special thanks to the pret contributors and Jaromaru for making it possible to trace how Hoenn fits together.

Love Letter to Hoenn is an independent fan project unaffiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. The public site serves separately cached game assets and recordings. Redistribution permissions remain unverified.

[Full credits](CREDITS.md) · [Asset inventory](ASSETS.md) · [Copyright and reuse](COPYRIGHT.md) · [Software terms](LICENSE)
