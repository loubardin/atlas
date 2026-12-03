// Fiches d'informations saisies par l'utilisateur, de deux sortes :
//  - bâtiment (tap) : clé = centre du bâtiment « x,y » (stable tant que la
//    géométrie ne change pas) ;
//  - lieu libre (appui long) : clé « p:x,y », coordonnées stockées dans la fiche.
// Mémorisées sur l'appareil, exportables, complétées par data/fiches.json.
import { drawIcon, iconSVG, ICON_GROUPS, ICONS } from './icons.js?v=20261203024544';
import { fontCSS } from './labels.js?v=20261203024544';
import { alpha } from './color.js?v=20261203024544';

const KEY = 'atlas.fiches';
// Initiale d'un nom, sans l'article : « le Baboin » -> B, « L’Église » -> É
const ARTICLE = /^(?:(?:le|la|les|un|une|des|du|au|aux|de\s+la|de\s+l['’]|de)\s+|l['’]\s*|d['’]\s*)/i;
const initial = n => {
  const s = n.trim().replace(ARTICLE, '');
  const c = [...(s || n.trim())].find(ch => /\p{L}|\p{N}/u.test(ch));
  return c ? c.toLocaleUpperCase('fr') : '?';
};
const PINK = '#ff2d8f'; // objectif principal
const INK = '#1d140c'; // encre des médaillons, identique dans tous les thèmes
const CATS = ['Habitation', 'Commerce', 'Ferme', 'Monument', 'Équipement', 'Quête', 'Souvenir', 'Point de vue', 'Autre'];
// Comparaison de réponses : sans accents, casse, ponctuation ni espaces superflus
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const fmt = (x, d = 0) => x.toFixed(d).replace('.', ',');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Selection {
  constructor(app, published = {}) {
    this.app = app;
    this.B = app.geo.layers.buildings;
    this.byKey = new Map(this.B.map((f, i) => [this.key(f), i]));
    this.fiches = { ...published };
    try { Object.assign(this.fiches, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
    for (const k in this.fiches) if (this.fiches[k] === null) delete this.fiches[k];
    this.sel = -1; this.cur = null; this.a = 0; this.last = performance.now();
    this.hitCtx = document.createElement('canvas').getContext('2d');
    this.buildSheet();
  }

  key(f) { return f[5].toFixed(1) + ',' + f[6].toFixed(1); }
  path(i) { return this.app.R.feature('buildings', i); }
  // Position monde et bâtiment éventuel d'une clé de fiche
  locate(key, d) {
    if (key.startsWith('p:')) {
      const [x, y] = d && d.x != null ? [d.x, d.y] : key.slice(2).split(',').map(Number);
      return { key, i: -1, x, y };
    }
    const i = this.byKey.get(key);
    if (i == null) return null;
    return { key, i, x: this.B[i][5], y: this.B[i][6] };
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.fiches)); } catch {} }

  // ---------- Toucher ----------
  // Bâtiment sous le doigt (ou le plus proche à 14 px près), -1 sinon
  hitBuilding(x, y) {
    const v = this.app.view;
    if (v.z < 2) return -1;
    const [wx, wy] = v.toWorld(x, y);
    const tol = 14 / v.s;
    let best = -1, bd = Infinity;
    for (const c of this.app.R.grid.buildings.visible([wx - tol, wy - tol, wx + tol, wy + tol])) {
      for (const i of c.idx) {
        const f = this.B[i];
        if (wx < f[1] - tol || wx > f[3] + tol || wy < f[2] - tol || wy > f[4] + tol) continue;
        if (this.hitCtx.isPointInPath(this.path(i), wx, wy, 'evenodd')) return i;
        const d = Math.hypot(Math.max(f[1] - wx, 0, wx - f[3]), Math.max(f[2] - wy, 0, wy - f[4]));
        if (d < bd) { bd = d; best = i; }
      }
    }
    return bd <= tol ? best : -1;
  }

  // Tap : ouvre le journal de quêtes d'un lieu existant ; ailleurs, ferme
  tap(x, y) {
    const m = this.markerAt(x, y);
    if (m) return this.openQuest(m.key);
    const i = this.hitBuilding(x, y);
    if (i >= 0 && this.fiches[this.key(this.B[i])] && this.shown(this.key(this.B[i]))) return this.openQuest(this.key(this.B[i]));
    if (this.cur) this.close();
  }

  // Appui long : éditeur du lieu touché, ou création (sur la maison ou au point)
  longPress(x, y) {
    const m = this.markerAt(x, y);
    if (m) return this.openKey(m.key);
    const i = this.hitBuilding(x, y);
    if (i >= 0) return this.open(i);
    const [wx, wy] = this.app.view.toWorld(x, y);
    this.openPlace(wx, wy);
  }

  // Met le bâtiment en valeur : zoom pour qu'il occupe ~45 % de la largeur,
  // placé dans le tiers haut de l'écran, au-dessus de la fiche.
  open(i, fly = true) {
    this.sel = i;
    this.cur = this.locate(this.key(this.B[i]));
    const f = this.B[i], v = this.app.view;
    if (fly) {
      const size = Math.max(f[3] - f[1], f[4] - f[2], 8);
      const z = clamp(v.W * 0.45 / size / v.fit, Math.max(v.z, 8), 32);
      const s = z * v.fit;
      const cx = (f[1] + f[3]) / 2, cy = (f[2] + f[4]) / 2;
      v.flyTo(cx, cy + (v.H * 0.5 - v.H * 0.28) / s, z, 600);
    }
    this.fill();
    this.app.ui.openSheet('fiche');
    this.app.request();
  }

  openKey(key, fly = true) {
    const c = this.locate(key, this.fiches[key]);
    if (!c) return;
    if (c.i >= 0) return this.open(c.i, fly);
    this.openPlace(c.x, c.y, key, fly);
  }

  // Lieu libre : appui long n'importe où (ou réouverture d'un lieu existant)
  openPlace(x, y, key, fly = true) {
    this.sel = -1;
    this.cur = { key: key || 'p:' + x.toFixed(1) + ',' + y.toFixed(1), i: -1, x, y };
    const v = this.app.view, z = Math.max(v.z, 4), s = z * v.fit;
    if (fly) v.flyTo(x, y + (v.H * 0.5 - v.H * 0.3) / s, z, 500);
    this.fill();
    this.app.ui.openSheet('fiche');
    if (!this.fiches[this.cur.key]) setTimeout(() => this.el.name.focus(), 350);
    this.app.request();
  }

  close() {
    if (!this.cur) return;
    this.sel = -1; this.cur = null;
    this.app.ui.closeSheet();
    this.app.request();
  }

  // ---------- Fiche ----------
  buildSheet() {
    const $ = s => document.querySelector(s);
    this.el = { title: $('#fTitle'), facts: $('#fFacts'), name: $('#fName'), cat: $('#fCat'), addr: $('#fAddr'), notes: $('#fNotes'), icon: $('#fIcon'), grid: $('#fIcons'), quests: $('#fQuests'), after: $('#fAfter') };
    $('#fAddQuest').onclick = () => { this.draft.push({ t: '', done: false, type: 'check' }); this.renderDraft(true); };
    this.buildQuestSheet();
    // Grille des pictogrammes (aucun = bulle avec initiale)
    this.el.grid.innerHTML = `<button data-i="" class="none">Bulle</button>` + ICON_GROUPS.map(([g, list]) =>
      `<h4>${g}</h4>` + list.map(([id, label]) => `<button data-i="${id}" title="${label}" aria-label="${label}">${iconSVG(id, 24)}</button>`).join('')).join('');
    this.el.grid.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.setIcon(b.dataset.i); this.el.grid.hidden = true; };
    this.el.icon.onclick = () => { this.el.grid.hidden = !this.el.grid.hidden; };
    this.el.cat.innerHTML = '<option value="">—</option>' + CATS.map(c => `<option>${c}</option>`).join('');
    $('#fSave').onclick = () => this.commit(true);
    $('#fDel').onclick = () => {
      if (!this.cur) return;
      const k = this.cur.key, place = this.cur.i < 0;
      if (!this.fiches[k] || !confirm('Supprimer cette fiche ?')) return;
      this.fiches[k] = null; this.save(); delete this.fiches[k];
      if (place) this.close(); else this.fill();
      this.app.request();
    };
    $('#fImport').onclick = () => this.app.ui.pickFile(obj => {
      let n = 0;
      for (const [k, d] of Object.entries(obj || {})) if (d && typeof d === 'object' && (k.startsWith('p:') || this.byKey.has(k))) { this.fiches[k] = d; n++; }
      this.save(); this.app.request(); alert(n + ' fiche(s) importée(s).');
    });
    $('#fExport').onclick = () => this.app.ui.download(new Blob([JSON.stringify(this.fiches, null, 1)], { type: 'application/json' }), 'fiches.json');
    // Fermer la fiche désélectionne le bâtiment
    document.querySelector('#fiche .x').addEventListener('click', () => { this.sel = -1; this.cur = null; this.app.request(); });
  }

  fill() {
    if (!this.cur) return;
    const d = this.fiches[this.cur.key] || {};
    if (this.cur.i >= 0) {
      const f = this.B[this.cur.i];
      this.el.title.textContent = d.name || 'Bâtiment';
      this.el.facts.textContent = `≈ ${fmt(this.area(f[0]))} m² au sol · ${fmt(f[8])} × ${fmt(f[9])} m`;
    } else {
      this.el.title.textContent = d.name || 'Nouveau lieu';
      this.el.facts.textContent = 'Lieu libre, posé sur la carte';
    }
    this.el.name.value = d.name || ''; this.el.cat.value = d.cat || '';
    this.el.addr.value = d.addr || ''; this.el.notes.value = d.notes || '';
    this.setIcon(d.icon || ''); this.el.grid.hidden = true;
    this.draft = this.quests(d).map(q => ({ ...q })); this.renderDraft();
    const others = Object.entries(this.fiches).filter(([k, x]) => k !== this.cur.key && x && x.name);
    this.el.after.innerHTML = '<option value="">— disponible tout de suite —</option>' + others.map(([k, x]) => `<option value="${k}">${x.name.replace(/</g, '&lt;')}</option>`).join('');
    this.el.after.value = d.after && this.fiches[d.after] ? d.after : '';
    document.querySelector('#fDel').hidden = !this.fiches[this.cur.key];
  }

  commit(closeAfter) {
    if (!this.cur) return;
    const k = this.cur.key;
    this.syncDraft();
    const quests = this.draft.filter(q => q.t && q.t.trim()).map(q => {
      const o = { t: q.t.trim(), done: !!q.done, type: q.type || 'check' };
      if (o.type === 'text') o.answers = q.answers || [];
      if (o.type === 'choice') { o.choices = q.choices || []; o.correct = q.correct || 0; }
      if (q.hint && o.type !== 'check') o.hint = q.hint.trim();
      if (q.onsite) o.onsite = true;
      return o;
    });
    const d = { name: this.el.name.value.trim(), cat: this.el.cat.value, addr: this.el.addr.value.trim(), notes: this.el.notes.value.trim(),
      ...(this.icon ? { icon: this.icon } : {}), ...(quests.length ? { quests } : {}), ...(this.el.after.value ? { after: this.el.after.value } : {}) };
    if (!d.name && !d.cat && !d.addr && !d.notes && !quests.length) { delete this.fiches[k]; this.fiches[k] = null; }
    else this.fiches[k] = { ...d, ...(this.cur.i < 0 ? { x: +this.cur.x.toFixed(1), y: +this.cur.y.toFixed(1) } : {}), t: new Date().toISOString().slice(0, 10) };
    this.save();
    if (this.fiches[k] === null) delete this.fiches[k];
    this.app.request();
    if (closeAfter) this.close(); else this.fill();
  }

  // ---- Objectifs dans l'éditeur ----
  renderDraft(focusLast) {
    const box = this.el.quests;
    box.innerHTML = '';
    const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    this.draft.forEach((q, n) => {
      q.type ||= 'check';
      const r = document.createElement('div'); r.className = 'qcard' + (q.done ? ' done' : '');
      r.innerHTML = `<div class="qhead"><span class="qn">${n + 1}</span>
          <select><option value="check">Action à cocher</option><option value="text">Question (réponse écrite)</option><option value="choice">QCM</option></select>
          <button aria-label="Monter">↑</button><button aria-label="Descendre">↓</button><button aria-label="Supprimer">✕</button></div>
        <textarea rows="2" class="qt" placeholder="${q.type === 'check' ? 'Ce qu’il faut faire' : 'La question'}">${esc(q.t)}</textarea>
        ${q.type === 'text' ? `<input type="text" class="qa" placeholder="Réponses acceptées, séparées par des virgules" value="${esc((q.answers || []).join(', '))}">` : ''}
        ${q.type === 'choice' ? `<textarea rows="3" class="qc" placeholder="Un choix par ligne ; mets * devant la bonne réponse">${esc((q.choices || []).map((c, i) => (i === q.correct ? '*' : '') + c).join('\n'))}</textarea>` : ''}
        ${q.type !== 'check' ? `<input type="text" class="qh" placeholder="Indice (facultatif, proposé après une erreur)" value="${esc(q.hint)}">` : ''}
        <label class="qsite"><input type="checkbox"${q.onsite ? ' checked' : ''}> Validable sur place uniquement (GPS)</label>`;
      const [type] = r.querySelectorAll('select'); type.value = q.type;
      const [up, down, del] = r.querySelectorAll('.qhead button');
      type.onchange = () => { q.type = type.value; this.renderDraft(); };
      r.querySelector('.qt').oninput = e => { q.t = e.target.value; };
      const qa = r.querySelector('.qa'); if (qa) qa.oninput = () => { q.answers = qa.value.split(',').map(x => x.trim()).filter(Boolean); };
      const qc = r.querySelector('.qc'); if (qc) qc.oninput = () => {
        const lines = qc.value.split('\n').map(x => x.trim()).filter(Boolean);
        q.correct = Math.max(0, lines.findIndex(x => x.startsWith('*')));
        q.choices = lines.map(x => x.replace(/^\*\s*/, ''));
      };
      const qh = r.querySelector('.qh'); if (qh) qh.oninput = () => { q.hint = qh.value; };
      r.querySelector('.qsite input').onchange = e => { q.onsite = e.target.checked; };
      up.onclick = () => { if (n) { [this.draft[n - 1], this.draft[n]] = [this.draft[n], this.draft[n - 1]]; this.renderDraft(); } };
      down.onclick = () => { if (n < this.draft.length - 1) { [this.draft[n + 1], this.draft[n]] = [this.draft[n], this.draft[n + 1]]; this.renderDraft(); } };
      del.onclick = () => { this.draft.splice(n, 1); this.renderDraft(); };
      box.append(r);
    });
    if (focusLast) box.querySelector('.qcard:last-child .qt')?.focus();
  }
  syncDraft() {} // les champs écrivent directement dans le brouillon

  // Mission en cours : première étape active dans l'ordre des quêtes, sinon la plus proche
  currentMission(pos) {
    const ok = k => this.fiches[k] && this.shown(k) && this.status(k) === 'active';
    if (this.ql) for (const l of Object.values(this.ql.lines)) {
      if (this.ql.lineLocked(l)) continue;
      for (const s of l.steps) if (ok(s.key)) return { key: s.key, line: l.name };
    }
    let best = null, bd = Infinity;
    for (const k of Object.keys(this.fiches)) {
      if (!ok(k)) continue;
      const c = this.locate(k, this.fiches[k]), d = pos ? Math.hypot(c.x - pos.x, c.y - pos.y) : 0;
      if (d < bd) { bd = d; best = { key: k }; }
    }
    return best;
  }

  // Visible pour le joueur ? (sans module de quêtes : tout est visible)
  shown(key) { return !this.ql || this.ql.creator || this.ql.isVisible(key); }

  // ---------- État des missions ----------
  quests(d) { return Array.isArray(d?.quests) ? d.quests : []; }
  complete(d) { return this.quests(d).every(q => q.done); }   // sans objectif : considéré comme terminé
  locked(key, depth = 0) {
    const d = this.fiches[key];
    if (!d || depth > 20) return false;
    if (d.afterLine && this.ql && this.ql.lines[d.afterLine] && !this.ql.lineDone(d.afterLine)) return true; // quête précédente pas finie
    if (!d.after) return false;
    const p = this.fiches[d.after];
    if (!p) return false;
    return !this.complete(p) || this.locked(d.after, depth + 1);
  }
  // 'locked' | 'active' (objectifs restants) | 'done' (tout fait) | 'plain' (aucun objectif)
  status(key) {
    const d = this.fiches[key];
    if (!d) return 'plain';
    if (this.locked(key)) return 'locked';
    const q = this.quests(d);
    if (!q.length) return 'plain';
    return q.every(x => x.done) ? 'done' : 'active';
  }
  current(d) { return this.quests(d).find(q => !q.done); }

  // ---------- Journal de quêtes (tap) ----------
  buildQuestSheet() {
    const $ = s => document.querySelector(s);
    this.q = { title: $('#qTitle'), icon: $('#qIcon'), meta: $('#qMeta'), notes: $('#qNotes'), status: $('#qStatus'), list: $('#qList') };
    $('#qEdit').onclick = () => { const k = this.cur?.key; if (k) this.openKey(k, false); };
    $('#qReset').onclick = () => {
      const d = this.fiches[this.cur?.key];
      if (!d || !this.quests(d).length || !confirm('Décocher tous les objectifs de ce lieu ?')) return;
      d.quests.forEach(q => q.done = false); this.save(); this.renderQuest(); this.app.request();
    };
    document.querySelector('#quete .x').addEventListener('click', () => { this.sel = -1; this.cur = null; this.app.request(); });
  }

  openQuest(key) {
    const c = this.locate(key, this.fiches[key]);
    if (!c) return;
    this.cur = c; this.sel = c.i;
    const v = this.app.view, z = Math.max(v.z, c.i >= 0 ? 10 : 6), s = z * v.fit;
    v.flyTo(c.x, c.y + (v.H * 0.5 - v.H * 0.3) / s, z, 500);
    this.renderQuest();
    this.app.ui.openSheet('quete');
    this.app.request();
  }

  renderQuest() {
    const k = this.cur?.key, d = this.fiches[k];
    if (!d) return;
    const st = this.status(k), q = this.quests(d), T = this.app.theme;
    this.q.title.textContent = d.name || 'Lieu';
    this.q.icon.innerHTML = d.icon ? iconSVG(d.icon, 22) : `<b>${initial(d.name || '?')}</b>`;
    this.q.icon.style.background = (T.quest?.[d.cat] || QUEST[d.cat] || QUEST.default);
    const qi = this.ql?.info(k);
    this.q.meta.textContent = [qi ? `Quête « ${qi.name} » · étape ${qi.n}/${qi.total}` : '', d.cat, d.addr].filter(Boolean).join(' · ');
    this.q.notes.textContent = d.notes || ''; this.q.notes.hidden = !d.notes;
    this.q.notes.classList.toggle('brief', !!d.notes);
    const ul = this.q.list; ul.innerHTML = '';
    const done = q.filter(x => x.done).length;
    if (st === 'locked') {
      const p = this.fiches[d.after];
      this.q.status.innerHTML = `🔒 Mission verrouillée — termine d’abord « ${(p?.name || 'un autre lieu').replace(/</g, '&lt;')} ».`;
      return;
    }
    if (!q.length) { this.q.status.textContent = 'Aucun objectif ici. Reste appuyé sur le lieu pour en ajouter.'; return; }
    this.q.status.textContent = st === 'done' ? `Mission accomplie · ${done}/${q.length}` : `Objectifs · ${done}/${q.length}`;
    const first = q.findIndex(x => !x.done);
    q.forEach((x, n) => {
      const li = document.createElement('li');
      if (x.done) {
        li.className = 'ok'; li.innerHTML = `<span class="box">✓</span><span></span>`;
        li.lastChild.textContent = x.t;
        // seul le dernier objectif coché peut être décoché (l'ordre reste cohérent)
        if (n === (first < 0 ? q.length : first) - 1) li.onclick = () => this.check(k, n, false);
      } else if (n === first) {
        this.renderCurrent(li, k, n, x);
      } else {
        li.className = 'lock'; li.innerHTML = `<span class="box">🔒</span><span>Objectif verrouillé</span>`;
      }
      ul.append(li);
    });
  }

  // Objectif en cours : case, question ou QCM ; « sur place » exige d'y être (GPS)
  renderCurrent(li, k, n, x) {
    const type = x.type || 'check';
    li.className = 'now ' + type;
    const away = x.onsite && this.here !== k;
    if (type === 'check') {
      li.innerHTML = `<span class="box"></span><span></span>`;
      li.lastChild.textContent = x.t;
      if (!away) li.onclick = () => this.check(k, n, true);
    } else {
      li.innerHTML = `<div class="qq"><span class="qmark">?</span><span class="qtext"></span></div><div class="qzone"></div><p class="qfb"></p>`;
      li.querySelector('.qtext').textContent = x.t;
      const zone = li.querySelector('.qzone'), fb = li.querySelector('.qfb');
      const wrong = () => {
        li.classList.remove('shake'); void li.offsetWidth; li.classList.add('shake');
        x._miss = (x._miss || 0) + 1;
        fb.textContent = 'Raté.' + (x.hint ? ' Indice : ' + x.hint : '');
      };
      if (away) zone.innerHTML = '';
      else if (type === 'text') {
        zone.innerHTML = `<input type="text" autocomplete="off" placeholder="Ta réponse" enterkeyhint="done"><button class="primary">Valider</button>`;
        const inp = zone.querySelector('input'), ok = zone.querySelector('button');
        const go = () => { if (!inp.value.trim()) return; (x.answers || []).some(a => norm(a) === norm(inp.value)) ? this.check(k, n, true) : wrong(); };
        ok.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
      } else {
        (x.choices || []).forEach((c, i) => {
          const b = document.createElement('button'); b.textContent = c;
          b.onclick = () => i === (x.correct || 0) ? this.check(k, n, true) : (b.classList.add('bad'), b.disabled = true, wrong());
          zone.append(b);
        });
      }
    }
    if (away) li.insertAdjacentHTML('beforeend', '<p class="qfb">📍 Rends-toi sur place pour valider.</p>');
  }

  check(k, n, value) {
    const d = this.fiches[k];
    const before = new Set(Object.keys(this.fiches).filter(x => this.locked(x)));
    const L = this.ql ? Object.values(this.ql.lines) : [];
    const doneBefore = new Set(L.filter(l => this.ql.lineDone(l.id)).map(l => l.id));
    d.quests[n].done = value;
    this.save();
    const finished = L.filter(l => !doneBefore.has(l.id) && this.ql.lineDone(l.id));
    if (value && finished.length) {
      const opened = L.filter(l => finished.some(f => f.id === l.after)).map(l => l.name);
      this.app.ui.toast(`Quête « ${finished.map(f => f.name).join(' », « ')} » terminée` + (opened.length ? ` — nouvelle${opened.length > 1 ? 's' : ''} quête${opened.length > 1 ? 's' : ''} : « ${opened.join(' », « ')} »` : ''), 7000);
      this.poke();
    } else if (value && this.complete(d)) {
      const unlocked = [...before].filter(x => !this.locked(x)).map(x => this.fiches[x]?.name).filter(Boolean);
      this.app.ui.toast(`Mission accomplie : « ${d.name} »` + (unlocked.length ? ` — nouvelle mission : « ${unlocked.join(' », « ')} »` : ''));
      this.poke();
    }
    this.renderQuest(); this.app.request();
  }

  setIcon(id) {
    this.icon = id;
    this.el.icon.innerHTML = id ? iconSVG(id, 22) + `<span>${ICONS.get(id).label}</span>` : '<span>Bulle avec initiale</span>';
    this.el.grid.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.i === id));
  }

  // Surface au sol (formule du lacet) sur l'emprise réelle, trous déduits.
  area(d) {
    let a = 0;
    for (const sub of d.split('M').filter(Boolean)) {
      const n = sub.replace(/Z/g, '').trim().split(/[\s,]+/).map(Number), p = [];
      for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]);
      let s = 0;
      for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; }
      a += s / 2;
    }
    return Math.abs(a);
  }

  // Tous les points (fiches) avec leur position, pour la détection d'arrivée
  points() {
    const out = [];
    for (const [k, d] of Object.entries(this.fiches)) { const c = d ? this.locate(k, d) : null; if (c && !this.locked(k) && this.shown(k)) out.push({ key: k, name: d.name, x: c.x, y: c.y, goal: this.current(d)?.t }); }
    return out;
  }

  // Lieux pour la recherche
  places() {
    const out = [];
    for (const [k, d] of Object.entries(this.fiches)) {
      const c = d && d.name && this.shown(k) ? this.locate(k, d) : null;
      if (!c) continue;
      out.push({ name: d.name, kind: d.cat ? d.cat.toLowerCase() : (c.i < 0 ? 'lieu' : 'fiche'), x: c.x, y: c.y, open: () => this.openKey(k) });
    }
    return out;
  }

  // ---------- Dessin (par-dessus la carte, à chaque image) ----------
  draw(ctx, v, dpr, T, S = () => 1) {
    const now = performance.now(), dt = Math.min(100, now - this.last); this.last = now;
    const target = this.sel >= 0 ? 1 : 0;
    const press = this.drawPress(ctx, v, dpr, now);
    this.a += (target - this.a) * Math.min(1, dt / 160);
    if (Math.abs(target - this.a) < 0.01) this.a = target;
    if (this.sel >= 0) this.shown = this.sel;
    const k = v.s * dpr, W = v.W * dpr, H = v.H * dpr;
    const world = () => ctx.setTransform(k, 0, 0, k, W / 2 - v.cx * k, H / 2 - v.cy * k);
    const accent = T.select?.accent || '#e0a21b';

    // Mise en valeur : voile sur le reste de la carte, liseré doré
    if (this.a > 0 && this.shown >= 0) {
      const f = this.B[this.shown];
      world();
      const x0 = v.cx - W / 2 / k - 10, y0 = v.cy - H / 2 / k - 10, x1 = v.cx + W / 2 / k + 10, y1 = v.cy + H / 2 / k + 10;
      const veil = new Path2D(`M${x0},${y0}H${x1}V${y1}H${x0}Z` + f[0]);
      ctx.fillStyle = `rgba(25,15,6,${0.38 * this.a})`;
      ctx.fill(veil, 'evenodd');
      const p = this.path(this.shown);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = alpha(accent, 0.35 * this.a); ctx.lineWidth = 7 * dpr / k; ctx.stroke(p);
      ctx.strokeStyle = alpha(accent, this.a); ctx.lineWidth = 2.2 * dpr / k; ctx.stroke(p);
    }
    this.haloPx = S('labelHalo');
    const pulsing = this.drawMarkers(ctx, v, dpr, T, now, S('qSize'), S('qLabel'), S('qIcon'));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return this.a !== target || pulsing || press;
  }

  // Relance l'animation des ondes (appelé à chaque mouvement de la carte) ;
  // elle s'arrête ensuite pour ne pas user la batterie carte immobile.
  poke() { this.pulseUntil = performance.now() + 5000; }

  // ---------- Marqueurs de « quête » ----------
  // Taille constante à l'écran, visibles à tous les zooms, au-dessus de tout.
  // Hors champ : flèche au bord de l'écran dans la direction de la maison.
  drawMarkers(ctx, v, dpr, T, now, qs = 12, ql = 10.5, qi = 22) {
    const list = [];
    const vis = this.ql && !this.ql.creator ? this.ql.visibleKeys() : null, creator = this.ql?.creator;
    const visSet = creator ? this.ql.visibleKeys() : vis;
    for (const [key, d] of Object.entries(this.fiches)) {
      const c = d ? this.locate(key, d) : null;
      if (!c) continue;
      if (vis && !vis.has(key) && key !== this.cur?.key) continue;    // masqué pour le joueur
      c.hidden = visSet && !visSet.has(key);                          // créateur : masqué = transparent
      list.push([c, d]);
    }
    // lieu en cours de création (pas encore enregistré)
    if (this.cur && this.cur.i < 0 && !this.fiches[this.cur.key]) list.push([this.cur, { name: '', cat: '' }]);
    this.hits = [];
    if (!list.length) return false;
    const mainKey = this.currentMission(this.app.playerPos?.() || null)?.key;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const M = 22, inset = { l: M, t: M + 70, r: v.W - M - 56, b: v.H - M - 30 };
    const pulse = now < (this.pulseUntil || 0);
    const ph = (now % 1700) / 1700;
    // les plus au sud dessinés en dernier (recouvrent ceux du nord)
    list.sort((a, b) => a[0].y - b[0].y);
    const curKey = this.cur && this.cur.key;
    for (const [c, d] of list) {
      const isSel = c.key === curKey || c.key === this.here; // sélectionné, ou lieu où l'on se trouve
      const x = (c.x - v.cx) * v.s + v.W / 2, y = (c.y - v.cy) * v.s + v.H / 2;
      const main = c.key === mainKey;
      const color = main ? PINK : (T.quest?.[d.cat] || T.quest?.default || QUEST[d.cat] || QUEST.default);
      const on = x > 0 && x < v.W && y > 0 && y < v.H;
      if (qs < 1) continue;
      // État de la mission : seules les missions actives pulsent et ont une flèche de bord
      const st = this.fiches[c.key] ? this.status(c.key) : 'plain';
      const live = main || (st === 'active' && pulse);
      if (!on && (st !== 'active' || c.hidden) && !isSel && !main) continue;
      ctx.globalAlpha = (c.hidden || st === 'locked') && !isSel ? 0.3 : 1;
      if (on && d.icon && ICONS.has(d.icon)) {
        // Pictogramme gravé à la place de la bulle, centré sur le lieu
        const sz = (isSel ? qi * 1.15 : qi) * (main ? 1.25 : 1);
        if (live || isSel) {
          const t = isSel ? (now % 1300) / 1300 : ph;
          ctx.strokeStyle = alpha(color, 0.75 * (1 - t)); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(x, y, sz * 0.62 + t * 14, 0, 7); ctx.stroke();
        }
        if (main) {
          ctx.save(); ctx.shadowColor = 'rgba(255,45,143,.6)'; ctx.shadowBlur = 12;
          ctx.fillStyle = PINK; ctx.beginPath(); ctx.arc(x, y, sz * 0.72, 0, 7); ctx.fill(); ctx.restore();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, sz * 0.72, 0, 7); ctx.stroke();
          drawIcon(ctx, d.icon, x, y, sz * 0.85, '#ffffff', PINK, 0);
          this.tag(ctx, x, y - sz * 0.72 - 6);
        } else drawIcon(ctx, d.icon, x, y, sz, T.text.picto?.color || T.text.marker.color, T.text.halo, Math.max(1.5, this.haloPx || 3));
        if (st === 'done') this.badge(ctx, x + sz * 0.45, y - sz * 0.45);
        const fs = isSel || main ? Math.max(ql, main ? 12.5 : 11) : ql;
        if (d.name && fs >= 4) {
          ctx.font = fontCSS(T.text.marker, fs); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
          ctx.strokeStyle = alpha(T.text.halo, 0.95); ctx.strokeText(d.name, x, y + sz / 2 + 3);
          ctx.fillStyle = main ? PINK : T.text.marker.color; ctx.fillText(d.name, x, y + sz / 2 + 3);
        }
        this.hits.push({ x, y, key: c.key });
      } else if (on) {
        const r = (isSel ? qs * 1.17 : qs) * (main ? 1.25 : 1);
        if (live || isSel) {
          const t = isSel ? (now % 1300) / 1300 : ph;
          ctx.strokeStyle = alpha(color, 0.75 * (1 - t)); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(x, y - r - 6, r + t * 16, 0, 7); ctx.stroke();
        }
        this.pin(ctx, x, y, r, color, d, T);
        if (main) this.tag(ctx, x, y - r * 2 - 10);
        if (st === 'done') this.badge(ctx, x + r * 0.8, y - r * 1.9 - 6);
        const fs = isSel || main ? Math.max(ql, main ? 12.5 : 11) : ql;
        if (d.name && fs >= 4) {
          ctx.font = fontCSS(T.text.marker, fs); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
          ctx.strokeStyle = alpha(T.text.halo, 0.95); ctx.strokeText(d.name, x, y + 5);
          ctx.fillStyle = main ? PINK : T.text.marker.color; ctx.fillText(d.name, x, y + 5);
        }
        this.hits.push({ x, y: y - r - 6, key: c.key });
      } else {
        // Flèche de bord : intersection du rayon centre→maison avec le cadre utile
        const cx = (inset.l + inset.r) / 2, cy = (inset.t + inset.b) / 2, dx = x - cx, dy = y - cy;
        const k = Math.min(dx ? ((dx > 0 ? inset.r : inset.l) - cx) / dx : Infinity, dy ? ((dy > 0 ? inset.b : inset.t) - cy) / dy : Infinity);
        const ex = cx + dx * k, ey = cy + dy * k, ang = Math.atan2(dy, dx);
        const k2 = main ? 1.45 : 1;
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang); ctx.scale(k2, k2);
        ctx.fillStyle = color; ctx.strokeStyle = main ? '#ffffff' : INK; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(6, -6); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        this.disc(ctx, ex, ey, qs * 0.75 * k2, color, d, T, qs * 0.9 * k2);
        if (main) {
          // distance depuis le joueur (ou le centre de l'écran sans GPS)
          const me = this.app.playerPos?.(), ox = me ? me.x : v.cx, oy = me ? me.y : v.cy;
          const dist = (me && this.app.routeLen?.()) || Math.hypot(c.x - ox, c.y - oy);
          const txt = dist >= 1000 ? (dist / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(dist / 10) * 10 + ' m';
          ctx.font = '700 12px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(txt, ex, ey + qs * 1.15);
          ctx.fillStyle = PINK; ctx.fillText(txt, ex, ey + qs * 1.15);
        }
        this.hits.push({ x: ex, y: ey, key: c.key, edge: true });
      }
    }
    ctx.globalAlpha = 1;
    return pulse || !!this.cur || !!this.here || !!mainKey;
  }

  // Étiquette « OBJECTIF » au-dessus du repère principal
  tag(ctx, x, y) {
    ctx.font = '800 10px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const w = ctx.measureText('OBJECTIF').width + 12;
    ctx.fillStyle = PINK; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 15, w, 15, 4) : ctx.rect(x - w / 2, y - 15, w, 15); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText('OBJECTIF', x, y - 2);
  }

    // Coche verte : mission accomplie
  badge(ctx, x, y) {
    ctx.fillStyle = '#3fae5a'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x - 0.8, y + 2.3); ctx.lineTo(x + 3.2, y - 2.4); ctx.stroke();
  }

  // Anneau qui se remplit sous le doigt pendant l'appui long
  drawPress(ctx, v, dpr, now) {
    const p = this.app.view.press;
    if (!p) return false;
    const t = Math.min(1, (now - p.t - 150) / (p.dur - 150));
    if (t < 0) return true; // pas d'anneau pour un simple tap
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(25,15,6,0.25)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y - 46, 20, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#f2b632'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y - 46, 20, -Math.PI / 2, -Math.PI / 2 + t * 2 * Math.PI); ctx.stroke();
    return true;
  }

  // Épingle : médaillon posé au-dessus de la maison, pointe sur le bâtiment
  pin(ctx, x, y, r, color, d, T) {
    const cy = y - r - 6;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 5, 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(x - 5, cy + r - 2); ctx.lineTo(x, y); ctx.lineTo(x + 5, cy + r - 2); ctx.closePath(); ctx.fill();
    this.disc(ctx, x, cy, r, color, d, T, r * 1.15);
  }

  disc(ctx, x, y, r, color, d, T, size) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,230,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r - 2.6, 0, 7); ctx.stroke();
    if (d.icon && ICONS.has(d.icon)) { drawIcon(ctx, d.icon, x, y, r * 1.35, INK, color, 0); return; }
    const letter = initial(d.name || d.cat || '?');
    ctx.fillStyle = INK; ctx.font = fontCSS({ ...T.text.marker, italic: false, caps: 'none' }, size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(letter, x, y + 1);
  }

  // Toucher un marqueur (ou une flèche de bord) ouvre sa fiche
  markerAt(x, y) {
    let best = null, bd = 26;
    for (const h of this.hits || []) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
    return best;
  }
}

// Couleurs des quêtes par catégorie (surchargées par `quest` dans un thème)
const QUEST = {
  default: '#f2b632', Quête: '#f2b632', Habitation: '#e3c189', Commerce: '#7fc25a', Ferme: '#d9894a',
  Monument: '#f4f1e6', 'Équipement': '#5fa8e0', Souvenir: '#e58a9c', 'Point de vue': '#67c6c9', Autre: '#c98be0',
};
