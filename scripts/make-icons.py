"""Draws the Home Screen icons: the favicon's two uneven bars, white on black."""
import struct, zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'icons'
BARS = [(3, 5, 13, 7), (3, 9, 8, 11)]  # x0, y0, x1, y1 on a 16-unit grid

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

for size in (180, 192, 512):
    rows = [bytearray(size) for _ in range(size)]
    for bar in BARS:
        x0, y0, x1, y1 = (round(v * size / 16) for v in bar)
        for y in range(y0, y1):
            rows[y][x0:x1] = b'\xff' * (x1 - x0)
    raw = b''.join(b'\0' + bytes(r) for r in rows)
    png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 0, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    (OUT / f'icon-{size}.png').write_bytes(png)
