#!/usr/bin/env python3
"""
Estampille une nouvelle version avant publication (à lancer avant chaque commit).

Écrit la version dans :
  - version.json (lu sans cache par l'app pour détecter une mise à jour) ;
  - index.html (constante VERSION et ?v= du script principal) ;
  - chaque import entre modules JS (`from './x.js?v=…'`) ;
  - les fetch de données (?v=…).
Ainsi aucun fichier périmé ne peut rester en cache, y compris dans l'app
installée sur l'écran d'accueil iOS.
"""
import json, re, time, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
v = time.strftime("%Y%m%d%H%M%S")

(root / "version.json").write_text(json.dumps({"v": v}) + "\n")

idx = root / "index.html"
s = idx.read_text()
s = re.sub(r"const VERSION = '[^']*'", f"const VERSION = '{v}'", s)
s = re.sub(r'src="js/main\.js(\?v=[^"]*)?"', f'src="js/main.js?v={v}"', s)
idx.write_text(s)

for js in (root / "js").glob("*.js"):
    t = js.read_text()
    t = re.sub(r"from '(\./[\w-]+\.js)(\?v=[^']*)?'", lambda m: f"from '{m.group(1)}?v={v}'", t)
    t = re.sub(r"const V = '[^']*'", f"const V = '{v}'", t)
    js.write_text(t)

print("version", v)
