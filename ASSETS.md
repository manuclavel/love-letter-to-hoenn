# Asset sources and publication audit

**Baseline** [c797e51](https://github.com/manuclavel/love-letter-to-hoenn/commit/c797e51). The Git repository and public website contain different material. A clean Git scan cannot establish that the website is cleared for publication.

## In the public repository

| Paths | What the audit found | Rights review |
| --- | --- | --- |
| [assets/Hoenn.png](assets/Hoenn.png) | Early southwest sketches. [map.py](scripts/map.py) draws the study procedurally. | Project sketch based on Hoenn. No grant for underlying game material. |
| [Study 1](research/map-studies/1.png), [2](research/map-studies/2.png), [3](research/map-studies/3.png) | Regional, illustrated and overworld concept images. | Exact source artwork and reuse terms unresolved. Review before republishing. |
| [src/moves.css](src/moves.css) | Embedded PNG in `--indicator`. The source comment identifies Emerald’s `graphics/interface/scroll_indicator.png`. | Game graphic. Redistribution permission unverified. |
| [src/emerald.css](src/emerald.css) | Embedded stripe PNG in `--menu-stripes`. | Exact origin unverified. Review separately from the CSS code. |
| [data](data/) and [research](research/) | Track metadata, checksums, timings, game identifiers, map coordinates, movement graphs and encounter placements. | Mixed research and game-derived data. No blanket licence for source material. |

The PNGs and inline images remain in the repository. No files or historical commits were removed. Moving an asset out of the current branch would leave earlier versions accessible.

## Built separately and served by the site

Redistribution permission remains unverified for the third-party components below. The local cache sits outside Git. The [site exporter](scripts/export_site.py) selects files and the [Pages packager](scripts/export_pages.py) writes the public build to `dist/pages/site/`.

| Public content | Source and processing |
| --- | --- |
| Maps and terrain | [VGMaps captures](scripts/fetch_maps.py) and [Emerald layouts](scripts/atlas_maps.py). The site stitches them together and adds custom fill using game tiles. |
| Sprites, animations, weather and menus | The local Emerald checkout supplies art and timing data. See [animation compiler](scripts/animation_cache.py), [weather](scripts/weather.py), [fonts](scripts/emerald_fonts.py) and [interface assets](scripts/interface_assets.py). Some generated data contains embedded graphics or sounds. |
| Pokédex, cries, moves, items and berries | Game text, illustrations, statistics and audio samples. The [Pokédex builder](scripts/pokedex.py) packs cries into binary files. See [Dex export list](scripts/dex_assets.py). |
| Soundtrack | [Recording cache](scripts/cache.py) selects 136 Ruby/Sapphire/Emerald recordings and three FireRed/LeafGreen cues. The site serves FLAC files directly. The [loop points](data/joins.json) and file checksums are separate from the recordings. |

## Audit scope and maintenance

The remote advertised only `main` among branch, tag and pull-request head refs. Its tip matched the full local checkout. The scan covered 67 commits, 518 distinct reachable file blobs and 153 tracked paths at the tip. It checked historical filenames, binary content, common media signatures, Git LFS pointers and long encoded strings. Four binary PNGs and two CSS paths with inline PNGs were identified. No standalone ROM, MIDI, soundtrack, cry pack or sprite sheet was found in the scanned history.

This was a file and provenance review. It cannot rule out copied text or code, unusual encodings, unreachable commits, forks, release attachments or older deployments. It excludes uncommitted edits. The build inventory describes the publishing pipeline, not a byte-by-byte audit of every live URL.

For future additions, record the source, creator, changes, publication location and evidence of permission. Mark unknowns explicitly. Before release, inspect both the Git diff and the generated build, including inline assets. See [credits](CREDITS.md) and [reuse terms](COPYRIGHT.md).
