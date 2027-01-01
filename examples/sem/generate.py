"""Generate two grayscale SEM phantoms with filter-free PNG scanlines."""
import json
from pathlib import Path
from struct import pack
from zlib import compress, crc32

ROOT = Path(__file__).resolve().parent


def chunk(kind, data):
    return pack(">I", len(data)) + kind + data + pack(">I", crc32(kind + data))


def phantom(name, w, h, cx, top, scale, depth, upper, lower, side, floor):
    bottom = top + depth
    left, right = cx - scale // 2, cx + scale // 2
    bar = top - 3 * scale // 10

    def pixel(x, y):
        if (left <= x <= right and abs(y-bar) <= 1 or
                min(abs(x-left), abs(x-right)) <= 1 and abs(y-bar) <= 8):
            return 255
        if y < top:
            return 20
        half = (upper if y < top + 3 * scale // 4 else lower) // 2
        if y >= bottom or not cx-half <= x < cx+half:
            return 110
        if y >= bottom-floor or not cx-half+side <= x < cx+half-side:
            return 230
        return 74

    scanlines = b"".join(b"\x00" + bytes(pixel(x, y) for x in range(w)) for y in range(h))
    header = pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", compress(scanlines)) + chunk(b"IEND", b"")
    (ROOT / f"{name}.png").write_bytes(png)
    y1, y2, y3 = [top + scale * part // 16 for part in (6, 18, 9)]
    return dict(width=w, height=h, pxPerUm=scale, anchors=[[left, bar], [right, bar]], lines=[
        ["D1", "Trench Depth", cx, top, cx, bottom],
        ["W1", "Top CD", cx-upper//2, y1, cx+upper//2, y1],
        ["W2", "Bottom CD", cx-lower//2, y2, cx+lower//2, y2],
        ["T1", "Sidewall Oxide", cx-upper//2, y3, cx-upper//2+side, y3],
        ["T2", "Bottom Oxide", cx, bottom-floor, cx, bottom],
    ])


if __name__ == "__main__":
    truth = dict(
        a=phantom("a", 640, 480, 285, 100, 160, 240, 200, 160, 20, 24),
        b=phantom("b", 880, 680, 486, 150, 240, 364, 306, 236, 32, 34),
    )
    (ROOT / "truth.json").write_text(json.dumps(truth, indent=2) + "\n", encoding="utf8", newline="\n")
