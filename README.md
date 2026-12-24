# Love Letter to Hoenn

An interactive map of Hoenn with music from Pokémon Ruby, Sapphire and Emerald.

**[Explore the map](https://lovelettertohoenn.pages.dev/) · [Music Library](https://lovelettertohoenn.pages.dev/library/)**

I grew up playing Pokémon Emerald and wanted to build something that would let me explore the region again and listen to the music associated with each location.

The original idea was pretty simple. Click on a town and hear its soundtrack. It got a little out of hand.

| Littleroot Town | Fortree City |
| --- | --- |
| [![Littleroot Town in the atlas, with the map controls and music player](docs/screenshots/littleroot.png)](https://lovelettertohoenn.pages.dev/#LittlerootTown) | [![Fortree tree houses connected by rope bridges](docs/screenshots/fortree.png)](https://lovelettertohoenn.pages.dev/#FortreeCity) |
| **Sootopolis City** | **National Pokédex** |
| [![Sootopolis lake during the Story Event](docs/screenshots/sootopolis.png)](https://lovelettertohoenn.pages.dev/#SootopolisCity) | [![National Pokédex entry for Ralts](docs/screenshots/ralts.png)](https://lovelettertohoenn.pages.dev/#pokedex/280/info) |

## How I built it

I have no formal background in software engineering. I built this project with the help of OpenAI Codex, using the [Pokémon Emerald decompilation](https://github.com/pret/pokeemerald) as the main reference for how the original game works.

The map started with Littleroot Town, Route 101, Oldale Town, Route 102 and Petalburg City. I eventually stitched together 49 maps using the game's original connection data and filled the gaps between them using Emerald's tilesets and the PokéNav as a geographic reference.

One of the more interesting challenges was getting the music to loop the way it does in the game. I used the original music sequences to calculate approximate loop points and matched them against the soundtrack recordings.

Since then, I've added animated NPCs, wild Pokémon, building interiors, weather effects, trainer teams, a Pokédex, a Berry Dex and a playable Pokéblock Blender.

## Tech

- HTML, CSS and JavaScript
- Canvas 2D for rendering
- Web Audio API for playback
- Python for asset processing and data extraction
- Cloudflare Pages for hosting

The site is built locally and deployed through Wrangler. More details in [DEVELOPMENT.md](DEVELOPMENT.md).

## Credits

Special thanks to the contributors to pret/pokeemerald, Jaromaru, VGMaps and everyone who has documented these games over the years.

[Full credits](CREDITS.md) · [Copyright](COPYRIGHT.md)
