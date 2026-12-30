/**
 * Freestyle trainer demo: a taste of the app's Rhyme Mode, not a replacement.
 *
 * One beat, one pattern (AABB), eight bars, one try per device. A laser sweeps
 * the active bar on a 4 x 4 grid and the rhyme that closes each bar waits at
 * the end of its row - the same deal the app's rhymeService makes, from the
 * same word lists (src/data/rhymes*.json, copied to /tools/rhymes/<lang>.json).
 * After eight bars the demo ends on a call to install the app, and on later
 * visits the start button is replaced by that call. The page exists so search
 * engines and AI answers have something to point at for "freestyle trainer
 * online"; the practice itself lives in the app.
 *
 * Timing matches the app: the grid is counted from the start of the track at
 * the beat's catalogue BPM. audio.currentTime moves in coarse steps on some
 * browsers, so between steps the clock is carried with performance.now().
 *
 * Markup and every visible string live in the page; this module wires it up.
 * The page never asks for the microphone.
 */

const BEATS_PER_BAR = 4;
const ROWS = 4;
const PATTERN = [0, 0, 1, 1]; // AABB
const DEMO_KEY = 'rhy_trainer_demo_done';

function demoDone() {
  try {
    return localStorage.getItem(DEMO_KEY) === '1';
  } catch (e) {
    return false; // storage blocked: let them try
  }
}
function markDemoDone() {
  try {
    localStorage.setItem(DEMO_KEY, '1');
  } catch (e) {
    /* nothing to remember with */
  }
}

// Since June 2025 Russian ISPs cut every Cloudflare download after its first
// 16 KB, so the beat (a few MB) never plays there. If 64 KB of it do not arrive
// within 5 s, play it from the GitHub mirror (same files). Checked when the
// page loads, so the click that starts playback keeps its user gesture.
const BEAT_MIRROR = 'https://raw.githubusercontent.com/0xBusuzima/rhymeable-beats/main/beats/';
async function beatSource(path) {
  const mirror = BEAT_MIRROR + path.split('/').pop();
  try {
    const known = sessionStorage.getItem('rhymeable_beat_host');
    if (known) return known === 'mirror' ? mirror : path;
  } catch (e) {}
  let ok = false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(path, { headers: { Range: 'bytes=0-65535' }, signal: ctrl.signal });
    ok = (r.status === 206 || r.status === 200) && (await r.arrayBuffer()).byteLength >= 65536;
  } catch (e) {}
  clearTimeout(timer);
  try {
    sessionStorage.setItem('rhymeable_beat_host', ok ? 'primary' : 'mirror');
  } catch (e) {}
  return ok ? path : mirror;
}

// The demo needs 21 seconds of a 5 MB track. Streaming it stalled on weak networks: 2-29 Dec 2026 only 52% of the people
// who started in Russia reached bar 8, against 73% in Turkey, Poland, Italy and Germany. So the page fetches a 385 KB
// excerpt (same start, same timing) in full before playing. Each address gets 6 s without new bytes, then the next one.
const CLIP_MIRROR = 'https://cdn.jsdelivr.net/gh/0xBusuzima/rhymeable-beats@main/web';
async function fetchWhole(url) {
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(String(r.status));
    const parts = [];
    let size = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      clearTimeout(timer);
      timer = setTimeout(() => ctrl.abort(), 6000);
    }
    if (size < (Number(r.headers.get('content-length')) || 200000)) throw new Error('short');
    return URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }));
  } finally {
    clearTimeout(timer);
  }
}
async function loadBeat(clip, full) {
  const tries = [[window.RHY_CDN && window.RHY_CDN + clip, 'clip_cdn'], [clip, 'clip'], [CLIP_MIRROR + clip, 'clip_mirror']];
  for (const [url, host] of clip ? tries : []) {
    if (!url) continue;
    try {
      return { url: await fetchWhole(url), host };
    } catch (e) {
      /* next address */
    }
  }
  const url = await beatSource(full).catch(() => full); // last resort: stream the whole track, as before
  return { url, host: url === full ? 'primary' : 'mirror' };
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
const rhymeLists = {};
/** One download per language: the start tap must reach audio.play() without waiting for the network. */
const loadRhymes = (lang) => (rhymeLists[lang] ||= getJson('/tools/rhymes/' + lang + '.json').catch((e) => { delete rhymeLists[lang]; throw e; }));

/** Deals AABB sequences without repeating a word until the pool runs dry. */
function makeDealer(groupsByGenre, genre) {
  const groups = groupsByGenre[genre] || Object.values(groupsByGenre).flat();
  const used = new Set();
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const fresh = (g) => g.filter((w) => !used.has(w));
  function pickGroup(exclude) {
    let ok = groups.filter((g) => g !== exclude && fresh(g).length >= 2);
    if (!ok.length) {
      used.clear();
      ok = groups.filter((g) => g !== exclude && g.length >= 2);
    }
    return rand(ok.length ? ok : groups);
  }
  return function deal() {
    const a = pickGroup(null);
    const b = pickGroup(a);
    return PATTERN.map((letter) => {
      const g = letter === 0 ? a : b;
      const w = rand(fresh(g).length ? fresh(g) : g);
      used.add(w);
      return { word: w, group: letter };
    });
  };
}

function track(name, params) {
  try {
    if (typeof gtag === 'function') gtag('event', name, params);
  } catch (e) {
    /* analytics must never break the page */
  }
}

export function mountTrainer(root) {
  const $ = (sel) => root.querySelector(sel);
  const s = root.dataset; // beat + translated strings, see the page markup
  const maxBars = Number(s.maxBars) || 8;
  const bpm = Number(s.bpm);
  const langSel = $('[data-tr="lang"]');
  const go = $('[data-tr="go"]');
  const grid = $('[data-tr="grid"]');
  const hudBars = $('[data-tr="bars"]');
  const done = $('[data-tr="done"]');
  const doneTitle = $('[data-tr="done-title"]');
  const status = $('[data-tr="status"]');
  const barsText = (n) => s.barsTpl.replace('{n}', n).replace('{max}', maxBars);

  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    const li = document.createElement('li');
    li.className = 'tr-row';
    const cells = document.createElement('span');
    cells.className = 'tr-cells';
    const cellEls = [];
    for (let c = 0; c < BEATS_PER_BAR; c++) {
      const i = document.createElement('i');
      cells.appendChild(i);
      cellEls.push(i);
    }
    const laser = document.createElement('b');
    laser.className = 'tr-laser';
    cells.appendChild(laser);
    const word = document.createElement('span');
    word.className = 'tr-word';
    word.textContent = ' ';
    li.append(cells, word);
    grid.appendChild(li);
    rows.push({ li, cellEls, laser, word });
  }

  let audio = null;
  let raf = 0;
  let running = false;
  let deal = null;
  let cycle = -1;
  let barsDone = 0;
  let anchor = { ct: 0, pn: 0 };

  function paint(seq) {
    rows.forEach((row, i) => {
      const w = seq[i];
      row.word.textContent = w ? w.word : ' ';
      row.li.dataset.group = w ? 'AB'[w.group] : '';
    });
  }

  function showDone(title) {
    doneTitle.innerHTML = title;
    done.hidden = false;
    go.hidden = true;
    langSel.disabled = true;
    root.classList.add('is-done');
  }

  function clockSeconds() {
    const ct = audio.currentTime;
    const pn = performance.now();
    if (ct !== anchor.ct) anchor = { ct, pn };
    return anchor.ct + Math.min((pn - anchor.pn) / 1000, 0.25);
  }

  function frame() {
    if (!running) return;
    const beats = (clockSeconds() * bpm) / 60;
    const bar = Math.floor(beats / BEATS_PER_BAR);
    if (bar >= maxBars) {
      finish();
      return;
    }
    const inBar = beats - bar * BEATS_PER_BAR;
    const c = Math.floor(bar / ROWS);
    const active = bar % ROWS;
    if (c !== cycle) {
      cycle = c;
      paint(deal());
    }
    if (bar !== barsDone) {
      barsDone = bar;
      hudBars.textContent = barsText(barsDone);
    }
    rows.forEach((row, i) => {
      const on = i === active;
      row.li.classList.toggle('is-active', on);
      row.li.classList.toggle('is-past', i < active);
      row.laser.style.transform = 'translateX(' + (on ? (inBar / BEATS_PER_BAR) * 100 : 0) + '%)';
      row.laser.style.opacity = on ? '1' : '0';
      const hit = on ? Math.floor(inBar) : -1;
      row.cellEls.forEach((el, k) => el.classList.toggle('is-hit', k === hit));
      row.word.classList.toggle('is-now', on && inBar >= BEATS_PER_BAR - 1);
    });
    raf = requestAnimationFrame(frame);
  }

  function halt() {
    running = false;
    cancelAnimationFrame(raf);
    if (audio) {
      audio.pause();
      audio = null;
    }
    root.classList.remove('is-running');
    rows.forEach((row) => {
      row.li.classList.remove('is-active', 'is-past');
      row.laser.style.opacity = '0';
      row.word.classList.remove('is-now');
    });
  }

  function finish() {
    halt();
    hudBars.textContent = barsText(maxBars);
    markDemoDone();
    showDone(s.doneTitle);
    track('web_trainer_finished', { rhyme_lang: langSel.value });
  }

  async function start() {
    go.disabled = true;
    status.textContent = s.loading;
    status.hidden = false;
    let beat = null;
    try {
      deal = makeDealer(await loadRhymes(langSel.value), s.genre);
      beat = await beatOnce();
      audio = new Audio(beat.url);
      audio.preload = 'auto';
      audio.addEventListener('ended', finish);
      await audio.play();
    } catch (e) {
      track('web_trainer_error', { why: e.name || 'error', beat_host: beat ? beat.host : 'none', rhyme_lang: langSel.value });
      go.disabled = false;
      // The beat arrived too long after the tap and the browser wants a new one: everything is loaded, so just let them tap.
      status.textContent = e.name === 'NotAllowedError' ? '' : s.error;
      return;
    }
    status.hidden = true;
    running = true;
    cycle = -1;
    barsDone = 0;
    anchor = { ct: 0, pn: performance.now() };
    hudBars.textContent = barsText(0);
    root.classList.add('is-running');
    langSel.disabled = true;
    go.disabled = true; // the demo runs its 8 bars; the way out is the app
    track('web_trainer_start', { rhyme_lang: langSel.value, beat: s.beatId, beat_host: beat.host });
    raf = requestAnimationFrame(frame);
  }

  go.addEventListener('click', () => running || start());
  langSel.addEventListener('change', async () => {
    try {
      paint(makeDealer(await loadRhymes(langSel.value), s.genre)());
    } catch (e) {
      /* the grid just stays empty */
    }
  });
  root.querySelectorAll('a[href*="play.google.com"]').forEach((a) =>
    a.addEventListener('click', () => track('web_trainer_cta', { bars: barsDone, rhyme_lang: langSel.value }))
  );

  hudBars.textContent = barsText(0);
  let beatReady = null;
  const beatOnce = () => (beatReady ||= loadBeat(s.clip, s.beat));
  if (demoDone()) {
    showDone(s.againTitle);
  } else {
    beatOnce();
  }
  window.addEventListener('pagehide', () => {
    if (running) track('web_trainer_quit', { bars: barsDone, value: barsDone, rhyme_lang: langSel.value, transport_type: 'beacon' });
  });
  loadRhymes(langSel.value)
    .then((g) => paint(makeDealer(g, s.genre)()))
    .catch(() => {});
}

document.querySelectorAll('[data-trainer]').forEach(mountTrainer);
