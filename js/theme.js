// Thèmes : fichiers JSON du dépôt (themes/*.json) + retouches de l'utilisateur,
// et thèmes personnels créés dans l'app (dupliqués ou importés), mémorisés
// dans le navigateur.
const V = '20261203022321'; // estampillé par tools/bump.py
const KEY = id => 'atlas.theme.' + id;
const CUSTOM = 'atlas.customThemes';

const clone = o => JSON.parse(JSON.stringify(o));
function merge(a, b) {
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k] ??= {}, b[k]);
    else a[k] = b[k];
  }
  return a;
}
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export class Themes {
  constructor(builtins) { this.builtins = builtins; this.custom = read(CUSTOM, {}); }

  // Liste complète : thèmes du dépôt puis thèmes personnels
  all() { return [...this.builtins, ...Object.values(this.custom).map(t => ({ id: t.id, name: t.name, custom: true }))]; }
  isCustom(id = this.id) { return !!this.custom[id]; }

  async load(id) {
    if (!this.all().some(t => t.id === id)) id = this.builtins[0].id;
    this.id = id;
    try { localStorage.setItem('atlas.theme', id); } catch {}
    if (this.custom[id]) {
      this.base = this.custom[id]; this.overrides = {};
      this.theme = clone(this.base);
    } else {
      this.base = await (await fetch(`themes/${id}.json?v=${V}`)).json();
      this.overrides = read(KEY(id), {});
      this.theme = merge(clone(this.base), this.overrides);
    }
    return this.theme;
  }

  static saved() { try { return localStorage.getItem('atlas.theme'); } catch { return null; } }

  get(path) { return path.split('.').reduce((o, k) => o?.[k], this.theme); }

  set(path, value) {
    const keys = path.split('.');
    let t = this.theme;
    keys.slice(0, -1).forEach(k => { t = t[k] ??= {}; });
    t[keys.at(-1)] = value;
    if (this.isCustom()) { this.custom[this.id] = clone(this.theme); write(CUSTOM, this.custom); return; }
    let o = this.overrides;
    keys.slice(0, -1).forEach(k => { o = o[k] ??= {}; });
    o[keys.at(-1)] = value;
    write(KEY(this.id), this.overrides);
  }

  // Retouches d'un thème du dépôt : retour à l'original
  reset() {
    if (this.isCustom()) return this.theme;
    this.overrides = {};
    try { localStorage.removeItem(KEY(this.id)); } catch {}
    this.theme = clone(this.base);
    return this.theme;
  }

  // Nouveau thème personnel à partir du thème affiché
  duplicate(name) {
    const id = 'perso-' + Date.now().toString(36);
    this.custom[id] = { ...clone(this.theme), id, name };
    write(CUSTOM, this.custom);
    return id;
  }

  rename(name) {
    if (!this.isCustom()) return;
    this.theme.name = name; this.custom[this.id] = clone(this.theme); write(CUSTOM, this.custom);
  }

  remove(id = this.id) { delete this.custom[id]; write(CUSTOM, this.custom); }

  // Import d'un fichier de thème (exporté depuis l'app ou écrit à la main)
  importJSON(obj) {
    if (!obj || !obj.layers || !obj.paper || !obj.text) throw new Error('Ce fichier n’est pas un thème de l’atlas.');
    const id = 'perso-' + Date.now().toString(36);
    this.custom[id] = { ...obj, id, name: obj.name || 'Thème importé' };
    write(CUSTOM, this.custom);
    return id;
  }

  exportJSON() { return JSON.stringify(this.theme, null, 2); }
}
