/**
 * Freestyle rap challenge generator (/tools/freestyle-rap-challenge, /ru/fristayl-chellendzh).
 *
 * The page sets data-lang on [data-ch] ("en", "ru", "it", "es", "tr" or "pl"); words, rhymes and the challenge texts follow it.
 * The Italian (/it/temi-per-freestyle) Spanish (/es/juego-de-freestyle), Turkish (/tr/freestyle-oyunu) and Polish (/pl/gra-freestyle) pages also offer a "topic" level: one random topic per round.
 *
 * A challenge is one rule to follow while improvising, built from the app's own word lists
 * (/tools/words/en.json: easy, medium, hard, topics) and rhyme families (/tools/rhymes/en.json),
 * the same data as the word generator and the trainer. A countdown can run with it; a short tone
 * marks the end. A plain drum loop (made here with Web Audio, no file) can play under it, after a bar of count-in.
 * Nothing is uploaded and nothing is stored.
 */
(function () {
  const root = document.querySelector('[data-ch]');
  if (!root) return;
  const $ = (sel) => root.querySelector(sel);
  const title = $('.ch-title'), rule = $('.ch-rule'), chips = $('.ch-chips'), timeEl = $('.ch-time');
  const levelSel = $('#ch-level'), secSel = $('#ch-seconds');
  const nextBtn = $('#ch-next'), timerBtn = $('#ch-timer'), bar = $('.wg-progress i');

  const lang = ['ru', 'it', 'es', 'tr', 'pl'].includes(root.dataset.lang) ? root.dataset.lang : 'en';
  const UI = {
    en: { stop: 'Stop', start: 'Start timer', drums: ['Drums', 'Off'], time: 'Time', fail: "The challenges didn't load. Check your connection and refresh." },
    ru: { stop: 'Стоп', start: 'Запустить таймер', drums: ['Барабаны', 'Выкл.'], time: 'Время!', fail: 'Задания не загрузились. Проверь интернет и обнови страницу.' },
    es: { stop: 'Parar', start: 'Iniciar temporizador', drums: ['Batería', 'No'], time: '¡Tiempo!', fail: 'Los retos no se cargaron. Revisa tu conexión y recarga la página.' },
    it: { stop: 'Stop', start: 'Avvia il timer', time: 'Tempo!', fail: 'Le sfide non si sono caricate. Controlla la connessione e ricarica la pagina.' },
    tr: { stop: 'Durdur', start: 'Süreyi başlat', drums: ['Davul', 'Kapalı'], time: 'Süre bitti!', fail: 'Görevler yüklenemedi. Bağlantını kontrol edip sayfayı yenile.' },
    pl: { stop: 'Stop', start: 'Włącz minutnik', drums: ['Perkusja', 'Wył.'], time: 'Czas!', fail: 'Wyzwania się nie wczytały. Sprawdź połączenie i odśwież stronę.' },
  }[lang];
  // Added here and not in the markup, so all pages get it from one place. Italian has no `drums` yet:
  // that page is in a title test until 23 Jan 2027.
  let drumSel = null;
  if (UI.drums) {
    const label = document.createElement('label');
    label.append(UI.drums[0]);
    drumSel = document.createElement('select');
    drumSel.append(new Option(UI.drums[1], '0'), ...[75, 85, 95, 110].map((n) => new Option(`${n} BPM`, n)));
    label.append(drumSel);
    $('.wg-controls').append(label);
  }
  let words = null, families = [];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const pickN = (a, n) => {
    const out = new Set();
    while (out.size < Math.min(n, a.length)) out.add(pick(a));
    return [...out];
  };
  const LETTERS = ({ ru: 'АБВГДЗИКЛМНОПРСТ', it: 'ABCDEFGILMNOPRSTV', es: 'ABCDEFGILMNOPRSTV', tr: 'ABCÇDEGHİKMNOPSŞTUVYZ', pl: 'ABCDEFGHIJKLMNOPRSTWZ' }[lang] || 'ABCDEFGHILMNOPRSTW').split('');
  const track = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params || {}); };

  // Each template returns { t: title, r: rule, w: words to show, s: suggested seconds }.
  const EN = {
    easy: [
      () => { const w = pickN(words.easy, 3); return { t: 'Word drop', r: 'Work all three words into eight bars. Keep going between them.', w, s: 60 }; },
      () => { const f = pick(families); return { t: 'Rhyme chain', r: `Four bars in a row that all end on the same sound as "${f[0]}".`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Topic', r: 'Freestyle about this topic without stopping. Bad bars count, silence does not.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Describe the room', r: 'Eight bars about things you can see right now. Name one new object every bar.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Last word', r: `End your first bar on "${f[0]}", then rhyme it at the end of the next bar. Repeat with a new word.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => { const w = pickN(words.medium, 4); return { t: 'Word drop', r: 'Fit all four words into eight bars, in this order.', w, s: 60 }; },
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Same ending', r: `Eight bars, and every one ends on a rhyme for "${f[0]}". No word twice.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Story', r: 'Twelve bars that tell a story about this: a start, a twist, an ending.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Alphabet', r: 'Start four bars in a row with these letters, in order.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'Flip it', r: 'Four bars for this, then four bars against it, without a pause in between.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => { const w = pickN(words.hard, 3); return { t: 'Word drop', r: 'All three words in four bars. Make each one mean something, not just land.', w, s: 30 }; },
      () => ({ t: 'No "I"', r: 'Eight bars about this without saying I, me or my.', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 8)); return { t: 'Long chain', r: `Eight bars in a row ending on the sound of "${f[0]}". No hints and no word twice.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Roast', r: 'Eight bars roasting this like it is your opponent in a battle. Keep it clean.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Switch', r: 'Start on the first topic. After four bars, switch to the second without stopping.', w: [a, b], s: 60 }; },
    ],
  };
  // The same 15 challenges in Russian (kept in step with LIST in scripts/build-ru-challenge-page.py).
  const RU = {
    easy: [
      () => ({ t: 'Три слова', r: 'Вставь все три слова в восемь тактов. Не останавливайся между ними.', w: pickN(words.easy, 3), s: 60 }),
      () => { const f = pick(families); return { t: 'Цепочка рифм', r: `Четыре такта подряд, и каждый заканчивается на тот же звук, что «${f[0]}».`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Тема', r: 'Читай на эту тему без остановки. Слабые строки засчитываются, молчание нет.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Опиши комнату', r: 'Восемь тактов о том, что ты видишь прямо сейчас. В каждом такте новый предмет.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Последнее слово', r: `Закончи первый такт словом «${f[0]}» и зарифмуй его в конце следующего. Потом повтори с новым словом.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => ({ t: 'Четыре слова', r: 'Все четыре слова в восемь тактов, строго в этом порядке.', w: pickN(words.medium, 4), s: 60 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Одна концовка', r: `Восемь тактов, и каждый заканчивается рифмой к «${f[0]}». Ни одного слова дважды.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'История', r: 'Двенадцать тактов с историей об этом: начало, поворот и развязка.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Алфавит', r: 'Начни четыре такта подряд с этих букв, по порядку.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'За и против', r: 'Четыре такта за это, потом четыре такта против, без паузы.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => ({ t: 'Сложные слова', r: 'Все три слова в четыре такта. Каждое должно что-то значить, а не просто прозвучать.', w: pickN(words.hard, 3), s: 30 }),
      () => ({ t: 'Без «я»', r: 'Восемь тактов на эту тему без слов «я», «мне», «меня» и «мой».', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Длинная цепочка', r: `Восемь тактов подряд на звук «${f[0]}». Без подсказок и без повторов.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Прожарка', r: 'Восемь тактов, где ты разносишь это, как соперника на баттле. Без мата.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Смена темы', r: 'Начни с первой темы. Через четыре такта переключись на вторую, не останавливаясь.', w: [a, b], s: 60 }; },
    ],
  };
  // The same 15 challenges in Italian, plus a topic-only level (kept in step with scripts/build-it-challenge-page.py).
  const IT = {
    topic: [
      () => ({ t: 'Tema', r: 'Fai freestyle su questo tema senza fermarti. Le barre deboli valgono, il silenzio no.', w: [pick(words.topics)], s: 45 }),
    ],
    easy: [
      () => ({ t: 'Tre parole', r: "Infila tutte e tre le parole in otto barre. Non fermarti tra una e l'altra.", w: pickN(words.easy, 3), s: 60 }),
      () => { const f = pick(families); return { t: 'Catena di rime', r: `Quattro barre di fila che finiscono tutte con lo stesso suono di «${f[0]}».`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Tema', r: 'Fai freestyle su questo tema senza fermarti. Le barre deboli valgono, il silenzio no.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Descrivi la stanza', r: 'Otto barre su quello che vedi adesso. Un oggetto nuovo in ogni barra.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Ultima parola', r: `Chiudi la prima barra con «${f[0]}» e fai rima alla fine della barra dopo. Poi ripeti con una parola nuova.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => ({ t: 'Quattro parole', r: 'Tutte e quattro le parole in otto barre, in questo ordine.', w: pickN(words.medium, 4), s: 60 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Stessa chiusura', r: `Otto barre che finiscono tutte in rima con «${f[0]}». Nessuna parola due volte.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Storia', r: 'Dodici barre che raccontano una storia su questo tema: un inizio, una svolta, un finale.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Alfabeto', r: 'Comincia quattro barre di fila con queste lettere, in ordine.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'Pro e contro', r: 'Quattro barre a favore di questo, poi quattro contro, senza pause in mezzo.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => ({ t: 'Parole difficili', r: 'Tutte e tre le parole in sole quattro barre. Ognuna deve dire qualcosa, non solo suonare bene.', w: pickN(words.hard, 3), s: 30 }),
      () => ({ t: 'Senza «io»', r: 'Otto barre su questo tema senza dire io, me, mi o mio.', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Catena lunga', r: `Otto barre di fila sul suono di «${f[0]}». Niente suggerimenti, nessuna parola ripetuta.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Dissing', r: 'Otto barre contro questo oggetto, come se fosse il tuo avversario in battle. Senza parolacce.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Cambio tema', r: 'Parti dal primo tema. Dopo quattro barre passa al secondo senza fermarti.', w: [a, b], s: 60 }; },
    ],
  };
  // The same 15 challenges in Spanish, plus a topic-only level (kept in step with scripts/build-es-challenge-page.py).
  const ES = {
    topic: [
      () => ({ t: 'Temática', r: 'Improvisa sobre esta temática sin parar. Las barras flojas cuentan, el silencio no.', w: [pick(words.topics)], s: 45 }),
    ],
    easy: [
      () => ({ t: 'Tres palabras', r: 'Mete las tres palabras en ocho barras. No te pares entre una y otra.', w: pickN(words.easy, 3), s: 60 }),
      () => { const f = pick(families); return { t: 'Cadena de rimas', r: `Cuatro barras seguidas que terminen con el mismo sonido que «${f[0]}».`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Temática', r: 'Improvisa sobre esta temática sin parar. Las barras flojas cuentan, el silencio no.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Describe la habitación', r: 'Ocho barras sobre lo que ves ahora mismo. Un objeto nuevo en cada barra.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Última palabra', r: `Termina la primera barra con «${f[0]}» y haz que la siguiente termine rimando con ella. Luego repite con otra palabra.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => ({ t: 'Cuatro palabras', r: 'Las cuatro palabras en ocho barras, en este orden.', w: pickN(words.medium, 4), s: 60 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Misma terminación', r: `Ocho barras que terminen todas en rima con «${f[0]}». Ninguna palabra dos veces.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Historia', r: 'Doce barras que cuenten una historia sobre esta temática: un inicio, un giro y un final.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Abecedario', r: 'Empieza cada una de cuatro barras seguidas con una de estas letras, en orden.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'A favor y en contra', r: 'Cuatro barras a favor de esto y luego cuatro en contra, sin pausa.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => ({ t: 'Palabras difíciles', r: 'Las tres palabras en solo cuatro barras. Que cada una diga algo, no que solo suene.', w: pickN(words.hard, 3), s: 30 }),
      () => ({ t: 'Sin «yo»', r: 'Ocho barras sobre esta temática sin decir yo, me, mí ni mi.', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Cadena larga', r: `Ocho barras seguidas con el sonido de «${f[0]}». Sin pistas y sin repetir palabras.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Ataque', r: 'Ocho barras atacando esto como si fuera tu rival en una batalla. Sin groserías.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Cambio de temática', r: 'Empieza con la primera temática. A las cuatro barras pasa a la segunda sin parar.', w: [a, b], s: 60 }; },
    ],
  };
  // The same 15 challenges in Turkish and Polish, plus a topic-only level (kept in step with scripts/build-tr-pl-challenge-pages.py).
  const TR = {
    topic: [
      () => ({ t: 'Konu', r: 'Bu konuda durmadan freestyle yap. Zayıf dize sayılır, susmak sayılmaz.', w: [pick(words.topics)], s: 45 }),
    ],
    easy: [
      () => ({ t: 'Üç kelime', r: 'Üç kelimeyi de sekiz bara yerleştir. Ara verme.', w: pickN(words.easy, 3), s: 60 }),
      () => { const f = pick(families); return { t: 'Kafiye zinciri', r: `Arka arkaya dört bar, hepsi «${f[0]}» kelimesiyle kafiyeli bitsin.`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Konu', r: 'Bu konuda durmadan freestyle yap. Zayıf dize sayılır, susmak sayılmaz.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Odayı anlat', r: 'Şu an gördüklerin hakkında sekiz bar. Her barda yeni bir eşya.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Son kelime', r: `İlk barı «${f[0]}» kelimesiyle bitir, sonraki barın sonunda ona kafiye bul. Sonra kendi seçtiğin bir kelimeyle tekrarla.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => ({ t: 'Dört kelime', r: 'Dört kelimenin dördünü de sekiz bara yerleştir, tam bu sırayla.', w: pickN(words.medium, 4), s: 60 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Tek kafiye', r: `Sekiz bar, hepsi «${f[0]}» kelimesiyle kafiyeli bitsin. Aynı kafiye kelimesi iki kez gelmesin.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Hikâye', r: 'Bu konuda on iki barlık bir hikâye anlat: giriş, dönüm noktası, final.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Alfabe', r: 'Arka arkaya dört bara bu harflerle başla, sırayla.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'Savun, karşı çık', r: 'Dört bar bunu savun, sonra ara vermeden dört bar ona karşı çık.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => ({ t: 'Zor kelimeler', r: 'Üç kelimeyi yalnız dört bara sığdır. Her biri bir şey anlatsın, sırf laf olsun diye geçmesin.', w: pickN(words.hard, 3), s: 30 }),
      () => ({ t: '«Ben» yok', r: 'Bu konuda sekiz bar yap ama ben, beni, bana ve benim deme.', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Uzun zincir', r: `Arka arkaya on iki bar, hepsi «${f[0]}» ile kafiyeli. İpucu yok, tekrar yok.`, w: [f[0]], s: 60 }; },
      () => ({ t: 'Diss at', r: 'Karşındaki rakip buymuş gibi sekiz bar diss at. Küfür yok.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Konu değiştir', r: 'İlk konuyla başla. Dört bar sonra durmadan ikinciye geç.', w: [a, b], s: 60 }; },
    ],
  };
  const PL = {
    topic: [
      () => ({ t: 'Temat', r: 'Nawijaj na ten temat bez przerwy. Słabe wersy się liczą, cisza nie.', w: [pick(words.topics)], s: 45 }),
    ],
    easy: [
      () => ({ t: 'Trzy słowa', r: 'Wpleć wszystkie trzy słowa w osiem taktów. Nie zatrzymuj się między nimi.', w: pickN(words.easy, 3), s: 60 }),
      () => { const f = pick(families); return { t: 'Łańcuch rymów', r: `Cztery wersy z rzędu, każdy kończy się rymem do słowa „${f[0]}”.`, w: pickN(f.slice(1), 3), s: 30 }; },
      () => ({ t: 'Temat', r: 'Nawijaj na ten temat bez przerwy. Słabe wersy się liczą, cisza nie.', w: [pick(words.topics)], s: 30 }),
      () => ({ t: 'Opisz pokój', r: 'Osiem wersów o tym, co teraz widzisz. W każdym nowy przedmiot.', w: [], s: 45 }),
      () => { const f = pick(families); return { t: 'Ostatnie słowo', r: `Zakończ pierwszy wers słowem „${f[0]}” i zrymuj je na końcu następnego. Potem to samo z własnym słowem.`, w: [f[0]], s: 30 }; },
    ],
    medium: [
      () => ({ t: 'Cztery słowa', r: 'Wszystkie cztery słowa w ośmiu taktach, dokładnie w tej kolejności.', w: pickN(words.medium, 4), s: 60 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Jeden rym', r: `Osiem wersów i każdy kończy się rymem do słowa „${f[0]}”. Rymowane słowa nie mogą się powtarzać.`, w: [f[0]], s: 45 }; },
      () => ({ t: 'Historia', r: 'Dwanaście wersów, które opowiadają historię na ten temat: początek, zwrot akcji i finał.', w: [pick(words.topics)], s: 60 }),
      () => ({ t: 'Alfabet', r: 'Zacznij cztery wersy z rzędu od tych liter, po kolei.', w: pickN(LETTERS, 4), s: 30 }),
      () => ({ t: 'Za i przeciw', r: 'Cztery wersy za, potem cztery przeciw, bez przerwy.', w: [pick(words.medium)], s: 45 }),
    ],
    hard: [
      () => ({ t: 'Trudne słowa', r: 'Wszystkie trzy słowa w zaledwie czterech taktach. Każde ma mieć sens w wersie, a nie tylko dobrze brzmieć.', w: pickN(words.hard, 3), s: 30 }),
      () => ({ t: 'Bez „ja”', r: 'Osiem wersów na ten temat bez słów ja, mnie, mi i mój.', w: [pick(words.topics)], s: 45 }),
      () => { const f = pick(families.filter((x) => x.length >= 7)); return { t: 'Długi łańcuch', r: `Dwanaście wersów z rzędu z rymem do słowa „${f[0]}”. Bez podpowiedzi i bez powtórek.`, w: [f[0]], s: 60 }; },
      () => ({ t: 'Diss', r: 'Osiem wersów dissu, jakby to był twój przeciwnik w bitwie. Bez wulgaryzmów.', w: [pick(words.easy)], s: 45 }),
      () => { const [a, b] = pickN(words.topics, 2); return { t: 'Zmiana tematu', r: 'Zacznij od pierwszego tematu. Po czterech wersach przejdź do drugiego bez zatrzymywania się.', w: [a, b], s: 60 }; },
    ],
  };
  const T = { ru: RU, it: IT, es: ES, tr: TR, pl: PL }[lang] || EN;

  let current = null;
  function show() {
    if (!words) return;
    stopTimer();
    current = pick(T[levelSel.value])();
    title.textContent = current.t;
    rule.textContent = current.r;
    chips.textContent = '';
    for (const w of current.w) {
      const li = document.createElement('li');
      li.className = 'chip';
      li.textContent = w;
      chips.appendChild(li);
    }
    secSel.value = String(current.s);
    timeEl.textContent = fmt(current.s);
    title.classList.remove('wg-pop'); void title.offsetWidth; title.classList.add('wg-pop');
    timerBtn.disabled = false;
    track('challenge_new', { level: levelSel.value, kind: current.t });
  }

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  let raf = 0, end = 0, total = 0;
  function tick() {
    const left = Math.min(total, Math.max(0, end - performance.now())); // more than total only during the count-in
    timeEl.textContent = fmt(Math.ceil(left / 1000));
    bar.style.transform = `scaleX(${1 - left / total})`;
    if (left <= 0) { stopTimer(); timeEl.textContent = UI.time; beep(); track('challenge_done', { level: levelSel.value }); return; }
    raf = requestAnimationFrame(tick);
  }
  function startTimer() {
    openSound();
    total = Number(secSel.value) * 1000;
    end = performance.now() + total + startDrums();
    timerBtn.textContent = UI.stop;
    timerBtn.dataset.on = '1';
    raf = requestAnimationFrame(tick);
    track('challenge_timer', { seconds: Number(secSel.value), drums: drumSel ? Number(drumSel.value) : 0 });
  }
  function stopTimer() {
    cancelAnimationFrame(raf);
    clearInterval(drumLoop);
    timerBtn.textContent = UI.start;
    delete timerBtn.dataset.on;
    bar.style.transform = 'scaleX(0)';
  }
  let ctx = null;
  /** iPhones only play sound from a context opened inside a tap, so the timer button opens it and beep() reuses it. */
  function openSound() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch {}
  }
  function beep() {
    openSound();
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.5);
    } catch {}
  }

  // ---- drums: the same pattern as the last-word game (lastword.js) ----
  let drumLoop = 0, noise = null;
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
  /** Starts the loop and returns the length of the count-in in milliseconds (0 without drums). */
  function startDrums() {
    clearInterval(drumLoop);
    const bpm = drumSel ? Number(drumSel.value) : 0;
    if (!bpm || !ctx) return 0;
    const len = 60 / bpm;
    let t0 = 0, n = 0;
    const loop = () => {
      if (ctx.state !== 'running') return; // the browser is still opening the sound
      if (!t0) t0 = ctx.currentTime + 0.05;
      while (t0 + n * len < ctx.currentTime + 0.15) {
        const time = t0 + n * len, beat = n % 4;
        if (n < 4) tone(time, beat === 3 ? 1500 : 1000, beat === 3 ? 1400 : 950, 0.35, 0.05);
        else {
          if (beat === 0 || beat === 2) tone(time, 150, 45, 0.9, 0.22);
          if (beat === 2) tone(time + len / 2, 150, 45, 0.6, 0.18);
          if (beat === 1 || beat === 3) { hiss(time, 1400, 0.5, 0.16); tone(time, 220, 160, 0.25, 0.09); }
          hiss(time, 7000, 0.14, 0.04);
          hiss(time + len / 2, 7000, 0.09, 0.04);
        }
        n++;
      }
    };
    loop();
    drumLoop = setInterval(loop, 25);
    return 4 * len * 1000 + 50;
  }

  if (drumSel) drumSel.addEventListener('change', () => { if (timerBtn.dataset.on) stopTimer(); });
  nextBtn.addEventListener('click', show);
  timerBtn.addEventListener('click', () => (timerBtn.dataset.on ? stopTimer() : startTimer()));
  secSel.addEventListener('change', () => { if (!timerBtn.dataset.on) timeEl.textContent = fmt(Number(secSel.value)); });
  levelSel.addEventListener('change', show);
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName || '')) return;
    e.preventDefault();
    show();
  });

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
  Promise.all([getJson(`/tools/words/${lang}.json`), getJson(`/tools/rhymes/${lang}.json`)])
    .then(([w, r]) => {
      words = w;
      families = Object.values(r).flat().filter((f) => Array.isArray(f) && f.length >= 4);
      nextBtn.disabled = false;
      show();
    })
    .catch(() => { rule.textContent = UI.fail; });
})();
