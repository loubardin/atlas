// Interface discrète : commandes, recherche, personnalisation, échelle.
import { LEVELS, PARAMS } from './scales.js?v=20261203005623';
const LAYERS = [
  ['fields', 'Champs', 'fill', 4, 0.1],
  ['vines', 'Vignes', 'fill', 4, 0.1],
  ['forest', 'Forêts', 'fill', 4, 0.1],
  ['water', 'Plans d’eau', 'fill', 4, 0.1],
  ['waterlines', 'Rivières', 'stroke', 20, 0.5],
  ['paths', 'Chemins', 'stroke', 8, 0.1],
  ['rail', 'Rail', 'stroke', 12, 0.2],
  ['major', 'Axes principaux', 'fill', 30, 0.5],
  ['roads', 'Rues', 'fill', 20, 0.5],
  ['buildings', 'Bâtiments', 'fill', 3, 0.05],
];

const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  locate: '<path d="M12 3l7 17-7-4-7 4z"/>',
  home: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  brush: '<path d="M4 20c3 0 4-1.5 4-3.5S9.5 13 11 13s2.5 1.5 2.5 3S12 20 4 20z"/><path d="M12.5 13.5L20 4"/>',
  levels: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  hide: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 20L20 4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').toLowerCase();
const fmt = (x, d = 1) => x.toFixed(d).replace('.', ',');

export class UI {
  constructor(app) {
    this.app = app;
    const $ = s => document.querySelector(s);
    this.$ = $;
    const tools = $('#tools');
    const btn = (n, label, fn) => {
      const b = document.createElement('button');
      b.innerHTML = icon(n); b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', fn); tools.append(b); return b;
    };
    btn('plus', 'Zoomer', () => app.view.zoomAt(2, app.view.W / 2, app.view.H / 2, true));
    btn('minus', 'Dézoomer', () => app.view.zoomAt(0.5, app.view.W / 2, app.view.H / 2, true));
    btn('home', 'Recentrer', () => app.view.reset());
    btn('locate', 'Ma position', () => app.locate());
    btn('search', 'Rechercher un lieu', () => this.openSheet('search'));
    btn('brush', 'Personnaliser la carte', () => this.openSheet('style'));
    btn('levels', 'Réglages par niveau de zoom', () => this.openSheet('scales'));
    btn('hide', 'Masquer les commandes', () => document.body.classList.add('bare'));
    $('#show').addEventListener('click', () => document.body.classList.remove('bare'));
    document.querySelectorAll('.sheet .x').forEach(b => { b.innerHTML = icon('close'); b.onclick = () => this.closeSheet(); });
    this.buildSearch();
    this.buildStyle();
    this.buildScales();
  }

  openSheet(id) {
    this.closeSheet();
    const el = document.getElementById(id);
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('open'));
    if (id === 'search') { this.refreshSearch?.(); setTimeout(() => el.querySelector('input').focus(), 60); }
    if (id === 'scales') this.pickLevel(this.nearestLevel(), false);
  }
  closeSheet() {
    document.querySelectorAll('.sheet.open').forEach(el => { el.classList.remove('open'); setTimeout(() => el.hidden = true, 220); });
    document.activeElement?.blur?.();
  }

  // ---------- Recherche ----------
  buildSearch() {
    const { app } = this, input = this.$('#q'), list = this.$('#results');
    const base = [...app.labels.map(l => ({ ...l, z: l.kind === 'commune' ? 3 : 6 })),
      ...(app.ann.labels || []).map(l => ({ ...l, kind: 'repère', z: 9 }))];
    const show = () => {
      const q = norm(input.value.trim());
      const all = [...base, ...(app.extraPlaces?.() || [])];
      const hits = all.filter(l => !q || norm(l.name).includes(q))
        .sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1) || a.name.localeCompare(b.name, 'fr'));
      list.innerHTML = '';
      for (const h of hits.slice(0, 40)) {
        const li = document.createElement('li');
        li.innerHTML = `<button><b></b><small>${h.kind}</small></button>`;
        li.querySelector('b').textContent = h.name;
        li.firstChild.onclick = () => { this.closeSheet(); if (h.open) setTimeout(h.open, 240); else app.view.flyTo(h.x, h.y, Math.max(h.z, Math.min(app.view.z, 12))); };
        list.append(li);
      }
      if (!hits.length) list.innerHTML = '<li class="none">Aucun lieu de ce nom dans les données.</li>';
    };
    input.addEventListener('input', show);
    this.refreshSearch = show;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') list.querySelector('button')?.click(); });
    show();
  }

  // ---------- Personnalisation ----------
  buildStyle() {
    const { app } = this, box = this.$('#styleBody');
    box.innerHTML = '';
    const T = app.theme, th = app.themes;
    const row = (html) => { const d = document.createElement('div'); d.className = 'row'; d.innerHTML = html; box.append(d); return d; };

    const sel = row(`<label class="grow">Thème</label><select aria-label="Thème">${app.THEMES.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</select>`).querySelector('select');
    sel.value = th.id;
    sel.onchange = async () => { await app.switchTheme(sel.value); this.buildStyle(); };

    const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Visibilité · couleur · épaisseur'; box.append(h);

    let pending = 0;
    const later = full => { clearTimeout(pending); pending = setTimeout(() => app.changed(full), full ? 160 : 0); };
    for (const [id, name, key, max, step] of LAYERS) {
      const L = T.layers[id];
      const r = row(`<label class="grow"><input type="checkbox">${name}</label><input type="color" aria-label="Couleur ${name}"><input type="range" min="0" max="${max}" step="${step}" aria-label="Épaisseur ${name}">`);
      const [cb, col, rg] = r.querySelectorAll('input');
      cb.checked = L.visible; col.value = L[key].slice(0, 7); rg.value = L.width;
      cb.onchange = () => { th.set(`layers.${id}.visible`, cb.checked); later(true); };
      col.oninput = () => { th.set(`layers.${id}.${key}`, col.value); later(true); };
      rg.oninput = () => { th.set(`layers.${id}.width`, +rg.value); later(true); };
    }
    {
      const r = row(`<label class="grow"><input type="checkbox">Noms de lieux</label><input type="color" aria-label="Couleur des noms">`);
      const [cb, col] = r.querySelectorAll('input');
      cb.checked = T.labels.visible; col.value = T.labels.ink;
      cb.onchange = () => { th.set('labels.visible', cb.checked); later(false); };
      col.oninput = () => { th.set('labels.ink', col.value); later(false); };
    }
    {
      const r = row(`<label class="grow">Papier</label><input type="color" aria-label="Couleur du papier">`);
      const col = r.querySelector('input'); col.value = T.paper.color;
      col.oninput = () => { th.set('paper.color', col.value); th.set('labels.halo', col.value); later(true); };
    }
    const act = document.createElement('div'); act.className = 'actions'; box.append(act);
    const a = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; act.append(b); };
    a('Réinitialiser', async () => { app.resetTheme(); this.buildStyle(); });
    a('Exporter SVG', () => this.exportSVG());
    a('Exporter le thème', () => this.download(new Blob([th.exportJSON()], { type: 'application/json' }), `theme-${th.id}-perso.json`));
  }

  download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Export vectoriel : même géométrie, couleurs du thème courant.
  exportSVG() {
    const { geo, labels } = this.app, T = this.app.theme, [x, y, w, h] = geo.meta.bounds, Ly = T.layers;
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${T.paper.color}"/>`];
    const poly = (id) => `fill="${Ly[id].fill}" stroke="${Ly[id].stroke}" stroke-width="${Ly[id].width}" fill-rule="evenodd"`;
    const line = (id, color) => `fill="none" stroke="${color}" stroke-width="${Ly[id].width}" stroke-linecap="round" stroke-linejoin="round"`;
    const order = [['fields', poly('fields')], ['vines', poly('vines')], ['forest', poly('forest')], ['water', poly('water')],
      ['waterlines', line('waterlines', Ly.waterlines.stroke)], ['paths', line('paths', Ly.paths.stroke) + ` stroke-dasharray="${Ly.paths.dash.join(' ')}"`],
      ['rail', line('rail', Ly.rail.stroke)], ['roads', line('roads', Ly.roads.fill)], ['major', line('major', Ly.major.fill)], ['buildings', poly('buildings')]];
    for (const [id, attrs] of order) {
      if (!Ly[id].visible) continue;
      out.push(`<g id="${id}" ${attrs}>`);
      for (const f of geo.layers[id]) out.push(`<path d="${f[0]}"/>`);
      out.push('</g>');
    }
    if (T.labels.visible) {
      out.push(`<g font-family="Georgia, serif" text-anchor="middle" fill="${T.labels.ink}" stroke="${T.labels.halo}" stroke-width="4" paint-order="stroke">`);
      for (const l of labels) out.push(`<text x="${l.x}" y="${l.y}" font-size="${l.kind === 'commune' ? 95 : 70}">${l.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`);
      out.push('</g>');
    }
    out.push('</svg>');
    this.download(new Blob([out.join('\n')], { type: 'image/svg+xml' }), 'Chazay-personnalise.svg');
  }

  // ---------- Éditeur par niveau de zoom ----------
  nearestLevel() {
    const t = Math.log2(this.app.view.z);
    return Math.max(0, Math.min(LEVELS.length - 1, Math.round(t)));
  }

  pickLevel(li, fly = true) {
    this.level = li;
    this.$$('#lvls button').forEach((b, i) => b.classList.toggle('on', i === li));
    for (const [key] of PARAMS) this.setRow(key);
    if (fly) this.app.view.flyTo(this.app.view.cx, this.app.view.cy, LEVELS[li], 450);
  }

  setRow(key) {
    const r = this.rows[key], v = this.app.scales.values[key][this.level];
    r.range.value = v;
    r.out.textContent = (r.unit === '×' ? '×' : '') + fmt(v, r.step < 0.1 ? 2 : 1) + (r.unit === '×' ? '' : r.unit);
  }

  buildScales() {
    const { app } = this, box = this.$('#scalesBody'), lv = this.$('#lvls');
    this.$$ = s => document.querySelectorAll(s);
    lv.innerHTML = '';
    LEVELS.forEach((L, i) => {
      const b = document.createElement('button'); b.textContent = '×' + L;
      b.onclick = () => this.pickLevel(i); lv.append(b);
    });
    box.innerHTML = ''; this.rows = {};
    {
      const d = document.createElement('div'); d.className = 'row';
      d.innerHTML = `<label class="grow">Qualité d’affichage</label><select aria-label="Qualité d’affichage"><option value="3">Maximale</option><option value="2">Équilibrée</option><option value="1.5">Économie</option></select>`;
      const q = d.querySelector('select'); q.value = String(app.quality());
      q.onchange = () => app.setQuality(+q.value);
      box.append(d);
      const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Valable pour tous les niveaux. Les réglages ci-dessous s’appliquent au niveau choisi.'; box.append(h);
    }
    let group = null, raf = 0;
    const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; app.rerender(); }); };
    for (const [key, label, g, min, max, step, unit] of PARAMS) {
      if (g !== group) { group = g; const h = document.createElement('h3'); h.textContent = g; box.append(h); }
      const d = document.createElement('div'); d.className = 'srow';
      d.innerHTML = `<label>${label}</label><output></output><input type="range" min="${min}" max="${max}" step="${step}" aria-label="${label}">`;
      box.append(d);
      const range = d.querySelector('input'), out = d.querySelector('output');
      this.rows[key] = { range, out, unit, step };
      range.oninput = () => { app.scales.set(key, this.level, +range.value); this.setRow(key); redraw(); };
    }
    const act = document.createElement('div'); act.className = 'actions'; box.append(act);
    const a = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; act.append(b); };
    a('Copier ce niveau partout', () => { if (confirm('Appliquer les réglages de ×' + LEVELS[this.level] + ' à tous les niveaux ?')) { app.scales.copyLevel(this.level); this.pickLevel(this.level, false); redraw(); } });
    a('Réinitialiser ce niveau', () => { app.scales.resetLevel(this.level); this.pickLevel(this.level, false); redraw(); });
    a('Tout réinitialiser', () => { if (confirm('Revenir aux réglages par défaut pour tous les niveaux ?')) { app.scales.resetAll(); this.pickLevel(this.level, false); redraw(); } });
    a('Exporter les réglages', () => this.download(new Blob([app.scales.exportJSON()], { type: 'application/json' }), 'echelles.json'));
    this.level = 0;
  }

  // ---------- Échelle et indicateur de zoom ----------
  update(s) {
    if (this._z === s.z) return;
    this._z = s.z;
    const target = 90 / s.s; // mètres pour ~90 px
    const p = 10 ** Math.floor(Math.log10(target));
    const m = [1, 2, 5, 10].map(f => f * p).filter(v => v <= target).pop() || p;
    this.$('#scalebar').style.width = (m * s.s).toFixed(1) + 'px';
    this.$('#scaletext').textContent = '≈ ' + (m >= 1000 ? fmt(m / 1000, m % 1000 ? 1 : 0) + ' km' : m + ' m');
    this.$('#zoomtext').textContent = '×' + fmt(s.z, s.z < 10 ? 1 : 0);
    const lz = this.$('#lvlnow'); if (lz) lz.textContent = 'zoom actuel ×' + fmt(s.z, s.z < 10 ? 1 : 0);
  }
}
