// Thèmes : fichiers JSON indépendants (themes/*.json) + retouches de
// l'utilisateur, mémorisées par thème dans le navigateur.
const V = '20261202235128'; // estampillé par tools/bump.py
const KEY = id => 'atlas.theme.' + id;

const clone = o => JSON.parse(JSON.stringify(o));
function merge(a, b) {
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k] ??= {}, b[k]);
    else a[k] = b[k];
  }
  return a;
}

export class Themes {
  constructor(list) { this.list = list; }

  async load(id) {
    if (!this.list.some(t => t.id === id)) id = this.list[0].id;
    const base = await (await fetch(`themes/${id}.json?v=${V}`)).json();
    this.id = id;
    this.base = base;
    this.overrides = {};
    try { this.overrides = JSON.parse(localStorage.getItem(KEY(id)) || '{}'); } catch {}
    try { localStorage.setItem('atlas.theme', id); } catch {}
    this.theme = merge(clone(base), this.overrides);
    return this.theme;
  }

  static saved() { try { return localStorage.getItem('atlas.theme'); } catch { return null; } }

  set(path, value) {
    const keys = path.split('.');
    let o = this.overrides, t = this.theme;
    keys.slice(0, -1).forEach(k => { o = o[k] ??= {}; t = t[k] ??= {}; });
    o[keys.at(-1)] = value; t[keys.at(-1)] = value;
    try { localStorage.setItem(KEY(this.id), JSON.stringify(this.overrides)); } catch {}
  }

  get(path) { return path.split('.').reduce((o, k) => o?.[k], this.theme); }

  reset() {
    this.overrides = {};
    try { localStorage.removeItem(KEY(this.id)); } catch {}
    this.theme = clone(this.base);
    return this.theme;
  }

  // Thème complet (base + retouches) pour en créer un nouveau fichier.
  exportJSON() { return JSON.stringify({ ...this.theme, id: this.id + '-perso', name: this.theme.name + ' (perso)' }, null, 2); }
}
