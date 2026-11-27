"""Render original narrated LingoQuest portrait animations, without remote assets.

Requires Python Pillow/numpy, macOS `say`, and an FFmpeg binary. Install the
optional imageio-ffmpeg helper outside this repository, then pass --ffmpeg or
set PYTHONPATH so imageio_ffmpeg is importable. Default output is public/media/.
The app supplies switchable bilingual captions; these clips contain scene art
and locally synthesized dialogue only.
"""

import argparse
import hashlib
import re
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
WIDTH, HEIGHT, FPS, DURATION = 540, 960, 24, 18
VOICES = ["Samantha", "Daniel", "Samantha"]
ANTIALIAS = 2
RENDERER_REVISION = "themed-audio-fit-v2"
ART_KEYS = {"coffee", "plans", "help", "greetings", "food", "directions", "home", "office", "study", "shop", "clinic", "calendar", "museum", "map"}
PALETTES = {
    "pine": ("#102F2D", "#315D50", "#E3C693", "#789A7C"),
    "lavender": ("#29263D", "#5B566C", "#E1C9A1", "#9D9A82"),
    "blue": ("#142D42", "#486B7C", "#E0C993", "#789998"),
    "clay": ("#3D2F2D", "#84635A", "#E9C997", "#8C9C7A"),
    "umber": ("#33291E", "#725C42", "#E2C18A", "#A4AE7C"),
    "teal": ("#153D40", "#487A76", "#E5D1A4", "#9CAE80"),
}


def validate_manifest(clips):
    if not isinstance(clips, list) or not clips or len(clips) > 500:
        raise ValueError("A media manifest must contain 1–500 clips.")
    seen = set()
    for clip in clips:
        if not isinstance(clip, dict) or not isinstance(clip.get("id"), str) or not re.fullmatch(r"[a-z][a-z0-9-]{0,79}", clip["id"]):
            raise ValueError("Media IDs must be safe lowercase names.")
        if clip["id"] in seen:
            raise ValueError("Duplicate media ID: " + clip["id"])
        seen.add(clip["id"])
        if clip.get("palette") not in PALETTES or clip.get("art", clip["id"]) not in ART_KEYS:
            raise ValueError("Unknown media palette or scene: " + clip["id"])
        lines = clip.get("lines")
        if not isinstance(lines, list) or len(lines) != 3 or any(not isinstance(line, str) or not line.strip() or len(line) > 240 for line in lines):
            raise ValueError("Each clip requires exactly three nonempty dialogue turns.")
    return clips


def audio_speed(duration):
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("Invalid narration duration.")
    speed = max(1.0, duration / 5.4)
    if speed > 1.35:
        raise ValueError(f"Narration is too long ({duration:.2f}s). Shorten the script instead of clipping words.")
    return speed


def audio_duration(path):
    result = subprocess.run(["afinfo", str(path)], capture_output=True, text=True, check=True)
    found = re.search(r"estimated duration:\s*([0-9.]+) sec", result.stdout)
    if not found:
        raise ValueError("Could not measure narration: " + str(path))
    return float(found.group(1))


def receipt_path(clip, output):
    scope = hashlib.sha256(str(output.resolve()).encode()).hexdigest()[:16]
    return Path(tempfile.gettempdir()) / "lingoquest-media-cache" / scope / (clip["id"] + ".json")


def fingerprint(clip):
    source = Path(__file__).read_bytes()
    return hashlib.sha256(json.dumps(clip, sort_keys=True).encode() + source).hexdigest()


def is_current(clip, output):
    if not all((output / (clip["id"] + suffix)).is_file() for suffix in (".mp4", ".jpg")):
        return False
    try:
        return json.loads(receipt_path(clip, output).read_text())["fingerprint"] == fingerprint(clip)
    except (OSError, KeyError, ValueError):
        return False


def write_receipt(clip, output):
    path = receipt_path(clip, output)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"fingerprint": fingerprint(clip), "id": clip["id"]}))


def rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))


def font(size):
    candidates = ["/System/Library/Fonts/Supplemental/Arial.ttf",
                  "/System/Library/Fonts/Helvetica.ttc"]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def rounded(draw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(tuple(int(v) for v in box), radius=radius,
                           fill=fill, outline=outline, width=width)


class SmoothDraw:
    """Draw at twice the output size so geometric art retains soft clean edges."""

    def __init__(self, image):
        self.draw = ImageDraw.Draw(image)
        self.scale = image.width / WIDTH

    def coordinates(self, value):
        if isinstance(value, (tuple, list)):
            return tuple(self.coordinates(item) for item in value)
        return value * self.scale

    def __getattr__(self, method):
        def call(coordinates, *args, **kwargs):
            for key in ("width", "radius"):
                if key in kwargs:
                    kwargs[key] = int(kwargs[key] * self.scale)
            if method == "text" and "font" in kwargs:
                original = kwargs["font"]
                if hasattr(original, "font_variant"):
                    kwargs["font"] = original.font_variant(size=int(original.size * self.scale))
            return getattr(self.draw, method)(self.coordinates(coordinates), *args, **kwargs)
        return call


def background(palette):
    dark, light, _, _ = PALETTES[palette]
    top, bottom = np.array(rgb(dark)), np.array(rgb(light))
    canvas_width, canvas_height = WIDTH * ANTIALIAS, HEIGHT * ANTIALIAS
    y = np.linspace(0, 1, canvas_height)[:, None, None]
    gradient = np.broadcast_to(top * (1 - y * .55) + bottom * y * .55,
                               (canvas_height, canvas_width, 3)).copy()
    noise = np.random.default_rng(42).normal(0, .65, (canvas_height, canvas_width, 1))
    image = Image.fromarray(np.clip(gradient + noise, 0, 255).astype("uint8")).convert("RGBA")
    glow = Image.new("RGBA", image.size)
    SmoothDraw(glow).ellipse((70, 100, 520, 700), fill=(*rgb(light), 115))
    glow = glow.filter(ImageFilter.GaussianBlur(85 * ANTIALIAS))
    image = Image.alpha_composite(image, glow)
    decor = SmoothDraw(image)
    decor.arc((45, 160, 495, 615), 190, 350, fill=(*rgb(light), 85), width=1)
    decor.line((47, 710, 493, 710), fill=(*rgb(light), 100), width=1)
    return image


def plant(draw, x, y, scale, leaf):
    brown = "#86725D"
    draw.line((x, y, x + 2, y - 105 * scale), fill=brown, width=max(2, int(4 * scale)))
    for n in range(4):
        h = y - (24 + n * 22) * scale
        side = 1 if n % 2 else -1
        draw.line((x, h, x + side * 25 * scale, h - 16 * scale), fill=brown, width=2)
        box = sorted([x + side * 14 * scale, x + side * 45 * scale])
        draw.ellipse((box[0], h - 35 * scale, box[1], h - 10 * scale), fill=leaf)
    rounded(draw, (x - 22 * scale, y - 9 * scale, x + 24 * scale, y + 25 * scale),
            int(8 * scale), "#B59B77")


def person(draw, x, y, shirt, skin="#D4A37B", scale=1, facing=1):
    # Original rounded character silhouette; no third-party illustration assets.
    r = 23 * scale
    draw.ellipse((x - r, y - r, x + r, y + r), fill=skin)
    draw.pieslice((x - r - 1, y - r - 5, x + r + 1, y + r - 3), 180, 355, fill="#403A35")
    rounded(draw, (x - 36 * scale, y + 23 * scale, x + 35 * scale, y + 120 * scale),
            int(26 * scale), shirt)
    draw.line((x - 15 * scale, y + 110 * scale, x - 20 * scale, y + 178 * scale),
              fill="#273B3B", width=max(4, int(17 * scale)))
    draw.line((x + 17 * scale, y + 110 * scale, x + 25 * scale, y + 178 * scale),
              fill="#273B3B", width=max(4, int(17 * scale)))
    eye_x = x + facing * 9 * scale
    draw.ellipse((eye_x - 2 * scale, y - 1 * scale, eye_x + 2 * scale, y + 3 * scale), fill="#4F4438")
    draw.arc((x + facing * 7 * scale - 5 * scale, y + 4 * scale,
              x + facing * 7 * scale + 5 * scale, y + 12 * scale), 10, 140,
             fill="#866650", width=max(1, int(2 * scale)))


def cup(draw, x, y, size, color="#EEE4D0"):
    draw.ellipse((x - size * .65, y + size * .75, x + size * .8, y + size * 1.03), fill="#756F4D")
    draw.arc((x + size * .55, y + size * .12, x + size * 1.02, y + size * .65), 260, 100,
             fill=color, width=max(4, int(size * .1)))
    rounded(draw, (x - size * .55, y, x + size * .6, y + size * .8), int(size * .18), color)
    draw.ellipse((x - size * .55, y - size * .13, x + size * .6, y + size * .14), fill="#D7C9AE")
    draw.ellipse((x - size * .46, y - size * .09, x + size * .51, y + size * .09), fill="#624938")
    draw.arc((x - size * .17, y - size * .07, x + size * .23, y + size * .06), 0, 350,
             fill="#D1AA72", width=max(1, int(size * .02)))


def cafe_art(draw, clip, palette):
    dark, light, cream, leaf = PALETTES[palette]
    rounded(draw, (77, 210, 462, 625), 155, "#0B2426", light, 2)
    rounded(draw, (95, 228, 444, 600), 142, "#6F8C7A")
    draw.ellipse((292, 265, 394, 367), fill="#D7C18C")
    draw.polygon([(95, 500), (155, 395), (215, 477), (281, 375), (349, 490), (444, 420), (444, 600), (95, 600)], fill="#456757")
    draw.line((270, 228, 270, 597), fill="#32564D", width=9)
    draw.line((96, 422, 442, 422), fill="#32564D", width=8)
    draw.rectangle((42, 590, 496, 681), fill="#9C7D55")
    draw.rectangle((42, 590, 496, 605), fill="#C4AA7A")
    draw.ellipse((110, 617, 404, 662), fill="#B39266")
    cup(draw, 264, 494, 118, cream)
    plant(draw, 105, 578, .8, leaf)
    draw.line((455, 235, 455, 369), fill="#BCA178", width=2)
    draw.polygon([(424, 373), (485, 373), (474, 346), (438, 346)], fill="#D2B67D")
    draw.arc((424, 365, 485, 386), 0, 180, fill=cream, width=3)


def walk_art(draw, clip, palette):
    dark, light, cream, leaf = PALETTES[palette]
    draw.ellipse((104, 211, 433, 542), outline=light, width=2)
    draw.ellipse((331, 253, 402, 324), fill=cream)
    draw.polygon([(43, 578), (90, 465), (149, 510), (207, 436), (297, 530), (384, 442), (506, 548), (506, 659), (43, 659)], fill="#4F6960")
    draw.polygon([(195, 673), (229, 517), (272, 501), (338, 673)], fill="#A3A383")
    for x, y, s in [(87, 497, .8), (431, 473, 1.0), (166, 423, .6)]:
        draw.line((x, y, x, y + 108 * s), fill="#736D51", width=5)
        draw.ellipse((x - 43 * s, y - 85 * s, x + 43 * s, y + 22 * s), fill=leaf)
    person(draw, 233, 423, "#CFAD7E", scale=.88, facing=1)
    person(draw, 326, 442, "#7F9B9C", scale=.8, facing=-1)


def travel_art(draw, clip, palette):
    dark, light, cream, leaf = PALETTES[palette]
    rounded(draw, (70, 240, 468, 597), 95, "#254F5B", light, 2)
    for x, h in [(87, 380), (139, 330), (199, 352), (284, 294), (371, 345)]:
        rounded(draw, (x, h, x + 58, 590), 5, "#486C72")
        for wy in range(h + 22, 550, 38):
            draw.rectangle((x + 13, wy, x + 22, wy + 14), fill="#B8C8AF")
            draw.rectangle((x + 34, wy, x + 43, wy + 14), fill="#9EBAA5")
    draw.rectangle((53, 590, 491, 675), fill="#7A8C80")
    draw.polygon([(250, 591), (289, 591), (323, 675), (220, 675)], fill="#D8CEAA")
    draw.line((118, 342, 118, 594), fill="#D0C29B", width=6)
    rounded(draw, (84, 343, 234, 381), 6, cream)
    draw.text((101, 355), "STATION", font=font(15), fill="#49605A")
    draw.polygon([(209, 353), (220, 362), (209, 371)], fill="#5F7767")
    if clip == "help":
        person(draw, 337, 440, "#DBBC87", scale=.9, facing=-1)
        person(draw, 255, 462, "#91AAA2", scale=.78, facing=1)
    else:
        rounded(draw, (299, 401, 399, 576), 28, "#DFD8B8")
        rounded(draw, (307, 421, 391, 490), 15, "#36595E")
        draw.rectangle((343, 425, 347, 488), fill="#E4D8B9")
        draw.ellipse((315, 536, 331, 552), fill="#B99964")
        draw.ellipse((369, 536, 385, 552), fill="#B99964")
        draw.line((314, 584, 299, 621), fill="#B5B89A", width=5)
        draw.line((383, 584, 402, 621), fill="#B5B89A", width=5)


def social_art(draw, clip, palette):
    dark, light, cream, leaf = PALETTES[palette]
    rounded(draw, (72, 217, 466, 629), 160, "#A9927B", light, 2)
    draw.ellipse((286, 252, 384, 350), fill="#E7CC92")
    draw.polygon([(73, 521), (142, 422), (242, 509), (319, 444), (466, 514), (466, 628), (72, 628)], fill="#667A63")
    for yy in [542, 572, 601]:
        rounded(draw, (103, yy, 438, yy + 18), 4, "#C4A776")
    draw.line((129, 620, 119, 674), fill="#514F43", width=9)
    draw.line((410, 620, 420, 674), fill="#514F43", width=9)
    person(draw, 192, 431, "#E0BD87", scale=.9, facing=1)
    person(draw, 350, 449, "#7E9D95", scale=.8, facing=-1)
    plant(draw, 78, 655, .75, leaf)


def food_art(draw, clip, palette):
    dark, light, cream, leaf = PALETTES[palette]
    rounded(draw, (92, 242, 449, 611), 130, "#544B34", light, 2)
    for y in [309, 357, 405]:
        draw.line((114, y, 429, y), fill="#847453", width=2)
    draw.rectangle((39, 575, 500, 677), fill="#9E805B")
    draw.rectangle((39, 575, 500, 588), fill="#C6AA78")
    draw.ellipse((129, 559, 423, 632), fill="#68513A")
    draw.pieslice((142, 462, 410, 639), 0, 180, fill=cream)
    draw.ellipse((142, 458, 410, 535), fill="#9F7747")
    for n in range(8):
        draw.arc((166 + n * 15, 475 + (n % 2) * 3, 222 + n * 15, 523), 180, 350,
                 fill="#E5CC88", width=4)
    draw.ellipse((271, 480, 301, 506), fill="#D9DFC0")
    draw.ellipse((277, 487, 292, 500), fill="#E5B965")
    draw.line((349, 480, 409, 397), fill="#B7A27A", width=6)
    draw.line((365, 483, 425, 400), fill="#D4BD8E", width=6)
    cup(draw, 104, 530, 36, "#93A690")
    plant(draw, 450, 560, .7, leaf)


def home_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (65, 229, 476, 647), 34, "#6C806F", light, 2)
    rounded(draw, (99, 266, 265, 450), 15, "#ABC1AC")
    draw.ellipse((177, 284, 231, 338), fill=cream)
    draw.line((182, 269, 182, 448), fill="#6D8C80", width=7)
    draw.line((101, 359, 262, 359), fill="#6D8C80", width=7)
    draw.ellipse((352, 270, 426, 344), fill=cream)
    draw.line((389, 307, 389, 282), fill="#5C746A", width=4)
    draw.line((389, 307, 409, 319), fill="#5C746A", width=4)
    rounded(draw, (99, 510, 416, 599), 24, "#B79877")
    rounded(draw, (90, 487, 432, 537), 17, "#D1B58B")
    person(draw, 302, 402, "#8EA9A2", scale=.86)
    plant(draw, 107, 604, .65, leaf)
    cup(draw, 393, 474, 35, cream)


def office_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (65, 234, 476, 648), 32, "#607D78", light, 2)
    rounded(draw, (94, 267, 295, 411), 12, "#D8D2B6")
    for index, width in enumerate((114, 151, 90)):
        rounded(draw, (118, 291 + index * 32, 118 + width, 303 + index * 32), 4, "#91A99A")
    draw.line((46, 579, 492, 579), fill="#B99B78", width=23)
    rounded(draw, (120, 440, 323, 565), 12, "#2E4F52", cream, 3)
    rounded(draw, (133, 452, 310, 551), 8, "#9DB8AD")
    draw.polygon([(201, 485), (224, 502), (247, 485), (247, 521), (201, 521)], fill=cream)
    draw.line((218, 568, 218, 584), fill="#D8D2B6", width=9)
    rounded(draw, (173, 584, 272, 591), 5, "#D8D2B6")
    person(draw, 372, 409, "#9AB2B4", scale=.78, facing=-1)
    plant(draw, 80, 566, .5, leaf)


def study_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (65, 234, 476, 648), 32, "#626E6C", light, 2)
    for shelf in range(2):
        y = 296 + shelf * 100
        for index in range(6):
            x = 106 + index * 50
            height = 54 + (index % 3) * 9
            rounded(draw, (x, y - height, x + 32, y), 4, [cream, leaf, "#B18E78"][index % 3])
            draw.line((x + 7, y - height + 14, x + 25, y - height + 14), fill="#E9DFC4", width=2)
        draw.line((94, y + 5, 444, y + 5), fill="#B89C79", width=9)
    draw.polygon([(49, 583), (492, 583), (464, 672), (70, 672)], fill="#B89C79")
    draw.polygon([(173, 539), (267, 555), (267, 635), (173, 612)], fill="#E5D9B9")
    draw.polygon([(267, 555), (362, 539), (362, 612), (267, 635)], fill="#F0E5CA")
    for y in range(568, 613, 13):
        draw.line((188, y - 5, 250, y + 5), fill="#9EA997", width=2)
        draw.line((283, y + 5, 345, y - 5), fill="#9EA997", width=2)
    cup(draw, 418, 556, 32, cream)


def shop_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (64, 226, 477, 648), 30, "#7D7567", light, 2)
    draw.rectangle((82, 258, 457, 306), fill=cream)
    for index in range(7):
        x = 82 + index * 54
        draw.rectangle((x, 258, x + 27, 306), fill="#A2B29A")
    draw.line((101, 362, 420, 362), fill="#D9C49D", width=7)
    for index, color in enumerate(("#D2AB85", "#91AAA0", "#B9C3A8")):
        x = 141 + index * 105
        draw.line((x, 354, x, 384), fill="#D9C49D", width=2)
        draw.polygon([(x, 377), (x - 35, 397), (x - 20, 423), (x - 14, 414), (x - 14, 490), (x + 29, 490), (x + 29, 414), (x + 36, 423), (x + 50, 397)], fill=color)
    rounded(draw, (88, 558, 443, 647), 12, "#B19774")
    rounded(draw, (134, 541, 242, 607), 8, cream)
    draw.arc((151, 521, 226, 562), 180, 360, fill="#D8C49E", width=5)
    plant(draw, 409, 558, .45, leaf)


def clinic_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (65, 232, 476, 648), 32, "#75928B", light, 2)
    rounded(draw, (109, 271, 222, 382), 14, "#D9E0CB")
    draw.rectangle((154, 290, 178, 360), fill="#749789")
    draw.rectangle((131, 314, 201, 338), fill="#749789")
    rounded(draw, (275, 282, 432, 404), 13, "#D9E0CB")
    for index in range(3):
        y = 308 + index * 31
        draw.line((295, y, 410 - index * 23, y), fill="#91AA9A", width=6)
    rounded(draw, (89, 527, 454, 614), 25, "#ABBBAB")
    person(draw, 187, 420, "#E1DDC8", scale=.78, facing=1)
    person(draw, 360, 437, "#A4B2B6", scale=.72, facing=-1)
    plant(draw, 429, 621, .55, leaf)


def calendar_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (91, 245, 448, 594), 27, cream, light, 3)
    rounded(draw, (91, 245, 448, 320), 25, "#A5B79A")
    for x in (157, 379):
        rounded(draw, (x, 221, x + 13, 273), 6, "#657D75")
    for row in range(3):
        for column in range(4):
            x, y = 124 + column * 76, 352 + row * 66
            rounded(draw, (x, y, x + 43, y + 39), 8, "#C8D0B6")
    draw.ellipse((196, 411, 255, 466), outline="#688A76", width=5)
    person(draw, 113, 524, "#B6987E", scale=.64)
    person(draw, 409, 526, "#8BA7A5", scale=.64, facing=-1)


def museum_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    draw.polygon([(71, 360), (270, 243), (469, 360)], fill=cream)
    rounded(draw, (81, 357, 458, 386), 4, "#B6BFA5")
    for x in (115, 205, 295, 385):
        rounded(draw, (x, 384, x + 35, 573), 7, "#D0D3B9")
        draw.line((x + 10, 400, x + 10, 555), fill="#A7B49D", width=2)
    rounded(draw, (63, 574, 477, 598), 6, "#B6BFA5")
    draw.rectangle((45, 599, 494, 675), fill="#7C927D")
    person(draw, 175, 502, "#C5AA82", scale=.69, facing=1)
    person(draw, 347, 509, "#87A5A0", scale=.66, facing=-1)
    plant(draw, 454, 598, .45, leaf)


def map_art(draw, clip, palette):
    _, light, cream, leaf = PALETTES[palette]
    rounded(draw, (76, 253, 463, 632), 28, "#AEBB9D", light, 3)
    draw.polygon([(89, 276), (194, 307), (255, 280), (330, 318), (451, 282), (451, 605), (332, 583), (247, 614), (173, 581), (89, 610)], fill=cream)
    draw.line((183, 299, 173, 581), fill="#B9C3A7", width=3)
    draw.line((326, 316, 332, 581), fill="#B9C3A7", width=3)
    draw.line([(133, 536), (219, 451), (307, 493), (401, 367)], fill="#8A9C80", width=5)
    for x, y in ((133, 536), (219, 451), (307, 493), (401, 367)):
        draw.ellipse((x - 12, y - 12, x + 12, y + 12), fill="#789582")
        draw.ellipse((x - 5, y - 5, x + 5, y + 5), fill=cream)
    plant(draw, 86, 650, .55, leaf)


def scene_art(clip):
    base = background(clip["palette"])
    draw = SmoothDraw(base)
    art = {"coffee": cafe_art, "plans": walk_art, "help": travel_art,
           "greetings": social_art, "food": food_art, "directions": travel_art,
           "home": home_art, "office": office_art, "study": study_art, "shop": shop_art,
           "clinic": clinic_art, "calendar": calendar_art, "museum": museum_art, "map": map_art}[clip.get("art", clip["id"])]
    art(draw, clip["id"], clip["palette"])
    return base


def frame(base, clip, t):
    layer = Image.new("RGBA", base.size)
    draw = SmoothDraw(layer)
    cream = rgb(PALETTES[clip["palette"]][2])
    # Soft rising steam, floating leaves and speaker pulses provide actual motion.
    if clip.get("art", clip["id"]) in ("coffee", "food"):
        for i in range(3):
            shift = (t * 17 + i * 24) % 78
            x = 235 + i * 28 + math.sin(t * 1.25 + i) * 9
            y = 475 - shift
            opacity = int(60 * math.sin(math.pi * shift / 78))
            points = [(x + math.sin(j * .55 + t) * 6, y - j * 3) for j in range(13)]
            draw.line(points, fill=(*cream, opacity), width=3)
    for i in range(4):
        x = 110 + ((i * 99 + t * (5 + i)) % 335)
        y = 270 + math.sin(t * .45 + i * 1.3) * 55
        opacity = int(32 + 18 * math.sin(t + i))
        draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(*cream, opacity))
    # A quiet visual speaking cue follows each six-second turn.
    speaker_x = 211 if int(t // 6) % 2 == 0 else 326
    if t % 6 < 4.3:
        pulse = 3 + math.sin(t * 5) * 1.5
        for i in range(3):
            x = speaker_x + i * 10
            draw.ellipse((x, 186 - pulse / 2, x + 4, 186 + pulse / 2), fill=(*cream, 100))
    image = Image.alpha_composite(base, layer).convert("RGB")
    zoom = 1.0 + .014 * math.sin(math.pi * t / DURATION)
    if zoom > 1:
        original_width, original_height = base.size
        size = (int(original_width * zoom), int(original_height * zoom))
        image = image.resize(size, Image.Resampling.BICUBIC)
        left, top = (size[0] - original_width) // 2, (size[1] - original_height) // 2
        image = image.crop((left, top, left + original_width, top + original_height))
    return image.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)


def narration(clip, temp, ffmpeg):
    inputs, filters = [], []
    for index, line in enumerate(clip["lines"]):
        path = temp / f"{clip['id']}-{index}.aiff"
        subprocess.run(["say", "-v", VOICES[index], "-r", "140", "-o", str(path), line], check=True)
        inputs += ["-i", str(path)]
        speed = audio_speed(audio_duration(path))
        filters.append(f"[{index}:a]aresample=44100,atempo={speed:.8f},adelay=450|450,apad,atrim=duration=6,asetpts=PTS-STARTPTS[a{index}]")
    filters.append("[a0][a1][a2]concat=n=3:v=0:a=1,loudnorm=I=-18:TP=-2:LRA=9[out]")
    output = temp / f"{clip['id']}.wav"
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *inputs,
                    "-filter_complex", ";".join(filters), "-map", "[out]", "-ac", "1", str(output)], check=True)
    return output


def render_clip(clip, output, ffmpeg):
    # Antialias the static illustration once, animate at output resolution.
    base = scene_art(clip).resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    frame(base, clip, 2.5).save(output / f"{clip['id']}.jpg", quality=88, optimize=True)
    with tempfile.TemporaryDirectory(prefix="lingoquest-audio-") as folder:
        audio = narration(clip, Path(folder), ffmpeg)
        target = output / f"{clip['id']}.mp4"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
                   "-vcodec", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}",
                   "-r", str(FPS), "-i", "-", "-i", str(audio), "-c:v", "libx264",
                   "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p", "-threads", "2",
                   "-c:a", "aac", "-b:a", "64k", "-ar", "44100", "-ac", "1", "-t", str(DURATION),
                   "-movflags", "+faststart", str(target)]
        process = subprocess.Popen(command, stdin=subprocess.PIPE)
        try:
            for number in range(FPS * DURATION):
                process.stdin.write(frame(base, clip, number / FPS).tobytes())
            process.stdin.close()
            if process.wait() != 0:
                raise RuntimeError(f"Encoding failed: {clip['id']}")
        except BaseException:
            process.kill()
            process.wait()
            raise
        # Decode the complete file, checking both streams rather than file existence.
        subprocess.run([ffmpeg, "-v", "error", "-i", str(target), "-f", "null", "-"], check=True)
        write_receipt(clip, output)
        print(f"{clip['id']}: 18s, {WIDTH}x{HEIGHT}, {FPS}fps H264/AAC; {target.stat().st_size:,} bytes", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ffmpeg", default=os.environ.get("FFMPEG_BINARY"))
    parser.add_argument("--output", type=Path, default=ROOT / "public" / "media")
    parser.add_argument("--manifest", type=Path, default=ROOT / "scripts" / "short-media-script.json")
    parser.add_argument("--only", help="Render one safe ID from the selected manifest")
    parser.add_argument("--skip-existing", action="store_true", help="Skip media matching this script and rendering revision")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()
    binary = args.ffmpeg or shutil.which("ffmpeg")
    if not binary:
        try:
            import imageio_ffmpeg
            binary = imageio_ffmpeg.get_ffmpeg_exe()
        except ImportError as error:
            raise SystemExit("Pass --ffmpeg or install imageio-ffmpeg outside the project.") from error
    if not shutil.which("say"):
        raise SystemExit("Rendering narration requires macOS say.")
    clips = validate_manifest(json.loads(args.manifest.read_text()))
    if args.only:
        clips = [clip for clip in clips if clip["id"] == args.only]
        if not clips:
            raise SystemExit("No matching media ID in manifest.")
    if args.skip_existing:
        clips = [clip for clip in clips if not is_current(clip, args.output)]
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=max(1, min(4, args.workers))) as pool:
        list(pool.map(lambda clip: render_clip(clip, args.output, binary), clips))
    total = sum(file.stat().st_size for file in args.output.glob("*"))
    print(f"Media output: {total:,} bytes", flush=True)


if __name__ == "__main__":
    main()
