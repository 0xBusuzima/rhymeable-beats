/**
 * Freestyle word generator (/tools/freestyle-word-generator, /ru/slova-dlya-fristayla).
 * Words come from the app's Challenge lists and battle topics, copied by
 * scripts/build-word-data.py to /tools/words/<lang>.json.
 * With the timer on, a new word lands every N bars at the chosen BPM, on the
 * downbeat; an optional click marks every beat. Space or "Next" skips ahead.
 * "Speed up" (every = ramp) starts at 4 bars and tightens to 2, then 1, so the pressure grows
 * on its own instead of jumping when you change the setting.
 */
(() => {
  const root = document.querySelector('[data-wg]');
  if (!root) return;
  const lang = root.dataset.lang || 'en';
  const $ = (k) => root.querySelector(`[data-wg="${k}"]`);
  const el = {
    word: $('word'), hint: $('hint'), pool: $('pool'), bpm: $('bpm'), every: $('every'),
    click: $('click'), go: $('go'), next: $('next'), beats: $('beats'), bar: $('bar'), history: $('history'),
  };
  const t = {
    start: root.dataset.tStart, stop: root.dataset.tStop, loading: root.dataset.tLoading,
    error: root.dataset.tError, ready: root.dataset.tReady, nextIn: root.dataset.tNextIn,
  };
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang, ...params }); } catch (e) {} };

  let data = null;
  const bags = {};
  const history = [];

  // "Same ending" mode: words from one rhyme family at a time (the app's rhyme lists, /tools/rhymes/<lang>.json),
  // the way a "terminaciones" round works in a battle. A new family starts when the current one runs out.
  let families = null, family = null;
  const endingEl = document.createElement('p');
  endingEl.className = 'wg-ending';
  el.word.insertAdjacentElement('afterend', endingEl);
  function commonEnding(words) {
    const w = words.map((x) => x.toLowerCase());
    let n = 0;
    while (n < Math.min(...w.map((x) => x.length)) && w.every((x) => x[x.length - 1 - n] === w[0][w[0].length - 1 - n])) n++;
    return n >= 2 ? w[0].slice(w[0].length - n) : '';
  }
  function nextFamily() {
    family = families[Math.floor(Math.random() * families.length)];
    bags.ending = null;
    const e = commonEnding(family);
    endingEl.textContent = e ? (root.dataset.tEnding || 'Ending: -{e}').replace('{e}', e) : '';
  }
  /** Russian pages set RHY_CDN (scripts/ru-cdn.py): some home networks there cut our own downloads part way. */
  function getJson(path) {
    const own = () => fetch(path).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    if (!window.RHY_CDN) return own();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    return fetch(window.RHY_CDN + path, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .catch(own)
      .finally(() => clearTimeout(timer));
  }
  function loadFamilies() {
    if (families) return Promise.resolve();
    return getJson(`/tools/rhymes/${lang}.json`)
      .then((d) => { families = Object.values(d).flat().filter((g) => g.length >= 3); });
  }

  function pool() {
    const p = el.pool.value;
    if (p === 'mixed') return [...data.easy, ...data.medium, ...data.hard];
    if (p === 'ending') return family || data.easy;
    return data[p] || data.easy;
  }
  // Shuffle bag: no repeats until the whole list has been used.
  function draw() {
    const key = el.pool.value;
    if (key === 'ending' && families && (!family || (bags.ending && !bags.ending.length))) nextFamily();
    if (!bags[key] || !bags[key].length) {
      const list = pool().slice();
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      if (history.length && list[list.length - 1] === history[0]) list.unshift(list.pop());
      bags[key] = list;
    }
    return bags[key].pop();
  }
  function show(w) {
    el.word.textContent = w;
    el.word.classList.remove('wg-pop');
    void el.word.offsetWidth;
    el.word.classList.add('wg-pop');
    history.unshift(w);
    if (history.length > 9) history.pop();
    const esc = (h) => h.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]);
    el.history.innerHTML = history.slice(1).map((h) => `<li>${esc(h)}</li>`).join('');
  }
  // "Now do it on a real beat": shown once, right under the tool, after 12 words in a run or when a run of at
  // least 4 words is stopped. The store buttons used to sit only at the bottom of the page, under the guide and
  // the FAQ, and nobody who used the tool clicked them (word_gen_cta 0 of 82 users, 1-11 Nov 2026).
  // v2 (29 Nov 2026): 42 users saw v1 in 18-28 Nov and none clicked. v2 shows the app's word grid, makes one
  // concrete offer and, on a computer (where a store link is useless), a QR code to /get that opens the
  // phone's store. Events carry variant: 'v2' so the two versions can be compared.
  const AFTER = {
    en: ['Want the words to land on the beat?', 'In the Rhymeable app rhymes drop on a real beat right before you need them, so you never stop to think. 185 beats, 8 languages, free on Android and iPhone.', 'Get the free app', 'Scan with your phone'],
    ru: ['Хочешь, чтобы слова падали точно в бит?', 'В приложении Rhymeable рифмы появляются на настоящем бите прямо перед тем, как они нужны, и не надо останавливаться, чтобы подумать. 185 битов, 8 языков, бесплатно на Android и iPhone.', 'Скачать бесплатно', 'Наведи камеру телефона'],
    tr: ["Kelimeler beat'in tam üstüne düşsün mü?", "Rhymeable uygulamasında kafiyeler gerçek bir beat üstünde, tam ihtiyacın olduğu anda düşer; düşünmek için durmazsın. 185 beat, 8 dil, Android ve iPhone'da ücretsiz.", 'Uygulamayı ücretsiz indir', 'Telefonunun kamerasıyla okut'],
    es: ['¿Quieres que las palabras caigan a tiempo?', 'En la app Rhymeable las rimas caen sobre una base de verdad justo antes de que las necesites, así no te paras a pensar. 185 bases, 8 idiomas, gratis en Android e iPhone.', 'Descarga la app gratis', 'Escanéalo con tu móvil'],
    pl: ['Chcesz, żeby słowa wpadały prosto w bit?', 'W aplikacji Rhymeable rymy pojawiają się na prawdziwym bicie tuż przed tym, jak ich potrzebujesz, więc nie zatrzymujesz się, żeby myśleć. 185 bitów, 8 języków, za darmo na Androidzie i iPhonie.', 'Pobierz za darmo', 'Zeskanuj telefonem'],
    uk: ['Хочеш, щоб слова лягали точно в біт?', 'У застосунку Rhymeable рими з’являються під справжній біт якраз перед тим, як вони потрібні, тож не треба зупинятися, щоб подумати. 185 бітів, 8 мов, безкоштовно на Android та iPhone.', 'Завантажити безкоштовно', 'Скануй камерою телефона'],
    it: ['Vuoi che le parole cadano a tempo sul beat?', "Nell'app Rhymeable le rime cadono su un beat vero proprio prima che ti servano, così non ti fermi a pensare. 185 basi, gratis su Android e iPhone.", "Scarica l'app gratis", 'Inquadra con il telefono'],
  };
  // v3 (30 Dec 2026): v2 worked (28 of 354 viewers clicked, 2-29 Dec), but 24% of the people who try the web trainer go
  // on to a store, so the card also offers the trainer: one tap, no install.
  const TRAINER = {
    en: ['/tools/freestyle-trainer', 'or try 8 bars here, in the browser'],
    ru: ['/ru/trenazher-fristayla', 'или попробуй 8 тактов прямо в браузере'],
    tr: ['/tr/freestyle-antrenmani', 'ya da tarayıcıda 8 bar dene'],
    es: ['/es/entrenador-freestyle', 'o prueba 8 barras en el navegador'],
    pl: ['/pl/trener-freestyle', 'albo spróbuj 8 taktów w przeglądarce'],
    uk: ['/uk/trenazher-fristaylu', 'або спробуй 8 тактів просто в браузері'],
    it: ['/it/allenamento-freestyle', 'oppure prova 8 barre nel browser'],
  };
  let runWords = 0, offered = false;
  function offerApp(why) {
    if (offered || !AFTER[lang]) return;
    offered = true;
    const [h, body, btn, scan] = AFTER[lang];
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /android/i.test(ua);
    const desktop = !ios && !android;
    const ref = encodeURIComponent('utm_source=rhymeable.com&utm_medium=wordgen&utm_campaign=after_session');
    const PLAY = `https://play.google.com/store/apps/details?id=com.rhymeable.app&referrer=${ref}`;
    const IOS = `https://apps.apple.com/app/id6821671785?pt=129598630&ct=wordgen_${lang}&mt=8`;
    const RU = 'https://www.rustore.ru/catalog/app/com.rhymeable.app';
    const links = ios ? [[btn, IOS, 'appstore', 1]]
      : android ? [[btn, PLAY, 'play', 1], ...(lang === 'ru' ? [['RuStore', RU, 'rustore', 0]] : [])]
      : [['Google Play', PLAY, 'play', 0], ['App Store', IOS, 'appstore', 0]];
    const mk = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
    const box = mk('div', 'wg-after');
    box.setAttribute('role', 'note');
    const shot = mk('img', 'wg-after-shot');
    shot.src = `/tools/img/wg-app-${lang === 'uk' || lang === 'it' ? 'en' : lang}.webp`; // no Ukrainian or Italian screenshot yet
    shot.width = 120; shot.height = 120; shot.alt = ''; shot.decoding = 'async';
    const text = mk('div', 'wg-after-text');
    const h3 = mk('h3'); h3.textContent = h;
    const pp = mk('p'); pp.textContent = body;
    const row = mk('div', 'wg-after-btns');
    links.forEach(([label, href, store, primary]) => {
      const a = mk('a', primary ? 'btn btn-primary' : 'btn btn-secondary');
      a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = label;
      a.addEventListener('click', () => track('word_gen_cta', { store, placement: 'after', variant: 'v3', transport_type: 'beacon' }));
      row.appendChild(a);
    });
    const alt = mk('p'), go = mk('a');
    alt.style.margin = '10px 0 0';
    go.href = TRAINER[lang][0]; go.textContent = TRAINER[lang][1];
    go.addEventListener('click', () => track('word_gen_trainer', { variant: 'v3', transport_type: 'beacon' }));
    alt.appendChild(go);
    text.append(h3, pp, row, alt);
    box.append(shot, text);
    if (desktop) {
      const qr = mk('figure', 'wg-after-qr');
      const qi = mk('img'); qi.src = '/tools/img/qr-get.svg'; qi.width = 112; qi.height = 112; qi.alt = 'QR: rhymeable.com/get';
      const cap = mk('figcaption'); cap.textContent = scan;
      qr.append(qi, cap);
      box.appendChild(qr);
    }
    el.history.insertAdjacentElement('afterend', box);
    track('word_gen_cta_view', { placement: 'after', why, variant: 'v3', device: desktop ? 'desktop' : 'mobile' });
  }
  function nextWord(manual) {
    if (!data) return;
    show(draw());
    if (manual) track('word_gen_next', { pool: el.pool.value });
    if (running && ++runWords >= 12) offerApp('words');
  }

  // Timer: Web Audio clock, look-ahead scheduling.
  let ctx = null, running = false, timer = null, raf = 0;
  let beatLen = 0, nextBeatTime = 0, beatIndex = 0, startTime = 0;
  let nextSwap = 4, lastSwap = 0;
  const pending = [];

  // Bars between words. Ramp: 8 words at 4 bars, 16 at 2 bars, then a word every bar.
  const RAMP = [[32, 4], [64, 2], [Infinity, 1]];
  function interval(barNo) {
    if (el.every.value === 'ramp') return RAMP.find(([until]) => barNo < until)[1];
    return Number(el.every.value) || 4;
  }

  function clickAt(time, accent) {
    if (!el.click.checked) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(time);
    o.stop(time + 0.06);
  }
  function schedule() {
    while (nextBeatTime < ctx.currentTime + 0.12) {
      const inBar = beatIndex % 4;
      const barNo = Math.floor(beatIndex / 4);
      const swap = inBar === 0 && barNo > 0 && barNo === nextSwap;
      if (swap) { lastSwap = barNo; nextSwap = barNo + interval(barNo); }
      clickAt(nextBeatTime, inBar === 0);
      pending.push({ time: nextBeatTime, inBar, swap, barNo, nextSwap, span: nextSwap - lastSwap });
      nextBeatTime += beatLen;
      beatIndex++;
    }
  }
  function draw_() {
    if (!running) return;
    const now = ctx.currentTime;
    // After the tab was in the background several beats may be due at once:
    // show only the latest state and change the word once.
    let last = null, swap = false;
    while (pending.length && pending[0].time <= now) {
      last = pending.shift();
      if (last.swap) swap = true;
    }
    if (last) {
      if (swap) nextWord(false);
      [...el.beats.children].forEach((d, i) => d.classList.toggle('on', i === last.inBar));
      const left = (last.nextSwap - last.barNo) * 4 - last.inBar;
      el.hint.textContent = t.nextIn.replace('{n}', String(left));
      el.bar.style.transform = `scaleX(${1 - left / (last.span * 4)})`;
    }
    raf = requestAnimationFrame(draw_);
  }
  function start() {
    if (!data) return;
    const bpm = Math.min(180, Math.max(50, Number(el.bpm.value) || 90));
    el.bpm.value = bpm;
    beatLen = 60 / bpm;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    running = true;
    runWords = 0;
    pending.length = 0;
    beatIndex = 0;
    lastSwap = 0;
    nextSwap = interval(0);
    startTime = ctx.currentTime + 0.15;
    nextBeatTime = startTime;
    nextWord(false);
    timer = setInterval(schedule, 25);
    schedule();
    raf = requestAnimationFrame(draw_);
    el.go.textContent = t.stop;
    el.go.setAttribute('aria-pressed', 'true');
    track('word_gen_start', { pool: el.pool.value, bpm, every: el.every.value, click: el.click.checked ? 1 : 0 });
  }
  function stop() {
    running = false;
    if (runWords >= 4) offerApp('stop');
    clearInterval(timer);
    cancelAnimationFrame(raf);
    pending.length = 0;
    [...el.beats.children].forEach((d) => d.classList.remove('on'));
    el.bar.style.transform = 'scaleX(0)';
    el.hint.textContent = t.ready;
    el.go.textContent = t.start;
    el.go.setAttribute('aria-pressed', 'false');
  }

  el.go.addEventListener('click', () => (running ? stop() : start()));
  el.next.addEventListener('click', () => nextWord(true));
  el.pool.addEventListener('change', () => {
    endingEl.textContent = '';
    if (el.pool.value !== 'ending') { nextWord(false); return; }
    family = null;
    loadFamilies().then(() => nextWord(false)).catch(() => { el.hint.textContent = t.error; });
  });

  // Quick modes ("Easy mode" about 10 s per word, "Hard mode" about 5 s): pick the bar count closest to the target
  // time at the current BPM, plus a matching word list.
  document.querySelectorAll('[data-wg-preset]').forEach((b) => b.addEventListener('click', () => {
    const bpm = Math.min(180, Math.max(50, Number(el.bpm.value) || 90));
    const target = Number(b.dataset.secs) || 10;
    const barSec = (60 / bpm) * 4;
    const options = [...el.every.options].map((o) => Number(o.value)).filter((n) => n > 0);
    const bars = options.reduce((best, n) => (Math.abs(n * barSec - target) < Math.abs(best * barSec - target) ? n : best), options[0]);
    el.every.value = String(bars);
    if (b.dataset.pool && el.pool.value !== b.dataset.pool) { el.pool.value = b.dataset.pool; el.pool.dispatchEvent(new Event('change')); }
    el.hint.textContent = (root.dataset.tPreset || 'Bars between words: {bars}, about {s} s at {bpm} BPM.')
      .replace('{bars}', String(bars)).replace('{s}', (bars * barSec).toLocaleString(lang, { maximumFractionDigits: 1 })).replace('{bpm}', String(bpm));
    if (running) { stop(); start(); }
    track('word_gen_preset', { preset: b.dataset.wgPreset, bpm, every: bars });
  }));
  [el.bpm, el.every].forEach((x) => x.addEventListener('change', () => { if (running) { stop(); start(); } }));
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.target.closest('input, select, textarea, button, a')) return;
    e.preventDefault();
    nextWord(true);
  });
  document.querySelectorAll('[data-wg-cta]').forEach((a) =>
    a.addEventListener('click', () => track('word_gen_cta', { store: /rustore\.ru/.test(a.href) ? 'rustore' : /apps\.apple\.com/.test(a.href) ? 'appstore' : 'play', placement: a.closest('.wg') ? 'note' : 'footer', transport_type: 'beacon' })),
  );

  // Shareable setups: ?mode=speedup (or ramp) opens on "Speed up", ?every=1|2|4|8 and ?bpm=50-180 preset the
  // controls. Unknown values are ignored. A link we post in one place (e.g. Reddit) also shows up in GA4 by page
  // location, since that app hides the referrer.
  try {
    const q = new URLSearchParams(location.search);
    const mode = (q.get('mode') || '').toLowerCase();
    const every = mode === 'speedup' || mode === 'ramp' ? 'ramp' : q.get('every');
    if (every && [...el.every.options].some((o) => o.value === every)) el.every.value = every;
    const bpm = Number(q.get('bpm'));
    if (bpm >= 50 && bpm <= 180) el.bpm.value = String(Math.round(bpm));
  } catch {}

  el.hint.textContent = t.loading;
  el.go.disabled = true;
  el.next.disabled = true;
  getJson(`/tools/words/${lang}.json`)
    .then((d) => {
      data = d;
      el.go.disabled = false;
      el.next.disabled = false;
      el.hint.textContent = t.ready;
      nextWord(false);
    })
    .catch(() => { el.hint.textContent = t.error; });
})();
