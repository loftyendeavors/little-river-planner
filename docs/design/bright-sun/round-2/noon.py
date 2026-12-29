# What is left of a screen at noon, worked out, not photographed.   python3 -I noon.py in.png out.png
# The glass throws back part of the daylight, and that light is added to every point of the screen alike. The phone: an iPhone 17
# throws back 3.2 % (DXOMARK, October 27, 2025). Full sun is taken as 100,000 lux and a white page as 2,000 nits, both assumed.
import math, sys
import numpy as np
from PIL import Image
WHITE, BACK = 2000, 0.032 * 100000 / math.pi
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def left(a, b):
    lum = lambda h: float(np.dot(lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255), [.2126, .7152, .0722]))
    p, q = sorted((lum(a), lum(b)), reverse=True)
    return (p + .05) / (q + .05), (p * WHITE + BACK) / (q * WHITE + BACK)
if len(sys.argv) == 3:
    v = lin(np.asarray(Image.open(sys.argv[1]).convert('RGB')) / 255)
    v = (v * WHITE + BACK) / (WHITE + BACK)
    Image.fromarray((np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055) * 255).round().astype('uint8')).save(sys.argv[2])
else:
    for t, a, b in [('Today: names', '#13241c', '#f8f9f4'), ('Today: small gray words', '#4d5f55', '#f8f9f4'), ('Today: a card on the page', '#f8f9f4', '#d9e6dd'), ('Harvest: the row in hand on its card', '#dbead9', '#f8f9f4'), ('Today: main key and its words', '#1f6b41', '#ffffff'),
                    ('Outdoors: words', '#071a14', '#fcfdfa'), ('Outdoors: main key and its words', '#0b4030', '#fcfdfa'), ('Outdoors: top and digits', '#0a2b36', '#fcfdfa'), ('Outdoors: the bed to go to beside the others', '#0b4030', '#93b0a3'), ('Outdoors: the other beds on the page', '#93b0a3', '#fcfdfa'), ('Outdoors: the far rise behind the key', '#3c7a62', '#0b4030'), ('Outdoors: short', '#a83206', '#fcfdfa')]:
        print(f'{t:46} indoors {left(a, b)[0]:5.1f} to 1   noon {left(a, b)[1]:4.2f} to 1')
