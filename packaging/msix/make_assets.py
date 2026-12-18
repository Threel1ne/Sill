"""Makes the Store package's tile and taskbar icons from src-tauri/icons/icon.png.
Run from the repo root: python packaging/msix/make_assets.py (needs Pillow)."""
from PIL import Image

src = Image.open('src-tauri/icons/icon.png').convert('RGBA')
out = 'packaging/msix/Assets/'


def square(name, size, pad=0.0):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    inner = round(size * (1 - 2 * pad))
    ic = src.resize((inner, inner), Image.LANCZOS)
    im.paste(ic, ((size - inner) // 2, (size - inner) // 2), ic)
    im.save(out + name)


def wide(name, w, h):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    inner = round(h * 0.6)
    ic = src.resize((inner, inner), Image.LANCZOS)
    im.paste(ic, ((w - inner) // 2, (h - inner) // 2), ic)
    im.save(out + name)


for s, sc in ((1, '100'), (2, '200')):
    square(f'Square44x44Logo.scale-{sc}.png', 44 * s)
    square(f'Square150x150Logo.scale-{sc}.png', 150 * s, 0.18)
    square(f'StoreLogo.scale-{sc}.png', 50 * s)
    wide(f'Wide310x150Logo.scale-{sc}.png', 310 * s, 150 * s)
for t in (16, 24, 32, 48, 256):
    square(f'Square44x44Logo.targetsize-{t}.png', t)
    square(f'Square44x44Logo.targetsize-{t}_altform-unplated.png', t)
    square(f'Square44x44Logo.targetsize-{t}_altform-lightunplated.png', t)
