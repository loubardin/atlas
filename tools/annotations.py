#!/usr/bin/env python3
"""
Annotations cartographiques (couche d'INTERPRÉTATION, distincte de la géométrie).

- river : tracé du nom « L'Azergues ». Les points sont recopiés tels quels
  depuis l'entité « waterlines » indiquée (aucun point inventé) ; seule la
  portion comprise dans le cadre de la feuille est conservée.
- historic : zone du bourg ancien de Chazay, ellipse approximative tracée
  autour du noyau bâti dense ; elle ne sert qu'à la mise en valeur graphique
  (teinte des toits, lavis doré). Elle ne crée ni ne déplace aucun bâtiment.
- labels : repères textuels descriptifs.

Usage : python3 tools/annotations.py data
"""
import json, re, sys, os

RIVER_FEATURE = 19  # plus long tracé de « waterlines » : l'Azergues traversant Chazay

def main(d):
    geo = json.load(open(os.path.join(d, "chazay.geo.json"), encoding="utf-8"))
    bx, by, bw, bh = geo["meta"]["bounds"]
    f = geo["layers"]["waterlines"][RIVER_FEATURE]
    n = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", f[0])))
    pts = [[n[i], n[i + 1]] for i in range(0, len(n), 2)]
    inside = [p for p in pts if bx <= p[0] <= bx + bw and by <= p[1] <= by + bh]
    ann = {
        "nature": "interprétation cartographique — distincte de la géométrie OSM",
        "historic": {"cx": 4198, "cy": 4652, "rx": 150, "ry": 135,
                     "note": "noyau ancien de Chazay, contour approximatif à usage graphique"},
        "labels": [{"name": "Bourg médiéval", "x": 4198, "y": 4485,
                    "note": "repère descriptif du centre historique"}],
        "river": {"name": "L’Azergues", "source": f"waterlines[{RIVER_FEATURE}]",
                  "first": 900, "every": 1700, "points": inside},
    }
    with open(os.path.join(d, "annotations.json"), "w", encoding="utf-8") as fh:
        json.dump(ann, fh, ensure_ascii=False, separators=(",", ":"))
    print("river points", len(inside))

if __name__ == "__main__":
    main(sys.argv[1])
