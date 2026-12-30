/**
 * Russian rhyme finder for /ru/rifma-k-slovu, engine and box in one file (it is served from jsDelivr with an integrity hash).
 * Data: /tools/rhymes/ru-dict.txt, built by scripts/ru-rhyme-dict.py: one family of exact rhymes per line, common words first,
 * the stressed vowel in upper case ("замОк"; ё and one-syllable words carry no mark).
 * A Russian rhyme is heard, not read: the key is the sound from the stressed vowel on.
 */
const V = 'аеёиоуыэюя';
const isV = (c) => V.includes(c);
const SOFT = 'еёиюяь';
const VOICE = { б: 'п', в: 'ф', г: 'к', д: 'т', ж: 'ш', з: 'с' };
const LOUD = { п: 'б', ф: 'в', к: 'г', т: 'д', ш: 'ж', с: 'з' };
const REAL_G = /^(?:не|на|ни)?(?:много|строго|дорого|убого|полого|отлого|лого)$/;

export const clean = (s) => s.toLowerCase().replace(/\u0301/g, '').replace(/[^а-яё-]/g, ' ').trim().split(/\s+/).pop().replace(/-/g, '');
/** Index of the stressed vowel in a marked word. */
export function stress(marked) {
  const w = marked.toLowerCase();
  for (let i = 0; i < w.length; i++) if (isV(w[i]) && marked[i] !== w[i]) return i;
  const yo = w.lastIndexOf('ё');
  return yo >= 0 ? yo : [...w].findIndex(isV);
}

const memo = new Map(), names = new Set(), main = new Set();                    // first names are printed with a capital letter
/** { key, vowels, open } of a marked word: "любОвь" -> "оф'"; an open ending carries its consonant ("водА" -> "д|а"). */
export function info(marked) {
  if (memo.has(marked)) return memo.get(marked);
  let w = marked.toLowerCase(), s = stress(marked);
  if (s < 0) return null;
  if (/[ое]го$/.test(w) && !REAL_G.test(w)) w = w.slice(0, -2) + 'во';
  const last = s === w.length - 1;
  let t = last ? w.slice(0, s + 1).match(/[^аеёиоуыэюя]*[аеёиоуыэюя]$/)[0] : w.slice(s);
  if (last && t.length === 1 && s > 0 && 'еёюя'.includes(t)) t = 'й' + t;                             // мо-я
  if (last) t = t.slice(-1 - (/[ьъ]$/.test(t.slice(0, -1)) ? 2 : 1));
  t = t.replace(/ть?ся$/, 'ца').replace(/стн/g, 'сн').replace(/здн/g, 'зн').replace(/рдц/g, 'рц').replace(/лнц/g, 'нц').replace(/вств/g, 'ств')
    .replace(/стл/g, 'сл').replace(/[сзж]ч/g, 'щ').replace(/тц|дц/g, 'ц').replace(/([^аеёиоуыэюя])\1/g, '$1');
  const out = [];
  let vowels = '', first = true;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === 'ь' || c === 'ъ') continue;
    if (isV(c)) {
      const p = t[i - 1];
      if (i > 0 && 'еёюя'.includes(c) && (isV(p) || p === 'ь' || p === 'ъ')) out.push('й');
      let b = { я: 'а', ю: 'у', ё: 'о', э: 'е', ы: 'и' }[c] || c;
      if (!first) b = b === 'о' ? 'а' : b === 'е' ? 'и' : b;                                            // unstressed: слОво = снОва
      if (!first && c === 'е' && 'жшц'.includes(p || ' ')) b = 'и';
      out.push(b); vowels += b; first = false;
      continue;
    }
    // voice: at the end and before a voiceless consonant it is lost, before a voiced one it comes back
    let j = i + 1;
    while (t[j] === 'ь' || t[j] === 'ъ') j += 1;
    const next = t[j];
    let r = c;
    if (VOICE[c] && (next === undefined || 'пфктшсхцчщ'.includes(next))) r = VOICE[c];
    else if (LOUD[c] && next && 'бгджз'.includes(next)) r = LOUD[c];
    const soft = SOFT.includes(t[i + 1] || ' ') && !'жшцчщй'.includes(c);
    out.push(r + (soft ? "'" : ''));
  }
  const x = { key: out.join(''), vowels, open: last || isV(w[w.length - 1]) || w[w.length - 1] === 'й', last };
  memo.set(marked, x);
  return x;
}

const count = (w) => [...w.toLowerCase()].filter(isV).length;
const plain = (s) => s.toLowerCase().replace(/ё/g, 'е');

/** Parses the word file: families with the key of their first word, and an index word -> marked forms. */
export function parse(text) {
  const fams = text.trim().split('\n').map((l) => {
    const words = l.trim().split(' ').map((w) => {
      const m = w.replace(/[~!]+$/, '');                                      // ~ a first name, ! the likeliest stress of this spelling
      if (w.includes('~')) names.add(m);
      if (w.endsWith('!')) main.add(m);
      return m;
    });
    return { words, ...info(words[0]) };
  });
  const byKey = new Map(), index = new Map();
  for (const f of fams) {
    byKey.set(f.key, f);
    for (const m of f.words) { const p = plain(m); if (!index.has(p)) index.set(p, [m]); else if (main.has(m)) index.get(p).unshift(m); else index.get(p).push(m); }
  }
  return { fams, byKey, index };
}

function distance(a, b) {
  const d = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let diag = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = t; }
  }
  return d[b.length];
}

/** The ways to stress what was typed, the likeliest first. Unknown words get every vowel. */
export function options(word, dict) {
  const w = clean(word), known = dict.index.get(plain(w));
  if (known) {
    const exact = known.filter((m) => m.toLowerCase() === w);
    return { known: true, list: exact.length && w.includes('ё') ? exact : known };
  }
  const spots = [...w].map((c, i) => (isV(c) ? i : -1)).filter((i) => i >= 0);
  if (w.includes('ё') || spots.length < 2) return { known: false, list: spots.length ? [w] : [] };
  const list = spots.map((i) => w.slice(0, i) + w[i].toUpperCase() + w.slice(i + 1));
  const score = (m, i) => (dict.byKey.has(info(m).key) ? 0 : 0.5) + Math.abs(list.length - (isV(w[w.length - 1]) ? 2 : 1) - i);
  return { known: false, list: list.map((m, i) => [score(m, i), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]) };
}

/** Rhymes of a marked word: { exact, near }. */
export function find(marked, dict) {
  const me = info(marked), low = plain(marked), fam = dict.byKey.get(me.key);
  const same = (m) => { const l = plain(m); return l.endsWith(low) || low.endsWith(l) ? 1 : 0; };          // "жизнь", "по-жизнь": the same word again, last
  const list = (fam ? fam.words : []).filter((m) => plain(m) !== low);
  const exact = low.length > 2 ? [...list.filter((m) => !same(m)), ...list.filter(same)] : list;
  const near = dict.fams.filter((f) => f.key !== me.key && f.vowels === me.vowels && f.open === me.open && f.last === me.last)
    .map((f) => [distance(f.key, me.key), -f.words.length, f]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 14)
    .flatMap((x) => x[2].words.slice(0, 5));
  return { exact, near };
}

/** "замОк" -> "замо́к". */
export function show(m) {
  const low = m.toLowerCase(), t = count(low) < 2 ? low : [...m].map((c, i) => (c !== low[i] ? low[i] + '\u0301' : c)).join('');
  return names.has(m) ? t[0].toUpperCase() + t.slice(1) : t;
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-rifmy]'), input = root.querySelector('input'), out = root.querySelector('[data-out]');
  const FIRST = 30, PATH = '/tools/rhymes/ru-dict.txt';
  let dict = null, loading = null, sent = false, wait = 0;
  const get = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); });
  // Large answers from our own address stall on Russian networks, so the list comes from jsDelivr first (scripts/ru-cdn.py).
  const load = () => (loading = loading || (window.RHY_CDN ? get(window.RHY_CDN + PATH).catch(() => get(PATH)) : get(PATH))
    .then((t) => { dict = parse(t); }).catch((e) => { loading = null; throw e; }));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const button = (text, act) => { const b = el('button', '', text); b.type = 'button'; b.addEventListener('click', act); return b; };

  function group(title, note, words) {
    const box = el('div', 'rf-group'), ul = el('ul', 'rf-words');
    box.append(el('h3', '', `${title}: ${words.length}`));
    if (note) box.append(el('p', 'rf-note', note));
    const add = (ws) => ws.forEach((m) => { const li = el('li'); li.append(button(show(m), () => { input.value = m.toLowerCase(); answer(m); root.scrollIntoView({ block: 'start' }); })); ul.append(li); });
    add(words.slice(0, FIRST));
    box.append(ul);
    if (words.length > FIRST) { const more = button(`Показать ещё ${words.length - FIRST}`, () => { add(words.slice(FIRST)); more.remove(); }); more.className = 'rf-more'; box.append(more); }
    return box;
  }
  function answer(marked) {
    const o = options(marked, dict), r = find(marked, dict);
    out.textContent = '';
    if (o.list.length > 1) {
      const row = el('p', 'rf-stress', 'Ударение: ');
      o.list.forEach((m) => { const b = button(show(m), () => answer(m)); b.setAttribute('aria-pressed', String(m === marked)); row.append(b, ' '); });
      out.append(row);
    }
    if (!o.known) out.append(el('p', 'rf-note', 'Этого слова нет в словаре, ищем по звучанию. ' + (o.list.length > 1 ? 'Проверь ударение: от него зависит рифма.' : '')));
    if (r.exact.length) out.append(group(`Точные рифмы к слову «${show(marked)}»`, '', r.exact));
    else out.append(el('p', 'rf-note', `Точной рифмы к слову «${show(marked)}» не нашлось.`));
    if (r.near.length) out.append(group('Неточные рифмы', 'Гласные те же, согласные другие. В рэпе это норма.', r.near));
    if (!sent && typeof window.gtag === 'function') { sent = true; window.gtag('event', 'rifma_search', { found: r.exact.length ? 1 : 0 }); }
  }
  function run() {
    const v = clean(input.value);
    if (v.length < 2) { out.textContent = ''; return; }
    if (!dict) {
      out.textContent = 'Загружаем словарь…';
      load().then(run).catch(() => { out.textContent = 'Словарь не загрузился. Проверь интернет и попробуй ещё раз.'; });
      return;
    }
    const o = options(v, dict);
    if (!o.list.length) { out.textContent = 'Введи русское слово, в котором есть гласная.'; return; }
    answer(o.list[0]);
  }
  input.addEventListener('focus', () => { load().catch(() => {}); });
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(run, 250); });
  if (input.value) run();
}
