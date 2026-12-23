"""Fit verified local FLACs into Cloudflare Pages' per-file limit."""
from pathlib import Path

PAGES_LIMIT = 25 * 1024 * 1024


def pages_audio(path: Path) -> bytes:
    """Return upload bytes. Never edit the original or re-encode audio frames."""
    data = path.read_bytes()
    if len(data) <= PAGES_LIMIT:
        return data

    # FLAC metadata starts with STREAMINFO. Every block has a last-block bit,
    # a seven-bit type and a three-byte big-endian payload length.
    if not data.startswith(b'fLaC'):
        raise ValueError(f'Expected native FLAC in {path.name}')
    header = bytearray(data[:4])
    pos = 4
    while True:
        if pos + 4 > len(data):
            raise ValueError(f'Truncated FLAC metadata in {path.name}')
        tag = data[pos]
        kind = tag & 0x7f
        size = int.from_bytes(data[pos+1:pos+4], 'big')
        end = pos + 4 + size
        if pos == 4 and (kind != 0 or size != 34):
            raise ValueError(f'Invalid STREAMINFO in {path.name}')
        if end > len(data) or kind == 127 or (kind == 0 and pos != 4):
            raise ValueError(f'Invalid FLAC metadata in {path.name}')
        if kind not in (1, 6):  # Omit only PADDING and PICTURE.
            last = len(header)
            header.extend(data[pos:end])
        pos = end
        if tag & 0x80:
            break

    if data[pos:pos+2] not in (b'\xff\xf8', b'\xff\xf9'):
        raise ValueError(f'Missing first FLAC frame in {path.name}')
    if len(header) + len(data) - pos > PAGES_LIMIT:
        raise ValueError(f'{path.name} still exceeds 25 MiB without art and padding')
    header[last] |= 0x80
    return bytes(header) + data[pos:]
