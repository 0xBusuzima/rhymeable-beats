/**
 * Freestyle battle score sheet (/es/planilla-batalla-freestyle, /tools/rap-battle-score-sheet, /ru/tablitsa-ballov-battla).
 * Two MCs, a list of rounds, 0 to 10 points per MC per round. It adds up the totals, counts rounds won and calls a
 * réplica on a tie. With 3 or 5 judges each one fills in their own sheet (r.s[judge]); a judge votes for the MC with
 * more points and the MC with more than half of the judges wins, otherwise it is a réplica. The sheet is kept in this browser only (localStorage), so a refresh does not lose a battle.
 * Strings live in the page's data-t-* attributes; data-lang is missing on the Spanish page only.
 */
(() => {
  const root = document.querySelector('[data-pb]');
  if (!root) return;
  const $ = (k) => root.querySelector(`[data-pb="${k}"]`);
  const el = { mc1: $('mc1'), mc2: $('mc2'), preset: $('preset'), rows: $('rows'), result: $('result'), judges: $('judges'), tabs: $('tabs'), votes: $('votes'), h0: $('h0'), add: $('add'), reset: $('reset'), print: $('print') };
  const s = root.dataset;
  const LANG = s.lang || 'es';
  const KEY = LANG === 'es' ? 'rhy_planilla_v1' : `rhy_planilla_v1_${LANG}`; // round names are saved, so one sheet per language
  const PRESETS = JSON.parse(s.presets);
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang: LANG, ...params }); } catch (e) {} };

  const MULTI = !!(el.judges && el.tabs && el.votes); // a cached page may still have the markup without judges
  let cur = 0; // the judge whose sheet is on screen
  let state = load() || fresh(el.preset.value);

  function fresh(preset) {
    return { mc1: '', mc2: '', preset, judges: 1, rounds: (PRESETS[preset] || Object.values(PRESETS)[0]).map((name) => ({ name, s: [] })) };
  }
  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      if (!v || !Array.isArray(v.rounds)) return null;
      v.judges = MULTI && [1, 3, 5].includes(v.judges) ? v.judges : 1;
      v.rounds = v.rounds.map((r) => ({ name: r.name, s: Array.isArray(r.s) ? r.s : [{ a: r.a, b: r.b }] })); // r.a/r.b: saved before judges
      return v;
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
  const at = (r, n) => r.s[n] || (r.s[n] = { a: '', b: '' });
  const judgeName = (n) => `${s.tJudge} ${n + 1}`;
  const name1 = () => state.mc1.trim() || s.tMc1;
  const name2 = () => state.mc2.trim() || s.tMc2;

  function render() {
    el.mc1.value = state.mc1;
    el.mc2.value = state.mc2;
    el.preset.value = state.preset;
    if (MULTI) el.judges.value = state.judges;
    if (cur >= state.judges) cur = 0;
    el.rows.innerHTML = state.rounds.map((r, i) => `
      <tr>
        <th scope="row"><input class="pb-round" data-i="${i}" data-k="name" value="${esc(r.name)}" aria-label="${esc(s.tRound)} ${i + 1}"></th>
        <td><input type="number" inputmode="decimal" min="0" max="10" step="0.5" data-i="${i}" data-k="a" value="${esc(at(r, cur).a)}" aria-label="${esc(name1())}, ${esc(r.name)}"></td>
        <td><input type="number" inputmode="decimal" min="0" max="10" step="0.5" data-i="${i}" data-k="b" value="${esc(at(r, cur).b)}" aria-label="${esc(name2())}, ${esc(r.name)}"></td>
        <td class="pb-win" data-win="${i}"></td>
        <td><button type="button" class="pb-del" data-del="${i}" aria-label="${esc(s.tDelete)} ${esc(r.name)}">&times;</button></td>
      </tr>`).join('');
    root.querySelector('[data-pb="h1"]').textContent = name1();
    root.querySelector('[data-pb="h2"]').textContent = name2();
    totals();
  }

  /** One judge's sheet: totals, rounds won and the vote (a, b or a tie) once every round has points. */
  function count(n) {
    const c = { ta: 0, tb: 0, wa: 0, wb: 0, scored: 0, wins: [] };
    state.rounds.forEach((r) => {
      const a = pts(at(r, n).a), b = pts(at(r, n).b);
      if (a === null || b === null) { c.wins.push(''); return; }
      c.scored++;
      c.ta += a; c.tb += b;
      if (a > b) c.wa++; else if (b > a) c.wb++;
      c.wins.push(a > b ? name1() : b > a ? name2() : '=');
    });
    c.done = c.scored > 0 && c.scored === state.rounds.length;
    c.vote = !c.done ? '' : c.ta > c.tb ? 'a' : c.tb > c.ta ? 'b' : 'tie';
    return c;
  }

  function totals() {
    const all = Array.from({ length: state.judges }, (_, n) => count(n));
    const c = all[cur];
    c.wins.forEach((w, i) => { const cell = root.querySelector(`[data-win="${i}"]`); if (cell) cell.textContent = w; });
    $('t1').textContent = fmt(c.ta);
    $('t2').textContent = fmt(c.tb);
    $('w1').textContent = c.wa;
    $('w2').textContent = c.wb;
    if (MULTI) panel(all);
    const many = state.judges > 1;
    const done = all.every((x) => x.done);
    let msg, tie = false;
    if (!all.some((x) => x.scored)) msg = s.tEmpty;
    else if (many) {
      const a = all.filter((x) => x.vote === 'a').length, b = all.filter((x) => x.vote === 'b').length, n = state.judges;
      const top = Math.max(a, b);
      if (!done) msg = s.tJudgesWait.replace('{a}', all.filter((x) => x.done).length).replace('{n}', n);
      else if (top * 2 > n) msg = s.tJudgesWin.replace('{mc}', a > b ? name1() : name2()).replace('{a}', top).replace('{n}', n);
      else { tie = true; msg = s.tJudgesTie; }
    } else if (c.ta === c.tb) { tie = done; msg = done ? s.tTie : s.tLevel; }
    else msg = (done ? s.tWin : s.tLead).replace('{mc}', c.ta > c.tb ? name1() : name2()).replace('{n}', fmt(Math.abs(c.ta - c.tb)));
    el.result.textContent = msg;
    el.result.className = 'pb-result' + (tie ? ' is-tie' : done ? ' is-done' : '');
    if (done && !totals.reported) { totals.reported = true; track('battle_sheet_done', { rounds: state.rounds.length, tie: tie ? 1 : 0, judges: state.judges }); }
  }

  /** Judge buttons and the table of votes; both are hidden with one judge. */
  function panel(all) {
    const many = state.judges > 1;
    el.tabs.hidden = el.votes.hidden = !many;
    if (el.h0) el.h0.textContent = many ? judgeName(cur) : s.tRound;
    if (!many) return;
    if (el.tabs.children.length !== all.length) {
      el.tabs.innerHTML = all.map((_, n) => `<button type="button" data-judge="${n}"></button>`).join('');
    }
    [...el.tabs.children].forEach((btn, n) => { // updated in place, so the pressed button keeps the keyboard focus
      btn.className = 'btn ' + (n === cur ? 'btn-primary' : 'wg-ghost');
      btn.setAttribute('aria-pressed', n === cur);
      btn.textContent = judgeName(n) + (all[n].done ? ' \u2713' : '');
    });
    el.votes.querySelector('tbody').innerHTML = all.map((x, n) => `<tr><th scope="row">${esc(judgeName(n))}</th><td>${fmt(x.ta)}</td><td>${fmt(x.tb)}</td><td class="pb-win">${esc(x.vote === 'a' ? name1() : x.vote === 'b' ? name2() : x.vote ? '=' : '')}</td></tr>`).join('');
    el.votes.querySelector('[data-v="1"]').textContent = name1();
    el.votes.querySelector('[data-v="2"]').textContent = name2();
  }

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t === el.mc1 || t === el.mc2) {
      state[t === el.mc1 ? 'mc1' : 'mc2'] = t.value;
      root.querySelector(`[data-pb="${t === el.mc1 ? 'h1' : 'h2'}"]`).textContent = t === el.mc1 ? name1() : name2();
    } else if (t.dataset.i !== undefined) {
      const r = state.rounds[+t.dataset.i];
      if (t.dataset.k === 'name') r.name = t.value; else at(r, cur)[t.dataset.k] = t.value;
    } else return;
    totals();
    save();
  });
  root.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-judge]');
    if (tab) { cur = +tab.dataset.judge; render(); return; }
    const del = e.target.closest('[data-del]');
    if (!del) return;
    state.rounds.splice(+del.dataset.del, 1);
    render();
    save();
  });
  el.preset.addEventListener('change', () => {
    const keep = { mc1: state.mc1, mc2: state.mc2, judges: state.judges };
    state = { ...fresh(el.preset.value), ...keep };
    totals.reported = false;
    render();
    save();
  });
  if (MULTI) el.judges.addEventListener('change', () => {
    state.judges = +el.judges.value;
    totals.reported = false;
    render();
    save();
    track('battle_sheet_judges', { judges: state.judges });
  });
  el.add.addEventListener('click', () => {
    state.rounds.push({ name: `${s.tRound} ${state.rounds.length + 1}`, s: [] });
    totals.reported = false;
    render();
    save();
  });
  el.reset.addEventListener('click', () => {
    state = { ...fresh(state.preset), judges: state.judges };
    cur = 0;
    totals.reported = false;
    render();
    save();
    track('battle_sheet_reset');
  });
  el.print.addEventListener('click', () => { track('battle_sheet_print'); window.print(); });

  render();
})();
