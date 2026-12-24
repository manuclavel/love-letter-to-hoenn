# Public Cloudflare Pages build

The [map](https://lovelettertohoenn.pages.dev/) and [library](https://lovelettertohoenn.pages.dev/library/) share one Cloudflare Pages Direct Upload project. Git pushes leave the live site unchanged.

## Build locally

From the repository root, follow the [README](README.md) to prepare the map, interface, Pokédex, sprite and audio caches. Then run the exporter.

```sh
python3 scripts/export_pages.py
```

The exporter verifies the recordings and creates `dist/pages/site/`. For oversized FLACs it strips cover art and padding from the exported copy, preserving the audio frames. It leaves the original files untouched.

## Publish

Run from the repository root with Wrangler authenticated to the Cloudflare account that owns the existing project.

```sh
npx wrangler@4 pages deploy dist/pages/site --project-name lovelettertohoenn --branch main
```

Upload only the generated site directory. The old dashboard ZIP workflow has a 1,000-file limit. Wrangler supports 20,000 files with a 25 MiB maximum per asset. Verify the map, music library and a Pokédex entry at https://lovelettertohoenn.pages.dev/ after deployment.

The deployed site gives visitors direct access to the exported assets, including artwork and audio. Keep generated archives, game assets and recordings out of Git. Redistribution permissions remain unverified.

## Public bug reports

The Pages build includes an [advanced-mode Worker](https://developers.cloudflare.com/pages/functions/advanced-mode/) and a routes file for /api/bugs*. Set these **production** bindings on the lovelettertohoenn Pages project before deploying.

1. Create a Workers KV namespace for public screenshots and bind it as `BUG_IMAGES`. Images remain until manually deleted. To remove an image, delete its UUID.jpg key from KV and remove the corresponding issue link. Public copies may persist.
2. Create a Turnstile widget for lovelettertohoenn.pages.dev. Set `TURNSTILE_SITE_KEY` as a variable and `TURNSTILE_SECRET` as an encrypted secret.
3. Set `GITHUB_TOKEN` as an encrypted secret. Use a fine-grained token scoped to manuclavel/love-letter-to-hoenn with Issues read/write. The account that owns this token appears as the author of public issues. Prefer a dedicated account. Never place tokens in a ZIP or client script.
4. Rebuild and publish the directory. GET /api/bugs should return a nonempty public siteKey. Review a draft and confirm that the verification widget appears. Only submit if you intend to publish a real public issue.

The local static server supports drafting and review only. Run `node scripts/test-bug-reports.cjs` with the local map server and Playwright installed to simulate publication without creating an issue. The optional screenshot is re-encoded as JPEG by the browser. Pin previews stay local. The Worker publishes the category, description, optional location and screenshot link. The category prefixes the issue title and the issue receives the bug label.
