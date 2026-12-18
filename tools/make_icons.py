"""Draws the Sill app icon: a low sun resting on a windowsill.

Run: python tools/make_icons.py   (writes into src-tauri/icons)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
S = 1024


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def vertical_gradient(size, top, bottom):
    w, h = size
    img = Image.new("RGBA", size)
    px = img.load()
    for y in range(h):
        c = lerp(top, bottom, y / max(1, h - 1))
        for x in range(w):
            px[x, y] = c
    return img


def draw():
    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # Tile
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((40, 40, S - 40, S - 40), radius=230, fill=255)
    tile = vertical_gradient((S, S), (28, 30, 36, 255), (10, 11, 14, 255))

    # Diagonal light shafts falling through a window
    shafts = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(shafts)
    for off, alpha in ((-120, 34), (110, 22), (300, 14)):
        d.polygon([(380 + off, 0), (560 + off, 0), (200 + off, S), (20 + off, S)], fill=(255, 170, 90, alpha))
    shafts = shafts.filter(ImageFilter.GaussianBlur(40))
    tile = Image.alpha_composite(tile, shafts)
    base.paste(tile, (0, 0), mask)

    # Sun glow
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((262, 300, 762, 800), fill=(255, 122, 61, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    glow_masked = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    glow_masked.paste(glow, (0, 0), mask)
    base = Image.alpha_composite(base, glow_masked)

    # Sun: half disc sitting on the sill
    sun = vertical_gradient((S, S), (255, 214, 140, 255), (255, 106, 48, 255))
    sun_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(sun_mask).pieslice((322, 400, 702, 780), 180, 360, fill=255)
    base.paste(sun, (0, 0), sun_mask)

    # The sill
    sill = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sill)
    sd.rounded_rectangle((190, 606, 834, 662), radius=28, fill=(255, 236, 206, 255))
    sd.rounded_rectangle((230, 662, 794, 690), radius=14, fill=(255, 160, 90, 120))
    base = Image.alpha_composite(base, sill)
    return base


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    img = draw()
    img.resize((512, 512), Image.LANCZOS).save(OUT / "icon.png")
    img.resize((32, 32), Image.LANCZOS).save(OUT / "32x32.png")
    img.resize((128, 128), Image.LANCZOS).save(OUT / "128x128.png")
    img.resize((256, 256), Image.LANCZOS).save(OUT / "128x128@2x.png")
    img.save(OUT / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
