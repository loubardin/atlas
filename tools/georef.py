#!/usr/bin/env python3
"""
Calage géographique de la carte (exécuté par GitHub Actions, qui a accès au réseau).

Principe : la géométrie de la carte provient d'OpenStreetMap. On télécharge les
emprises (boîtes englobantes) des bâtiments OSM de la zone, on les superpose aux
bâtiments de la carte, et on en déduit la formule exacte longitude/latitude -> carte.

1. Projection locale équirectangulaire (u vers l'est, v vers le nord, en mètres).
2. Alignement grossier : corrélation (FFT) des centres de bâtiments rastérisés à 10 m,
   pour plusieurs échelles candidates.
3. Ajustement fin : appariement au plus proche voisin + moindres carrés sur les coins
   des boîtes, avec un polynôme du 2e degré (absorbe une éventuelle projection Mercator).
4. Résultat : data/georef.json (coefficients, nombre de paires, erreur RMS en mètres).
En cas d'échec, le fichier contient le message d'erreur (lisible depuis le dépôt).
"""
import json, math, sys, os, time, urllib.request, urllib.parse
import numpy as np
from scipy.spatial import cKDTree
from scipy.signal import fftconvolve
from scipy.ndimage import gaussian_filter

R = 6378137.0
LAT0, LON0 = 45.874, 4.711          # point de départ approximatif (Chazay) ; affiné ensuite
BBOX = (45.80, 4.62, 45.95, 4.80)   # s, w, n, e : couvre largement la feuille
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "georef.json")
ENDPOINTS = ["https://overpass-api.de/api/interpreter",
             "https://overpass.kumi.systems/api/interpreter",
             "https://overpass.private.coffee/api/interpreter"]


def proj(lon, lat):
    lon, lat = np.asarray(lon, float), np.asarray(lat, float)
    u = R * np.radians(lon - LON0) * math.cos(math.radians(LAT0))
    v = R * np.radians(lat - LAT0)
    return u, v


def terms(u, v):
    u, v = u / 1000.0, v / 1000.0   # kilomètres : meilleur conditionnement
    return np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], axis=1)


def overpass():
    q = '[out:json][timeout:300];way["building"](%s,%s,%s,%s);out bb;' % BBOX
    last = None
    for ep in ENDPOINTS:
        for attempt in range(2):
            try:
                req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": q}).encode(),
                                             headers={"User-Agent": "atlas-chazay-georef/1.0"})
                with urllib.request.urlopen(req, timeout=360) as r:
                    return json.load(r)["elements"]
            except Exception as e:
                last = f"{ep}: {e}"
                time.sleep(10)
    raise RuntimeError("Overpass indisponible — " + str(last))


def coarse(map_c, osm_uv, scales):
    """Translation (et échelle) par corrélation de grilles à 10 m."""
    cell = 10.0
    mx0, my0 = map_c.min(0) - 500
    mx1, my1 = map_c.max(0) + 500
    M = np.zeros((int((my1 - my0) / cell) + 1, int((mx1 - mx0) / cell) + 1))
    ix = ((map_c[:, 0] - mx0) / cell).astype(int); iy = ((map_c[:, 1] - my0) / cell).astype(int)
    np.add.at(M, (iy, ix), 1)
    M = gaussian_filter(M, 1.0)
    best = None
    for s in scales:
        x = osm_uv[:, 0] * s
        y = -osm_uv[:, 1] * s                    # carte : y vers le bas
        ox0, oy0 = x.min() - 500, y.min() - 500
        O = np.zeros((int((y.max() + 500 - oy0) / cell) + 1, int((x.max() + 500 - ox0) / cell) + 1))
        np.add.at(O, (((y - oy0) / cell).astype(int), ((x - ox0) / cell).astype(int)), 1)
        O = gaussian_filter(O, 1.0)
        C = fftconvolve(M, O[::-1, ::-1], mode="full")
        k = np.unravel_index(np.argmax(C), C.shape)
        score = C[k] / (np.sqrt((M ** 2).sum() * (O ** 2).sum()) + 1e-9)
        # pic en k => indice carte n correspond à indice osm n - k + (taille_O - 1)
        dy = (k[0] - (O.shape[0] - 1)) * cell
        dx = (k[1] - (O.shape[1] - 1)) * cell
        tx = mx0 + dx - ox0
        ty = my0 + dy - oy0
        if best is None or score > best[0]:
            best = (score, s, tx, ty)
    return best


def fit(map_bb, osm_bb, osm_uvc, s, tx, ty):
    """Appariement itératif + moindres carrés sur les coins des boîtes."""
    tree = cKDTree((map_bb[:, :2] + map_bb[:, 2:]) / 2)
    cx = osm_uvc[:, 0] * s + tx; cy = -osm_uvc[:, 1] * s + ty
    pred = np.stack([cx, cy], 1)
    coef = None
    for thr in (25, 10, 4, 2, 1):
        d, j = tree.query(pred, distance_upper_bound=thr)
        ok = np.isfinite(d)
        # tailles cohérentes (même bâtiment)
        mw = map_bb[j[ok], 2] - map_bb[j[ok], 0]; mh = map_bb[j[ok], 3] - map_bb[j[ok], 1]
        ou, ov = proj(osm_bb[ok][:, [1, 3]], osm_bb[ok][:, [0, 2]])
        ow = (ou[:, 1] - ou[:, 0]) * s; oh = (ov[:, 1] - ov[:, 0]) * s
        good = (np.abs(mw - ow) < max(1.5, thr / 4) + 0.08 * mw) & (np.abs(mh - oh) < max(1.5, thr / 4) + 0.08 * mh)
        idx = np.where(ok)[0][good]; jj = j[idx]
        if len(idx) < 30:
            raise RuntimeError(f"trop peu de paires ({len(idx)}) au seuil {thr} m")
        # coins : (minlon, maxlat) -> (x0, y0) ; (maxlon, minlat) -> (x1, y1)
        b = osm_bb[idx]
        u1, v1 = proj(b[:, 1], b[:, 2]); u2, v2 = proj(b[:, 3], b[:, 0])
        U = np.concatenate([u1, u2]); V = np.concatenate([v1, v2])
        X = np.concatenate([map_bb[jj, 0], map_bb[jj, 2]]); Y = np.concatenate([map_bb[jj, 1], map_bb[jj, 3]])
        A = terms(U, V)
        cxf, *_ = np.linalg.lstsq(A, X, rcond=None); cyf, *_ = np.linalg.lstsq(A, Y, rcond=None)
        res = np.hypot(A @ cxf - X, A @ cyf - Y)
        # rejet des aberrants puis réajustement
        keep = res < max(3 * np.median(res), 0.5)
        cxf, *_ = np.linalg.lstsq(A[keep], X[keep], rcond=None); cyf, *_ = np.linalg.lstsq(A[keep], Y[keep], rcond=None)
        res = np.hypot(A[keep] @ cxf - X[keep], A[keep] @ cyf - Y[keep])
        coef = (cxf, cyf, len(idx), float(np.sqrt((res ** 2).mean())), float(np.percentile(res, 95)))
        uc, vc = proj((osm_bb[:, 1] + osm_bb[:, 3]) / 2, (osm_bb[:, 0] + osm_bb[:, 2]) / 2)
        T = terms(uc, vc); pred = np.stack([T @ cxf, T @ cyf], 1)
    return coef


def run(elements=None):
    geo = json.load(open(os.path.join(ROOT, "data", "chazay.geo.json"), encoding="utf-8"))
    map_bb = np.array([f[1:5] for f in geo["layers"]["buildings"]], float)
    if elements is None:
        elements = overpass()
    bb = [e["bounds"] for e in elements if e.get("bounds")]
    osm_bb = np.array([[b["minlat"], b["minlon"], b["maxlat"], b["maxlon"]] for b in bb], float)
    u, v = proj((osm_bb[:, 1] + osm_bb[:, 3]) / 2, (osm_bb[:, 0] + osm_bb[:, 2]) / 2)
    osm_uvc = np.stack([u, v], 1)
    c = math.cos(math.radians(LAT0))
    score, s, tx, ty = coarse((map_bb[:, :2] + map_bb[:, 2:]) / 2, osm_uvc, [1.0, 1 / c, c, 0.98, 1.02])
    cxf, cyf, n, rms, p95 = fit(map_bb, osm_bb, osm_uvc, s, tx, ty)
    out = {
        "method": "superposition des emprises OSM sur les bâtiments de la carte",
        "projection": {"type": "équirectangulaire locale", "lat0": LAT0, "lon0": LON0, "R": R,
                       "u": "R·rad(lon−lon0)·cos(lat0) / 1000", "v": "R·rad(lat−lat0) / 1000"},
        "terms": ["1", "u", "v", "u²", "u·v", "v²"],
        "x": [float(a) for a in cxf], "y": [float(a) for a in cyf],
        "pairs": int(n), "rms_m": round(rms, 3), "p95_m": round(p95, 3),
        "coarse": {"scale": s, "score": round(float(score), 4)},
        "osm_buildings": len(bb), "date": time.strftime("%Y-%m-%d"),
    }
    return out


if __name__ == "__main__":
    try:
        out = run()
    except Exception as e:
        out = {"error": f"{type(e).__name__}: {e}", "date": time.strftime("%Y-%m-%d %H:%M")}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print(json.dumps(out, ensure_ascii=False, indent=1))
