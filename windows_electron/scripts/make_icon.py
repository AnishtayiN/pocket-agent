# -*- coding: utf-8 -*-
"""Aura icon generator — pure stdlib (zlib + struct), produces build/icon.ico
with PNG-compressed 256/48/32/16 frames: the aurora orb mascot.

Manual utility, not part of the build: no build script, workflow, or doc
invokes it. Run by hand when the icon needs regenerating
(moved from windows_electron/tools/ to windows_electron/scripts/,
Task 22 / Finding 33)."""
import struct, zlib, os

BG = (7, 11, 20, 0)          # transparent around the orb


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def render(size):
    """Aurora mascot orb: teal→violet glossy sphere + ring + spark."""
    px = bytearray()
    c = (size - 1) / 2.0
    r = size * 0.42
    ring_r = size * 0.47
    ring_w = max(1.0, size * 0.035)
    for y in range(size):
        px.append(0)  # filter: none
        for x in range(size):
            dx, dy = x - c, y - c
            d = (dx * dx + dy * dy) ** 0.5
            col = None
            alpha = 0
            # orbit ring (elliptical, tilted feel)
            ex, ey = dx, dy * 1.9
            ed = (ex * ex + ey * ey) ** 0.5
            if abs(ed - ring_r) < ring_w:
                t = max(0.0, min(1.0, (ed - ring_r + ring_w) / (2 * ring_w)))
                ring_col = lerp((34, 211, 238), (192, 132, 252), (x / size + y / size) / 2)
                col, alpha = ring_col, int(220 * (1 - abs(t - 0.5) * 2) * 0.9)
            # glossy body
            if d <= r:
                # radial: teal top-left → indigo → violet bottom-right
                t = min(1.0, ((dx + r * 0.45) ** 2 + (dy + r * 0.5) ** 2) ** 0.5 / (1.7 * r))
                if t < 0.45:
                    col = lerp((125, 233, 250), (129, 140, 248), t / 0.45)
                else:
                    col = lerp((129, 140, 248), (74, 46, 130), (t - 0.45) / 0.55)
                alpha = 255
                # specular spark
                sd = ((dx + r * 0.42) ** 2 + (dy + r * 0.5) ** 2) ** 0.5
                if sd < r * 0.18:
                    k = 1 - sd / (r * 0.18)
                    col = lerp(col, (240, 250, 255), k * 0.95)
                # dark eyes (mascot face) — only on the 256px frame detail
                if size >= 48:
                    for sx in (-0.17, 0.17):
                        exd = dx - sx * r
                        eyd = dy + r * 0.06
                        if (exd * exd + eyd * eyd * 1.4) ** 0.5 < r * 0.09:
                            col, alpha = (11, 16, 36), 255
                    sm = ((dx) ** 2 + ((dy - r * 0.30) * 1.6) ** 2) ** 0.5
                    if r * 0.26 < sm < r * 0.32 and dy > r * 0.12:
                        col, alpha = (11, 16, 36), 255
                # rim shade
                if d > r * 0.92:
                    k = (d - r * 0.92) / (r * 0.08)
                    col = lerp(col, (10, 8, 26), k * 0.55)
            if col is not None:
                px += bytes([col[0], col[1], col[2], alpha])
            else:
                px += bytes([0, 0, 0, 0])
    return bytes(px)


def png_chunk(tag, data):
    return (struct.pack(">I", len(data)) + tag + data +
            struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))


def make_png(size):
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" +
            png_chunk(b"IHDR", ihdr) +
            png_chunk(b"IDAT", zlib.compress(render(size), 9)) +
            png_chunk(b"IEND", b""))


def make_ico(path):
    sizes = [16, 32, 48, 256]
    pngs = [make_png(s) for s in sizes]
    out = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    for s, data in zip(sizes, pngs):
        b = s if s < 256 else 0
        out += struct.pack("<BBBBHHII", b, b, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    out += b"".join(pngs)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(out)
    print("icon written:", path, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    make_ico(os.path.join(os.path.dirname(__file__), "..", "build", "icon.ico"))
