#!/usr/bin/env python3
"""
Extraction de la géométrie de l'Atlas de Chazay.

Source : le SVG monolithique de la version 1 (commit 446d755, données
© contributeurs OpenStreetMap, ODbL). Unité : environ 1 mètre, nord en haut.

Le script NE MODIFIE AUCUNE COORDONNÉE : il recopie chaque tracé tel quel
(seule la commande implicite « L » est retirée, ce qui est équivalent en SVG),
et calcule des métadonnées purement dérivées de la géométrie :
  - boîte englobante de chaque entité (index spatial) ;
  - pour les bâtiments : rectangle orienté minimal (centre, angle, longueur,
    largeur, taux de remplissage) servant au dessin des toitures ;
  - pour les vignes : orientation du plus long côté (sens des rangs dessinés).

Usage : python3 tools/extract.py <ancien_index.html> <dossier_data>
"""
import json, math, re, sys, os

LAYERS = ["fields", "forest", "vines", "water", "waterlines", "paths",
          "rail", "major", "roads", "buildings"]
CLOSED = {"fields", "forest", "vines", "water", "buildings"}


def parse(d):
    """Retourne la liste des sous-tracés (listes de points) d'un attribut d."""
    subs, cur = [], None
    for cmd, body in re.findall(r"([MLZ])([^MLZ]*)", d):
        nums = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", body)))
        if cmd == "M":
            cur = []
            subs.append(cur)
        if cmd in "ML":
            for i in range(0, len(nums), 2):
                cur.append((nums[i], nums[i + 1]))
    return subs


def compact(d):
    # « M1,2L3,4L5,6Z » -> « M1,2 3,4 5,6Z » (strictement équivalent)
    return re.sub(r"L", " ", d)


def area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return a / 2


def min_rect(pts):
    """Rectangle orienté d'aire minimale (méthode des côtés)."""
    best = None
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        if (x1, y1) == (x2, y2):
            continue
        t = math.atan2(y2 - y1, x2 - x1)
        c, s = math.cos(t), math.sin(t)
        us = [x * c + y * s for x, y in pts]
        vs = [-x * s + y * c for x, y in pts]
        a = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or a < best[0]:
            best = (a, t, min(us), max(us), min(vs), max(vs))
    _, t, u0, u1, v0, v1 = best
    c, s = math.cos(t), math.sin(t)
    uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
    cx, cy = uc * c - vc * s, uc * s + vc * c
    L, W = u1 - u0, v1 - v0
    if W > L:  # axe principal = côté le plus long
        L, W, t = W, L, t + math.pi / 2
    t = (t + math.pi) % math.pi
    return cx, cy, t, L, W


def longest_edge_angle(pts):
    best, ang = -1, 0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        l = math.hypot(x2 - x1, y2 - y1)
        if l > best:
            best, ang = l, math.atan2(y2 - y1, x2 - x1)
    return (ang + math.pi) % math.pi


r1 = lambda v: round(v, 1)
r3 = lambda v: round(v, 3)


def main(src, out):
    s = open(src, encoding="utf-8").read()
    vb = re.search(r'viewBox="([^"]+)"', s).group(1).split()
    geo = {
        "meta": {
            "name": "Chazay-d'Azergues et environs",
            "source": "© contributeurs OpenStreetMap — ODbL",
            "origin": "Atlas v1, commit 446d755 (géométrie recopiée sans modification)",
            "unit": "≈ 1 mètre ; nord en haut",
            "bounds": [float(v) for v in vb],
        },
        "layers": {},
    }
    for name in LAYERS:
        body = re.search(r'<g id="%s"[^>]*>(.*?)</g>' % name, s, re.S).group(1)
        feats = []
        for d in re.findall(r'<path d="([^"]+)"', body):
            subs = parse(d)
            xs = [p[0] for sp in subs for p in sp]
            ys = [p[1] for sp in subs for p in sp]
            f = [compact(d), r1(min(xs)), r1(min(ys)), r1(max(xs)), r1(max(ys))]
            if name == "buildings":
                outer = max(subs, key=lambda sp: abs(area(sp)))
                cx, cy, t, L, W = min_rect(outer)
                fill = abs(area(outer)) / max(L * W, 1e-6)
                f += [r1(cx), r1(cy), r3(t), r1(L), r1(W), round(fill, 2), len(outer)]
            elif name == "vines":
                f += [r3(longest_edge_angle(max(subs, key=len)))]
            feats.append(f)
        geo["layers"][name] = feats
        print(name, len(feats))

    # Étiquettes : les 12 premières sont les communes (règle de la v1).
    labels = []
    for i, (x, y, t) in enumerate(re.findall(
            r'<text x="([\d.]+)" y="([\d.]+)">([^<]+)</text>', s)):
        t = t.replace("&#x27;", "’")
        labels.append({"name": t, "x": float(x), "y": float(y),
                       "kind": "commune" if i < 12 else "lieu-dit"})

    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "chazay.geo.json"), "w", encoding="utf-8") as fh:
        json.dump(geo, fh, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out, "labels.json"), "w", encoding="utf-8") as fh:
        json.dump({"source": "Atlas v1 (OpenStreetMap)", "labels": labels},
                  fh, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
