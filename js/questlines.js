// Quêtes : suites de lieux dans l'ordre. Chaque étape est soit enchaînée
// (débloquée quand la précédente est terminée), soit libre (dès le début).
// L'éditeur traduit la quête en réglages des lieux (champ « after »).
const KEY = 'atlas.questlines';
// « Aller à » + nom, avec les contractions : le -> au, les -> aux
const goTo = n => {
  if (/^chez\s/i.test(n)) return 'Aller c' + n.slice(1);
  const m = n.match(/^(le|les)\s+(.*)$/i);
  return m ? `Aller ${m[1].toLowerCase() === 'le' ? 'au' : 'aux'} ${m[2]}` : `Aller à ${n}`;
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class QuestLines {
  constructor(app) {
    this.app = app;                // { sel, ui, request }
    try { this.lines = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { this.lines = {}; }
    this.box = document.getElementById('qlBody');
    this.title = document.getElementById('qlTitle');
  }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.lines)); } catch {} }
  get sel() { return this.app.sel; }
  places() { return Object.entries(this.sel.fiches).filter(([, d]) => d && d.name).sort((a, b) => a[1].name.localeCompare(b[1].name, 'fr')); }

  // Étape et rang d'un lieu dans sa quête (pour le journal)
  info(key) {
    for (const l of Object.values(this.lines)) {
      const n = l.steps.findIndex(s => s.key === key);
      if (n >= 0) return { name: l.name, n: n + 1, total: l.steps.length };
    }
    return null;
  }

  progress(l) { return l.steps.filter(s => this.sel.fiches[s.key] && this.sel.status(s.key) === 'done').length; }

  open() { this.renderList(); this.app.ui.openSheet('quetes'); }

  // ---------- Liste des quêtes ----------
  renderList() {
    this.title.textContent = 'Quêtes';
    const b = this.box; b.innerHTML = '';
    const ls = Object.values(this.lines);
    if (!ls.length) b.insertAdjacentHTML('beforeend', '<p class="hint">Aucune quête. Crée d’abord tes lieux (appui long sur la carte), puis assemble-les ici.</p>');
    for (const l of ls) {
      const done = this.progress(l), tot = l.steps.length;
      const r = document.createElement('button'); r.className = 'qlrow';
      r.innerHTML = `<b>${esc(l.name)}</b><small>${tot} étape${tot > 1 ? 's' : ''} · ${done === tot && tot ? 'terminée' : done + '/' + tot}</small><span class="bar"><i style="width:${tot ? 100 * done / tot : 0}%"></i></span>`;
      r.onclick = () => this.renderEdit(l.id);
      b.append(r);
    }
    const act = document.createElement('div'); act.className = 'actions'; b.append(act);
    const a = (t, f, c) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; if (c) x.className = c; act.append(x); };
    a('Nouvelle quête', () => {
      const id = 'q' + Date.now().toString(36);
      this.lines[id] = { id, name: 'Nouvelle quête', steps: [] }; this.save(); this.renderEdit(id);
    }, 'primary');
    a('Exporter', () => this.app.ui.download(new Blob([JSON.stringify(this.lines, null, 1)], { type: 'application/json' }), 'quetes.json'));
    a('Importer', () => this.app.ui.pickFile(obj => { for (const l of Object.values(obj || {})) if (l && l.id && Array.isArray(l.steps)) this.lines[l.id] = l; this.save(); this.applyAll(); this.renderList(); }));
  }

  // ---------- Éditeur d'une quête ----------
  renderEdit(id) {
    const l = this.lines[id]; if (!l) return this.renderList();
    this.title.textContent = 'Quête';
    const b = this.box; b.innerHTML = '';
    const name = document.createElement('input'); name.type = 'text'; name.className = 'qlname'; name.value = l.name; name.placeholder = 'Nom de la quête';
    name.oninput = () => { l.name = name.value; };
    b.append(name);
    const h = document.createElement('p'); h.className = 'hint';
    h.textContent = 'Étapes dans l’ordre. Une étape « libre » est disponible dès le début ; les autres attendent la fin de l’étape précédente.';
    b.append(h);
    const all = this.places();
    l.steps.forEach((s, n) => {
      const d = this.sel.fiches[s.key];
      const r = document.createElement('div'); r.className = 'qlstep';
      r.innerHTML = `<span class="qn">${n + 1}</span><select></select><label class="free"><input type="checkbox">libre</label><button aria-label="Monter">↑</button><button aria-label="Descendre">↓</button><button aria-label="Retirer">✕</button>`;
      const sel = r.querySelector('select'), free = r.querySelector('input'), [up, down, del] = r.querySelectorAll('button');
      sel.innerHTML = all.map(([k, x]) => `<option value="${k}">${esc(x.name)}</option>`).join('') + (d ? '' : '<option value="" selected>(lieu supprimé)</option>');
      sel.value = d ? s.key : '';
      sel.onchange = () => { s.key = sel.value; };
      free.checked = !!s.free || n === 0; free.disabled = n === 0;
      free.onchange = () => { s.free = free.checked; };
      up.onclick = () => { if (n) { [l.steps[n - 1], l.steps[n]] = [l.steps[n], l.steps[n - 1]]; this.renderEdit(id); } };
      down.onclick = () => { if (n < l.steps.length - 1) { [l.steps[n + 1], l.steps[n]] = [l.steps[n], l.steps[n + 1]]; this.renderEdit(id); } };
      del.onclick = () => { l.steps.splice(n, 1); this.renderEdit(id); };
      b.append(r);
    });
    const add = document.createElement('button'); add.className = 'addq'; add.textContent = '＋ Ajouter une étape';
    add.onclick = () => {
      const used = new Set(l.steps.map(s => s.key));
      const next = all.find(([k]) => !used.has(k));
      if (!next) return this.app.ui.toast('Tous tes lieux sont déjà dans cette quête. Crée un lieu par appui long sur la carte.');
      l.steps.push({ key: next[0], free: false }); this.renderEdit(id);
    };
    b.append(add);
    if (!all.length) b.insertAdjacentHTML('beforeend', '<p class="hint">Aucun lieu nommé pour l’instant : crée-en par appui long sur la carte.</p>');
    const act = document.createElement('div'); act.className = 'actions'; b.append(act);
    const a = (t, f, c) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; if (c) x.className = c; act.append(x); };
    a('Enregistrer', () => { l.name = name.value.trim() || 'Quête'; this.save(); this.applyAll(); this.app.ui.toast(`Quête « ${l.name} » enregistrée.`); this.renderList(); }, 'primary');
    a('Voir l’étape en cours', () => {
      this.save(); this.applyAll();
      const s = l.steps.find(x => this.sel.fiches[x.key] && ['active', 'plain'].includes(this.sel.status(x.key)));
      if (s) { this.app.ui.closeSheet(); setTimeout(() => this.sel.openQuest(s.key), 240); } else this.app.ui.toast('Aucune étape disponible.');
    });
    a('Supprimer', () => { if (!confirm(`Supprimer la quête « ${l.name} » ? Les lieux restent sur la carte.`)) return; delete this.lines[id]; this.save(); this.applyAll(); this.renderList(); });
    a('Retour', () => { this.save(); this.applyAll(); this.renderList(); });
  }

  // Traduit toutes les quêtes en réglages des lieux
  applyAll() {
    const F = this.sel.fiches, owned = new Set();
    for (const l of Object.values(this.lines)) {
      l.steps = l.steps.filter(s => s.key && F[s.key]);
      l.steps.forEach((s, n) => {
        const d = F[s.key]; owned.add(s.key);
        if (n === 0 || s.free) delete d.after; else d.after = l.steps[n - 1].key;
        d.qline = l.id;
        if (!this.sel.quests(d).length) d.quests = [{ t: goTo(d.name), done: false }];
      });
    }
    // lieux retirés d'une quête : on retire le lien posé par la quête
    for (const [k, d] of Object.entries(F)) if (d && d.qline && !owned.has(k)) { delete d.qline; delete d.after; }
    this.save(); this.sel.save(); this.app.request();
  }
}
