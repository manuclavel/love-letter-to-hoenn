# Public Cloudflare Pages build

The [map](https://lovelettertohoenn.pages.dev/) and [library](https://lovelettertohoenn.pages.dev/library/) share one Cloudflare Pages Direct Upload project. Git pushes leave the live site unchanged.

## Build locally

From the repository root, follow the [README](README.md) to prepare the map, interface, Pokédex, sprite and audio caches. Then run the exporter.

```sh
python3 scripts/export_pages.py
```

The exporter verifies the recordings and creates `dist/pages/hoenn.zip`. For oversized FLACs it strips cover art and padding from the exported copy, preserving the audio frames. It leaves the original files untouched.

## Publish

Create a production deployment for `lovelettertohoenn` in Cloudflare Pages. Upload `dist/pages/hoenn.zip` and check that all files have uploaded before choosing **Save and deploy**. While signed out, check playback on the map and in the library, then try a Pokédex location link.

The deployed site gives visitors direct access to every file in the ZIP, including artwork and audio. Keep generated archives, game assets and recordings out of Git. Redistribution permissions remain unverified.
