"""Generate the PWA / apple-touch icons.

Run from the project root:  python tools/make_icons.py
Only needs re-running if you change the mark or the brand color.
"""
from pathlib import Path

from PIL import Image, ImageDraw

BRAND = (42, 120, 214)  # --series-1 light
INK = (255, 255, 255)
OUT = Path(__file__).resolve().parent.parent / "icons"


def dumbbell(size: int, inset: float) -> Image.Image:
    """A dumbbell mark centred on the brand color, drawn at `size` px."""
    img = Image.new("RGBA", (size, size), BRAND + (255,))
    d = ImageDraw.Draw(img)

    s = size
    cy = s / 2
    # Geometry as fractions of the canvas so it scales cleanly.
    pad = s * inset
    bar_h = s * 0.085
    plate_w = s * 0.11
    plate_h = s * 0.42
    inner_w = s * 0.075
    inner_h = s * 0.28
    r = s * 0.03

    # Handle bar
    d.rounded_rectangle(
        [pad + plate_w, cy - bar_h / 2, s - pad - plate_w, cy + bar_h / 2],
        radius=r, fill=INK,
    )
    for x_left in (pad, s - pad - plate_w):
        d.rounded_rectangle(
            [x_left, cy - plate_h / 2, x_left + plate_w, cy + plate_h / 2],
            radius=r, fill=INK,
        )
    # Inner (smaller) plates
    for x_left in (pad + plate_w, s - pad - plate_w - inner_w):
        d.rounded_rectangle(
            [x_left, cy - inner_h / 2, x_left + inner_w, cy + inner_h / 2],
            radius=r, fill=INK,
        )
    return img


def rounded_square(img: Image.Image, radius_frac: float) -> Image.Image:
    """Clip to an iOS-style rounded square (apple-touch-icon has no mask)."""
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, size - 1, size - 1], radius=int(size * radius_frac), fill=255
    )
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # Standard icons: mark fills most of the square.
    for size in (192, 512):
        dumbbell(size, inset=0.16).convert("RGB").save(OUT / f"icon-{size}.png")

    # Maskable: Android crops to a circle, so keep the mark inside the safe zone.
    dumbbell(512, inset=0.28).convert("RGB").save(OUT / "icon-maskable-512.png")

    # apple-touch-icon: iOS applies its own mask on the home screen but the
    # rounded corners help elsewhere; keep it opaque (iOS dislikes alpha).
    apple = rounded_square(dumbbell(180, inset=0.18), 0.225)
    flat = Image.new("RGB", apple.size, BRAND)
    flat.paste(apple, (0, 0), apple)
    flat.save(OUT / "apple-touch-icon.png")

    print("wrote:", ", ".join(sorted(p.name for p in OUT.glob("*.png"))))


if __name__ == "__main__":
    main()
