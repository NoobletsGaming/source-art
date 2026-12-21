"""Generate seamless painted paper and wainscot textures without external packages."""
from pathlib import Path
import math
import random
import struct
import sys
import zlib

game = Path(sys.argv[1])
out = game / "features/houses/family_house/rooms"
out.mkdir(parents=True, exist_ok=True)
SIZE = 512

def png(name, pixels):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    raw = b"".join(b"\0" + bytes(row) for row in pixels)
    header = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0)
    (out / (name + ".png")).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                                      chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))

def mix(a, b, t):
    return tuple(a[i] * (1-t) + b[i] * t for i in range(3))

def ellipse(x, y, cx, cy, rx, ry, angle):
    c, s = math.cos(angle), math.sin(angle)
    u, v = (x-cx)*c + (y-cy)*s, -(x-cx)*s + (y-cy)*c
    return (u/rx)**2 + (v/ry)**2

def stroke(x, y, ax, ay, bx, by, radius):
    dx, dy = bx-ax, by-ay
    t = max(0, min(1, ((x-ax)*dx + (y-ay)*dy) / (dx*dx+dy*dy)))
    return math.hypot(x-ax-t*dx, y-ay-t*dy) / radius

def coverage(d):
    return max(0, min(1, (1.18-d)*4))

def paper(name, ground, leaf, petal, centre):
    rng = random.Random(61)
    rows = []
    for py in range(SIZE):
        row = []
        for px in range(SIZE):
            # Four staggered sprigs per row. Wrap the offset at the tile edge.
            iy = py // 128
            shifted = (px + (iy % 2)*64) % SIZE
            ix = shifted // 128
            x = (shifted % 128 - 63.5) / 128
            y = (py % 128 - 63.5) / 128
            if (ix + iy) % 2:
                x = -x
            color = ground
            stem = min(stroke(x,y,-.07,.37,.035,.10,.012),
                       stroke(x,y,.035,.10,.03,-.19,.010),
                       stroke(x,y,.025,.17,-.19,-.015,.009),
                       stroke(x,y,.03,.05,.20,-.09,.009))
            color = mix(color, leaf, coverage(stem)*.65)
            for cx, cy, rx, ry, angle in ((-.11,.21,.105,.040,.55),
                                           (.12,.14,.105,.040,-.60),
                                           (-.16,.015,.078,.032,.65),
                                           (.16,-.015,.072,.031,-.65),
                                           (-.045,-.08,.074,.030,.85)):
                color = mix(color, leaf, coverage(ellipse(x,y,cx,cy,rx,ry,angle))* .78)
            for k in range(5):
                a = k*math.tau/5 - math.pi/2
                cx, cy = .03+math.cos(a)*.052, -.225+math.sin(a)*.052
                color = mix(color, petal, coverage(ellipse(x,y,cx,cy,.052,.032,a))*.82)
            color = mix(color, centre, coverage(ellipse(x,y,.03,-.225,.026,.026,0))*.92)
            color = mix(color, petal, coverage(ellipse(x,y,.20,-.10,.035,.049,-.2))*.78)
            # Fine fibres give the paper a quiet tooth without looking dirty.
            grain = rng.uniform(-2.0, 2.0) + .75*math.sin(px*math.tau/4) + .55*math.cos(py*math.tau/4)
            row.extend(max(0, min(255, round(c+grain))) for c in color)
        rows.append(row)
    png(name, rows)

def wainscot():
    rng = random.Random(12)
    rows = []
    for y in range(SIZE):
        row = []
        for x in range(SIZE):
            # Five narrow beadboards within each framed panel.
            phase = (x / SIZE * 5) % 1
            seam = -19*math.exp(-((phase-.02)/.035)**2) + 9*math.exp(-((phase-.10)/.055)**2)
            frame = min(x, SIZE-1-x, y, SIZE-1-y)
            edge = -12 if 10 < frame < 14 else (5 if 14 <= frame < 19 else 0)
            grain = 1.6*math.sin(x*.42 + .6*math.sin(y*.034)) + rng.uniform(-1.5,1.5)
            row.extend(max(0,min(255,round(c+seam+edge+grain))) for c in (125,141,102))
        rows.append(row)
    png("painted_beadboard",rows)

paper("botanical_paper", (220,195,151), (137,148,94), (181,113,99), (160,115,56))
paper("upstairs_paper", (192,205,179), (117,149,129), (217,192,139), (154,122,76))
wainscot()
