#!/usr/bin/env python3
"""Test rooms with uneven walls for DXF import (docs/NERAVNI_ZIDOVI.md).

Writes fixtures/rooms/<id>.dxf (R12 ASCII, mm), <id>.json (true geometry + expected analysis) and <id>.png (preview).
The JSON `expected` block is what the engine's wall analysis must return (same rules as docs/NERAVNI_ZIDOVI.md §3),
computed from the walls as the project stores them (profile samples every 100 mm, linear between them), not from the true curve.
Change a rule = change it here and in the doc, then: python3 tools/make_rooms.py fixtures/rooms

Coordinates: DXF / JSON in mm, X right, Y up (the app flips Y on import, like parseDxf). The inner room contour runs
counter-clockwise, so the room is on the LEFT of each wall; `dev` > 0 = the wall face comes INTO the room.
Noise for the scanner-style file uses a fixed seed: the output is the same on every run.
"""
import json, math, os, random, sys

H = 2600  # room height
SETTINGS = {  # workshop settings (Podešavanja → Montaža), defaults
    "ignore": 2, "silikon": 4, "lajsna": 15, "skrojiti": 40,  # mm: gap ≤ ignore: nothing; ≤ silikon; ≤ lajsna; ≤ skrojiti; above: proveri
    "angleTol": 0.3,  # deg: corner treated as square below this
    "legAdjust": 25,  # mm: leg height adjustment range
    "soklaScribe": 3,  # mm: floor difference under a run above which the plinth is scribed
    "scribeAllowance": 20,  # mm: extra width ordered on fillers / end panels to scribe
}
BANDS = {"base": (100, 900), "wall": (1400, 2120), "tall": (0, 2100)}
DEPTH = {"base": 600, "wall": 350, "tall": 600}


# ---------- geometry ----------
def ray(p, ang_deg, length):
    a = math.radians(ang_deg)
    return (p[0] + length * math.cos(a), p[1] + length * math.sin(a))


def quad(L_A, L_D, th0, th1, L_B):
    """A from P0 along +x; interior angle th0 at P0 (between D and A) and th1 at P1 (between A and B)."""
    P0 = (0.0, 0.0); P1 = (L_A, 0.0)
    P3 = ray(P0, th0, L_D); P2 = ray(P1, 180 - th1, L_B)
    return [P0, P1, P2, P3]


def r1(v):
    return round(v, 1)


class Wall:
    def __init__(self, wid, a, b, prof=None, plumb=0, thickness=200):
        self.id, self.a, self.b, self.plumb, self.thickness = wid, a, b, plumb, thickness
        self.L = math.dist(a, b)
        self.u = ((b[0] - a[0]) / self.L, (b[1] - a[1]) / self.L)
        self.n = (-self.u[1], self.u[0])  # into the room
        self.prof = prof or (lambda t: 0.0)

    def pt(self, t, dev=0.0):
        return (self.a[0] + self.u[0] * t + self.n[0] * dev, self.a[1] + self.u[1] * t + self.n[1] * dev)

    def dev(self, t, h=0):
        return self.prof(t) + self.plumb * h / H

    def samples(self):
        """The profile as the project stores it (Wall.profile): every 100 mm, 0.1 mm."""
        return [(t, r1(self.prof(t))) for t in range(0, int(self.L) + 1, 100)]

    def mdev(self, t, h=0):
        """Deviation the engine sees: the stored samples, linear between them, held past the last one; + plumb."""
        s = self.samples()
        if t <= s[0][0]: d = s[0][1]
        elif t >= s[-1][0]: d = s[-1][1]
        else:
            i = int(t // 100); (t0, d0), (t1, d1) = s[i], s[i + 1]
            d = d0 + (d1 - d0) * (t - t0) / (t1 - t0)
        return d + self.plumb * h / H


def interior_angle(prev, nxt):
    """Interior angle at the corner where wall `prev` ends and `nxt` starts (CCW polygon)."""
    a = math.atan2(-prev.u[1], -prev.u[0]); b = math.atan2(nxt.u[1], nxt.u[0])
    d = math.degrees(b - a) % 360
    return 360 - d if d > 180 else d  # CCW polygon: interior on the left


def bow(d, L):
    return lambda t: d * math.sin(math.pi * min(max(t, 0), L) / L)


def bump(center, width, d):
    return lambda t: d * max(0.0, math.cos(math.pi * (t - center) / width)) if abs(t - center) < width / 2 else 0.0


def add(*fs):
    return lambda t: sum(f(t) for f in fs)


# ---------- analysis (the rules of docs/NERAVNI_ZIDOVI.md §3) ----------
def solution(g, band):
    s = SETTINGS
    if g <= s["ignore"]: return None
    if g <= s["silikon"]: return "silikon"
    if g <= s["lajsna"]: return "lajsna" if band == "base" else "maska"
    if g <= s["skrojiti"]: return "skrojiti"
    return "proveri"


def analyse(room):
    walls = {w.id: w for w in room["walls_obj"]}
    order = [w.id for w in room["walls_obj"]]
    runs, corners, floor = [], [], []

    def run_devs(run):
        w = walls[run["wall"]]; lo, hi = BANDS[run["band"]]
        ts = list(range(run["from"], run["to"] + 1, 10))
        if ts[-1] != run["to"]: ts.append(run["to"])
        return ts, [max(w.mdev(t, h) for h in (lo, hi)) for t in ts], [min(w.mdev(t, h) for h in (lo, hi)) for t in ts]

    # Units standing on the floor along one wall (base + tall) keep one front line, so they share one back line;
    # wall units have their own line.
    line = {}
    for run in room["runs"]:
        key = (run["wall"], "wall" if run["band"] == "wall" else "floor")
        line[key] = max(line.get(key, -1e9), max(run_devs(run)[1]))
    for run in room["runs"]:
        w = walls[run["wall"]]; band = run["band"]
        ts, devmax, devmin = run_devs(run)
        # units stand on the most protruding point of their line: back line moved `o` into the room
        o = line[(run["wall"], "wall" if band == "wall" else "floor")]
        gaps = [o - d for d in devmin]
        segs, cur = [], None
        for t, g in zip(ts, gaps):
            if g > SETTINGS["ignore"]:
                if cur is None: cur = {"from": t, "to": t, "maxGap": g}
                cur["to"] = t; cur["maxGap"] = max(cur["maxGap"], g)
            elif cur: segs.append(cur); cur = None
        if cur: segs.append(cur)
        for s in segs:
            s["maxGap"] = r1(s["maxGap"]); s["solution"] = solution(s["maxGap"], band)
        runs.append({"wall": w.id, "band": band, "from": run["from"], "to": run["to"],
                     "offset": r1(o), "maxGap": r1(max(gaps)), "strips": segs})
        # floor under base / tall runs
        if band in ("base", "tall") and room.get("floor"):
            f = room["floor"]
            if f["wall"] == w.id:
                z = [f["start"] + (f["end"] - f["start"]) * t / w.L for t in (run["from"], run["to"])]
                dz = abs(z[1] - z[0])
                floor.append({"wall": w.id, "band": band, "from": run["from"], "to": run["to"], "diff": r1(dz),
                              "legs": "ok" if dz <= SETTINGS["legAdjust"] else "premalo",
                              "sokla": "skrojiti" if dz > SETTINGS["soklaScribe"] else None})
    # corners touched by a run
    for i, wid in enumerate(order):
        w = walls[wid]; prev = walls[order[i - 1]]
        th = interior_angle(prev, w); dev = th - 90
        here = [r for r in room["runs"] if (r["wall"] == wid and r["from"] == 0) or (r["wall"] == prev.id and r["to"] == round(prev.L))]
        if not here: continue
        L_shape = any(r["wall"] == wid and r["from"] == 0 for r in here) and any(r["wall"] == prev.id and r["to"] == round(prev.L) for r in here)
        c = {"between": [prev.id, wid], "angle": r1(th), "deviation": r1(dev)}
        if abs(dev) >= SETTINGS["angleTol"]:
            d = max(DEPTH[r["band"]] for r in here)
            g = d * math.tan(math.radians(abs(dev)))
            c["gapAtDepth"] = r1(g); c["depth"] = d
            c["kind"] = "tupi" if dev > 0 else "ostri"
            if L_shape:
                c["worktop"] = {"joint": "kosi spoj", "cut": r1(th / 2)}
                c["solution"] = "ugaoni element upija razliku; spoj radnih ploča pod uglom"
            elif dev > 0:
                c["solution"] = "zazor spreda: passe/stranica skrojiti po zidu (+%d mm za skrojavanje)" % SETTINGS["scribeAllowance"]
            else:
                c["solution"] = "spreda kraće za %.0f mm: odmaknuti element ili skrojiti stranicu" % g
        # side wall out of plumb against a tall end unit
        for r in here:
            if r["band"] == "tall":
                side = w if r["wall"] == prev.id else prev
                if side.plumb:
                    c["sideTop"] = r1(abs(side.plumb) * BANDS["tall"][1] / H)
                    c["solution"] = (c.get("solution", "") + "; " if c.get("solution") else "") + "zid nije u vertikali: produžena stranica / passe skrojiti po visini"
        corners.append(c)
    warnings = []
    for r in runs:
        for s in r["strips"]:
            warnings.append({"code": "zid-neravan", "wall": r["wall"], "band": r["band"], "from": s["from"], "to": s["to"], "maxGap": s["maxGap"], "solution": s["solution"]})
    for c in corners:
        if "gapAtDepth" in c and c["gapAtDepth"] > SETTINGS["ignore"]:
            warnings.append({"code": "ugao-nije-90", "between": c["between"], "angle": c["angle"], "gapAtDepth": c["gapAtDepth"]})
        if c.get("sideTop", 0) > SETTINGS["ignore"]:
            warnings.append({"code": "zid-nije-vertikalan", "between": c["between"], "top": c["sideTop"]})
    for f in floor:
        if f["sokla"] or f["legs"] != "ok":
            warnings.append({"code": "pod-neravan", "wall": f["wall"], "diff": f["diff"], "legs": f["legs"]})
    return {"runs": runs, "corners": corners, "floor": floor, "warnings": warnings}


# ---------- DXF R12 ----------
class Dxf:
    def __init__(self):
        self.ents = []; self.layers = {"0": 7}

    def layer(self, name, color):
        self.layers[name] = color

    def line(self, p, q, layer):
        self.ents.append(f"0\nLINE\n8\n{layer}\n10\n{p[0]:.2f}\n20\n{p[1]:.2f}\n30\n0.0\n11\n{q[0]:.2f}\n21\n{q[1]:.2f}\n31\n0.0")

    def poly(self, pts, layer, closed=False):
        s = [f"0\nPOLYLINE\n8\n{layer}\n66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n{1 if closed else 0}"]
        s += [f"0\nVERTEX\n8\n{layer}\n10\n{x:.2f}\n20\n{y:.2f}\n30\n0.0" for x, y in pts]
        s.append(f"0\nSEQEND\n8\n{layer}")
        self.ents.append("\n".join(s))

    def arc(self, c, r, a0, a1, layer):
        self.ents.append(f"0\nARC\n8\n{layer}\n10\n{c[0]:.2f}\n20\n{c[1]:.2f}\n30\n0.0\n40\n{r:.2f}\n50\n{a0:.3f}\n51\n{a1:.3f}")

    def text(self, p, h, s, layer):
        self.ents.append(f"0\nTEXT\n8\n{layer}\n10\n{p[0]:.2f}\n20\n{p[1]:.2f}\n30\n0.0\n40\n{h}\n1\n{s}")

    def save(self, path):
        lt = "\n".join(f"0\nLAYER\n2\n{n}\n70\n0\n62\n{c}\n6\nCONTINUOUS" for n, c in self.layers.items())
        out = ("0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n9\n$DWGCODEPAGE\n3\nANSI_1250\n0\nENDSEC\n"
               f"0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n{len(self.layers)}\n{lt}\n0\nENDTAB\n0\nENDSEC\n"
               "0\nSECTION\n2\nENTITIES\n" + "\n".join(self.ents) + "\n0\nENDSEC\n0\nEOF\n")
        with open(path, "w", encoding="cp1250", newline="\r\n") as f:
            f.write(out)


def wall_points(w, step, noise=0.0, rng=None):
    n = max(1, int(round(w.L / step)))
    pts = []
    for i in range(n):
        t = w.L * i / n
        e = rng.uniform(-noise, noise) if (noise and 0 < i) else 0.0
        pts.append(w.pt(t, w.prof(t) + e))
    return pts


def contour(walls, step=100, noise=0.0, rng=None):
    pts = []
    for w in walls: pts += wall_points(w, step, noise, rng)
    return pts


def opening_marks(d, room, layer_w, layer_d):
    walls = {w.id: w for w in room["walls_obj"]}
    for o in room.get("openings", []):
        w = walls[o["wall"]]; t0, t1 = o["offset"], o["offset"] + o["width"]
        a, b = w.pt(t0, w.prof(t0)), w.pt(t1, w.prof(t1))
        ao, bo = w.pt(t0, -w.thickness), w.pt(t1, -w.thickness)
        if o["kind"] == "window":
            d.line(a, ao, layer_w); d.line(b, bo, layer_w)
            for k in (0.35, 0.65):
                d.line(w.pt(t0, -w.thickness * k), w.pt(t1, -w.thickness * k), layer_w)
        else:
            d.line(a, ao, layer_d); d.line(b, bo, layer_d)
            hinge = a; r = o["width"]
            ang = math.degrees(math.atan2(w.u[1], w.u[0])); nang = math.degrees(math.atan2(w.n[1], w.n[0]))
            d.line(hinge, (hinge[0] + w.n[0] * r, hinge[1] + w.n[1] * r), layer_d)
            a0, a1 = sorted([ang % 360, nang % 360])
            if a1 - a0 > 180: a0, a1 = a1, a0 + 360
            d.arc(hinge, r, a0, a1, layer_d)


def write_cad(room, path):
    """Plain CAD drawing: inner contour as one closed polyline on ZIDOVI (points every 100 mm where the wall bows)."""
    d = Dxf(); d.layer("ZIDOVI", 7); d.layer("PROZORI", 4); d.layer("VRATA", 3); d.layer("KOTE", 8)
    pts = []
    for w in room["walls_obj"]:
        pts += wall_points(w, 100) if room.get("bowed", {}).get(w.id) else [w.a]
    d.poly(pts, "ZIDOVI", closed=True)
    # outer face (straight, wall thickness)
    out = []
    ws = room["walls_obj"]
    for i, w in enumerate(ws):
        p = ws[i - 1]
        out.append(offset_corner(p, w))
    d.poly(out, "ZIDOVI", closed=True)
    opening_marks(d, room, "PROZORI", "VRATA")
    for w in ws:
        m = w.pt(w.L / 2, -w.thickness - 150)
        d.text(m, 80, f"{w.id} {w.L:.0f}", "KOTE")
    d.save(path)


def offset_corner(p, w):
    """Outer corner: intersection of the two walls' outer lines (chords moved out by thickness)."""
    a1 = (p.a[0] - p.n[0] * p.thickness, p.a[1] - p.n[1] * p.thickness); u1 = p.u
    a2 = (w.a[0] - w.n[0] * w.thickness, w.a[1] - w.n[1] * w.thickness); u2 = w.u
    den = u1[0] * u2[1] - u1[1] * u2[0]
    s = ((a2[0] - a1[0]) * u2[1] - (a2[1] - a1[1]) * u2[0]) / den
    return (a1[0] + u1[0] * s, a1[1] + u1[1] * s)


def write_scanner(room, path, seed=7):
    """Laser-scanner style (2Dscanner / DISTO export): one layer, a closed polyline with a point every 50 mm and ±1.5 mm
    noise, door as a gap (two jamb lines), window as a separate short polyline, no thickness, no text."""
    rng = random.Random(seed)
    d = Dxf(); d.layer("SCAN", 1); d.layer("OTVORI", 5)
    walls = {w.id: w for w in room["walls_obj"]}
    doors = [o for o in room.get("openings", []) if o["kind"] == "door"]
    pts = contour(room["walls_obj"], 50, 1.5, rng)
    # cut the polyline at the door: points inside the door span are dropped and the run is split
    if doors:
        o = doors[0]; w = walls[o["wall"]]
        t0, t1 = o["offset"], o["offset"] + o["width"]
        def inside(p):
            v = (p[0] - w.a[0], p[1] - w.a[1]); t = v[0] * w.u[0] + v[1] * w.u[1]; dn = v[0] * w.n[0] + v[1] * w.n[1]
            return t0 < t < t1 and abs(dn) < 60
        i = next(k for k, p in enumerate(pts) if inside(p))
        j = max(k for k, p in enumerate(pts) if inside(p))
        open_run = pts[j + 1:] + pts[:i]
        a, b = w.pt(t0, w.prof(t0)), w.pt(t1, w.prof(t1))
        d.poly([b] + open_run + [a], "SCAN")
        d.line(a, w.pt(t0, -120), "SCAN"); d.line(b, w.pt(t1, -120), "SCAN")
    else:
        d.poly(pts, "SCAN", closed=True)
    for o in room.get("openings", []):
        if o["kind"] != "window": continue
        w = walls[o["wall"]]
        d.poly([w.pt(o["offset"], -40), w.pt(o["offset"] + o["width"], -40)], "OTVORI")
    d.save(path)


def write_architect(room, path):
    """Architect's flat plan: double-line walls, door arcs, window lines, dimension text, furniture to ignore."""
    d = Dxf()
    for n, c in (("A-ZID", 7), ("A-ZID-PREGRADNI", 7), ("A-VRATA", 3), ("A-PROZOR", 4), ("A-KOTE", 8), ("A-NAMESTAJ", 9), ("A-TEKST", 2)):
        d.layer(n, c)
    ws = room["walls_obj"]
    d.poly([w.a for w in ws], "A-ZID", closed=True)
    d.poly([offset_corner(ws[i - 1], w) for i, w in enumerate(ws)], "A-ZID", closed=True)
    # neighbouring room (dnevna soba) to the left: the import must let the user pick the kitchen
    x0 = ws[0].a[0]; y0 = ws[0].a[1]; Hh = ws[3].L if len(ws) > 3 else 3000
    d.poly([(x0 - 120, y0), (x0 - 120 - 4200, y0), (x0 - 120 - 4200, y0 + Hh), (x0 - 120, y0 + Hh)], "A-ZID-PREGRADNI")
    d.poly([(x0 - 120 - 4200 - 250, y0 - 250), (x0 - 120 - 4200 - 250, y0 + Hh + 250)], "A-ZID")
    opening_marks(d, room, "A-PROZOR", "A-VRATA")
    for w in ws:
        m = w.pt(w.L / 2, -w.thickness - 220)
        d.line(w.pt(0, -w.thickness - 300), w.pt(w.L, -w.thickness - 300), "A-KOTE")
        d.text(m, 100, f"{w.L / 10:.0f}", "A-KOTE")
    cx = sum(w.a[0] for w in ws) / len(ws); cy = sum(w.a[1] for w in ws) / len(ws)
    d.text((cx - 300, cy), 150, "KUHINJA", "A-TEKST"); d.text((cx - 300, cy - 220), 100, "P=10,80 m2", "A-TEKST")
    d.text((x0 - 2600, y0 + Hh / 2), 150, "DNEVNA SOBA", "A-TEKST")
    # furniture: table + chairs (must be ignored by the import)
    d.poly([(x0 - 3200, y0 + 900), (x0 - 2000, y0 + 900), (x0 - 2000, y0 + 1700), (x0 - 3200, y0 + 1700)], "A-NAMESTAJ", closed=True)
    for k in range(3):
        d.arc((x0 - 2950 + k * 400, y0 + 700), 160, 0, 360, "A-NAMESTAJ")
    d.save(path)


# ---------- preview ----------
def preview(room, path, title):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    ws = room["walls_obj"]
    fig, ax = plt.subplots(figsize=(7.2, 5.6), dpi=110)
    ax.set_aspect("equal"); ax.axis("off")
    EX = 20  # deviations drawn ×20
    for w in ws:
        ts = [w.L * i / 120 for i in range(121)]
        ax.plot(*zip(*[w.a, w.b]), color="#C9CFC9", lw=1, ls="--")
        ax.plot(*zip(*[w.pt(t, w.prof(t) * EX) for t in ts]), color="#1F2B24", lw=2)
        m = w.pt(w.L / 2, -260)
        ax.text(*m, f"{w.id}  {w.L:.0f}", ha="center", va="center", fontsize=8, color="#1D4632")
    for i, w in enumerate(ws):
        th = interior_angle(ws[i - 1], w)
        if abs(th - 90) >= 0.05 and abs(th - 270) >= 0.05:
            ax.text(w.a[0], w.a[1], f" {th:.1f}°", fontsize=8, color="#7C2D0A", ha="left", va="bottom")
    an = room["expected"]
    for r in an["runs"]:
        w = {x.id: x for x in ws}[r["wall"]]
        off = {"base": 300, "wall": 520, "tall": 300}[r["band"]]
        col = {"base": "#2E6B4E", "wall": "#6B4A33", "tall": "#C49A6C"}[r["band"]]
        ax.plot(*zip(*[w.pt(r["from"], off), w.pt(r["to"], off)]), color=col, lw=5, alpha=.35, solid_capstyle="butt")
        for s in r["strips"]:
            ax.plot(*zip(*[w.pt(s["from"], off), w.pt(s["to"], off)]), color="#C2410C", lw=5, solid_capstyle="butt")
            m = w.pt((s["from"] + s["to"]) / 2, off + 170)
            ax.text(*m, f"{s['maxGap']:.0f} mm {s['solution']}", fontsize=7, color="#7C2D0A", ha="center")
    ax.set_title(title + "   (odstupanja ×20)", fontsize=10, color="#1F2B24", loc="left", pad=22)
    fig.tight_layout(); fig.savefig(path); plt.close(fig)


# ---------- rooms ----------
def rooms():
    R = []

    def rect(L, W):
        return [(0, 0), (L, 0), (L, W), (0, W)]

    def mk(rid, name, about, pts, profs=None, plumbs=None, thick=None, **kw):
        ids = "ABCDEFGHIJKL"
        ws = []
        for i, p in enumerate(pts):
            q = pts[(i + 1) % len(pts)]; wid = ids[i]
            ws.append(Wall(wid, p, q, (profs or {}).get(wid), (plumbs or {}).get(wid, 0), (thick or {}).get(wid, 200)))
        r = {"id": rid, "name": name, "about": about, "walls_obj": ws, "bowed": {k: True for k in (profs or {})}}
        r.update(kw); R.append(r)
        return r

    mk("01-pravougaona", "Pravougaona, prava", "Kontrolni slučaj: zidovi ravni, uglovi 90°, pod ravan. Nema upozorenja.",
       rect(3600, 3000),
       openings=[{"wall": "C", "kind": "window", "offset": 1200, "width": 1200, "height": 1400, "sill": 900},
                 {"wall": "D", "kind": "door", "offset": 1800, "width": 900, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}, {"wall": "A", "band": "wall", "from": 0, "to": 3600}])

    mk("02-ugao-87", "Oštar ugao 87°", "Ugao A/B je 87°: L kuhinja, elementi prate svaki zid, razliku upija ugaoni element i kosi spoj radnih ploča.",
       quad(3600, 3000, 90, 87, 3000),
       openings=[{"wall": "D", "kind": "door", "offset": 1900, "width": 800, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}, {"wall": "B", "band": "base", "from": 0, "to": 1800},
             {"wall": "A", "band": "wall", "from": 0, "to": 3600}])

    mk("03-ugao-93", "Tupi ugao 93°", "Ugao A/B je 93°: isto kao 02, ugao otvoren — trougao iza ugaonog elementa.",
       quad(3600, 3000, 90, 93, 3000),
       openings=[{"wall": "D", "kind": "door", "offset": 1900, "width": 800, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}, {"wall": "B", "band": "base", "from": 0, "to": 1800},
             {"wall": "A", "band": "wall", "from": 0, "to": 3600}])

    L_A = 3600
    mk("04-trapez", "Trapez (92° / 88,5°)", "Kuhinja u nizu između dva zida koja nisu pod 90°: na početku zazor spreda (passe skrojiti), na kraju visoki element ne staje spreda.",
       quad(L_A, 2900, 92, 88.5, 2900),
       openings=[{"wall": "C", "kind": "door", "offset": 1400, "width": 900, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3000}, {"wall": "A", "band": "tall", "from": 3000, "to": 3600},
             {"wall": "A", "band": "wall", "from": 0, "to": 3000}])

    mk("05-stomak", "Zid sa stomakom (+12 mm)", "Zid A je izbočen 12 mm u sredini. Elementi stoje na najisturenijoj tački: na krajevima zazor 12 mm.",
       rect(3600, 3000), profs={"A": bow(12, 3600)},
       openings=[{"wall": "D", "kind": "door", "offset": 1900, "width": 800, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}, {"wall": "A", "band": "wall", "from": 0, "to": 3600}])

    mk("06-udubljen", "Udubljen zid (−9 mm)", "Zid A je udubljen 9 mm u sredini: zazor u sredini, na krajevima nula.",
       rect(3600, 3000), profs={"A": bow(-9, 3600)},
       openings=[{"wall": "D", "kind": "door", "offset": 1900, "width": 800, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}, {"wall": "A", "band": "wall", "from": 0, "to": 3600}])

    # column on A (1500..1800, 250 deep) and a niche on C — part of the contour
    c = [(0, 0), (1500, 0), (1500, 250), (1800, 250), (1800, 0), (4200, 0), (4200, 3200),
         (2600, 3200), (2600, 3350), (1800, 3350), (1800, 3200), (0, 3200)]
    mk("07-stub-nisa", "Stub i niša", "Stub 300×250 na zidu A (predlog: prepreka, ne zid) i niša 800×150 na zidu C (ostaje deo zida).",
       c, runs=[{"wall": "E", "band": "base", "from": 0, "to": 2400}],
       detect={"columns": [{"parentWalls": ["A", "E"], "offset": 1500, "width": 300, "depth": 250, "walls": ["B", "C", "D"],
                            "becomes": "obstacle column; A + E merge into one wall 4200"}],
               "niches": [{"parentWalls": ["G", "K"], "offset": 1600, "width": 800, "depth": 150, "walls": ["H", "I", "J"],
                           "becomes": "stays as walls (G, H, I, J, K)"}]})

    combo = dict(
        pts=quad(3800, 3200, 90, 91.2, 3200),
        profs={"A": add(bow(7, 3800), bump(2600, 500, 5))},
        plumbs={"B": 8},
        floor={"wall": "A", "start": 0, "end": -9},
        openings=[{"wall": "C", "kind": "window", "offset": 900, "width": 1200, "height": 1400, "sill": 950},
                  {"wall": "D", "kind": "door", "offset": 2100, "width": 900, "height": 2050, "sill": 0}],
        runs=[{"wall": "A", "band": "base", "from": 0, "to": 3200}, {"wall": "A", "band": "tall", "from": 3200, "to": 3800},
              {"wall": "A", "band": "wall", "from": 0, "to": 3200}])
    mk("08-kombinovano", "Stvarna kuhinja (sve zajedno)",
       "Zid A izbočen 7 mm + grudva maltera 5 mm, ugao A/B 91,2°, zid B nagnut 8 mm u vrhu, pod pada 9 mm duž A.",
       combo["pts"], combo["profs"], combo["plumbs"], floor=combo["floor"], openings=combo["openings"], runs=combo["runs"])
    mk("09-skener", "Ista kuhinja, izvoz sa skenera",
       "Isti prostor kao 08, kako ga daje laserski skener: jedna polilinija, tačka na 50 mm, šum ±1,5 mm, vrata kao prekid. Rezultat mora biti isti kao 08 u granici ±2 mm.",
       combo["pts"], combo["profs"], combo["plumbs"], floor=combo["floor"], openings=combo["openings"], runs=combo["runs"], style="skener")

    mk("10-arhitekta", "Plan arhitekte (idealan)",
       "Plan stana: dvostruke linije zidova, vrata sa lukom, prozori, kote, nameštaj i susedna soba. Korisnik bira prostoriju klikom; nameštaj i tekst se ne uvoze.",
       rect(3600, 3000), thick={"A": 250, "B": 250, "C": 250, "D": 120},
       openings=[{"wall": "B", "kind": "window", "offset": 900, "width": 1400, "height": 1400, "sill": 900},
                 {"wall": "D", "kind": "door", "offset": 1900, "width": 800, "height": 2050, "sill": 0}],
       runs=[{"wall": "A", "band": "base", "from": 0, "to": 3600}], style="arhitekta")
    return R


def main(out):
    os.makedirs(out, exist_ok=True)
    index = []
    for r in rooms():
        r["expected"] = analyse(r)
        style = r.get("style", "cad")
        dxf = os.path.join(out, r["id"] + ".dxf")
        {"cad": write_cad, "skener": write_scanner, "arhitekta": write_architect}[style](r, dxf)
        ws = r["walls_obj"]
        data = {
            "id": r["id"], "name": r["name"], "about": r["about"], "style": style, "units": "mm", "height": H,
            "settings": SETTINGS,
            "walls": [{"id": w.id, "a": [r1(w.a[0]), r1(w.a[1])], "b": [r1(w.b[0]), r1(w.b[1])], "length": round(w.L),
                       "thickness": w.thickness, "angleAtStart": r1(interior_angle(ws[i - 1], w)),
                       "plumb": w.plumb,
                       "profile": [{"at": t, "dev": r1(w.prof(t))} for t in range(0, int(w.L) + 1, 100)] if r["bowed"].get(w.id) else [],
                       "flatness": r1(max(w.prof(t) for t in range(0, int(w.L) + 1, 10)) - min(w.prof(t) for t in range(0, int(w.L) + 1, 10)))}
                      for i, w in enumerate(ws)],
            "openings": r.get("openings", []), "floor": r.get("floor"), "runs": r["runs"],
            "detect": r.get("detect"),
            "notInDxf": "plumb and floor are not in a 2D DXF: entered in the import step (Merenja) or from a 3D scan",
            "tolerance": 2 if style == "skener" else 0.5,
            "expected": r["expected"],
        }
        with open(os.path.join(out, r["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        preview(r, os.path.join(out, r["id"] + ".png"), r["name"])
        index.append({"id": r["id"], "name": r["name"], "style": style, "warnings": len(r["expected"]["warnings"])})
        print(r["id"], style, len(r["expected"]["warnings"]), "upozorenja")
    with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "fixtures/rooms")
