/**
 * Last-word freestyle game (/tools/freestyle-rap-game, /ru/fristayl-na-poslednee-slovo).
 * Every bar ends on a given rhyme. The word sits on beat four; the player raps up to it and taps when saying it.
 * Rhymes are the app's families (/tools/rhymes/<lang>.json). Drums are synthesised here: no audio files.
 * Built by scripts/build-last-word-pages.py, all visible text comes from data-t-* attributes.
 */
(() => {
  const root = document.querySelector('[data-lw]');
  if (!root) return;
  const $ = (k) => root.querySelector(`[data-lw="${k}"]`);
  const el = {};
  ['rows', 'next', 'hint', 'score', 'level', 'bpm', 'len', 'sound', 'go', 'tap', 'result', 'after', 'stage'].forEach((k) => { el[k] = $(k); });
  const t = (k, vars) => Object.entries(vars || {}).reduce((s, [a, b]) => s.replace(`{${a}}`, String(b)), root.dataset[`t${k}`] || '');
  const lang = root.dataset.lang || 'en';
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang, ...params }); } catch (e) {} };

  let families = null, bag = [];
  let plan = [];           // one entry per bar: { word, hidden }
  let ctx = null, running = false, timer = null, raf = 0, noise = null;
  let beatLen = 0.66, t0 = 0, beatIndex = 0, bars = 16, shownPage = -1, shownBar = -2;
  let scores = [], hits = 0, combo = 0, bestCombo = 0, tapped = false, flash = 0;

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /** Russian pages set RHY_CDN (scripts/ru-cdn.py): some home networks there cut our own downloads part way. */
  function getJson(path) {
    const own = () => fetch(path).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    if (!window.RHY_CDN) return own();
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 6000);
    return fetch(window.RHY_CDN + path, { signal: ctrl.signal })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .catch(own).finally(() => clearTimeout(to));
  }

  /** Next rhyme group: two bars on one sound, or four in the one-sound level. No family repeats until all were used. */
  function addGroup() {
    const size = el.level.value === 'mono' ? 4 : 2;
    if (!bag.some((f) => f.length >= size)) bag = shuffle(families.slice());
    const f = bag.splice(bag.findIndex((x) => x.length >= size), 1)[0];
    shuffle(f.slice()).slice(0, size).forEach((word, i) => plan.push({ word, hidden: el.level.value !== 'all' && i > 0 }));
  }
  function bar(i) { while (plan.length <= i) addGroup(); return plan[i]; }

  function renderPage(page) {
    shownPage = page;
    el.rows.replaceChildren(...[0, 1, 2, 3].map((k) => {
      const b = bar(page * 4 + k);
      const li = document.createElement('li');
      for (let d = 0; d < 3; d++) { const s = document.createElement('span'); s.className = 'lw-dot'; li.appendChild(s); }
      const w = document.createElement('span');
      w.className = 'lw-word' + (b.hidden ? ' lw-q' : '');
      w.textContent = b.hidden ? '?' : b.word;
      li.appendChild(w);
      return li;
    }));
    const n = bar(page * 4 + 4);
    const last = bars && page * 4 + 4 >= bars;
    el.next.textContent = last ? '' : t('Next', { w: n.word });
  }

  // ---- sound ----
  function env(g, time, peak, len) {
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + len);
  }
  function tone(time, from, to, peak, len) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, time);
    o.frequency.exponentialRampToValueAtTime(to, time + len);
    env(g, time, peak, len);
    o.connect(g).connect(ctx.destination);
    o.start(time); o.stop(time + len + 0.02);
  }
  function hiss(time, freq, peak, len) {
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
    env(g, time, peak, len);
    s.connect(f).connect(g).connect(ctx.destination);
    s.start(time); s.stop(time + len + 0.02);
  }
  function beatSound(time, inBar, countIn) {
    const kind = el.sound.value;
    if (kind === 'off' && !countIn) return;
    if (kind !== 'drums' || countIn) { tone(time, inBar === 3 ? 1500 : 1000, inBar === 3 ? 1400 : 950, 0.35, 0.05); return; }
    if (inBar === 0 || inBar === 2) tone(time, 150, 45, 0.9, 0.22);
    if (inBar === 2) tone(time + beatLen / 2, 150, 45, 0.6, 0.18);
    if (inBar === 1 || inBar === 3) { hiss(time, 1400, 0.5, 0.16); tone(time, 220, 160, 0.25, 0.09); }
    hiss(time, 7000, 0.14, 0.04);
    hiss(time + beatLen / 2, 7000, 0.09, 0.04);
  }
  function schedule() {
    const total = bars ? 4 + bars * 4 : Infinity;
    while (beatIndex < total && t0 + beatIndex * beatLen < ctx.currentTime + 0.15) {
      beatSound(t0 + beatIndex * beatLen, beatIndex % 4, beatIndex < 4);
      beatIndex++;
    }
  }

  // ---- game loop: beat 0-3 is the count-in, bar b starts at beat 4 + 4b, its word lands on beat 4 + 4b + 3 ----
  const heard = () => ctx.currentTime - (ctx.outputLatency || 0);
  const wordTime = (b) => t0 + (4 + b * 4 + 3) * beatLen;
  function frame() {
    if (!running) return;
    const pos = (heard() - t0) / beatLen;
    const b = Math.floor(pos / 4) - 1;
    if (b < 0) {
      if (shownPage !== 0) renderPage(0);
      el.hint.textContent = t('Ready', { n: Math.max(1, 4 - Math.max(0, Math.floor(pos))) });
    } else if (bars && b >= bars) {
      finish(true);
      return;
    } else {
      const page = Math.floor(b / 4);
      if (page !== shownPage) renderPage(page);
      const beat = Math.floor(pos) % 4;
      [...el.rows.children].forEach((li, k) => {
        li.classList.toggle('on', k === b % 4);
        li.classList.toggle('done', k < b % 4);
        [...li.children].forEach((s, d) => s.classList.toggle('hit', k === b % 4 && d === beat));
        // The answer to "?" shows once its bar is over, as one possible rhyme.
        if (k < b % 4) { const q = li.querySelector('.lw-q'); if (q && q.textContent === '?') q.textContent = bar(page * 4 + k).word; }
      });
      if (b !== shownBar) {
        shownBar = b;
        // A bar without a tap breaks the run, but only for players who tap at all.
        if (tapped && b > 1 && scores[b - 2] === undefined && combo) { combo = 0; el.score.textContent = t('Score', { hits, combo }); }
      }
      if (performance.now() > flash) el.hint.textContent = bars ? t('Bar', { n: b + 1, all: bars }) : t('BarFree', { n: b + 1 });
    }
    raf = requestAnimationFrame(frame);
  }
  function tap() {
    if (!running) return;
    const now = heard();
    const b = Math.max(0, Math.round((now - wordTime(0)) / (4 * beatLen)));
    if (now < t0 + 4 * beatLen || (bars && b >= bars) || scores[b] !== undefined) return;
    const off = now - wordTime(b);
    if (Math.abs(off) > beatLen * 1.5) return;       // a stray tap early in the bar
    tapped = true;
    const good = Math.abs(off) <= 0.13, near = Math.abs(off) <= 0.26;
    scores[b] = good ? 2 : near ? 1 : 0;
    if (good || near) { hits++; combo++; bestCombo = Math.max(bestCombo, combo); } else combo = 0;
    el.hint.textContent = good ? t('Perfect') : near ? t('Near') : off < 0 ? t('Early') : t('Late');
    flash = performance.now() + 700;
    el.score.textContent = t('Score', { hits, combo });
    el.stage.classList.remove('lw-pulse');
    if (good || near) { void el.stage.offsetWidth; el.stage.classList.add('lw-pulse'); }
  }

  function start() {
    if (!families) return;
    const bpm = Math.min(160, Math.max(60, Number(el.bpm.value) || 85));
    el.bpm.value = bpm;
    beatLen = 60 / bpm;
    bars = Number(el.len.value);
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    plan = []; scores = []; hits = combo = bestCombo = 0; tapped = false; flash = 0;
    beatIndex = 0; shownPage = -1; shownBar = -2;
    t0 = ctx.currentTime + 0.2;
    running = true;
    el.score.textContent = t('Score', { hits: 0, combo: 0 });
    el.result.textContent = '';
    el.go.textContent = t('Stop');
    el.go.setAttribute('aria-pressed', 'true');
    el.go.blur();                                     // so that the space bar taps instead of pressing Stop
    el.tap.disabled = false;
    schedule();
    timer = setInterval(schedule, 25);
    raf = requestAnimationFrame(frame);
    track('last_word_start', { level: el.level.value, bpm, bars, sound: el.sound.value });
  }
  function finish(complete) {
    const pos = Math.floor((heard() - t0) / beatLen / 4) - 1;
    const done = complete ? bars : Math.max(0, pos);
    running = false;
    clearInterval(timer);
    cancelAnimationFrame(raf);
    el.go.textContent = t('Start');
    el.go.setAttribute('aria-pressed', 'false');
    el.tap.disabled = true;
    el.hint.textContent = t('Idle');
    [...el.rows.children].forEach((li) => { li.className = ''; [...li.children].forEach((s) => s.classList.remove('hit')); });
    if (done < 4) return;
    let text = tapped ? t('Result', { hits, all: done, combo: bestCombo }) : t('ResultFree', { all: done });
    if (tapped && complete) {
      const key = `rhy_lw_${el.level.value}_${bars}`;
      try {
        const old = Number(localStorage.getItem(key)) || 0;
        if (hits > old) { localStorage.setItem(key, String(hits)); if (old) text += ' ' + t('Record', { old }); }
        else if (old) text += ' ' + t('Best', { old });
      } catch (e) {}
    }
    el.result.textContent = text;
    el.after.hidden = false;
    track('last_word_done', { level: el.level.value, bars: done, hits, tapped: tapped ? 1 : 0, complete: complete ? 1 : 0 });
  }

  el.go.addEventListener('click', () => (running ? finish(false) : start()));
  el.tap.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  el.stage.addEventListener('pointerdown', tap);
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || !running || e.target.closest('input, select, textarea, a')) return;
    e.preventDefault();
    tap();
  });
  [el.level, el.bpm, el.len].forEach((x) => x.addEventListener('change', () => {
    if (running) { finish(false); start(); } else if (families) { plan = []; bars = Number(el.len.value); renderPage(0); }
  }));
  // Timers slow down in a background tab and the drums would stutter, so the round ends there.
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) finish(false); });
  el.after.querySelectorAll('a').forEach((a) => a.addEventListener('click', () =>
    track('last_word_cta', { store: /rustore\.ru/.test(a.href) ? 'rustore' : /apps\.apple\.com/.test(a.href) ? 'appstore' : 'play', transport_type: 'beacon' })));

  el.hint.textContent = t('Loading');
  getJson(`/tools/rhymes/${lang}.json`).then((d) => {
    families = Object.values(d).flat().filter((f) => f.length >= 2);
    el.go.disabled = false;
    el.hint.textContent = t('Idle');
    renderPage(0);
  }).catch(() => { el.hint.textContent = t('Error'); });
})();
