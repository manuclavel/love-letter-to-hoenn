# Love Letter to Hoenn

An interactive map of Hoenn that plays the music from Pokémon Ruby, Sapphire and Emerald as you explore. I built it around a question I had about the games I grew up playing. How many different places in Hoenn share the same music?

[**Explore Hoenn**](https://lovelettertohoenn.pages.dev/) · [Open the Music Library](https://lovelettertohoenn.pages.dev/library/)

## Screenshots

Click a screenshot to open that location or Pokédex entry. In Sootopolis, select **Story Event** to see the scene pictured below.

| Littleroot Town | Fortree City |
| --- | --- |
| [![Littleroot Town in the atlas, with the map controls and music player](docs/screenshots/littleroot.png)](https://lovelettertohoenn.pages.dev/#LittlerootTown) | [![Fortree tree houses connected by rope bridges](docs/screenshots/fortree.png)](https://lovelettertohoenn.pages.dev/#FortreeCity) |
| **Sootopolis City** | **National Pokédex** |
| [![Sootopolis lake during the Story Event](docs/screenshots/sootopolis.png)](https://lovelettertohoenn.pages.dev/#SootopolisCity) | [![National Pokédex entry for Ralts](docs/screenshots/ralts.png)](https://lovelettertohoenn.pages.dev/#pokedex/280/info) |

Choose a town or route to start the music. Drag to pan, scroll or pinch to zoom, and click a building to look inside. You can also click a trainer to see their team or a wild Pokémon to open its Pokédex entry.

## How I built it

**Map.** I started in Littleroot and used Emerald’s map connections to stitch together 49 maps. The game tells you where each route meets the next, but it leaves gaps between the places you can visit. I used the PokéNav as a guide to fill those gaps with forests, cliffs and coastline. Choose **Hide custom map** to compare the two versions.

**Music.** The first stretch from Littleroot to Petalburg covers five locations but only needs four tracks. Routes 101 and 102 share a theme. I matched each location to a recording, then used timing data from the games to find where the music should repeat. You can hear the transition yourself with **Test loop** in the Music Library.

**Animation.** I used Emerald’s sprite sheets and timing data to animate the water, flowers and characters. In Sootopolis, I combined several parts of the original encounter into one continuous scene so you can pan around the lake while Groudon and Kyogre clash.

## Hosting

GitHub holds the source code and research. I build the site locally using a separate collection of game assets and recordings, then upload it to Cloudflare Pages with Wrangler. Pushing a commit to GitHub leaves the live site unchanged.

[Development guide](DEVELOPMENT.md) · [Deployment instructions](DEPLOYMENT.md)

## Credits and rights

Built by [Manuel Clavel](https://github.com/manuclavel). Special thanks to the pret contributors and Jaromaru for making it possible to trace how Hoenn fits together.

Love Letter to Hoenn is an independent fan project unaffiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. The public site serves separately cached game assets and recordings. Redistribution permissions remain unverified.

[Full credits](CREDITS.md) · [Asset inventory](ASSETS.md) · [Copyright and reuse](COPYRIGHT.md) · [Software terms](LICENSE)
