# Atlas de Chazay-d’Azergues

Carte interactive de Chazay-d’Azergues et de ses environs — https://loubardin.github.io/atlas/

## Architecture

| Rôle | Fichier | Contenu |
|---|---|---|
| Géographie réelle | `data/chazay.geo.json` | 10 couches OSM (≈ 1 unité = 1 m, nord en haut), coordonnées recopiées sans modification depuis la v1 (commit 446d755) |
| Toponymes | `data/labels.json` | communes et lieux-dits de la v1 |
| Interprétation | `data/annotations.json` | tracé du nom de l’Azergues (points recopiés de `waterlines[19]`) |
| Réglages par zoom | `config/echelles.json` | valeurs par défaut de l’éditeur (une par niveau ×1 → ×32, interpolées) ; les réglages faits sur l’appareil sont mémorisés localement et exportables |
| Thèmes | `themes/*.json` | couleurs, épaisseurs, textures, typographies, seuils de zoom sémantique (`lod`, `labels.*.in/out`) |
| Navigation | `js/view.js` | gestes, inertie, animations — indépendant du rendu |
| Rendu | `js/render.js` | Canvas 2D, index spatial, rendu progressif |
| Textes | `js/labels.js` | taille constante à l’écran, fondus, collisions |
| Interface | `js/ui.js`, `index.html` | commandes, recherche, personnalisation, échelle |
| Outils | `tools/extract.py`, `tools/annotations.py` | régénération des données |

Créer un thème : copier un fichier de `themes/`, l’ajouter à la liste `THEMES` de `js/main.js`. La géographie ne change pas.
Le bouton « Exporter le thème » du panneau produit un fichier de thème complet à partir des réglages en cours.

## Ce qui relève de l’interprétation

Ne modifient aucune géométrie : variation de ton des parcelles, rangs de vigne orientés selon le plus long côté de la parcelle, frondaisons (motif), lignes de rivage, ombres portées, pans de toiture dessinés dans le rectangle orienté de chaque emprise puis découpés par l’emprise réelle (croupes si trapu, deux pans si allongé). Calage GPS : `data/georef.json`, calculé par `tools/georef.py` (GitHub Action « Calage géographique ») en superposant les emprises OSM aux bâtiments de la carte — 17 079 paires, erreur moyenne 4 cm ; 1 unité = 0,9994 m.

Données © contributeurs OpenStreetMap — ODbL.
