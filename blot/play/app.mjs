import { createGame, applyAction, botAction, viewFor } from './blot-engine.mjs';
import { mountTable, mountReview } from './blot-table.mjs';

const main = document.querySelector('#main');
const modal = document.querySelector('#modal');
const pages = {
  home: ['Խաղասրահ', 'home'],
  history: ['Իմ խաղերը', 'history'],
  analysis: ['Վերլուծություն', 'analysis'],
  rules: ['Խաղի կանոններ', 'rules'],
};
const titles = { solo: 'Մենախաղ', friends: 'Ընկերական խաղ', review: 'Խաղի վերլուծություն' };
const key = (name) => 'blot-club-v1-' + name;
function read(store, name, fallback) {
  try {
    return JSON.parse(store.getItem(key(name))) ?? fallback;
  } catch {
    return fallback;
  }
}
let storageWarned = false;
function write(store, name, value) {
  try {
    store.setItem(key(name), JSON.stringify(value));
    return true;
  } catch {
    if (!storageWarned) {
      toast('Այս սարքում խաղը պահպանելու համար ազատ տեղ չկա։');
      storageWarned = true;
    }
    return false;
  }
}
function remove(store, name) {
  try {
    store.removeItem(key(name));
  } catch {}
}
const html = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const icon = (name) =>
  '<svg class="ico" aria-hidden="true"><use href="./assets/icons.svg#' + name + '"></use></svg>';
const goButton = (label, click, art = 'arrow', variant = 'primary-action') =>
  '<button class="' + variant + '" data-click="' + click + '">' + html(label) + icon(art) + '</button>';
function fillIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
}
let prefs = {
  name: '',
  target: 0,
  difficulty: 'intermediate',
  sound: false,
  reduced: false,
  ...read(localStorage, 'prefs', {}),
};
let completed = read(localStorage, 'history', []);
if (!Array.isArray(completed)) completed = [];
let solo = read(localStorage, 'solo', null);
if (!solo?.game?.core || !Array.isArray(solo.game.records)) solo = null;
let auth = read(sessionStorage, 'room', null);
let room = null;
let route = '',
  subroute = '',
  table = null,
  botTimer = 0,
  pollTimer = 0,
  renderId = 0;
let roomStamp = '',
  audioCtx,
  toastTimer = 0,
  pendingInvite = new URL(location.href).searchParams.get('room')?.trim().toUpperCase() || '';
const statusMessage = document.querySelector('#toast');
function toast(message) {
  statusMessage.textContent = message;
  statusMessage.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => statusMessage.classList.remove('show'), 3100);
}
function updatePrefs() {
  document.documentElement.classList.toggle('reduce-motion', !!prefs.reduced);
  const btn = document.querySelector('.sound-button');
  btn.innerHTML = icon(prefs.sound ? 'sound' : 'muted');
  btn.setAttribute('aria-label', prefs.sound ? 'Անջատել ձայնը' : 'Միացնել ձայնը');
  btn.setAttribute('aria-pressed', String(!!prefs.sound));
}
function tone(frequency = 340) {
  if (!prefs.sound) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
    const oscillator = audioCtx.createOscillator(),
      gain = audioCtx.createGain(),
      t = audioCtx.currentTime;
    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';
    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    oscillator.connect(gain);
    gain.connect(audioCtx.destination);
    oscillator.start(t);
    oscillator.stop(t + 0.13);
  } catch {}
}
const gameId = () =>
  globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
const gameMode = (m) => (m === 'solo' ? 'Մենախաղ' : 'Ընկերական խաղ');
const months = [
  'հունվարի',
  'փետրվարի',
  'մարտի',
  'ապրիլի',
  'մայիսի',
  'հունիսի',
  'հուլիսի',
  'օգոստոսի',
  'սեպտեմբերի',
  'հոկտեմբերի',
  'նոյեմբերի',
  'դեկտեմբերի',
];
function displayDate(time) {
  const date = new Date(time);
  return date.getDate() + ' ' + months[date.getMonth()] + ', ' + date.getFullYear();
}
function saveFinished(view, mode, id) {
  if (!id || view.phase !== 'finished' || completed.some((row) => row.id === id)) return;
  const team = view.seat % 2;
  const result =
    view.winner ?? (view.scores[0] === view.scores[1] ? null : Number(view.scores[1] > view.scores[0]));
  completed.unshift({ id, time: Date.now(), mode, won: result === team, draw: result == null, view });
  completed = completed.slice(0, 24);
  while (completed.length > 1) {
    try {
      localStorage.setItem(key('history'), JSON.stringify(completed));
      return;
    } catch {
      completed.pop();
    }
  }
  write(localStorage, 'history', completed);
}
function home() {
  const wins = completed.filter((g) => g.won).length;
  const reviewed = completed.map((g) => g.view.review?.accuracy).filter((v) => typeof v === 'number');
  const accuracy = reviewed.length
    ? Math.round(reviewed.reduce((a, b) => a + b, 0) / reviewed.length) + '%'
    : '—';
  const resume = !!solo && solo.game.phase !== 'finished';
  const modeCard = (friends = false) =>
    '<button class="mode-card ' +
    (friends ? 'friend-mode' : '') +
    '" data-click="' +
    (friends ? 'friends' : 'solo-options') +
    '"><span class="mode-type">' +
    icon(friends ? 'users' : 'bot') +
    (friends ? 'ՓԱԿ ՍԵՆՅԱԿ' : 'ՀԱՄԱԿԱՐԳՉԻ ԴԵՄ') +
    '</span><h3>' +
    (friends ? 'Ընկերական խաղ' : 'Մենախաղ') +
    '</h3><p>' +
    (friends ? 'Ստեղծիր սենյակ ու հրավիրիր ընկերներիդ։' : 'Խաղա երեք համակարգչային խաղացողի հետ։') +
    '</p><span class="mode-link">' +
    (friends ? (auth ? 'Բացել սենյակը' : 'Բացել սենյակ') : resume ? 'Բացել մենախաղը' : 'Սկսել մենախաղ') +
    icon('arrow') +
    '</span><span class="mini-deck" aria-hidden="true"><span class="drawn-card back">' +
    (friends ? '♢' : '') +
    '</span><span class="drawn-card face">' +
    (friends ? '♥' : '♠') +
    '</span></span></button>';
  const stat = (symbol, toneClass, value, label) =>
    '<div class="stat"><span class="stat-icon ' +
    toneClass +
    '">' +
    icon(symbol) +
    '</span><div><strong>' +
    value +
    '</strong><small>' +
    label +
    '</small></div></div>';
  main.innerHTML =
    '<div class="home-view"><section class="hero"><img class="hero-art" src="./assets/table-hero.webp" alt="" fetchpriority="high"><div class="hero-copy"><div class="hero-kicker">ԴԱՍԱԿԱՆ ԽԱՂ</div><h2>Հայկական բլոտ</h2><p>Խաղա մենակ կամ ընկերներիդ հետ և բացահայտիր ամեն բաժանման վճռորոշ քայլերը։</p>' +
    goButton(resume ? 'Շարունակել խաղը' : 'Խաղալ հիմա', 'quick', 'play') +
    '</div></section><section class="section"><div class="section-heading"><h2>Խաղի ձևեր</h2><span class="suit-divider" aria-hidden="true">♠ <em>♥</em> ♣ <em>♦</em></span></div><div class="mode-grid">' +
    modeCard() +
    modeCard(true) +
    '</div></section><section class="section"><div class="section-heading"><h2>Քո ցուցանիշները</h2><button class="text-action" data-go="history">Իմ խաղերը ' +
    icon('arrow') +
    '</button></div><div class="stats-grid">' +
    stat('cards', '', completed.length, 'Ավարտած խաղեր') +
    stat('trophy', 'ochre', wins, 'Հաղթանակներ') +
    stat('target', 'plum', accuracy, 'Միջին ճշգրտություն') +
    '</div></section></div>';
}
function historyPage(isAnalysis) {
  const heading = isAnalysis ? 'Խաղերի վերլուծություն' : 'Խաղերի պատմություն';
  const intro = isAnalysis
    ? 'Վերանայիր հայտերդ, հայտարարություններդ և խաղացած քարտերդ։'
    : 'Այս սարքում պահպանված ավարտուն խաղերը։';
  const rows = completed
    .map((g) => {
      const { seat, scores, review } = g.view,
        own = seat % 2;
      return (
        '<button class="history-row" data-review="' +
        html(g.id) +
        '"><span class="stat-icon">' +
        icon(isAnalysis ? 'chart' : g.won ? 'trophy' : 'cards') +
        '</span><span><strong>' +
        gameMode(g.mode) +
        ' · ' +
        (g.draw ? 'Ոչ-ոքի' : g.won ? 'Հաղթանակ' : 'Պարտություն') +
        '</strong><small>' +
        html(displayDate(g.time)) +
        (isAnalysis && review?.accuracy != null ? ' · ' + html(review.accuracy) + '% ճշգրտություն' : '') +
        '</small></span><span class="game-score">' +
        html(scores[own]) +
        ' : ' +
        html(scores[1 - own]) +
        '</span>' +
        icon('chevron') +
        '</button>'
      );
    })
    .join('');
  main.innerHTML =
    '<section class="page-panel"><div class="page-heading"><h2>' +
    heading +
    '</h2><p>' +
    intro +
    '</p></div>' +
    (rows
      ? '<div class="history-list">' + rows + '</div>'
      : '<div class="empty-state"><i>' +
        icon(isAnalysis ? 'chart' : 'cards') +
        '</i><h3>Առաջին խաղը դեռ առջևում է</h3><p>Ավարտիր մեկ խաղ, և այստեղ կտեսնես հաշիվն ու քայլերիդ վերլուծությունը։</p>' +
        goButton('Սկսել մենախաղ', 'quick', 'play') +
        '</div>') +
    '</section>';
}
const ruleSections = [
  [
    'Նպատակը և բաժանումը',
    'Երկու թիմերում խաղում են երկուական հոգի։ Ընկերդ նստում է դիմացդ։ Կապուկում կա 32 քարտ՝ յոթից մինչև տուզ։ Յուրաքանչյուրը ստանում է ութ քարտ։ Արագ խաղը տևում է մեկ բաժանում, իսկ երկար խաղը՝ մինչև ընտրված միավորային սահմանը։',
  ],
  [
    'Բազարը և հայտերը',
    'Բազարն սկսում է բաժանողից ձախ նստած խաղացողը։ Առաջին հայտը առնվազն 8 է։ Յուրաքանչյուր հաջորդ հայտ պետք է նախորդից բարձր լինի։ Ընտրում ես կոզրի մաստը կամ «Բոյ»՝ առանց կոզրի։ Չորս անընդմեջ փասից հետո բազարը փակվում է։ Եթե ոչ ոք չի խոսել, քարտերը նորից են բաժանվում։',
  ],
  [
    'Քուանշ, սուր և կապուտ',
    'Հակառակորդը կարող է քուանշ հայտարարել։ Հայտատուն ընդունում է կամ պատասխանում «սուր»։ Կապուտի հայտը սկսվում է 25-ից և պահանջում է վերցնել բոլոր ութ ձեռքերը։',
  ],
  [
    'Քարտի ընտրությունը',
    'Եթե ունես բացված մաստից, պարտադիր խաղում ես այդ մաստով։ Կոզրով բացված ձեռքում գերազանցիր դրված կոզրը, եթե կարող ես։ Եթե բացված մաստից չունես ու հակառակորդն է հաղթում, պետք է կոզր գցես, եթե ունես։ Եթե ընկերդ է հաղթում և բացված մաստից չունես, կարող ես գցել ցանկացած քարտ։',
  ],
  [
    'Քարտերի ուժը',
    'Կոզրում ուժեղից թույլ հերթականությունը J, 9, A, 10, K, Q, 8, 7 է։ Մյուս մաստերում՝ A, 10, K, Q, J, 9, 8, 7։ Ձեռքը վերցրած խաղացողն է բացում հաջորդը։ Վերջին ձեռքի համար թիմը ստանում է ևս 10 միավոր։',
  ],
  [
    'Հայտարարություններ և բլոտ-ռեբլոտ',
    'Համադրությունը հայտարարիր առաջին քարտից առաջ։ Երեք, չորս կամ հինգ հաջորդական քարտերը նույն մաստում տալիս են 20, 50 կամ 100 միավոր։ Կոզրի դամա և թագավոր ունենալու դեպքում առաջինը գցելիս ասա «Բլոտ», մյուսը գցելիս՝ «Ռեբլոտ»։ Երկու կանչը միասին արժեն 20 միավոր։',
  ],
  [
    'Հաշիվը և խաղի ավարտը',
    'Օրինակ՝ 10-ի հայտը պահանջում է առնվազն 100 միավոր՝ քարտերից ու հաշվվող համադրություններից։ Պայմանը ձախողելու դեպքում գրանցվող միավորները ստանում է հակառակորդը։ Թարս կապուտի դեպքում հայտատու թիմը չի վերցնում ոչ մի ձեռք ու պարտվում է ամբողջ խաղը։',
  ],
  [
    'Ինչպես է հաշվվում վերլուծությունը',
    'Քո ընտրությունը համեմատվում է այն պահին հասանելի տեղեկությամբ հաշվարկված առաջարկի հետ։ Վերլուծությունը հաշվի է առնում խաղացած քարտերը, քո ձեռքն ու բազարը։ Քարտի ընտրությունը գնահատելու համար դիտարկվում են փակ քարտերի հնարավոր բաշխումները։ Ճշգրտությունը գնահատական է․ միակ օրինական քարտով քայլերը դրա մեջ չեն մտնում։',
  ],
];
function rulesPage() {
  main.innerHTML =
    '<section class="page-panel"><div class="page-heading"><h2>Բազար բլոտի կանոնները</h2><p>Այս սեղանի պայմանավորվածությունները՝ բաժանումից մինչև վերջնական հաշիվ։</p></div><div class="rule-list">' +
    ruleSections
      .map(
        ([title, description], i) =>
          '<details ' +
          (!i ? 'open' : '') +
          '><summary>' +
          title +
          '</summary><p>' +
          description +
          '</p></details>',
      )
      .join('') +
    '</div></section>';
}
function closeMenu() {
  document.body.classList.remove('menu-open');
  document.querySelector('[aria-controls="club-side"]').setAttribute('aria-expanded', 'false');
}
let boardOwnsFullscreen = false;
function setTableScreen(screen) {
  const active = screen === 'active';
  const changed = document.body.classList.contains('club-at-table') !== active;
  document.body.classList.toggle('club-at-table', active);
  if (!changed) return;
  closeMenu();
  window.scrollTo(0, 0);
  if (!active && boardOwnsFullscreen && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}
async function toggleTableFullscreen() {
  if (!document.body.classList.contains('club-at-table') || !document.fullscreenEnabled) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      boardOwnsFullscreen = true;
    }
  } catch {
    toast('Դիտարկիչը չկարողացավ փոխել էկրանի չափը։');
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) boardOwnsFullscreen = false;
});
function go(page) {
  closeMenu();
  if (modal.open) modal.close();
  if (location.hash.slice(1) === page || (!location.hash && page === 'home')) render();
  else location.hash = page;
}
function resetView() {
  clearTimeout(botTimer);
  clearTimeout(pollTimer);
  table?.destroy();
  table = null;
  setTableScreen('lobby');
  roomStamp = '';
  renderId++;
}
function render() {
  resetView();
  const [requested = 'home', id = ''] = (location.hash.slice(1) || 'home').split('/');
  route = Object.hasOwn(pages, requested) || Object.hasOwn(titles, requested) ? requested : 'home';
  subroute = id;
  if (modal.open) modal.close();
  document.querySelector('#page-title').textContent = pages[route]?.[0] || titles[route];
  document.title = document.querySelector('#page-title').textContent + ' · Բլոտ ակումբ';
  const active = route === 'review' ? 'analysis' : pages[route] ? route : 'home';
  for (const button of document.querySelectorAll('#side-nav button')) {
    if (button.dataset.go === active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  closeMenu();
  window.scrollTo(0, 0);
  if (route === 'home') home();
  if (route === 'history' || route === 'analysis') historyPage(route === 'analysis');
  if (route === 'rules') rulesPage();
  if (route === 'solo') {
    if (!solo) {
      go('home');
      return;
    }
    table = mountTable(main, {
      mode: 'solo',
      onScreenChange: setTableScreen,
      onExit: () => go('home'),
      onNewGame: () => soloOptions(true),
      onComplete: (view) => saveFinished(view, 'solo', solo.id),
      onAction: actSolo,
    });
    refreshSolo();
  }
  if (route === 'friends') {
    main.innerHTML = '<div class="page-panel" role="status">Բացվում է ընկերական սենյակը…</div>';
    if (auth && (!pendingInvite || pendingInvite === auth.code)) pollRoom(renderId);
    else friendDialog(pendingInvite ? 'join' : 'create');
  }
  if (route === 'review') {
    const record = completed.find((g) => g.id === subroute);
    if (!record) {
      go('analysis');
      return;
    }
    table = mountReview(main, record.view, {
      onExit: () => go('analysis'),
      onNewGame: () => soloOptions(true),
    });
  }
}
function actSolo(action) {
  if (route !== 'solo' || !solo) return;
  try {
    applyAction(solo.game, 0, action);
    tone();
    refreshSolo();
  } catch (error) {
    toast(error.message);
  }
}
function refreshSolo() {
  clearTimeout(botTimer);
  if (route !== 'solo' || !solo || !table) return;
  const { game } = solo;
  write(localStorage, 'solo', solo);
  const view = viewFor(game, 0);
  table.update(view);
  if (game.turn != null && game.turn !== 0 && ['playing', 'bidding'].includes(game.phase)) {
    const version = renderId;
    botTimer = setTimeout(
      () => {
        if (version !== renderId) return;
        try {
          const seat = game.turn;
          applyAction(game, seat, botAction(game, seat), { automated: true });
          refreshSolo();
        } catch (error) {
          toast(error.message);
        }
      },
      prefs.reduced ? 200 : 550,
    );
  }
}
function startSolo(target = prefs.target, difficulty = prefs.difficulty) {
  prefs.target = Number(target);
  prefs.difficulty = difficulty;
  write(localStorage, 'prefs', prefs);
  solo = {
    id: gameId(),
    game: createGame({
      names: [prefs.name || 'Դու', 'Արամ', 'Անի', 'Նարեկ'],
      target: Number(target),
      difficulty,
    }),
  };
  write(localStorage, 'solo', solo);
  tone(420);
  go('solo');
}
function showModal(title, art, content) {
  modal.innerHTML =
    '<div class="modal-head"><span class="modal-emblem">' +
    icon(art) +
    '</span><button class="icon-button" data-click="close" aria-label="Փակել">' +
    icon('close') +
    '</button></div><h2 class="modal-title" id="modal-title">' +
    title +
    '</h2>' +
    content;
  if (!modal.open) modal.showModal();
}
const lengths = (chosen) =>
  [
    [0, 'Մեկ բաժանում'],
    [101, 'Մինչև 101 միավոր'],
    [301, 'Մինչև 301 միավոր'],
  ]
    .map(
      ([value, label]) =>
        '<option value="' +
        value +
        '" ' +
        (value === Number(chosen) ? 'selected' : '') +
        '>' +
        label +
        '</option>',
    )
    .join('');
function soloOptions(fresh = false) {
  if (!fresh && solo && solo.game.phase !== 'finished') {
    showModal(
      'Մենախաղ',
      'cards',
      '<p class="modal-copy">Այս սարքում ունես անավարտ խաղ։ Շարունակիր նույն բաժանումից կամ ընտրիր նոր խաղ։</p><div class="modal-actions">' +
        goButton('Շարունակել խաղը', 'quick', 'play') +
        goButton('Նոր խաղ', 'new-solo', 'plus', 'secondary-action') +
        '</div>',
    );
    return;
  }
  showModal(
    'Մենախաղ',
    'bot',
    '<p class="modal-copy">Դու և Անին խաղում եք Արամի ու Նարեկի դեմ։' +
      (solo && solo.game.phase !== 'finished' ? ' Նոր խաղը կփոխարինի անավարտ մենախաղին։' : '') +
      '</p><form id="solo-form"><label class="form-field">Խաղի տևողություն<select name="target">' +
      lengths(prefs.target) +
      '</select></label><label class="form-field">Մրցակիցների մակարդակ<select name="difficulty">' +
      [
        ['beginner', 'Սկսնակ'],
        ['intermediate', 'Միջին'],
        ['advanced', 'Փորձառու'],
      ]
        .map(
          ([value, label]) =>
            '<option value="' +
            value +
            '" ' +
            (value === prefs.difficulty ? 'selected' : '') +
            '>' +
            label +
            '</option>',
        )
        .join('') +
      '</select></label><div class="modal-actions"><button class="primary-action">Սկսել խաղը ' +
      icon('play') +
      '</button></div></form>',
  );
}
function settings() {
  showModal(
    'Կարգավորումներ',
    'settings',
    '<form id="settings-form"><label class="form-field">Խաղացողի անուն<input name="name" maxlength="24" value="' +
      html(prefs.name) +
      '" placeholder="Քո անունը" autocomplete="nickname"></label><label class="toggle-row">Խաղի ձայն<input type="checkbox" name="sound" ' +
      (prefs.sound ? 'checked' : '') +
      '></label><label class="toggle-row">Նվազեցնել շարժապատկերները<input type="checkbox" name="reduced" ' +
      (prefs.reduced ? 'checked' : '') +
      '></label><div class="modal-actions"><button class="primary-action">Պահպանել ' +
      icon('check') +
      '</button></div></form>',
  );
}
async function api(path, { payload, credential } = {}) {
  let reply;
  try {
    reply = await fetch('/api/rooms' + path, {
      method: payload === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      headers: {
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(credential ? { Authorization: 'Bearer ' + credential.token } : {}),
      },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
  } catch {
    throw new Error('Չհաջողվեց կապվել սենյակի հետ։ Ստուգիր կապդ և կրկին փորձիր։');
  }
  const data = await reply.json().catch(() => null);
  if (!reply.ok || !data || typeof data !== 'object') {
    const error = new Error(
      data?.error || 'Ընկերական սենյակների համար բացիր խաղի սերվերի հղումը։ Մենախաղն այստեղ հասանելի է։',
    );
    error.status = reply.status;
    throw error;
  }
  return data;
}
function forgetInvite() {
  pendingInvite = '';
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
}
function friendDialog(kind) {
  const joining = kind === 'join';
  showModal(
    'Ընկերական խաղ',
    'users',
    '<p class="modal-copy">Մասնակիցները միանում են հղումով կամ սենյակի կոդով։ Ազատ տեղերը կարող են զբաղեցնել համակարգչային խաղացողները։</p><div class="friend-tabs" role="tablist" aria-label="Սենյակի ընտրություն"><button role="tab" data-click="friend-create" aria-selected="' +
      !joining +
      '">Ստեղծել սենյակ</button><button role="tab" data-click="friend-join" aria-selected="' +
      joining +
      '">Միանալ սենյակին</button></div><form id="friend-form" data-mode="' +
      kind +
      '"><label class="form-field">Քո անունը<input name="name" maxlength="24" autocomplete="nickname" required placeholder="Օրինակ՝ Անի" value="' +
      html(prefs.name) +
      '"></label>' +
      (joining
        ? '<label class="form-field">Սենյակի կոդ<input name="code" autocomplete="off" class="code-input" required maxlength="6" minlength="6" autocapitalize="characters" placeholder="XXXXXX" value="' +
          html(pendingInvite) +
          '"></label>'
        : '') +
      '<span role="alert" class="form-error"></span><div class="modal-actions"><button class="primary-action">' +
      (joining ? 'Միանալ' : 'Ստեղծել սենյակ') +
      ' ' +
      icon(joining ? 'arrow' : 'plus') +
      '</button></div></form>',
  );
}
async function admit(form) {
  const values = new FormData(form),
    name = String(values.get('name')).trim();
  const join = form.dataset.mode === 'join',
    code = String(values.get('code') || '')
      .trim()
      .toUpperCase();
  const err = form.querySelector('.form-error');
  if (!name) {
    err.textContent = 'Մուտքագրիր անունդ։';
    return;
  }
  const submit = form.querySelector('[type=submit],.primary-action');
  submit.disabled = true;
  try {
    const data = await api(join ? '/' + encodeURIComponent(code) + '/join' : '', { payload: { name } });
    auth = { code: data.code, token: data.token, seat: data.seat };
    room = data.room;
    write(sessionStorage, 'room', auth);
    prefs.name = name;
    write(localStorage, 'prefs', prefs);
    forgetInvite();
    go('friends');
  } catch (error) {
    if (form.isConnected) err.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}
function roomLobby(snapshot) {
  const host = snapshot.hostSeat === snapshot.you;
  const seats = [0, 1, 2, 3]
    .map((i) => {
      const p = snapshot.players.find((member) => member.seat === i);
      const status = p
        ? i === snapshot.hostSeat
          ? 'Սենյակի ստեղծող'
          : p.bot
            ? 'Համակարգիչ'
            : p.connected
              ? 'Միացած է'
              : 'Կապն ընդհատված է'
        : 'Սպասում է խաղացողի';
      return (
        '<div class="seat"><i class="stat-icon">' +
        icon(p ? 'user' : 'plus') +
        '</i><span><strong>' +
        html(p?.name || 'Ազատ տեղ') +
        (i === snapshot.you ? ' · Դու' : '') +
        '</strong><small>' +
        status +
        '</small></span></div>'
      );
    })
    .join('');
  main.innerHTML =
    '<section class="room-panel"><div class="page-heading"><h2>Ընկերական սենյակ</h2><p>Ուղարկիր հղումը ընկերներիդ կամ փոխանցիր սենյակի կոդը։</p></div><div class="invite-box"><div><small>Սենյակի կոդ</small><b>' +
    html(snapshot.code) +
    '</b></div>' +
    goButton('Պատճենել հղումը', 'copy-invite', 'copy', 'secondary-action') +
    '</div><div class="seats">' +
    seats +
    '</div><div class="room-controls">' +
    (host
      ? '<label class="form-field">Խաղի տևողություն<select id="room-target">' +
        lengths(prefs.target) +
        '</select></label>' +
        goButton('Սկսել խաղը', 'room-start', 'play')
      : '<p class="panel-help">Սպասում ենք, որ սենյակի ստեղծողը սկսի խաղը։</p>') +
    '</div><p class="room-foot">Խաղն սկսելիս ազատ տեղերը կզբաղեցնեն համակարգչային խաղացողները։</p><button class="text-action room-foot" data-click="room-leave">' +
    icon('door') +
    ' Լքել սենյակը</button></section>';
}
function currentRoom(data) {
  if (route !== 'friends' || !auth || data.code !== auth.code) return;
  if (room?.code === data.code && data.revision < room.revision) return;
  if (table && (room?.hostSeat !== data.hostSeat || room?.matchId !== data.matchId)) {
    table.destroy();
    table = null;
  }
  room = data;
  const stamp = [data.revision, data.code, data.players.map((p) => Number(p.connected)).join('')].join('.');
  if (roomStamp === stamp) return;
  roomStamp = stamp;
  if (data.status === 'lobby') {
    table?.destroy();
    table = null;
    setTableScreen('lobby');
    roomLobby(data);
    return;
  }
  if (!table) {
    window.scrollTo(0, 0);
    table = mountTable(main, {
      mode: 'friends',
      onScreenChange: setTableScreen,
      onComplete: (view) => saveFinished(view, 'friends', data.code + '-' + room.matchId),
      onNewGame: data.hostSeat === data.you ? () => beginRoom(true) : undefined,
      onExit: roomExit,
      onAction: async (action) => {
        const session = auth;
        try {
          const update = await api('/' + session.code + '/action', {
            credential: session,
            payload: { action, revision: room.revision },
          });
          if (auth?.token === session.token) {
            currentRoom(update);
            tone();
          }
        } catch (error) {
          if (auth?.token === session.token) {
            try {
              currentRoom(await api('/' + session.code, { credential: session }));
            } catch {}
          }
          throw error;
        }
      },
    });
  }
  table.update(data.game);
}
async function pollRoom(version) {
  const session = auth;
  if (!session || version !== renderId) return;
  try {
    const data = await api('/' + session.code, { credential: session });
    if (version !== renderId || auth?.token !== session.token) return;
    currentRoom(data);
  } catch (error) {
    if (version !== renderId || auth?.token !== session.token) return;
    if (error.status === 401 || error.status === 404) {
      auth = null;
      room = null;
      remove(sessionStorage, 'room');
      forgetInvite();
      go('home');
      toast(error.message);
      return;
    }
    if (!roomStamp)
      main.innerHTML =
        '<div class="page-panel" role="status"><p>' +
        html(error.message) +
        '</p><button class="text-action" data-go="home">Վերադառնալ խաղասրահ</button></div>';
    else if (!document.querySelector('#room-connection'))
      main.insertAdjacentHTML(
        'afterbegin',
        '<p id="room-connection" role="status" class="room-foot">Կապն ընդհատվել է։ Փորձում ենք նորից միանալ…</p>',
      );
    pollTimer = setTimeout(() => pollRoom(version), 2100);
    return;
  }
  document.querySelector('#room-connection')?.remove();
  pollTimer = setTimeout(() => pollRoom(version), 650);
}
async function beginRoom(rematch = false) {
  if (!auth || !room) return;
  const session = auth;
  const target = Number(document.querySelector('#room-target')?.value ?? room.game?.target ?? prefs.target);
  try {
    const data = await api('/' + session.code + '/start', { credential: session, payload: { target } });
    if (auth?.token !== session.token) return;
    if (rematch) {
      table?.destroy();
      table = null;
      roomStamp = '';
    }
    currentRoom(data);
    tone(420);
  } catch (error) {
    toast(error.message);
  }
}
function roomExit() {
  const detail =
    room?.status === 'finished'
      ? 'Արդյունքն ու վերլուծությունը պահպանվել են «Իմ խաղերը» բաժնում։ Կարող ես մնալ նույն սենյակում հաջորդ խաղի համար կամ լքել այն։'
      : 'Կարող ես վերադառնալ այս խաղին «Ընկերական խաղ» կոճակով։ Երկար բացակայության դեպքում համակարգիչը ժամանակավորապես կխաղա քո փոխարեն։';
  showModal(
    'Վերադառնա՞լ խաղասրահ',
    'door',
    '<p class="modal-copy">' +
      detail +
      '</p><div class="modal-actions">' +
      goButton('Խաղասրահ', 'room-home') +
      goButton('Լքել սենյակը', 'room-leave', 'door', 'secondary-action') +
      '</div>',
  );
}
async function leaveRoom() {
  if (!auth) return;
  const session = auth;
  try {
    await api('/' + session.code + '/leave', { credential: session, payload: {} });
  } catch (error) {
    if (error.status !== 404 && error.status !== 401) {
      toast(error.message);
      return;
    }
  }
  remove(sessionStorage, 'room');
  auth = null;
  room = null;
  forgetInvite();
  go('home');
}
async function copyInvite() {
  if (!room) return;
  const url = new URL(room.inviteUrl, location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    toast('Սենյակի հղումը պատճենվեց։');
  } catch {
    showModal(
      'Սենյակի հղում',
      'link',
      '<p class="modal-copy">Պատճենիր այս հղումը և ուղարկիր ընկերներիդ։</p><input class="copy-input" aria-label="Սենյակի հղում" value="' +
        html(url) +
        '" readonly>',
    );
    modal.querySelector('input').select();
  }
}
function closeDialog() {
  if (modal.open) modal.close();
  if (route === 'friends' && (!auth || (pendingInvite && pendingInvite !== auth.code))) {
    forgetInvite();
    go('home');
  }
}
const actions = {
  quick: () => {
    if (solo && solo.game.phase !== 'finished') go('solo');
    else startSolo();
  },
  'solo-options': () => soloOptions(),
  'new-solo': () => soloOptions(true),
  friends: () => {
    if (auth) go('friends');
    else friendDialog('create');
  },
  settings,
  close: closeDialog,
  'friend-create': () => friendDialog('create'),
  'friend-join': () => friendDialog('join'),
  'room-start': () => beginRoom(),
  'table-fullscreen': toggleTableFullscreen,
  'room-home': () => go('home'),
  'copy-invite': copyInvite,
  'room-leave': () =>
    showModal(
      'Լքե՞լ սենյակը',
      'door',
      '<p class="modal-copy">Քո տեղը կազատվի։ Ընթացիկ խաղում այն կզբաղեցնի համակարգչային խաղացողը։</p><div class="modal-actions">' +
        goButton('Լքել', 'room-leave-confirm', 'door') +
        goButton('Մնալ սենյակում', 'close', 'arrow', 'secondary-action') +
        '</div>',
    ),
  'room-leave-confirm': leaveRoom,
  menu: () => {
    const open = document.body.classList.toggle('menu-open');
    document.querySelector('[aria-controls="club-side"]').setAttribute('aria-expanded', String(open));
  },
  sound: () => {
    prefs.sound = !prefs.sound;
    write(localStorage, 'prefs', prefs);
    updatePrefs();
    tone(420);
    toast(prefs.sound ? 'Ձայնը միացված է։' : 'Ձայնն անջատված է։');
  },
};
document.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.go) go(b.dataset.go);
  else if (b.dataset.review) go('review/' + b.dataset.review);
  else if (Object.hasOwn(actions, b.dataset.click)) actions[b.dataset.click]();
});
modal.addEventListener('click', (e) => {
  if (e.target === modal && !e.target.closest('form')) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  }
});
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeDialog();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (form.id === 'settings-form') {
    e.preventDefault();
    const values = new FormData(form);
    prefs.name = String(values.get('name')).trim().slice(0, 24);
    prefs.sound = values.has('sound');
    prefs.reduced = values.has('reduced');
    write(localStorage, 'prefs', prefs);
    updatePrefs();
    modal.close();
    toast('Կարգավորումները պահպանվեցին։');
  } else if (form.id === 'solo-form') {
    e.preventDefault();
    const values = new FormData(form);
    startSolo(Number(values.get('target')), String(values.get('difficulty')));
  } else if (form.id === 'friend-form') {
    e.preventDefault();
    void admit(form);
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'room-target') {
    prefs.target = Number(e.target.value);
    write(localStorage, 'prefs', prefs);
  }
});
document.querySelector('#side-nav').innerHTML = Object.entries(pages)
  .map(
    ([page, [title, art]]) =>
      '<button class="side-link" data-go="' + page + '">' + icon(art) + title + '</button>',
  )
  .join('');
const tips = [
  'Հիշիր՝ որ կոզրներն են արդեն խաղացվել, նախքան քո ամենաուժեղ քարտը գցելը։',
  'Երբ ընկերդ վերցնում է ձեռքը, մտածիր՝ կարո՞ղ ես նրան միավորներով քարտ փոխանցել։',
  'Հայտից առաջ հաշվի առ ոչ միայն կոզրերի քանակը, այլև դրանց ուժը։',
  'Կոզրի վալետը հաղթում է իննին, իսկ իննը՝ տուզին։',
];
document.querySelector('#tip').textContent = tips[Math.floor(Date.now() / 86400000) % tips.length];
fillIcons();
updatePrefs();
window.addEventListener('hashchange', render);
if (pendingInvite && location.hash !== '#friends') {
  const url = new URL(location.href);
  url.hash = 'friends';
  history.replaceState(null, '', url);
}
render();
