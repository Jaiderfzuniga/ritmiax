"""Genera el ícono y la imagen de inicio de Ritmiax (assets/*.png).

Diseño propio: disco con degradado naranja→rosa y barras de sonido blancas,
sobre un fondo azul noche→morado.  Ejecutar:  python scripts/make-icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "assets"
S = 4  # sobremuestreo para bordes suaves

ORANGE = (255, 159, 10)
PINK = (255, 61, 127)
BG_TOP = (11, 14, 34)
BG_BOTTOM = (42, 15, 69)

# Alturas relativas de las barras (ecualizador)
BARS = [0.42, 0.72, 1.0, 0.62, 0.34]


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, c1, c2, diagonal=True):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = ((x / w) + (y / h)) / 2 if diagonal else y / h
            px[x, y] = lerp(c1, c2, t)
    return img


def fast_gradient(size, c1, c2, diagonal=True):
    # Degradado rápido: se calcula pequeño y se escala.
    small = gradient((64, 64), c1, c2, diagonal)
    return small.resize(size, Image.BICUBIC)


def mark(size, with_glow=True, mono=False):
    """Logo (disco + barras) en un lienzo transparente de `size`×`size`."""
    n = size * S
    canvas = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    r = n * 0.5

    if with_glow and not mono:
        glow = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([n * 0.06, n * 0.1, n * 0.94, n * 0.98], fill=(255, 80, 110, 120))
        canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(n * 0.05)))

    disc_mask = Image.new("L", (n, n), 0)
    ImageDraw.Draw(disc_mask).ellipse([n * 0.04, n * 0.04, n * 0.96, n * 0.96], fill=255)
    fill = Image.new("RGBA", (n, n), (255, 255, 255, 255)) if mono else fast_gradient((n, n), ORANGE, PINK).convert("RGBA")
    disc = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    disc.paste(fill, (0, 0), disc_mask)
    canvas.alpha_composite(disc)

    # Surco del vinilo
    if not mono:
        # Se dibuja en una capa aparte para mezclar la transparencia (si no, "agujerea" el disco)
        ring = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        ImageDraw.Draw(ring).ellipse([n * 0.12, n * 0.12, n * 0.88, n * 0.88], outline=(255, 255, 255, 70), width=int(n * 0.012))
        canvas.alpha_composite(ring)
    d = ImageDraw.Draw(canvas)

    # Barras de sonido
    bar_w = n * 0.085
    gap = n * 0.05
    total = len(BARS) * bar_w + (len(BARS) - 1) * gap
    x0 = r - total / 2
    max_h = n * 0.46
    color = (0, 0, 0, 0) if mono else (255, 255, 255, 255)
    for i, h in enumerate(BARS):
        bh = max_h * h
        x = x0 + i * (bar_w + gap)
        box = [x, r - bh / 2, x + bar_w, r + bh / 2]
        if mono:
            # En monocromo las barras se recortan del disco
            cut = Image.new("L", (n, n), 0)
            ImageDraw.Draw(cut).rounded_rectangle(box, radius=bar_w / 2, fill=255)
            canvas.putalpha(Image.composite(Image.new("L", (n, n), 0), canvas.getchannel("A"), cut))
        else:
            d.rounded_rectangle(box, radius=bar_w / 2, fill=color)

    return canvas.resize((size, size), Image.LANCZOS)


def on_background(size, logo_scale):
    bg = fast_gradient((size, size), BG_TOP, BG_BOTTOM).convert("RGBA")
    m = mark(int(size * logo_scale))
    off = (size - m.width) // 2
    bg.alpha_composite(m, (off, off))
    return bg


def centered(size, logo_scale, mono=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    m = mark(int(size * logo_scale), with_glow=not mono, mono=mono)
    off = (size - m.width) // 2
    img.alpha_composite(m, (off, off))
    return img


def main():
    OUT.mkdir(exist_ok=True)
    # Ícono general (iOS / tiendas): logo sobre fondo
    on_background(1024, 0.7).convert("RGB").save(OUT / "icon.png")
    # Android adaptativo: el sistema recorta en círculo/squircle, el logo va en la zona segura (~60 %)
    centered(1024, 0.62).save(OUT / "android-icon-foreground.png")
    fast_gradient((1024, 1024), BG_TOP, BG_BOTTOM).save(OUT / "android-icon-background.png")
    centered(1024, 0.62, mono=True).save(OUT / "android-icon-monochrome.png")
    # Pantalla de inicio nativa
    centered(1024, 0.9).save(OUT / "splash-icon.png")
    # Para la pantalla de inicio animada dentro de la app
    centered(512, 1.0).save(OUT / "logo.png")
    on_background(48, 0.8).save(OUT / "favicon.png")
    print("Íconos generados en", OUT)


if __name__ == "__main__":
    main()
