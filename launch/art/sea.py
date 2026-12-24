# Paints launch/shots/sea.webp: an ink-wash coast at night. Run: python3 launch/art/sea.py
import numpy as np; np.seterr(over="ignore")
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from PIL import Image
W, H = 2200, 1500
rng = np.random.default_rng(26)
def noise(sx, sy, octaves=5, w=W, h=H):
    out = np.zeros((h, w)); amp = 1.0
    for _ in range(octaves):
        gw, gh = max(2, int(w / sx) + 3), max(2, int(h / sy) + 3)
        g = zoom(rng.standard_normal((gh, gw)), (h / (gh - 2), w / (gw - 2)), order=3)[:h, :w]
        out += amp * g; amp *= 0.5; sx = max(2, sx / 2); sy = max(2, sy / 2)
    return (out - out.mean()) / out.std()
y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
sea = 0.70
mist = noise(900, 260, 5)
ink = 0.20 + 0.13 * np.exp(-((y - 0.42) / 0.26) ** 2) + 0.028 * mist          # sky, brightest behind the far hills
moon = np.hypot((x - 0.465) * W, (y - 0.125) * H)
ink += 0.10 * np.exp(-(moon / 330) ** 2) + 0.34 * (1 / (1 + np.exp((moon - 62) / 1.6))) * (0.93 + 0.05 * noise(90, 90, 3))
peaks = [(0.40, 0.06, 330, 0.30), (0.47, 0.085, 420, 0.24), (0.55, 0.10, 360, 0.175), (0.635, 0.085, 300, 0.115)]
fiber = noise(26, 90, 4)                                                       # dry-brush texture running down the slopes
for k, (base, height, size, dark) in enumerate(peaks):
    ridge = sum((0.5 ** o) * np.interp(np.arange(W), np.linspace(0, W, int(W / size * 2 ** o) + 3), rng.standard_normal(int(W / size * 2 ** o) + 3)) for o in range(7))
    lift = 0.35 + 1.0 * np.exp(-((np.arange(W) / W - [0.62, 0.93, 0.50, 1.0][k]) / 0.20) ** 2)
    top = base - height * lift * (0.75 + 0.5 * gaussian_filter(ridge, 2.2))
    depth = y - top[None, :]
    edge = 1 / (1 + np.exp(-depth * H / 1.3))
    fade = np.exp(-np.clip(depth, 0, 1) / (0.055 + 0.03 * k))                    # ink is strongest at the crest and dissolves into mist
    tone = dark + (ink - dark) * (1 - fade) + 0.020 * fiber * fade + 0.03 * mist * (1 - fade)
    ink = ink * (1 - edge) + (tone + 0.012 * (1 - fade)) * edge
# Sea: long horizontal strokes that widen towards the viewer
d = np.clip((y - sea) / (1 - sea), 0, 1)
rows = np.log1p(d * 14) / np.log(15) * 900
flat = noise(420, 10, 4); chop = map_coordinates(flat, [np.clip(rows + 60, 0, H - 1), (x * W * (0.55 + 0.45 * d)) % (W - 1)], order=1, mode='reflect')
swell = np.clip(chop - 0.55, 0, 2.2)
glint = np.exp(-(((x - 0.465) * W) / (90 + 330 * d)) ** 2)
water = 0.165 - 0.085 * d + swell * (0.035 + 0.17 * glint) * (1 - 0.55 * d) + 0.01 * mist
shore = 1 / (1 + np.exp(-(y - sea) * H / 5))
ink = ink * (1 - shore) + water * shore
ink += 0.05 * np.exp(-((y - sea) / 0.030) ** 2) * (0.8 + 0.4 * mist)             # haze on the horizon
ink = np.clip(ink + 0.010 * noise(3, 3, 2) + 0.004 * rng.standard_normal((H, W)), 0, 1)
stops = [0, .10, .22, .36, .55, .75]
rgb = np.stack([np.interp(ink, stops, c) for c in ([9, 15, 34, 74, 150, 226], [10, 19, 45, 92, 166, 228], [12, 26, 60, 112, 182, 222])], -1)
Image.fromarray(rgb.astype('uint8')).save('launch/shots/sea.webp', quality=80, method=6)
