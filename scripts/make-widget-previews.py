"""Genera las imágenes de vista previa de los widgets (las que se ven al elegir widget)."""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'widgets')
ION = os.path.join(ROOT, 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf')
S = 3  # escala (px por dp)
ACCENT = (255, 159, 10)
BG = (16, 19, 38, 235)
WHITE = (255, 255, 255)
SUB = (179, 182, 200)
G = {'play': 62662, 'prev': 62680, 'next': 62686, 'heart': 62327, 'list': 62395, 'notes': 62569}

def font(size, bold=False):
    for f in (['arialbd.ttf', 'segoeuib.ttf'] if bold else ['arial.ttf', 'segoeui.ttf']):
        try:
            return ImageFont.truetype(f, size * S)
        except OSError:
            pass
    return ImageFont.load_default()

def icon(d, cx, cy, name, size, color=WHITE):
    f = ImageFont.truetype(ION, size * S)
    d.text((cx * S, cy * S), chr(G[name]), font=f, fill=color, anchor='mm')

def play(d, cx, cy, r):
    d.ellipse([(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S], fill=ACCENT)
    icon(d, cx + 1, cy, 'play', int(r), (17, 17, 17))

def cover(img, x, y, size, rad):
    g = Image.new('RGBA', (size * S, size * S))
    gd = ImageDraw.Draw(g)
    for i in range(size * S):
        t = i / (size * S)
        c = tuple(int(ACCENT[k] * (1 - t) + (58, 28, 110)[k] * t) for k in range(3))
        gd.line([(0, i), (size * S, i)], fill=c + (255,))
    m = Image.new('L', g.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size * S - 1, size * S - 1], rad * S, fill=255)
    img.paste(g, (x * S, y * S), m)
    icon(ImageDraw.Draw(img), x + size / 2, y + size / 2, 'notes', int(size * 0.45))

def base(w, h, rad):
    img = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([0, 0, w * S - 1, h * S - 1], rad * S, fill=BG)
    return img

# Simple 2×1
img = base(150, 64, 22); d = ImageDraw.Draw(img)
d.text((75 * S, 18 * S), 'Mi canción favorita', font=font(13, True), fill=WHITE, anchor='mm')
icon(d, 40, 42, 'prev', 22); play(d, 75, 42, 17); icon(d, 110, 42, 'next', 22)
img.save(os.path.join(OUT, 'simple.png'))

# Clásico 4×1
img = base(320, 70, 24); cover(img, 9, 9, 52, 14); d = ImageDraw.Draw(img)
d.text((72 * S, 27 * S), 'Mi canción', font=font(15, True), fill=WHITE, anchor='lm')
d.text((72 * S, 46 * S), 'Artista · Álbum', font=font(12), fill=SUB, anchor='lm')
icon(d, 196, 35, 'heart', 22); icon(d, 230, 35, 'prev', 24); play(d, 265, 35, 21); icon(d, 300, 35, 'next', 24)
img.save(os.path.join(OUT, 'clasico.png'))

# Grande 4×2
img = base(320, 150, 26); cover(img, 12, 12, 64, 16); d = ImageDraw.Draw(img)
d.text((88 * S, 34 * S), 'Mi canción favorita', font=font(17, True), fill=WHITE, anchor='lm')
d.text((88 * S, 56 * S), 'Artista · Álbum', font=font(14), fill=SUB, anchor='lm')
icon(d, 296, 44, 'heart', 24)
y = 116
icon(d, 30, y, 'list', 22, SUB); icon(d, 95, y, 'prev', 28); play(d, 160, y, 25); icon(d, 225, y, 'next', 28); icon(d, 290, y, 'notes', 22, SUB)
img.save(os.path.join(OUT, 'grande.png'))
print('ok')
