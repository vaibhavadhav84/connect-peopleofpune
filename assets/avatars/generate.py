"""Original pixel portraits for the People of Pune avatar catalogue."""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "apps/web/public/avatars"
PATTERN = (
    "................", "................", "......hhhh......", "....hhhhhhhh....",
    "....hhsssshh....", "....hssssssh....", "....ssessess....",
    ".....ssssss.....", "......smms......", "......ssss......",
    ".....tsssst.....", "...tttttttttt...", "..tttttttttttt..",
    ".tttttttttttttt.", "tttttttttttttttt", "tttttttttttttttt",
)
PALETTES = {
    "banyan": ("d6dfc5", "25332d", "af7552", "202e29", "7c483d", "356752"),
    "marigold": ("f5dfa8", "41322d", "9b694f", "30221e", "77463b", "b55035"),
    "monsoon": ("d6e5eb", "34374b", "c88d69", "382e38", "95594e", "4e6282"),
}

def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

OUT.mkdir(exist_ok=True, parents=True)
for name, colors in PALETTES.items():
    palette = dict(zip(".hsemt", map(bytes.fromhex, colors)))
    rows = [(b"\0" + b"".join(palette[p] * 8 for p in row)) * 8 for row in PATTERN]
    header = struct.pack(">IIBBBBB", 128, 128, 8, 2, 0, 0, 0)
    (OUT / (name + ".png")).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(b"".join(rows))) + chunk(b"IEND", b""))
