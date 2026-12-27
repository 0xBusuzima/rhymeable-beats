/**
 * Two-player freestyle battle in the browser (/ru/fristayl-battl).
 * One device, turns of about 30/45/60 seconds rounded to whole bars, a new topic or word every few bars,
 * the players pick who took each round. Drums are synthesised here: no audio files, no beats from the catalogue.
 * Built by scripts/build-battle-page.py, all visible text comes from data-t-* attributes.
 */
(() => {
  const root = document.querySelector('[data-bt]');
  if (!root) return;
  const el = {};
  ['who', 'word', 'time', 'hint', 'score', 'go', 'pick', 'p0', 'p1', 'draw', 'result', 'after', 'n0', 'n1', 'len', 'rounds', 'drop', 'bpm', 'sound'].forEach((k) => { el[k] = root.querySelector(`[data-bt="${k}"]`); });
  const t = (k, vars) => Object.entries(vars || {}).reduce((s, [a, b]) => s.replace(`{${a}}`, () => String(b)), root.dataset[`t${k}`] || '');
  const lang = root.dataset.lang || 'en';
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang, ...params }); } catch (e) {} };
  const name = (i) => (el[`n${i}`].value.trim() || t(`Mc${i + 1}`)).slice(0, 20);

  let words = null, bag = [], bagKey = '';
  let ctx = null, noise = null, timer = null, raf = 0;
  let state = 'idle';                       // idle | turn | pick | done
  let beatLen = 0.7, t0 = 0, beatIndex = 0, bars = 0, shownBar = -1;
  let round = 1, turn = 0, wins = [0, 0], total = 3;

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
  function nextWord() {
    const key = el.drop.value;
    if (key === 'off' || !words) return '';
    if (key !== bagKey || !bag.length) { bagKey = key; bag = shuffle((key === 'topics' ? words.topics : words.easy.concat(words.medium)).slice()); }
    return bag.pop();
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
    if (countIn) { tone(time, inBar === 3 ? 1500 : 1000, inBar === 3 ? 1400 : 950, 0.35, 0.05); return; }
    if (el.sound.value === 'off') return;
    if (inBar === 0 || inBar === 2) tone(time, 150, 45, 0.9, 0.22);
    if (inBar === 2) tone(time + beatLen / 2, 150, 45, 0.6, 0.18);
    if (inBar === 1 || inBar === 3) { hiss(time, 1400, 0.5, 0.16); tone(time, 220, 160, 0.25, 0.09); }
    hiss(time, 7000, 0.14, 0.04);
    hiss(time + beatLen / 2, 7000, 0.09, 0.04);
  }
  /** Both turns of a round sit on one timeline, so the second count-in is on time even with a slow Bluetooth speaker. */
  const span = () => 4 + bars * 4;
  function schedule() {
    while (beatIndex < span() * 2 && t0 + beatIndex * beatLen < ctx.currentTime + 0.15) {
      beatSound(t0 + beatIndex * beatLen, beatIndex % 4, beatIndex % span() < 4);
      beatIndex++;
    }
  }

  // ---- match: every round has two turns, and the player who opens it alternates ----
  const player = () => (round + turn + 1) % 2;
  const scoreLine = () => { el.score.textContent = t('Score', { a: name(0), x: wins[0], y: wins[1], b: name(1) }); };
  function lock(on) { [el.n0, el.n1, el.len, el.rounds, el.bpm].forEach((x) => { x.disabled = on; }); }
  function setWord(w) {
    el.word.textContent = w;
    el.word.classList.remove('wg-pop');
    if (w) { void el.word.offsetWidth; el.word.classList.add('wg-pop'); }
  }
  function halt() { clearInterval(timer); timer = null; cancelAnimationFrame(raf); }

  function showTurn(i) {
    turn = i; shownBar = -1;
    el.who.textContent = t('Turn', { r: round, all: total, who: name(player()) });
    el.hint.textContent = t('Ready', { who: name(player()) });
    el.time.textContent = '4';
    setWord('');
  }
  function startRound() {
    beatLen = 60 / Number(el.bpm.value);
    bars = Math.max(4, Math.round(Number(el.len.value) / (beatLen * 8)) * 2);   // an even number of bars
    beatIndex = 0;
    t0 = ctx.currentTime + 0.3;
    state = 'turn';
    showTurn(0);
    halt();
    schedule();
    timer = setInterval(schedule, 25);
    raf = requestAnimationFrame(frame);
  }
  function frame() {
    if (state !== 'turn') return;
    const all = (ctx.currentTime - (ctx.outputLatency || 0) - t0) / beatLen;
    if (all >= span() * 2) { ask(); return; }
    if (turn === 0 && all >= span()) showTurn(1);
    const pos = all - turn * span();
    const b = Math.floor(pos / 4) - 1;
    if (b < 0) {
      el.time.textContent = String(Math.max(1, 4 - Math.max(0, Math.floor(pos))));
    } else {
      if (b !== shownBar) {
        // A new word every four bars, and none in the last two, so it can still be used.
        if (b % 4 === 0 && (b === 0 || bars - b > 2)) setWord(nextWord());
        shownBar = b;
      }
      const left = Math.max(0, Math.ceil((span() - pos) * beatLen));
      el.time.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      el.hint.textContent = bars - b <= 2 ? t('Last') : t('Go');
    }
    raf = requestAnimationFrame(frame);
  }
  function ask() {
    halt();
    state = 'pick';
    setWord('');
    el.time.textContent = '';
    el.who.textContent = t('Ask', { r: round });
    el.hint.textContent = t('Askhint');
    el.p0.textContent = name(0); el.p1.textContent = name(1);
    el.pick.hidden = false;
    el.p0.focus({ preventScroll: true });
  }
  function choose(i) {
    if (state !== 'pick') return;
    if (i >= 0) wins[i]++;
    scoreLine();
    el.pick.hidden = true;
    const left = total - round;
    if (left > 0 && Math.abs(wins[0] - wins[1]) <= left) {
      round++;
      startRound();
      el.go.focus({ preventScroll: true });
      return;
    }
    finish(true);
  }
  function finish(complete) {
    halt();
    state = complete ? 'done' : 'idle';
    el.pick.hidden = true;
    lock(false);
    el.go.textContent = t(complete ? 'Again' : 'Start');
    el.go.setAttribute('aria-pressed', 'false');
    setWord('');
    el.time.textContent = '';
    if (!complete) { el.who.textContent = ''; el.hint.textContent = t('Idle'); el.score.textContent = ''; return; }
    const w = wins[0] === wins[1] ? -1 : wins[0] > wins[1] ? 0 : 1;
    el.who.textContent = w < 0 ? t('Tie') : t('Win', { who: name(w) });
    el.hint.textContent = w < 0 ? t('Tiehint') : '';
    el.after.hidden = false;
    track('battle_done', { rounds: round, tie: w < 0 ? 1 : 0 });
  }
  function start() {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    total = Number(el.rounds.value);
    el.bpm.value = Math.min(160, Math.max(60, Number(el.bpm.value) || 85));
    round = 1; wins = [0, 0];
    lock(true);
    scoreLine();
    el.go.textContent = t('Stop');
    el.go.setAttribute('aria-pressed', 'true');
    startRound();
    track('battle_start', { len: Number(el.len.value), rounds: total, drop: el.drop.value, bpm: Number(el.bpm.value), sound: el.sound.value });
  }

  el.go.addEventListener('click', () => (state === 'turn' || state === 'pick' ? finish(false) : start()));
  el.p0.addEventListener('click', () => choose(0));
  el.p1.addEventListener('click', () => choose(1));
  el.draw.addEventListener('click', () => choose(-1));
  // Timers slow down in a background tab and the drums would stutter, so the match ends there.
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'turn') { finish(false); el.hint.textContent = t('Hidden'); } });
  el.after.querySelectorAll('a').forEach((a) => a.addEventListener('click', () =>
    track('battle_cta', { store: /rustore\.ru/.test(a.href) ? 'rustore' : /apps\.apple\.com/.test(a.href) ? 'appstore' : 'play', transport_type: 'beacon' })));

  el.hint.textContent = t('Loading');
  getJson(`/tools/words/${lang}.json`).then((d) => { words = d; }).catch(() => { el.drop.value = 'off'; }).finally(() => {
    el.go.disabled = false;
    el.hint.textContent = words ? t('Idle') : t('Error');
  });
})();
