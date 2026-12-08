import { SUIT_NAMES, SUIT_SYMBOLS, actionLabel, cardLabel, deriveSpeech } from './blot-engine.mjs';
import { renderBidPopup, syncBidPopup, disposeBidPopup } from './assets/blot-bid-popup.mjs';

const SUITS = ['S', 'H', 'D', 'C', 'N'];
const COURTS = new Set(['J', 'Q', 'K']);
const SIX_PIPS = [[20, 10], [80, 10], [20, 50], [80, 50], [20, 90], [80, 90]];
const EIGHT_PIPS = [[20, 10], [80, 10], [20, 37], [80, 37], [20, 63], [80, 63], [20, 90], [80, 90]];
const PIPS = {
  '7': [...SIX_PIPS, [50, 30]],
  '8': [...SIX_PIPS, [50, 30], [50, 70]],
  '9': [...EIGHT_PIPS, [50, 50]],
  '10': [...EIGHT_PIPS, [50, 24], [50, 76]],
};
const SUIT_GLYPHS = { S: '♠', H: '♥', D: '♦', C: '♣', N: 'Ø' };
const GRADES = {
  best: ['Լավագույն', '★'],
  good: ['Լավ քայլ', '✓'],
  inaccuracy: ['Անճշտություն', '?!'],
  mistake: ['Սխալ', '?'],
  forced: ['Պարտադիր քայլ', '•'],
};

function esc(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function teamName(team, seat) {
  return team === seat % 2 ? 'Մեր թիմը' : 'Մրցակիցները';
}

function playerName(view, seat) {
  if (seat === view.seat) return 'Դու';
  return view.names?.[seat] || ['Արամ', 'Անի', 'Նարե', 'Հայկ'][seat];
}

function suitSymbol(suit) {
  return SUIT_SYMBOLS?.[suit] || SUIT_GLYPHS[suit] || '';
}

function suitClass(suit) {
  return suit === 'H' || suit === 'D' ? 'is-red' : '';
}

function textAction(action) {
  if (typeof action === 'string') return action;
  return action ? actionLabel(action) : '—';
}

function cardFace(card, style = '') {
  if (!card) return '';
  const { rank, suit } = card;
  const symbol = esc(suitSymbol(suit));
  const corner = `<b>${esc(rank)}</b><i>${symbol}</i>`;
  let decor = `<span class="bt-card-pip">${symbol}</span>`;
  if (COURTS.has(rank)) {
    decor = `<svg class="bt-court-portrait" aria-hidden="true" focusable="false" viewBox="0 0 100 154"><use href="./assets/courts.svg#court-${esc(suit)}${esc(rank)}"></use></svg>`;
  } else if (PIPS[rank]) {
    decor = `<span class="bt-pip-layout">${PIPS[rank].map(([x, y]) =>
      `<i style="left:${x}%;top:${y}%;--rotate:${y > 50 ? 180 : 0}deg">${symbol}</i>`).join('')}</span>`;
  }
  return `<span aria-hidden="true" class="bt-card ${suitClass(suit)} ${style}">
    <span class="bt-card-corner">${corner}</span>${decor}
    <span class="bt-card-corner bt-card-corner-end">${corner}</span></span>`;
}

function currentScore(view) {
  return [0, 1].map(team => (view.tricks || []).reduce((sum, trick) =>
    sum + (trick.winner % 2 === team ? trick.points : 0), 0));
}

function scoreboard(view) {
  const us = view.seat % 2;
  const score = view.scores || [0, 0];
  const trickScore = currentScore(view);
  return `<section class="bt-box bt-scoreboard">
    <div class="bt-box-header"><h3>Միավորներ</h3><span>${view.target ? `Մինչև ${esc(view.target)}` : 'Մեկ բաժանում'}</span></div>
    <div class="bt-score-pair">${[us, 1 - us].map(team => `<div><span>${teamName(team, view.seat)}</span><strong>${esc(score[team])}</strong></div>`).join('')}</div>
    <div class="bt-score-row"><span>Տարած միավորներ</span><b>${esc(trickScore[us])} <em>/</em> ${esc(trickScore[1 - us])}</b></div>
  </section>`;
}

const SEAT_EMBLEMS = ['♠', '♦', '♣', '♥'];
const SEAT_COURTS = ['SK', 'DQ', 'CJ', 'HQ'];
const SEAT_CLASSES = ['self', 'left', 'across', 'right'];

function seatMarker(view, offset, event, completed) {
  const seat = (view.seat + offset) % 4;
  const name = playerName(view, seat);
  const remaining = view.handCounts?.[seat] || 0;
  const role = offset === 2 ? 'Զուգընկեր' : offset === 0 ? 'Դու' : 'Մրցակից';
  const isTurn = seat === view.turn && !completed;
  const bubble = event ? `<span class="bt-speech" data-seat="${seat}" data-speech-id="${event.id}" style="--speech-age:-${Math.min(350, Math.round(performance.now()-event.at))}ms">${esc(event.text)}</span>` : '';
  const backs = offset && remaining ? `<span class="bt-deck-fan" aria-hidden="true">${Array.from({length:Math.min(remaining,5)},(_,i) => `<i style="--fan:${i-2}"></i>`).join('')}</span>` : '';
  return `<div class="bt-seat bt-seat-${SEAT_CLASSES[offset]} ${isTurn ? 'is-turn' : ''} ${offset % 2 === 0 ? 'is-ally' : 'is-rival'}" data-seat="${seat}" aria-label="${esc(name)} · ${role} · ${remaining} քարտ">
    <div class="bt-seat-token" aria-hidden="true"><svg viewBox="18 0 65 65" focusable="false"><use href="./assets/courts.svg#court-${SEAT_COURTS[seat]}" width="100" height="154"></use></svg><span>${SEAT_EMBLEMS[seat]}</span></div>
    <div class="bt-seat-text"><b>${esc(name)}</b><small>${offset === 0 ? (isTurn ? 'Քո հերթն է' : 'Քո ձեռքը') : role}</small></div>
    ${backs}${bubble}
  </div>`;
}

function centerPlays(view, completed, arrival) {
  const plays = completed?.plays || view.trick || [];
  if (!plays.length) return '<div class="bt-felt-seal" aria-hidden="true"><i></i><b>Բ</b><i></i></div>';
  return plays.map(({seat, card, blotCall}) => {
    const pos = (seat - view.seat + 4) % 4;
    const label = `${playerName(view, seat)} · ${cardLabel(card)}`;
    const age = card.id === arrival?.id ? performance.now() - arrival.at : Infinity;
    return `<div class="bt-play bt-play-${pos} ${age < 220 ? 'bt-card-in' : ''}" style="--play-age:-${Math.min(220,Math.round(age))}ms" data-play-seat="${seat}" title="${esc(label)}" aria-label="${esc(label)}">${cardFace(card)}${blotCall ? `<span class="bt-call-tag">${blotCall === 'reblot' ? 'Ռեբլոտ' : 'Բլոտ'}</span>` : ''}</div>`;
  }).join('');
}

function activeTopbar(view, completed) {
  const us = view.seat % 2;
  const score = view.scores || [0, 0];
  const contract = view.contract;
  const trickNum = completed ? view.tricks.length : Math.min(8, (view.tricks?.length || 0) + 1);
  const phase = view.phase === 'bidding' ? 'Բազար' : `Ձեռք ${trickNum} / 8`;
  const bid = contract ? `<span class="bt-live-contract" title="${esc(playerName(view,contract.seat))} · ${esc(textAction({...contract,type:'bid'}))}">${esc(contract.amount)} ${esc(suitSymbol(contract.suit))}${contract.kaput ? ' · Կապուտ' : ''}${contract.multiplier > 1 ? ` ×${esc(contract.multiplier)}` : ''}</span>` : '';
  return `<div class="bt-board-top">
    <div class="bt-board-tools"><button class="bt-board-icon" data-bt-exit aria-label="Լքել խաղասեղանը" title="Լքել խաղասեղանը">←</button>
      <div class="bt-round-info"><b>Բաժանում ${esc(view.round)}</b><span>${phase} ${bid}</span></div></div>
    <div class="bt-board-tools"><div class="bt-score-strip" aria-label="Մեր թիմը՝ ${esc(score[us])}, մրցակիցները՝ ${esc(score[1-us])}">
      <span>Մենք <b>${esc(score[us])}</b></span><i></i><span>Նրանք <b>${esc(score[1-us])}</b></span></div>
      <button class="bt-board-icon bt-menu-button" data-bt-menu aria-label="Խաղի ցանկ" title="Խաղի ցանկ"><i></i><i></i><i></i></button></div>
  </div>`;
}

function handMarkup(view, blocked, pendingCall, hasBid) {
  const legal = view.legalActions || [];
  const mine = view.turn === view.seat;
  const hand = view.hand || [];
  const announce = legal.findIndex(a => a.type === 'announce');
  const combos = (view.declarations?.[view.seat] || []).map(combo => combo.name).join(', ');
  const callAction = pendingCall && legal.find(a => a.type === 'play' && a.cardId === pendingCall.cardId && a.blotCall);
  const selectedCard = callAction && hand.find(card => card.id === callAction.cardId);
  const callWord = callAction?.blotCall === 'reblot' ? 'ռեբլոտ' : 'բլոտ';
  const revealCombo = announce >= 0 ? `<button class="bt-felt-cta" data-bt-announce data-bt-act="${announce}" ${blocked ? 'disabled' : ''}>${combos ? `Հայտարարել՝ ${esc(combos)}` : 'Հայտարարել համադրությունը'}</button>` : '';
  const showBid = hasBid ? `<button class="bt-felt-cta" data-bt-bid-open ${blocked ? 'disabled' : ''}>Քո հայտը <span aria-hidden="true">↗</span></button>` : '';
  return `<div class="bt-hand-area" role="group" aria-label="Քո քարտերը"><div class="bt-hand" style="--hand-count:${hand.length}">${hand.map((card, index) => {
    const ai = legal.findIndex(action => action.type === 'play' && action.cardId === card.id);
    const offset = index - (hand.length - 1)/2;
    const angle = offset * 2.6;
    const muted = mine && view.phase === 'playing' && ai < 0;
    return `<button type="button" class="bt-hand-card ${muted ? 'is-muted' : ''} ${selectedCard?.id === card.id ? 'is-chosen' : ''}" style="--angle:${angle}deg;--dip:${Math.round(offset * offset * .73)}px" data-bt-act="${ai}" ${ai < 0 || blocked ? 'disabled' : ''} aria-label="${esc(cardLabel(card))}" title="${esc(cardLabel(card))}">${cardFace(card)}</button>`;
  }).join('')}</div></div>
  ${!selectedCard && (revealCombo || showBid) ? `<div class="bt-board-action">${revealCombo}${showBid}</div>` : ''}
  ${selectedCard ? `<div class="bt-call-panel" role="group" aria-label="Բլոտի հայտարարություն">
    <label><input type="checkbox" data-bt-call-toggle ${pendingCall.checked ? 'checked' : ''}> Ասել «${callWord}»</label>
    ${callAction.priorBlotMissed ? '<small>Առաջին քարտով բլոտ չես հայտարարել։</small>' : ''}
    <div><button class="bt-primary" data-bt-confirm-call>Խաղալ՝ ${esc(cardLabel(selectedCard))}</button><button class="bt-secondary" data-bt-cancel-call>Չեղարկել</button></div></div>` : ''}`;
}

function boardMenu(view, category) {
  const fullscreen = document.fullscreenEnabled ? `<button class="bt-secondary bt-fullscreen" data-click="table-fullscreen">${document.fullscreenElement ? 'Փոքրացնել էկրանը' : 'Ամբողջ էկրանով'}</button>` : '';
  return `<dialog class="bt-board-menu" aria-label="Խաղի ցանկ"><header><h3>Խաղի ցանկ</h3><button class="bt-menu-close" data-bt-menu-close aria-label="Փակել">×</button></header>
    ${scoreboard(view)}${historyPanel(view,category)}${fullscreen}</dialog>`;
}

export function bidPanel(view, prefs, blocked) {
  const legal = view.legalActions || [];
  const bids = legal.filter(action => action.type === 'bid');
  const special = legal.filter(action => ['pass', 'double', 'redouble'].includes(action.type));
  if (!bids.length && !special.length) return '';
  const suits = SUITS.filter(suit => bids.some(bid => bid.suit === suit));
  const suit = suits.includes(prefs.suit) ? prefs.suit : suits[0];
  const allSuitBids = bids.filter(bid => bid.suit === suit);
  const canKaput = allSuitBids.some(bid => bid.kaput);
  const kaput = canKaput && (prefs.kaput || allSuitBids.every(bid => bid.kaput));
  const offered = allSuitBids.filter(bid => !!bid.kaput === kaput).sort((a, b) => a.amount - b.amount);
  const cursor = Math.min(prefs.bidIndex, Math.max(0, offered.length - 1));
  const chosen = offered[cursor];
  const locked = blocked ? 'disabled' : '';
  return `<section class="bt-bid-panel">
    <div class="bt-box-header"><h3>Քո հայտը</h3></div>
    ${suits.length ? `<div class="bt-suit-choices" role="group" aria-label="Ընտրել խաղատեսակը">${suits.map(s => `<button type="button" class="${suitClass(s)} ${s === suit ? 'is-selected' : ''}" data-bt-suit="${s}" title="${esc(SUIT_NAMES[s])}" aria-label="${esc(SUIT_NAMES[s])}" aria-pressed="${s === suit}" ${locked}>${esc(suitSymbol(s))}</button>`).join('')}</div>` : ''}
    ${chosen ? `<div class="bt-bid-row"><div class="bt-stepper"><button data-bt-step="-1" aria-label="Նվազեցնել հայտը" ${cursor === 0 || blocked ? 'disabled' : ''}>−</button><select data-bt-value aria-label="Հայտի արժեքը" ${locked}>${offered.map((bid, i) => `<option value="${i}" ${i === cursor ? 'selected' : ''}>${esc(bid.amount)}</option>`).join('')}</select><button data-bt-step="1" aria-label="Բարձրացնել հայտը" ${cursor >= offered.length - 1 || blocked ? 'disabled' : ''}>+</button></div>
      <button class="bt-primary" data-bt-act="${legal.indexOf(chosen)}" ${locked}>Հայտ տալ <b>${esc(suitSymbol(suit))}</b></button></div>` : ''}
    <div class="bt-bid-others">${special.map(action => `<button class="bt-secondary" data-bt-act="${legal.indexOf(action)}" ${locked}>${esc(view.response && action.type === 'pass' ? 'Ընդունել' : textAction(action))}</button>`).join('')}
      ${canKaput ? `<button class="bt-kaput" data-bt-kaput aria-pressed="${!!kaput}" ${blocked || allSuitBids.every(bid => bid.kaput) ? 'disabled' : ''}>Կապուտ</button>` : ''}</div>
  </section>`;
}

function historyPanel(view, tab) {
  const speech = deriveSpeech(view);
  const bids = speech.filter(event => event.trick === 0);
  const tricks = view.tricks || [];
  const showBids = tab === 'bids';
  const declarations = speech.filter(event => event.trick > 0);
  const rows = showBids
    ? [...bids].reverse().map(({seat, text}) => `<li><span>${esc(playerName(view, seat))}</span><strong>${esc(text)}</strong></li>`)
    : tricks.map((trick, index) => `<li><span>${index + 1}. ${esc(playerName(view, trick.winner))}</span><strong>${esc(trick.points)} միավոր</strong></li>`).reverse();
  return `<section class="bt-box bt-history"><div class="bt-box-header"><h3>Խաղի ընթացքը</h3></div>
    <div class="bt-tabs"><button data-bt-tab="bids" aria-pressed="${showBids}">Բազար</button><button data-bt-tab="tricks" aria-pressed="${!showBids}">Ձեռքեր</button></div>
    ${rows.length ? `<ol>${rows.join('')}</ol>` : `<p>${showBids ? 'Առաջին հայտի սպասում' : 'Դեռ ավարտված ձեռք չկա։'}</p>`}
    ${declarations.length ? `<div class="bt-declarations"><h4>Հայտարարություններ</h4><ul>${declarations.map(({seat, text}) =>
      `<li><span>${esc(playerName(view, seat))}</span><strong>${esc(text)}</strong></li>`).join('')}</ul></div>` : ''}
  </section>`;
}

function resultMarkup(view) {
  const result = view.roundResult;
  if (!result) return '';
  const own = view.seat % 2;
  const who = playerName(view, result.contract?.seat ?? view.contract?.seat);
  const contract = result.contract || view.contract;
  return `<section class="bt-review-section bt-result"><h3>Բաժանման արդյունքը</h3>
    ${contract ? `<p>${esc(who)} · ${esc(textAction({ ...contract, type: 'bid' }))} · ${result.made ? 'Պատվերը կատարվեց' : 'Պատվերը չկատարվեց'}</p>` : ''}
    <div class="bt-result-grid"><span></span><b>Մեր թիմը</b><b>Մրցակիցները</b>
      ${[['Տարած միավորներ', result.points], ['Հավելումներ', result.bonuses], ['Գրանցված հաշիվ', result.awarded]].filter(([, val]) => val).map(([label, values]) =>
        `<span>${label}</span><strong>${esc(values[own])}</strong><strong>${esc(values[1-own])}</strong>`).join('')}</div>
    ${result.explanations?.length ? `<details class="bt-result-detail"><summary>Ինչպես հաշվվեց</summary><ul>${result.explanations.map(s => `<li>${esc(s)}</li>`).join('')}</ul></details>` : ''}
  </section>`;
}

function snapshot(view, decision) {
  const hand = decision.hand || [];
  const table = decision.table || [];
  const compact = cards => cards.map(card => `<span class="bt-mini-card ${suitClass(card.suit)}" title="${esc(cardLabel(card))}">${esc(card.rank)}${esc(suitSymbol(card.suit))}</span>`).join('');
  return `${hand.length ? `<div class="bt-snapshot"><span>Քո ձեռքն այդ պահին</span><div>${compact(hand)}</div></div>` : ''}
    ${table.length ? `<div class="bt-snapshot"><span>Սեղանին խաղացված քարտերը</span><div>${table.map(play => `<span class="bt-replay-play">${compact([play.card || play])}<small>${esc(playerName(view, play.seat))}</small></span>`).join('')}</div></div>` : ''}`;
}

const FILTERS = { all: 'Բոլորը', bid: 'Հայտեր', play: 'Խաղարկում', mistakes: 'Վերանայել' };

function reviewBody(view, state) {
  const review = view.review || {};
  const decisions = review.decisions || [];
  const filtered = decisions.filter(d => state.filter === 'all' || d.kind === state.filter
    || (state.filter === 'mistakes' && ['inaccuracy', 'mistake'].includes(d.grade)));
  const idx = Math.min(Math.max(0, state.index), filtered.length - 1);
  const d = filtered[idx];
  const declaration = d?.kind === 'bid' && d.trick > 0;
  const labels = { bid: declaration ? 'Հայտարարություն' : 'Բազար', play: 'Խաղարկում' };
  const counts = Object.fromEntries(Object.keys(GRADES).map(g => [g, decisions.filter(entry => entry.grade === g).length]));
  return `<div class="bt-review-layout"><div class="bt-review-main">
    <section class="bt-review-overview">
      <div class="bt-accuracy" style="--accuracy:${Math.min(100, Math.max(0, Number(review.accuracy) || 0))}%"><b>${review.accuracy == null ? '—' : `${esc(review.accuracy)}<small>%</small>`}</b></div>
      <div><h3>Քո ճշգրտությունը</h3><p>${esc(review.summary)}</p></div>
    </section>
    <section class="bt-review-section bt-decisions"><h3>Որոշումների վերլուծություն</h3>
      <div class="bt-review-filters" role="group" aria-label="Զտել որոշումները">${Object.entries(FILTERS).map(([key, label]) =>
        `<button data-bt-filter="${key}" aria-pressed="${state.filter === key}">${label}</button>`).join('')}</div>
      ${d ? `<article class="bt-decision"><div class="bt-decision-heading"><span>${esc(labels[d.kind])} · Բաժանում ${esc(d.round || 1)}${d.trick ? ` · Ձեռք ${esc(d.trick)}` : ''}</span><b class="bt-grade bt-grade-${esc(d.grade)}">${esc((GRADES[d.grade] || GRADES.good)[1])} ${esc((GRADES[d.grade] || GRADES.good)[0])}</b></div>
      <div class="bt-decision-actual"><small>${declaration ? 'Քո հայտարարությունը' : d.kind === 'bid' ? 'Քո հայտը' : 'Քո քայլը'}</small><strong>${esc(textAction(d.actual))}</strong></div>
      ${d.better && textAction(d.better) !== textAction(d.actual) ? `<div class="bt-recommended"><small>Առաջարկվող ընտրություն</small><strong>${esc(textAction(d.better))}</strong></div>` : ''}
      <p class="bt-explanation">${esc(d.explanation)}</p>${snapshot(view, d)}
      <div class="bt-review-controls"><button data-bt-review-step="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Նախորդ որոշումը">←</button><span>${idx + 1} / ${filtered.length}</span><button data-bt-review-step="1" ${idx + 1 >= filtered.length ? 'disabled' : ''} aria-label="Հաջորդ որոշումը">→</button></div></article>`
        : `<p class="bt-empty">${state.filter === 'mistakes' ? 'Այս խաղում վերլուծիչը սխալ կամ անճշտություն չի առանձնացրել։' : 'Այս բաժնում դեռ որոշումներ չկան։'}</p>`}
    </section></div>
    <aside class="bt-review-aside">${scoreboard(view)}${resultMarkup(view)}
      <section class="bt-review-section bt-grade-list"><h3>Քայլերի գնահատականներ</h3>${Object.entries(GRADES).map(([key, [label, glyph]]) => `<div><span><i class="bt-grade bt-grade-${key}">${glyph}</i>${label}</span><b>${counts[key]}</b></div>`).join('')}
      <details class="bt-result-detail"><summary>Ինչպես է գնահատվում խաղը</summary><p>Հայտերը գնահատվում են ըստ ձեռքի ուժի, իսկ խաղարկումը՝ տվյալ պահին տեսանելի քարտերով հնարավոր շարունակությունների։ Լավագույն և լավ ընտրությունները միջինին տալիս են 100%, անճշտությունները՝ 65%, սխալները՝ 25%։ Պարտադիր քայլերը միջինում չեն հաշվվում։</p></details></section>
    </aside></div>`;
}

function pageHeader(title, subtitle, trailing) {
  return `<header class="bt-heading"><div class="bt-heading-group"><button type="button" class="bt-back" data-bt-exit aria-label="Վերադառնալ գլխավոր էջ">←</button><div><h2>${title}</h2><p>${subtitle}</p></div></div>${trailing}</header>`;
}

export function mountTable(container, options = {}) {
  let view;
  let lastSignature = '';
  let busy = false;
  let destroyed = false;
  let completionSent = false;
  let completed = null;
  let completedAt = 0;
  let revealTimer;
  let errorText = '';
  let arrival = null;
  let category = 'bids';
  let reviewState = { filter: 'all', index: 0 };
  let prefs = { suit: 'S', bidIndex: 0, kaput: false };
  let pendingCall = null;
  let bidKey = '';
  let bidOpen = false;
  let menuOpen = false;
  let screen = '';
  let speechId = 0;
  let speechTimer;
  const speaking = new Map();

  function changeScreen(name) {
    container.dataset.btScreen = name;
    if (screen !== name) {
      screen = name;
      options.onScreenChange?.(name);
    }
  }

  function expireSpeech() {
    clearTimeout(speechTimer);
    const now = performance.now();
    let soonest = Infinity;
    for (const [seat, event] of speaking) {
      if (event.until > now) {
        soonest = Math.min(soonest, event.until);
      } else {
        speaking.delete(seat);
        container.querySelector(`.bt-speech[data-seat="${seat}"][data-speech-id="${event.id}"]`)?.remove();
      }
    }
    if (soonest !== Infinity) speechTimer = setTimeout(expireSpeech, Math.ceil(soonest - now));
  }

  function updateSpeech(next) {
    const freshRound = !view || view.round !== next.round;
    if (freshRound) { speaking.clear(); speechId = 0; }
    const feed = deriveSpeech(next);
    const now = performance.now();
    for (const event of feed) {
      if (event.id <= speechId) {
        const current = speaking.get(event.seat);
        if (current?.id === event.id) current.text = event.text;
        continue;
      }
      speechId = event.id;
      if (freshRound && event.id !== feed.at(-1).id) continue;
      if (freshRound && next.phase !== 'bidding' && event.trick + 1 < (next.tricks?.length || 0) + 1) continue;
      speaking.set(event.seat, { ...event, at: now, until: now + 5200 });
    }
    expireSpeech();
  }

  function render() {
    if (destroyed || !view) return;
    const isEnd = ['roundEnd', 'finished'].includes(view.phase);
    const inReview = isEnd && !completed;
    const disabled = busy || !!completed;
    const error = errorText ? `<p role="alert" class="bt-error">${esc(errorText)}</p>` : '';
    if (inReview) {
      if (screen === 'active') disposeBidPopup(container);
      const gameEnd = view.phase === 'finished';
      const own = view.seat % 2;
      const score = view.scores || [0, 0];
      const winningTeam = view.winner ?? (score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1);
      const resultTitle = winningTeam === null ? 'Ոչ-ոքի' : winningTeam === own ? 'Քո թիմը հաղթեց' : 'Մրցակիցների թիմը հաղթեց';
      const canAdvance = (view.legalActions || []).findIndex(action => action.type === 'next');
      const advance = !gameEnd && canAdvance >= 0
        ? `<button class="bt-primary" data-bt-act="${canAdvance}" ${disabled ? 'disabled' : ''}>Հաջորդ բաժանումը →</button>`
        : gameEnd && options.onNewGame ? '<button class="bt-primary" data-bt-new>Նոր խաղ</button>' : '';
      container.innerHTML = `<div class="bt-app">${pageHeader('Խաղի վերլուծություն', gameEnd ? `${resultTitle} · ${esc(score[own])} – ${esc(score[1 - own])}` : `Ավարտվեց բաժանում ${esc(view.round)}`, advance)}${error}${reviewBody(view, reviewState)}</div>`;
      changeScreen('review');
      return;
    }
    const bids = view.phase === 'bidding' ? bidPanel(view, prefs, disabled) : '';
    const mine = view.turn === view.seat;
    const status = completed ? `Տարավ՝ ${playerName(view, completed.winner)}` : mine
      ? (view.phase === 'bidding' ? 'Քո հայտի հերթն է' : 'Ընտրիր խաղաթուղթը')
      : `${view.phase === 'bidding' ? 'Հայտի հերթը' : 'Քայլի հերթը'}՝ ${playerName(view, view.turn)}`;
    const drawerScroll = container.querySelector('.bt-board-menu')?.scrollTop || 0;
    const menuFocus = container.querySelector('.bt-board-menu :focus')?.dataset;
    const showBidPopup = !!bids && bidOpen && !menuOpen;
    container.innerHTML = `<div class="bt-app bt-active-host"><section class="bt-active-game ${showBidPopup ? 'has-bid-popup' : ''}" aria-label="Խաղասեղան">
      <div class="bt-felt"><div class="bt-felt-line" aria-hidden="true"></div>
        ${activeTopbar(view, completed)}
        ${[1,2,3,0].map(offset => seatMarker(view, offset, speaking.get((view.seat + offset) % 4), completed)).join('')}
        <div class="bt-inplay ${completed ? `bt-collected bt-collected-${(completed.winner-view.seat+4)%4}` : ''}" style="--collect-delay:${completed ? Math.round(530-(performance.now()-completedAt)) : 0}ms">${centerPlays(view, completed, arrival)}</div>
        ${showBidPopup ? '' : `<div class="bt-table-status ${mine && !completed ? 'is-mine' : ''}" role="status"><i></i>${esc(status)}</div>`}
        ${handMarkup(view, disabled, pendingCall, !!bids && !showBidPopup)}
      </div>${error}${menuOpen ? boardMenu(view, category) : ''}
      ${renderBidPopup(view,{blocked:disabled, form:bids,open:showBidPopup})}
    </section></div>`;
    changeScreen('active');
    syncBidPopup(container);
    const drawer = container.querySelector('.bt-board-menu');
    if (drawer) {
      drawer.showModal();
      drawer.scrollTop = drawerScroll;
      if (menuFocus?.btTab) drawer.querySelector(`[data-bt-tab="${menuFocus.btTab}"]`)?.focus({preventScroll:true});
    }
  }

  function update(next) {
    if (destroyed || !next) return;
    const signature = JSON.stringify(next);
    if (signature === lastSignature) return;
    lastSignature = signature;
    if (view && next.round === view.round && (next.tricks?.length || 0) > (view.tricks?.length || 0)) {
      completed = next.tricks[next.tricks.length - 1];
      completedAt = performance.now();
      arrival = { id: completed.plays?.at(-1)?.card.id, at: completedAt };
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => { completed = null; render(); }, 750);
    } else if (!view || next.round !== view.round) {
      completed = null;
      arrival = null;
      clearTimeout(revealTimer);
    } else if ((next.trick?.length || 0) > (view.trick?.length || 0)) {
      arrival = { id: next.trick.at(-1).card.id, at: performance.now() };
    }
    if (view?.phase !== next.phase) {
      if (next.phase === 'playing') category = 'tricks';
      if (next.phase === 'bidding') category = 'bids';
      reviewState = { filter: 'all', index: 0 };
    }
    if (next.bids?.length !== view?.bids?.length || next.round !== view?.round) prefs = { ...prefs, bidIndex: 0, kaput: false };
    const nextBidKey = next.phase === 'bidding' && next.turn === next.seat && next.legalActions?.length
      ? `${next.round}-${next.bids?.length || 0}-${!!next.response}` : '';
    if (nextBidKey !== bidKey) {
      bidKey = nextBidKey;
      bidOpen = !!bidKey;
      if (bidOpen) menuOpen = false;
    }
    updateSpeech(next);
    view = next;
    if (pendingCall && !(next.legalActions || []).some(a => a.cardId === pendingCall.cardId && a.blotCall)) pendingCall = null;
    errorText = '';
    render();
    if (view.phase !== 'finished') completionSent = false;
    if (view.phase === 'finished' && !completionSent) {
      completionSent = true;
      options.onComplete?.(view);
    }
  }

  async function click(event) {
    const button = event.target.closest('button');
    if (!button || !container.contains(button) || button.disabled) return;
    const d = button.dataset;
    if ('btExit' in d) return options.onExit?.();
    if ('btNew' in d) return options.onNewGame?.();
    if (d.click === 'table-fullscreen') return;
    if ('btMenu' in d) menuOpen = true;
    if ('btMenuClose' in d) menuOpen = false;
    if ('btBidOpen' in d) bidOpen = true;
    if ('btBidClose' in d) bidOpen = false;
    if ('btTab' in d) category = d.btTab;
    if ('btSuit' in d) prefs = { ...prefs, suit: d.btSuit, bidIndex: 0 };
    if ('btKaput' in d) prefs = { ...prefs, kaput: !prefs.kaput, bidIndex: 0 };
    if ('btStep' in d) prefs.bidIndex = Math.max(0, prefs.bidIndex + Number(d.btStep));
    if ('btFilter' in d) reviewState = { filter: d.btFilter, index: 0 };
    if ('btReviewStep' in d) reviewState.index = Math.max(0, reviewState.index + Number(d.btReviewStep));
    if ('btCancelCall' in d) pendingCall = null;
    if ('btAct' in d || 'btConfirmCall' in d) {
      const confirmed = 'btConfirmCall' in d;
      let action = confirmed
        ? view?.legalActions?.find(a => a.cardId === pendingCall?.cardId && a.blotCall)
        : view?.legalActions?.[Number(d.btAct)];
      if (busy || !action || completed) return;
      if (action.blotCall && !confirmed) {
        pendingCall = { cardId: action.cardId, checked: false };
        render();
        container.querySelector('[data-bt-call-toggle]')?.focus({ preventScroll: true });
        return;
      }
      if (confirmed) action = { type: 'play', cardId: action.cardId, blot: pendingCall.checked };
      pendingCall = null;
      busy = true;
      errorText = '';
      render();
      try { await options.onAction?.(action); }
      catch (err) { errorText = /[Ա-Ֆա-ֆ]/.test(err?.message || '') ? err.message : 'Քայլը չգրանցվեց։ Փորձիր կրկին։'; }
      finally { busy = false; }
    }
    render();
    if ('btMenuClose' in d) container.querySelector('[data-bt-menu]')?.focus({preventScroll:true});
    if ('btBidClose' in d) container.querySelector('[data-bt-bid-open]')?.focus({preventScroll:true});
  }

  function change(event) {
    if (event.target.matches('[data-bt-call-toggle]') && pendingCall) pendingCall.checked = event.target.checked;
    if (event.target.matches('[data-bt-value]')) {
      prefs.bidIndex = Number(event.target.value);
      render();
      container.querySelector('[data-bt-value]')?.focus();
    }
  }
  container.addEventListener('click', click);
  container.addEventListener('change', change);
  function cancelMenu(event) {
    if (event.target.matches('.bt-board-menu')) {
      event.preventDefault();
      container.querySelector('[data-bt-menu-close]')?.click();
    }
  }
  function fullscreenChange() {
    const button = container.querySelector('[data-click="table-fullscreen"]');
    if (button) button.textContent = document.fullscreenElement ? 'Փոքրացնել էկրանը' : 'Ամբողջ էկրանով';
  }
  container.addEventListener('cancel', cancelMenu, true);
  document.addEventListener('fullscreenchange', fullscreenChange);
  return {
    update,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(revealTimer);
      clearTimeout(speechTimer);
      disposeBidPopup(container);
      container.removeEventListener('click', click);
      container.removeEventListener('change', change);
      container.removeEventListener('cancel', cancelMenu, true);
      document.removeEventListener('fullscreenchange', fullscreenChange);
      delete container.dataset.btScreen;
      container.replaceChildren();
    },
  };
}

export function mountReview(container, view, options = {}) {
  const table = mountTable(container, options);
  table.update({ ...view, phase: 'finished' });
  return table;
}
