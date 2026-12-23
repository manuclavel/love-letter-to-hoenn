"""Package the public map and music library for Cloudflare Pages Direct Upload."""
import argparse
from pathlib import Path
import tempfile
from zipfile import ZipFile, ZIP_STORED

from cache import cache
from export_preview import export_site
from pages_audio import pages_audio, PAGES_LIMIT

DIST = Path('dist/pages')


def package():
    DIST.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        folder = Path(tmp)/'site'
        recordings = export_site(folder)
        for name in recordings:
            (folder/name).write_bytes(pages_audio(cache/name))
        (folder/'_headers').write_text(
            '/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n'
            '/*.flac\n  Content-Type: audio/flac\n'
        )
        (folder/'404.html').write_text('<!doctype html><title>Not found</title>Page not found.')
        files = sorted(f for f in folder.rglob('*') if f.is_file())
        if len(files) > 1000 or any(f.stat().st_size > PAGES_LIMIT for f in files):
            raise ValueError('Pages Direct Upload limits exceeded')
        archive = Path(tmp)/'hoenn.zip'
        with ZipFile(archive, 'w', compression=ZIP_STORED) as out:
            for path in files:
                out.write(path, path.relative_to(folder))
        archive.replace(DIST/archive.name)
        print(f'{DIST/archive.name} contains {len(files)} public files.')


if __name__ == '__main__':
    argparse.ArgumentParser(description=__doc__).parse_args()
    package()
