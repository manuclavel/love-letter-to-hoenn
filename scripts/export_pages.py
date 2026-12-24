"""Package the public map and music library for Cloudflare Pages via Wrangler."""
import argparse
from pathlib import Path
import tempfile


from cache import cache
from export_site import export_site
from pages_audio import pages_audio, PAGES_LIMIT

DIST = Path('dist/pages')


def package():
    DIST.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        folder = Path(tmp)/'site'
        recordings = export_site(folder)
        (folder/'_worker.js').write_bytes(Path('worker/bugs.mjs').read_bytes())
        (folder/'_routes.json').write_text('{"version":1,"include":["/api/bugs*"],"exclude":[]}')
        for name in recordings:
            (folder/name).write_bytes(pages_audio(cache/name))
        (folder/'_headers').write_text(
            '/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n'
            '/*.flac\n  Content-Type: audio/flac\n'
        )
        (folder/'404.html').write_text('<!doctype html><title>Not found</title>Page not found.')
        files = sorted(f for f in folder.rglob('*') if f.is_file())
        largest = max(f.stat().st_size for f in files)
        if len(files) > 20_000 or largest > PAGES_LIMIT:
            raise ValueError('Wrangler Pages limit exceeded (20,000 files, 25 MiB per file)')
        target = DIST/'site'
        if target.exists():
            target.rename(Path(tmp)/'previous')
        folder.rename(target)
        print(f'{target} contains {len(files)} files. Largest file: {largest:,} bytes.')


if __name__ == '__main__':
    argparse.ArgumentParser(description=__doc__).parse_args()
    package()
