/**
 * Tap tempo + a beat at that tempo, in the BPM guides (ES, RU, TR). Markup, strings and the beat list are written into
 * the page by scripts/add-bpm-widget.py; this file only makes them work.
 */
(() => {
  const root = document.querySelector('[data-bt]');
  if (!root) return;
  const s = root.dataset;
  const $ = (k) => root.querySelector(`[data-b="${k}"]`);
  const num = $('num'), range = $('range'), info = $('info'), style = $('style'), tapBtn = $('tap'), play = $('play'), now = $('now');
  const BEATS = JSON.parse(s.beats); // [bpm, file, name, artist, licence, licence url]
  const LANG = document.documentElement.lang || 'en';
  const MIN = Number(range.min), MAX = Number(range.max);
  const OWN = '/beats/', GITHUB = 'https://raw.githubusercontent.com/0xBusuzima/rhymeable-beats/main/beats/';
  const track = (name, params) => { try { window.gtag && window.gtag('event', name, { lang: LANG, ...params }); } catch (e) {} };
  const sec = (n) => n.toLocaleString(LANG, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let bpm = Number(range.value);
  let audio = null, beat = null, playing = false;
  let taps = [], measured = false;

  /** The beat that needs the smallest speed change; half and double time keep the same pulse. */
  function nearest(target) {
    let best = null;
    for (const b of BEATS) {
      for (const pulse of [b[0], b[0] / 2, b[0] * 2]) {
        const rate = target / pulse;
        const cost = Math.abs(Math.log(rate)) + (pulse === b[0] ? 0 : 0.06);
        if (!best || cost < best.cost) best = { b, rate, cost };
      }
    }
    return best;
  }

  function show() {
    num.textContent = bpm;
    range.value = bpm;
    const bar = 240 / bpm;
    info.textContent = s.tInfo.replace('{bar}', sec(bar)).replace('{syl}', sec(bar / 10));
    style.textContent = (bpm < 85 ? s.tSlow : bpm <= 95 ? s.tBoom : bpm < 130 ? s.tMid : s.tTrap).replace('{half}', Math.round(bpm / 2));
  }

  function credit() {
    now.textContent = '';
    if (!beat) return;
    const [, , name, artist, licence, url] = beat.b;
    const a = document.createElement('a');
    a.href = url; a.rel = 'license noopener'; a.target = '_blank'; a.textContent = licence;
    now.append(`${s.tNow} ${name}, ${artist} (`, a, ')');
  }

  function stop() {
    playing = false;
    if (audio) audio.pause();
    play.textContent = s.tPlay;
  }

  function start() {
    const next = nearest(bpm);
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
    }
    if (!beat || beat.b !== next.b) {
      // Some home networks in Russia cut long downloads from our address, so /ru/ asks the GitHub copy first.
      const hosts = s.mirror ? [GITHUB, OWN] : [OWN, GITHUB];
      let i = 0;
      audio.onerror = () => {
        if (++i < hosts.length) { audio.src = hosts[i] + next.b[1]; rate(next); if (playing) audio.play().catch(() => {}); }
        else { stop(); now.textContent = s.tFail; }
      };
      audio.src = hosts[0] + next.b[1];
    }
    beat = next;
    rate(next);
    playing = true;
    play.textContent = s.tStop;
    credit();
    audio.play().catch((e) => { if (e.name === 'NotAllowedError') stop(); });
  }

  function rate(n) {
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = n.rate; // a new src resets playbackRate to this
    audio.playbackRate = n.rate;
  }

  function set(v) {
    bpm = Math.min(MAX, Math.max(MIN, Math.round(v)));
    show();
    if (!playing) return;
    const next = nearest(bpm);
    if (next.b === beat.b) { beat = next; rate(next); } else start();
  }

  function tap(t) {
    if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps.push(t);
    if (taps.length > 9) taps.shift();
    if (playing) stop(); // tapping over our own beat would only measure our beat
    if (taps.length < 4) { tapBtn.textContent = s.tMore.replace('{n}', 4 - taps.length); return; }
    tapBtn.textContent = s.tTap;
    set((60000 * (taps.length - 1)) / (t - taps[0]));
    if (!measured) { measured = true; track('bpm_tap_done', { bpm }); }
  }

  // pointerdown is the moment of the tap; click alone comes from the keyboard and from screen readers.
  let pointerAt = -1e4;
  tapBtn.addEventListener('pointerdown', (e) => { pointerAt = performance.now(); tap(e.timeStamp || pointerAt); });
  tapBtn.addEventListener('click', () => { const t = performance.now(); if (t - pointerAt > 700) tap(t); });
  range.addEventListener('input', () => { taps = []; tapBtn.textContent = s.tTap; set(Number(range.value)); });
  play.addEventListener('click', () => {
    if (playing) { stop(); return; }
    start();
    track('bpm_tap_play', { bpm, beat: beat.b[1] });
  });
  show();
  root.hidden = false;
})();
