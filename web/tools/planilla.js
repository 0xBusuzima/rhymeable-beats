/**
 * Freestyle battle score sheet (/es/planilla-batalla-freestyle, /tools/rap-battle-score-sheet, /ru/tablitsa-ballov-battla).
 * Two MCs, a list of rounds, 0 to 10 points per MC per round. It adds up the totals, counts rounds won and calls a
 * réplica on a tie. The sheet is kept in this browser only (localStorage), so a refresh does not lose a battle.
 * Strings live in the page's data-t-* attributes; data-lang is missing on the Spanish page only.
 */
(() => {
  const root = document.querySelector('[data-pb]');
  if (!root) return;
  const $ = (k) => root.querySelector(`[data-pb="${k}"]`);
  const el = { mc1: $('mc1'), mc2: $('mc2'), preset: $('preset'), rows: $('rows'), result: $('result'), add: $('add'), reset: $('reset'), print: $('print') };
  const s = root.dataset;
  const LANG = s.lang || 'es';
  const KEY = LANG === 'es' ? 'rhy_planilla_v1' : `rhy_planilla_v1_${LANG}`; // round names are saved, so one sheet per language
  const PRESETS = JSON.parse(s.presets);
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang: LANG, ...params }); } catch (e) {} };

  let state = load() || fresh(el.preset.value);

  function fresh(preset) {
    return { mc1: '', mc2: '', preset, rounds: (PRESETS[preset] || Object.values(PRESETS)[0]).map((name) => ({ name, a: '', b: '' })) };
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      return v && Array.isArray(v.rounds) ? v : null;
    } catch (e) {
      return null;
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: the sheet still works */ }
  }
  const pts = (v) => {
    const n = parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? Math.min(10, Math.max(0, n)) : null;
  };
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString(LANG);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const name1 = () => state.mc1.trim() || s.tMc1;
  const name2 = () => state.mc2.trim() || s.tMc2;

  function render() {
    el.mc1.value = state.mc1;
    el.mc2.value = state.mc2;
    el.preset.value = state.preset;
    el.rows.innerHTML = state.rounds.map((r, i) => `
      <tr>
        <th scope="row"><input class="pb-round" data-i="${i}" data-k="name" value="${esc(r.name)}" aria-label="${esc(s.tRound)} ${i + 1}"></th>
        <td><input type="number" inputmode="decimal" min="0" max="10" step="0.5" data-i="${i}" data-k="a" value="${esc(r.a)}" aria-label="${esc(name1())}, ${esc(r.name)}"></td>
        <td><input type="number" inputmode="decimal" min="0" max="10" step="0.5" data-i="${i}" data-k="b" value="${esc(r.b)}" aria-label="${esc(name2())}, ${esc(r.name)}"></td>
        <td class="pb-win" data-win="${i}"></td>
        <td><button type="button" class="pb-del" data-del="${i}" aria-label="${esc(s.tDelete)} ${esc(r.name)}">&times;</button></td>
      </tr>`).join('');
    root.querySelector('[data-pb="h1"]').textContent = name1();
    root.querySelector('[data-pb="h2"]').textContent = name2();
    totals();
  }

  function totals() {
    let ta = 0, tb = 0, wa = 0, wb = 0, scored = 0;
    state.rounds.forEach((r, i) => {
      const a = pts(r.a), b = pts(r.b);
      const cell = root.querySelector(`[data-win="${i}"]`);
      if (a === null || b === null) { if (cell) cell.textContent = ''; return; }
      scored++;
      ta += a; tb += b;
      if (a > b) wa++; else if (b > a) wb++;
      if (cell) cell.textContent = a > b ? name1() : b > a ? name2() : '=';
    });
    $('t1').textContent = fmt(ta);
    $('t2').textContent = fmt(tb);
    $('w1').textContent = wa;
    $('w2').textContent = wb;
    if (!scored) { el.result.textContent = s.tEmpty; el.result.className = 'pb-result'; return; }
    const done = scored === state.rounds.length;
    let msg;
    if (ta === tb) msg = done ? s.tTie : s.tLevel;
    else {
      const lead = ta > tb ? name1() : name2();
      msg = (done ? s.tWin : s.tLead).replace('{mc}', lead).replace('{n}', fmt(Math.abs(ta - tb)));
    }
    el.result.textContent = msg;
    el.result.className = 'pb-result' + (done && ta === tb ? ' is-tie' : done ? ' is-done' : '');
    if (done && !totals.reported) { totals.reported = true; track('battle_sheet_done', { rounds: state.rounds.length, tie: ta === tb ? 1 : 0 }); }
  }

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t === el.mc1 || t === el.mc2) {
      state[t === el.mc1 ? 'mc1' : 'mc2'] = t.value;
      root.querySelector(`[data-pb="${t === el.mc1 ? 'h1' : 'h2'}"]`).textContent = t === el.mc1 ? name1() : name2();
    } else if (t.dataset.i !== undefined) {
      state.rounds[+t.dataset.i][t.dataset.k] = t.value;
    } else return;
    totals();
    save();
  });
  root.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (!del) return;
    state.rounds.splice(+del.dataset.del, 1);
    render();
    save();
  });
  el.preset.addEventListener('change', () => {
    const keep = { mc1: state.mc1, mc2: state.mc2 };
    state = { ...fresh(el.preset.value), ...keep };
    totals.reported = false;
    render();
    save();
  });
  el.add.addEventListener('click', () => {
    state.rounds.push({ name: `${s.tRound} ${state.rounds.length + 1}`, a: '', b: '' });
    render();
    save();
  });
  el.reset.addEventListener('click', () => {
    state = fresh(state.preset);
    totals.reported = false;
    render();
    save();
    track('battle_sheet_reset');
  });
  el.print.addEventListener('click', () => { track('battle_sheet_print'); window.print(); });

  render();
})();
