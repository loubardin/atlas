// Interface discrète : commandes, recherche, personnalisation, échelle.
import { FONTS } from './fonts.js?v=20261203024544';
import { LEVELS, PARAMS } from './scales.js?v=20261203024544';
// Schéma de l'éditeur de style : chaque propriété du thème a son contrôle.
// [chemin dans le thème, libellé, type, options]
const FONT_FIELDS = (k, withCaps = true) => [
  [`text.${k}.font`, 'Police', 'font'],
  [`text.${k}.weight`, 'Graisse', 'select', [[300, 'Fine'], [400, 'Normale'], [600, 'Demi-grasse'], [700, 'Grasse'], [900, 'Très grasse']]],
  [`text.${k}.italic`, 'Italique', 'check'],
  ...(withCaps ? [[`text.${k}.caps`, 'Capitales', 'select', [['none', 'Normales'], ['small', 'Petites capitales'], ['upper', 'MAJUSCULES']]],
    [`text.${k}.tracking`, 'Espacement des lettres', 'range', [0, 0.6, 0.01]]] : []),
  [`text.${k}.color`, 'Couleur', 'color'],
];
const STYLE = [
  ['Noms des communes', FONT_FIELDS('commune'), [['text.chiefScale', 'Chazay : agrandissement', 'range', [1, 2.5, 0.05]]]],
  ['Lieux-dits', FONT_FIELDS('place')],
  ['Cours d’eau', FONT_FIELDS('water')],
  ['Noms des fiches', FONT_FIELDS('marker', false)],
  ['Pictogrammes', [['text.picto.color', 'Couleur du trait', 'color']]],
  ['Tous les noms', [['labels.visible', 'Afficher les noms', 'check'], ['text.halo', 'Couleur du halo', 'color']]],
  ['Papier', [['paper.color', 'Papier', 'color'], ['paper.table', 'Hors carte', 'color'], ['paper.frame', 'Cadre', 'color'],
    ['paper.mottle', 'Marbrure', 'range', [0, 0.4, 0.005]], ['paper.grain', 'Grain', 'range', [0, 0.4, 0.005]]]],
  ['Bâtiments', [['layers.buildings.visible', 'Afficher', 'check'], ['layers.buildings.fill', 'Couleur', 'color'], ['layers.buildings.stroke', 'Contour', 'color'],
    ['layers.buildings.shadow', 'Ombre', 'color'], ['layers.buildings.roofLight', 'Toit éclairé', 'color'], ['layers.buildings.roofDark', 'Toit à l’ombre', 'color'],
    ['layers.buildings.roofContrast', 'Contraste des toitures', 'range', [0, 1, 0.02]]]],
  ['Axes principaux', [['layers.major.visible', 'Afficher', 'check'], ['layers.major.fill', 'Chaussée', 'color'], ['layers.major.stroke', 'Liseré', 'color']]],
  ['Rues', [['layers.roads.visible', 'Afficher', 'check'], ['layers.roads.fill', 'Chaussée', 'color'], ['layers.roads.stroke', 'Liseré', 'color']]],
  ['Chemins', [['layers.paths.visible', 'Afficher', 'check'], ['layers.paths.stroke', 'Couleur', 'color'],
    ['layers.paths.dash.0', 'Longueur des tirets', 'range', [0, 12, 0.2]], ['layers.paths.dash.1', 'Espace entre tirets', 'range', [0, 12, 0.2]]]],
  ['Rail', [['layers.rail.visible', 'Afficher', 'check'], ['layers.rail.stroke', 'Rail', 'color'], ['layers.rail.fill', 'Traverses', 'color']]],
  ['Champs', [['layers.fields.visible', 'Afficher', 'check'], ['layers.fields.fill', 'Fond', 'color'], ['layers.fields.stroke', 'Contour', 'color']]],
  ['Vignes', [['layers.vines.visible', 'Afficher', 'check'], ['layers.vines.fill', 'Fond', 'color'], ['layers.vines.stroke', 'Contour', 'color'],
    ['layers.vines.rows', 'Rangs', 'color'], ['layers.vines.spacing', 'Écart des rangs', 'range', [1, 8, 0.1], ' m']]],
  ['Forêts', [['layers.forest.visible', 'Afficher', 'check'], ['layers.forest.fill', 'Sol', 'color'], ['layers.forest.stroke', 'Lisière', 'color'],
    ['layers.forest.canopy', 'Feuillage', 'color'], ['layers.forest.canopyLight', 'Feuillage éclairé', 'color'], ['layers.forest.shadow', 'Ombre des arbres', 'color']]],
  ['Plans d’eau', [['layers.water.visible', 'Afficher', 'check'], ['layers.water.fill', 'Eau', 'color'], ['layers.water.stroke', 'Rive', 'color'], ['layers.water.lines', 'Lignes de rivage', 'color']]],
  ['Rivières', [['layers.waterlines.visible', 'Afficher', 'check'], ['layers.waterlines.fill', 'Eau', 'color'], ['layers.waterlines.stroke', 'Berges', 'color']]],
  ['Marqueurs des fiches', ['Quête', 'Habitation', 'Commerce', 'Ferme', 'Monument', 'Équipement', 'Souvenir', 'Point de vue', 'Autre'].map(c => [`quest.${c}`, c, 'color'])],
];
const QUEST_DEFAULT = { Quête: '#f2b632', Habitation: '#e3c189', Commerce: '#7fc25a', Ferme: '#d9894a', Monument: '#f4f1e6', 'Équipement': '#5fa8e0', Souvenir: '#e58a9c', 'Point de vue': '#67c6c9', Autre: '#c98be0' };
const toHex = c => {
  if (!c) return '#000000';
  if (c[0] === '#') return c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c.slice(0, 7);
  const m = c.match(/\d+(\.\d+)?/g) || [0, 0, 0];
  return '#' + m.slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join('');
};

const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  locate: '<path d="M12 3l7 17-7-4-7 4z"/>',
  home: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  brush: '<path d="M4 20c3 0 4-1.5 4-3.5S9.5 13 11 13s2.5 1.5 2.5 3S12 20 4 20z"/><path d="M12.5 13.5L20 4"/>',
  levels: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  quests: '<path d="M5 21V3.5"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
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
    btn('quests', 'Quêtes', () => app.openQuests());
    btn('search', 'Rechercher un lieu', () => this.openSheet('search'));
    btn('brush', 'Personnaliser la carte', () => this.openSheet('style'));
    btn('levels', 'Réglages par niveau de zoom', () => this.openSheet('scales'));
    btn('hide', 'Masquer les commandes', () => document.body.classList.add('bare'));
    $('#show').addEventListener('click', () => document.body.classList.remove('bare'));
    document.querySelectorAll('.sheet .x').forEach(b => { b.innerHTML = icon('close'); b.onclick = () => this.closeSheet(); });
    this.bindPeek();
    this.buildSearch();
    this.buildStyle();
    this.buildScales();
  }

  // Mode aperçu : doigt posé sur un curseur -> le feuillet s'efface sauf ce curseur
  bindPeek() {
    const end = () => document.querySelectorAll('.sheet.peek').forEach(sh => { sh.classList.remove('peek'); sh.querySelectorAll('.active').forEach(r => r.classList.remove('active')); });
    document.addEventListener('pointerdown', e => {
      const r = e.target.closest?.('.sheet input[type=range]');
      if (!r) return;
      const row = r.closest('.srow, .row'), sh = r.closest('.sheet');
      row?.classList.add('active'); sh.classList.add('peek');
    }, true);
    for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, end, true);
  }

  toast(msg, ms = 5000) {
    const el = this.$('#toast'); if (!el) return;
    clearTimeout(this._toast);
    el.textContent = msg; el.classList.add('on');
    this._toast = setTimeout(() => el.classList.remove('on'), ms);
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
    const { app } = this, box = this.$('#styleBody'), th = app.themes;
    const open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.k));
    box.innerHTML = '';
    const T = app.theme;
    let pending = 0;
    const later = (full = true) => { clearTimeout(pending); pending = setTimeout(() => full ? app.changed(true) : app.rerenderLabels(), full ? 180 : 0); };

    // --- Thèmes : choix, création, import / export ---
    const top = document.createElement('div'); top.className = 'themebar'; box.append(top);
    const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Thème');
    sel.innerHTML = th.all().map(t => `<option value="${t.id}">${t.name}${t.custom ? ' ·' : ''}</option>`).join('');
    sel.value = th.id;
    sel.onchange = async () => { await app.switchTheme(sel.value); this.buildStyle(); };
    top.append(sel);
    const acts = document.createElement('div'); acts.className = 'actions'; box.append(acts);
    const a = (label, fn, cls) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; if (cls) b.className = cls; acts.append(b); };
    a('Nouveau thème', async () => {
      const name = prompt('Nom du nouveau thème (copie du thème affiché) :', T.name + ' bis');
      if (!name) return;
      const id = th.duplicate(name.trim()); await app.switchTheme(id); this.buildStyle();
    }, 'primary');
    if (th.isCustom()) {
      a('Renommer', () => { const n = prompt('Nouveau nom :', T.name); if (n) { th.rename(n.trim()); this.buildStyle(); } });
      a('Supprimer', async () => { if (!confirm(`Supprimer le thème « ${T.name} » ?`)) return; th.remove(); await app.switchTheme(app.themes.builtins[0].id); this.buildStyle(); });
    } else a('Annuler mes retouches', () => { if (confirm('Revenir au thème d’origine ?')) { app.resetTheme(); this.buildStyle(); } });
    a('Exporter', () => this.download(new Blob([th.exportJSON()], { type: 'application/json' }), `theme-${(T.name || 'atlas').replace(/\W+/g, '-')}.json`));
    a('Importer', () => this.pickFile(async obj => { const id = th.importJSON(obj); await app.switchTheme(id); this.buildStyle(); }));
    a('Exporter en SVG', () => this.exportSVG());
    if (!th.isCustom()) {
      const h = document.createElement('p'); h.className = 'hint';
      h.textContent = 'Thème du dépôt : tes retouches sont gardées à part. « Nouveau thème » en fait une copie à toi.';
      box.append(h);
    }

    // --- Sections du schéma ---
    for (const [title, ...groups] of STYLE) {
      const det = document.createElement('details'); det.dataset.k = title; det.open = open.has(title);
      det.innerHTML = `<summary>${title}</summary>`; box.append(det);
      for (const [path, label, type, opt, unit] of groups.flat()) {
        const textOnly = path.startsWith('text.') || path === 'labels.visible';
        const cur = path.startsWith('quest.') ? (th.get(path) ?? QUEST_DEFAULT[path.slice(6)]) : th.get(path);
        const r = document.createElement('div'); r.className = 'row'; det.append(r);
        const set = v => { th.set(path, v); later(!textOnly); };
        if (type === 'color') {
          r.innerHTML = `<label class="grow">${label}</label><input type="color">`;
          const c = r.querySelector('input'); c.value = toHex(cur);
          c.oninput = () => set(c.value);
        } else if (type === 'check') {
          r.innerHTML = `<label class="grow"><input type="checkbox">${label}</label>`;
          const c = r.querySelector('input'); c.checked = !!cur; c.onchange = () => set(c.checked);
        } else if (type === 'select') {
          r.innerHTML = `<label class="grow">${label}</label><select>${opt.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`;
          const c = r.querySelector('select'); c.value = String(cur ?? opt[0][0]);
          c.onchange = () => set(typeof opt[0][0] === 'number' ? +c.value : c.value);
        } else if (type === 'font') {
          r.innerHTML = `<label class="grow">${label}</label><select>${FONTS.map(([g, list]) => `<optgroup label="${g}">${list.map(f => `<option style="font-family:'${f}'">${f}</option>`).join('')}</optgroup>`).join('')}</select>`;
          const c = r.querySelector('select'); c.value = cur; c.onchange = () => set(c.value);
        } else if (type === 'range') {
          const [min, max, step] = opt;
          r.className = 'srow';
          r.innerHTML = `<label>${label}</label><output></output><input type="range" min="${min}" max="${max}" step="${step}">`;
          const c = r.querySelector('input'), o = r.querySelector('output');
          const show = v => o.textContent = fmt(+v, step < 0.01 ? 3 : step < 0.1 ? 2 : 1) + (unit || '');
          c.value = cur ?? min; show(c.value);
          c.oninput = () => { show(c.value); set(+c.value); };
        }
      }
    }
  }

  // Choix d'un fichier JSON sur l'appareil
  pickFile(cb) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json,.json';
    i.onchange = async () => {
      try { cb(JSON.parse(await i.files[0].text())); } catch (e) { alert('Fichier illisible : ' + e.message); }
    };
    i.click();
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
    const W = { waterlines: 5, paths: 1.4, rail: 3.2, roads: 6.5, major: 10 };
    const poly = (id) => `fill="${Ly[id].fill}" stroke="${Ly[id].stroke}" stroke-width="0.5" fill-rule="evenodd"`;
    const line = (id, color) => `fill="none" stroke="${color}" stroke-width="${W[id]}" stroke-linecap="round" stroke-linejoin="round"`;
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
      out.push(`<g font-family="Georgia, serif" text-anchor="middle" fill="${T.text.commune.color}" stroke="${T.text.halo}" stroke-width="4" paint-order="stroke">`);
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
      const r = document.createElement('div'); r.className = 'srow';
      r.innerHTML = `<label>Rayon d’arrivée sur un lieu</label><output></output><input type="range" min="0" max="100" step="5" aria-label="Rayon d’arrivée">`;
      const rg = r.querySelector('input'), o = r.querySelector('output');
      let cur = 25; try { const v = localStorage.getItem('atlas.arrive'); if (v != null) cur = +v; } catch {}
      const show = () => o.textContent = +rg.value ? rg.value + ' m' : 'désactivé';
      rg.value = cur; show();
      rg.oninput = () => { show(); try { localStorage.setItem('atlas.arrive', rg.value); } catch {} };
      box.append(r);
      const rt = document.createElement('div'); rt.className = 'row';
      rt.innerHTML = `<label class="grow"><input type="checkbox">Itinéraire GPS rose vers l’objectif</label>`;
      const rc = rt.querySelector('input'); try { rc.checked = localStorage.getItem('atlas.route') !== '0'; } catch { rc.checked = true; }
      rc.onchange = () => { try { localStorage.setItem('atlas.route', rc.checked ? '1' : '0'); } catch {} app.rerender(); };
      box.append(rt);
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
    a('Importer des réglages', () => this.pickFile(obj => { try { app.scales.importJSON(obj); this.pickLevel(this.level, false); redraw(); } catch (e) { alert(e.message); } }));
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
    this.$('#scaletext').textContent = '' + (m >= 1000 ? fmt(m / 1000, m % 1000 ? 1 : 0) + ' km' : m + ' m');
    this.$('#zoomtext').textContent = '×' + fmt(s.z, s.z < 10 ? 1 : 0);
    const lz = this.$('#lvlnow'); if (lz) lz.textContent = 'zoom actuel ×' + fmt(s.z, s.z < 10 ? 1 : 0);
  }
}
