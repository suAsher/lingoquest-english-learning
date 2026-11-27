"""Generate dependency-free, antialiased PNG icons matching public/icon.svg."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1] / "public"
COLORS = {
    "green": (39, 99, 81), "mint": (226, 238, 226),
    "fox": (217, 139, 81), "ear": (245, 197, 160),
    "cream": (255, 248, 233), "ink": (41, 71, 59), "gold": (232, 191, 104),
}


def inside_polygon(x, y, points):
    inside = False
    previous = points[-1]
    for current in points:
        x1, y1 = previous
        x2, y2 = current
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
        previous = current
    return inside


def near_line(x, y, points, width):
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        length = (x2 - x1) ** 2 + (y2 - y1) ** 2
        t = max(0, min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length))
        if (x - x1 - t * (x2 - x1)) ** 2 + (y - y1 - t * (y2 - y1)) ** 2 < (width / 2) ** 2:
            return True
    return False


def quadratic(a, b, c):
    return [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0],
             (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]) for t in [i / 20 for i in range(21)]]


FACE = [(146, 275), (145, 138), (236, 194), (276, 194), (367, 138), (366, 275), (322, 355), (256, 385), (190, 355)]
MUZZLE = quadratic((146, 275), (189, 243), (256, 311)) + quadratic((256, 311), (323, 243), (366, 275)) + [(322, 355), (256, 385), (190, 355)]
LEFT_EYE = quadratic((195, 269), (208, 257), (220, 269))
RIGHT_EYE = quadratic((292, 269), (305, 257), (317, 269))
SMILE = quadratic((242, 348), (256, 358), (270, 348))
STAR = [(383, 91), (390, 112), (412, 119), (390, 126), (383, 147), (376, 126), (354, 119), (376, 112)]


def color_at(x, y, maskable):
    color = COLORS["green"]
    # Keep the entire fox inside the central 80% safe zone for maskable icons.
    if maskable:
        x, y = 256 + (x - 256) / .86, 256 + (y - 256) / .86
    if (x - 256) ** 2 + (y - 256) ** 2 < 180 ** 2:
        color = COLORS["mint"]
    if inside_polygon(x, y, FACE):
        color = COLORS["fox"]
    if inside_polygon(x, y, [(165, 176), (168, 248), (211, 207)]) or inside_polygon(x, y, [(347, 176), (344, 248), (301, 207)]):
        color = COLORS["ear"]
    if inside_polygon(x, y, MUZZLE):
        color = COLORS["cream"]
    if inside_polygon(x, y, [(244, 321), (256, 336), (268, 321)]) or near_line(x, y, LEFT_EYE, 11) or near_line(x, y, RIGHT_EYE, 11) or near_line(x, y, SMILE, 6):
        color = COLORS["ink"]
    if inside_polygon(x, y, STAR):
        color = COLORS["gold"]
    return color


def png_chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)


def write_icon(size, filename, maskable=False):
    pixels = bytearray()
    # Four subpixel samples keep small icons clean without a graphics dependency.
    for py in range(size):
        pixels.append(0)
        for px in range(size):
            samples = [color_at((px + sx) * 512 / size, (py + sy) * 512 / size, maskable)
                       for sx, sy in [(0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)]]
            pixels.extend(round(sum(sample[channel] for sample in samples) / 4) for channel in range(3))
    data = b"\x89PNG\r\n\x1a\n"
    data += png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    data += png_chunk(b"IDAT", zlib.compress(bytes(pixels), 9))
    data += png_chunk(b"IEND", b"")
    (ROOT / filename).write_bytes(data)


if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    write_icon(192, "icon-192.png")
    write_icon(512, "icon-512.png")
    write_icon(512, "icon-maskable.png", True)
    print("Generated 192px, 512px, and maskable app icons.")
