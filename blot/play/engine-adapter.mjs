import { createGame as dealGame, applyAction as advance, getObservation, legalCards, cardPoints, cardStrength, scoreHand, trickWinner } from '../src/game/engine.ts';
import { chooseBotAction, estimateBid, recommendCard } from '../src/game/ai.ts';
import { explainCardMove } from '../src/game/explain.ts';
import { SUIT_NAMES as names, SUIT_SYMBOLS as symbols, SEAT_NAMES } from '../src/game/types.ts';

const suits = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs', N: 'nt' };
const suitCode = Object.fromEntries(Object.entries(suits).map(([key, value]) => [value, key]));
export const SUIT_NAMES = Object.fromEntries(Object.entries(suits).map(([key, suit]) => [key, names[suit]]));
export const SUIT_SYMBOLS = Object.fromEntries(Object.entries(suits).map(([key, suit]) => [key, symbols[suit]]));
const viewCard = card => ({ id: suitCode[card.suit] + card.rank, suit: suitCode[card.suit], rank: card.rank });
const viewPlay = ({ seat, card }) => ({ seat, card: viewCard(card) });
export const cardLabel = card => `${SUIT_SYMBOLS[card.suit]} ${card.rank}`;
const bidName = (amount, suit) => `${amount} ${SUIT_NAMES[suit].toLowerCase()}`;
const labels = { pass: 'Լավ եմ', double: 'Քուանշ', redouble: 'Սուր', announce: 'Հայտարարել համադրությունը', next: 'Հաջորդ բաժանում', accept: 'Ընդունել քուանշը' };
export function actionLabel(action) {
  if (action.type === 'bid') return bidName(action.amount, action.suit) + (action.kaput ? ' · կապուտ' : '');
  if (action.type === 'play') return cardLabel({ suit: action.cardId[0], rank: action.cardId.slice(1) });
  return labels[action.type] ?? '';
}

function viewContract(contract) {
  if (!contract) return null;
  return {
    seat: contract.seat, amount: contract.bid, suit: suitCode[contract.trump], kaput: contract.kaput,
    doubling: contract.doubling, multiplier: (contract.trump === 'nt' ? [2, 3, 5] : [1, 2, 4])[contract.doubling],
  };
}

function externalAction(action) {
  const type = action.type ?? action.kind;
  if (type === 'bid') return { type, amount: action.bid, suit: suitCode[action.trump], kaput: Boolean(action.kaput) };
  if (type === 'play') {
    const [suit, rank] = action.cardId.split('-');
    return { type, cardId: suitCode[suit] + rank, blot: action.blot };
  }
  return { type: ({ kontra: 'double', rekontra: 'redouble', accept: 'pass', nextHand: 'next' })[type] ?? type };
}

export function createGame({ names = SEAT_NAMES, target = 101, dealer = 3, rng, difficulty = 'intermediate' } = {}) {
  const seed = rng ? Math.floor(rng() * 4294967296) : globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  const core = dealGame(seed, target || 101);
  if (!Number.isInteger(dealer) || dealer < 0 || dealer > 3 || ![0, 101, 151, 201, 301].includes(target)) throw new Error('Սեղանի կարգավորումը սխալ է։');
  core.dealer = dealer;
  core.turn = (dealer + 1) % 4;
  return { core, names: [...names], phase: 'bidding', turn: core.turn, target, difficulty, calls: [], records: [[], [], [], []] };
}

function canAnnounce(core, seat) {
  return core.phase === 'play' && !core.completedTricks.length && !core.announced[seat] && core.declarations[seat].length > 0;
}

function pairCall(core, seat, card) {
  if (core.phase !== 'play' || card.suit !== core.contract.trump || !['K', 'Q'].includes(card.rank)) return null;
  const isPairCard = candidate => candidate.suit === card.suit && ['K', 'Q'].includes(candidate.rank);
  if (core.originalHands[seat].filter(isPairCard).length !== 2) return null;
  const first = core.hands[seat].filter(isPairCard).length === 2;
  return { blotCall: first ? 'blot' : 'reblot', priorBlotMissed: !first && !core.blotCalled[seat] };
}

function publicCalls(state) {
  if (Array.isArray(state.calls)) return state.calls;
  const core = state.core;
  const calls = [];
  const tricks = core.completedTricks.map(trick => trick.plays);
  if (core.phase === 'play') tricks.push(core.trick);
  for (const [index, plays] of tricks.entries()) {
    for (const { seat, card } of plays) {
      // A saved positive flag proves that the player called each previously played member of the pair.
      if (core.blotCalled[seat] && card.suit === core.contract?.trump && ['K', 'Q'].includes(card.rank)) {
        const blotCall = calls.some(call => call.seat === seat) ? 'reblot' : 'blot';
        calls.push({ seat, cardId: viewCard(card).id, blotCall, trick: index + 1 });
      }
    }
  }
  return calls;
}

function speechFor(round, dealer, announced, declarations, bids, calls) {
  const events = [];
  const say = (seat, type, text, trick) => events.push({ id: events.length + 1, round, seat, type, text, trick });
  const pair = call => say(call.seat, call.blotCall, call.blotCall === 'blot' ? 'Բլոտ' : 'Ռեբլոտ', call.trick);
  for (const [index, bid] of bids.entries()) {
    // Older servers represented acceptance as a pass immediately after the double.
    const type = bid.type === 'pass' && bids[index - 1]?.type === 'double' ? 'accept' : bid.type;
    say(bid.seat, type, type === 'accept' ? 'Ընդունում եմ քուանշը' : actionLabel(bid), 0);
  }
  // An announcement precedes its owner's first card. The first trick always starts after the dealer.
  for (let offset = 1; offset <= 4; offset++) {
    const seat = (dealer + offset) % 4;
    if (announced[seat]) {
      // Only the names are spoken. Ranks, suits and the cards in the combinations follow the separate reveal rules.
      const names = (declarations[seat] ?? []).map(set => set.name);
      say(seat, 'announce', names.join(' և ') || 'Համադրություն', 1);
    }
    const call = calls.find(item => item.trick === 1 && item.seat === seat);
    if (call) pair(call);
  }
  for (const call of calls) if (call.trick > 1) pair(call);
  return events;
}

// Also works against a still-running room server whose public projection predates speech.
export function deriveSpeech(view) {
  if (Array.isArray(view.speech)) return view.speech;
  let calls = view.calls;
  if (!Array.isArray(calls)) {
    const tricks = (view.tricks ?? []).map(trick => trick.plays);
    if (view.trick?.length) tricks.push(view.trick);
    calls = tricks.flatMap((plays, index) => plays.filter(play => play.blotCall).map(play => ({
      seat: play.seat, blotCall: play.blotCall, trick: index + 1,
    })));
  }
  return speechFor(view.round, view.dealer, view.announced ?? [], view.declarations ?? [], view.bids ?? [], calls);
}

// The picker offers a compact range. The engine also accepts larger safe integer bids.
export function legalActions(state, seat = state.turn) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) return [];
  if (state.phase === 'roundEnd') return [{ type: 'next' }];
  if (state.phase === 'finished' || seat !== state.turn) return [];
  const core = state.core;
  if (core.phase === 'doubleResponse') return [{ type: 'pass' }, { type: 'redouble' }];
  if (core.phase === 'play') {
    const actions = legalCards(core.hands[seat], core.trick, core.contract.trump, seat).map(card => ({
      type: 'play', cardId: viewCard(card).id, ...pairCall(core, seat, card),
    }));
    if (canAnnounce(core, seat)) actions.push({ type: 'announce' });
    return actions;
  }
  const options = [{ type: 'pass' }];
  if (core.contract && core.contract.seat % 2 !== seat % 2) options.push({ type: 'double' });
  const start = (core.contract?.bid ?? 7) + 1;
  // Compare against a bounded offset so extremely high legal bids terminate safely.
  for (let offset = 0; offset < Math.max(12, 36 - start); offset++) {
    const amount = start + offset;
    if (!Number.isSafeInteger(amount)) break;
    for (const suit of Object.keys(suits)) {
      if (!core.contract?.kaput) options.push({ type: 'bid', suit, amount });
      if (amount >= 25) options.push({ type: 'bid', suit, amount, kaput: true });
    }
  }
  return options;
}

function internalAction(core, seat, action) {
  switch (action?.type) {
    case 'pass': return { type: core.phase === 'doubleResponse' ? 'accept' : 'pass' };
    case 'bid':
      if (!Object.hasOwn(suits, action.suit) || typeof action.amount !== 'number' || (action.kaput !== undefined && typeof action.kaput !== 'boolean')) break;
      return { type: 'bid', trump: suits[action.suit], bid: action.amount, kaput: action.kaput === true };
    case 'double': return { type: 'kontra' };
    case 'redouble': return { type: 'rekontra' };
    case 'next': return { type: 'nextHand' };
    case 'announce':
      if (canAnnounce(core, seat)) return { type: 'announce' };
      break;
    case 'play': {
      const card = core.hands[seat].find(candidate => viewCard(candidate).id === action.cardId);
      if (!card) break;
      if (action.blot !== undefined && typeof action.blot !== 'boolean') break;
      const eligible = Boolean(pairCall(core, seat, card));
      if (action.blot === true && !eligible) break;
      return { type: 'play', cardId: card.id, blot: action.blot ?? eligible };
    }
  }
  throw new Error('Այս քայլը հասանելի չէ։');
}

// Use public information only, including for the random seed used to sample hidden hands.
function publicSeed(observation) {
  const key = JSON.stringify([observation.seat, observation.hand.map(card => card.id), observation.auction,
    observation.completedTricks.map(trick => trick.plays.map(play => play.card.id)), observation.trick.map(play => play.card.id)]);
  let seed = 2166136261;
  for (let index = 0; index < key.length; index++) seed = Math.imul(seed ^ key.charCodeAt(index), 16777619);
  return seed >>> 0;
}

export function botAction(state, seat = state.turn) {
  if (state.phase === 'roundEnd') return { type: 'next' };
  if (state.phase === 'finished' || state.turn !== seat) throw new Error('Այս խաղացողի հերթը չէ։');
  const observation = getObservation(state.core, seat);
  return externalAction(chooseBotAction(observation, state.difficulty, publicSeed(observation)));
}

function declarationReview(observation, announced) {
  const sets = observation.publicDeclarations[observation.seat];
  const label = sets.map(set => `${set.name} (${set.points})`).join(', ');
  return {
    kind: 'bid', grade: announced ? 'best' : 'inaccuracy', missedDeclaration: !announced,
    actual: announced ? label : 'Առաջին թուղթն առանց հայտարարության',
    better: announced ? label : `Հայտարարել՝ ${label}`,
    explanation: announced
      ? 'Համադրությունը ժամանակին հայտարարեցիր։ Այն կհաշվվի, եթե ձեր թիմի համադրությունն անցնի։'
      : 'Առաջին թուղթը դնելուց առաջ կարող էիր հայտնել այս համադրությունը։ Բաց թողնելու դեպքում այն այլևս չի մասնակցում միավորների հաշվարկին։',
  };
}

const nativeLabel = card => cardLabel(viewCard(card));
function bidEvidence(hand, suit) {
  const trump = suits[suit];
  if (suit === 'N') {
    const aces = hand.filter(card => card.rank === 'A');
    return aces.length ? `Բոյում ձեռքիդ ամենաարժեքավոր թղթերն էին տուզերը՝ ${aces.map(nativeLabel).join(', ')}։` : 'Ձեռքիդ տուզ չկար․ բոյում յուրաքանչյուր տուզ 19 քարտային միավոր է։';
  }
  const held = hand.filter(card => card.suit === trump).sort((a, b) => cardStrength(b, trump) - cardStrength(a, trump));
  return held.length
    ? `Ձեռքիդ ${held.length} կոզր կար, ամենաուժեղը՝ ${nativeLabel(held[0])}։`
    : 'Ընտրված մաստից թուղթ չունեիր․ կոզրով ձեռք վերցնելը կախված էր ընկերոջդ թղթերից։';
}

function bidReview(observation, action) {
  const best = externalAction(chooseBotAction(observation, 'advanced', publicSeed(observation)));
  const response = observation.phase === 'doubleResponse';
  const display = candidate => response && candidate.type === 'pass' ? labels.accept : actionLabel(candidate);
  const record = { kind: 'bid', actual: display(action), better: display(best) };
  const estimate = suit => estimateBid(observation.hand, suits[suit]);
  const partnerOwns = observation.contract?.seat % 2 === observation.seat % 2;
  if (action.type === 'bid') {
    const ceiling = estimate(action.suit);
    const excess = action.amount - ceiling;
    const betterSuit = best.type === 'bid' && estimate(best.suit) >= ceiling + 2;
    let grade = 'good';
    if (excess >= 4) grade = 'mistake';
    else if (excess >= 2 || betterSuit || (partnerOwns && best.type === 'pass')) grade = 'inaccuracy';
    else if (best.type === 'bid' && best.suit === action.suit && best.amount === action.amount) grade = 'best';
    let explanation = `${bidEvidence(observation.hand, action.suit)} Այս մաստով գնահատված հայտը մոտ ${ceiling} էր։ ${action.amount} ասելով՝ թիմիդ համար վերցրիր ${action.amount * 10} միավորի պարտավորություն։`;
    if (action.kaput) explanation += ' Կապուտի համար անհրաժեշտ էին նաև բոլոր ութ ձեռքերը։';
    if (betterSuit) explanation += ` «${SUIT_NAMES[best.suit]}» տարբերակի գնահատականն ավելի բարձր էր՝ մոտ ${estimate(best.suit)}։`;
    else if (excess >= 2) explanation += ' Այսքան բարձր խոսքը մեծապես կախված էր ընկերոջդ փակ քարտերից։';
    else if (partnerOwns && best.type === 'pass') explanation += ' Ընկերդ արդեն վերցրել էր պայմանը, և այն բարձրացնելը մեծացրեց թիմի պարտավորությունը։';
    else explanation += ' Հայտը տեղավորվում էր ձեռքիդ գնահատված ուժի սահմանում։';
    return { ...record, grade, explanation };
  }
  if (response || action.type === 'double' || best.type === 'double') {
    const capacity = estimate(suitCode[observation.contract.trump]);
    const same = action.type === best.type;
    const contract = observation.contract;
    const defenseTarget = Math.max(0, 163 - contract.bid * 10);
    const explanation = `Պայմանը՝ ${bidName(contract.bid, suitCode[contract.trump])}։ ${bidEvidence(observation.hand, suitCode[contract.trump])} ` +
      (response ? `Ձեռքիդ գնահատականը մոտ ${capacity} էր։ Սուրը մեծացնում էր և՛ հնարավոր շահումը, և՛ ձախողման գինը։` :
        `Առանց համադրությունների՝ պաշտպանվող թիմին պետք էր առնվազն ${defenseTarget} քարտային միավոր՝ պայմանը ձախողելու համար։ Քուանշի դեպքում հաղթող կողմն ամբողջ բաժանման միավորներն է ստանում։`);
    return { ...record, grade: same ? 'best' : 'inaccuracy', explanation };
  }
  if (best.type === 'bid') {
    const supported = estimate(best.suit);
    return { ...record, grade: supported >= best.amount + 3 ? 'mistake' : 'inaccuracy',
      explanation: `Նվազագույն նոր հայտը ${best.amount} էր։ ${bidEvidence(observation.hand, best.suit)} «${SUIT_NAMES[best.suit]}» տարբերակի գնահատականը մոտ ${supported} էր։ Փասով բաց թողեցիր այդ տարբերակն ընկերոջդ առաջարկելու հնարավորությունը։` };
  }
  const floor = (observation.contract?.bid ?? 7) + 1;
  return { ...record, grade: 'best', explanation: partnerOwns
    ? 'Բարձր հայտը ձեր թիմինն էր։ Փասը պահեց ընկերոջդ պայմանը և թիմից հավելյալ միավորներ չպահանջեց։'
    : `Հաջորդ հայտը սկսվում էր ${floor}-ից։ Ձեռքիդ ուժը քիչ հիմք էր տալիս ավելի բարձր խոսքի համար։` };
}

function whyPlay(observation, card) {
  const { trick, seat, contract } = observation;
  const trump = contract.trump;
  const face = nativeLabel(card);
  const value = cardPoints(card, trump);
  if (!trick.length) {
    if (card.suit === trump && card.rank === 'J') return 'Կոզրի վալետից ուժեղ թուղթ չկա։ Դրանով բացելով՝ մյուս խաղացողներից կոզր ես հանում և պահում ձեռքը։';
    if (card.rank === 'A' && card.suit !== trump) return `${face} բացելով՝ փորձում ես վերցնել մաստիդ միավորները, քանի դեռ մյուսները նույն մաստից ունեն։`;
    if (card.suit === trump) return `Կոզրով բացելիս մյուսները պարտավոր են կոզր տալ, եթե ունեն։ Այդպես նրանց մոտ ավելի քիչ կոզր կմնա հետո չախելու համար։`;
    return `${face} մաստն է որոշում այս ձեռքի համար։ Այդ թուղթը ${value} քարտային միավոր արժե։`;
  }
  const previous = trickWinner(trick, trump);
  const next = trickWinner([...trick, { seat, card }], trump);
  const last = trick.length === 3;
  if (previous % 2 === seat % 2) {
    if (last) return `Մինչև վերջին քայլդ ընկերդ արդեն տանում էր։ ${face} թղթի ${value} միավորն էլ կմնա ձեր թիմին։`;
    if (next === seat) return `${face} թուղթը գերազանցում է ընկերոջդ թուղթը։ Թիմդ առայժմ տանում է, բայց ձեռքը դեռ չի ավարտվել։`;
    return `Մինչև քո քայլը տանում էր ընկերդ։ ${face} թղթով թիմի առաջատար թուղթը մնում է նրա մոտ։`;
  }
  if (next === seat) return last ? `${face} թղթով վերջինն ես խաղում ու ձեռքը վերցնում ձեր թիմի համար։` :
    `${face} թուղթը հաղթում է մրցակցի բացած թղթին։ Հաջորդ խաղացողը դեռ կարող է փոխել արդյունքը։`;
  return `${face} թուղթը չի գերազանցում սեղանի ուժեղագույն թուղթը։ Դրա արժեքը ${value} քարտային միավոր է։`;
}

function playReview(observation, action) {
  const played = observation.hand.find(card => viewCard(card).id === action.cardId);
  const suggestion = recommendCard(observation, 'advanced', publicSeed(observation));
  const best = suggestion.card;
  const actual = cardLabel(viewCard(played));
  const better = cardLabel(viewCard(best));
  const record = { kind: 'play', actual, better };
  if (suggestion.confidence === 'forced') {
    const rule = explainCardMove(observation.hand, observation.trick, observation.contract.trump, observation.seat, played);
    return { ...record, grade: 'forced', explanation: observation.hand.length === 1 ? `Ձեռքիդ վերջին թուղթը ${actual} էր։ Այլ ընտրություն չունեիր։` : `${rule.reason} Քո միակ թույլատրելի քայլը ${actual} էր։` };
  }
  const reason = whyPlay(observation, best);
  if (played.id === best.id) return { ...record, grade: 'best', explanation: `${actual} թղթով խաղը հնարավոր բաշխումներում լավագույն միջին արդյունքն էր տալիս։ ${reason}` };
  const estimate = suggestion.alternatives?.find(value => value.cardId === played.id);
  // Discount noisy comparisons. Close alternatives are legitimate, even if a different one ranks first.
  const advantage = estimate ? Math.max(0, estimate.loss - 1.5 * estimate.standardError) : 0;
  const grade = advantage >= 28 ? 'mistake' : advantage >= 9 ? 'inaccuracy' : 'good';
  let explanation = grade === 'good'
    ? 'Փորձարկված բաշխումներով այս երկու քայլերի միջև վստահելի մեծ տարբերություն չերևաց։'
    : `Նույն հնարավոր բաշխումները երկու թղթով էլ խաղարկելիս՝ ${better} քայլով թիմերի միջև հաշվի տարբերությունը միջինում մոտ ${Number((estimate.loss / 10).toFixed(1))} միավորով ավելի բարենպաստ էր քո թիմի համար։`;
  const trump = observation.contract.trump;
  if (observation.trick.length === 3) {
    const winnerAfter = card => trickWinner([...observation.trick, { seat: observation.seat, card }], trump) % 2;
    const ours = observation.seat % 2;
    if (winnerAfter(played) !== ours && winnerAfter(best) === ours) {
      const points = observation.trick.reduce((sum, play) => sum + cardPoints(play.card, trump), cardPoints(best, trump)) + (observation.completedTricks.length === 7 ? 10 : 0);
      explanation += ` Դու վերջինն էիր խաղում։ ${better} թղթով թիմդ հենց այս ձեռքում կվերցներ ${points} միավոր։`;
      return { ...record, grade, explanation };
    }
  }
  explanation += ' ' + reason;
  return { ...record, grade, explanation };
}

function settlePair(core, seat, entries) {
  const calls = entries.filter(entry => entry.round === core.handNo && entry.pairCall);
  if (!calls.length) return;
  const team = seat % 2;
  const actual = core.roundResult;
  const missed = calls.filter(entry => !entry.spoken);
  const credited = core.blotCalled[seat];
  const blotCalled = [...core.blotCalled];
  blotCalled[seat] = !credited;
  const comparison = scoreHand({ ...core, blotCalled });
  const scoreline = result => `${result.awarded[team]}–${result.awarded[1 - team]}`;
  if (credited) {
    calls.at(-1).explanation += ` Զույգի 20 միավորը գումարվեց ձեր թիմի հաշվվող համադրություններին։ Գրանցվեց ${scoreline(actual)}, իսկ առանց զույգի՝ ${scoreline(comparison)}։`;
    return;
  }
  if (!missed.length) {
    calls.at(-1).explanation += ' Այս կանչը ճիշտ էր։ Զույգի մյուս կանչը բաց թողնվեց, և այն միավոր չբերեց։';
    return;
  }
  if (missed.length === 1 && missed[0].pairCall === 'reblot' && missed[0].priorBlotMissed) {
    missed[0].grade = 'good';
    missed[0].better = missed[0].actual;
    missed[0].explanation += ' Միայն այս ընտրությունը փոխելը վերջնական հաշվի վրա չէր ազդի։';
    return;
  }
  const delta = (comparison.awarded[team] - comparison.awarded[1 - team]) - (actual.awarded[team] - actual.awarded[1 - team]);
  missed[0].grade = delta >= 5 ? 'mistake' : delta > 0 ? 'inaccuracy' : 'good';
  missed[0].explanation += ` Երկու ճիշտ կանչի դեպքում ևս 20 քարտային միավոր կհաշվվեր՝ անկախ մյուս համադրություններից։ Այս նույն խաղարկմամբ ձեր թիմի տեսանկյունից հաշիվը կլիներ ${scoreline(comparison)}։ Գրանցվեց ${scoreline(actual)}։`;
  if (missed.length === 2) {
    missed[1].grade = 'good';
    missed[1].better = missed[1].actual;
    missed[1].explanation += ' Զույգի բացթողումն արդեն գնահատված է առաջին թղթի մոտ։';
  }
}

function settleReviews(state, core) {
  const actual = core.roundResult;
  const declarer = core.contract.seat;
  const team = declarer % 2;
  const finalBid = actionLabel(externalAction({ ...core.contract, type: 'bid' }));
  const bidRecord = state.records[declarer].find(entry => entry.round === core.handNo && entry.kind === 'bid' && entry.actual === finalBid);
  if (bidRecord) {
    const captured = actual.tricks[team] === 8 ? 250 : actual.rawPoints[team];
    bidRecord.explanation += ` Բաժանման վերջում ձեր թիմն ուներ ${captured} քարտային և ${actual.bonuses[team]} հավելյալ միավոր։ Պայմանը ${actual.made ? 'կատարվեց' : 'չկատարվեց'}։`;
  }
  for (let seat = 0; seat < 4; seat++) {
    settlePair(core, seat, state.records[seat]);
    const missed = state.records[seat].find(entry => entry.round === core.handNo && entry.missedDeclaration);
    if (!missed) continue;
    const announced = [...core.announced];
    announced[seat] = true;
    const alternative = scoreHand({ ...core, announced });
    const team = seat % 2;
    const benefit = (alternative.awarded[team] - alternative.awarded[1 - team]) - (actual.awarded[team] - actual.awarded[1 - team]);
    if (benefit > 0) {
      missed.grade = benefit >= 5 ? 'mistake' : 'inaccuracy';
      missed.explanation += ` Նույն խաղարկման դեպքում հաշիվը ձեր թիմի տեսանկյունից կլիներ ${alternative.awarded[team]}–${alternative.awarded[1 - team]}։ Գրանցվեց ${actual.awarded[team]}–${actual.awarded[1 - team]}։`;
    } else if (benefit === 0) {
      missed.grade = 'good';
      missed.explanation += ' Ավարտված բաժանումն այս հայտարարությամբ վերահաշվելիս երկու թիմերի միավորները նույնն են մնում։';
    } else {
      missed.grade = 'good';
      missed.better = missed.actual;
      missed.explanation += ` Այս բաժանման ելքով համադրության հավելյալ միավորները կստանային մրցակիցները՝ ${actual.awarded[1 - team]}-ի փոխարեն ${alternative.awarded[1 - team]}։`;
    }
  }
}

function recordDecisions(state, action, internal) {
  const core = state.core;
  const seat = core.turn;
  const observation = getObservation(core, seat);
  const snapshot = {
    round: core.handNo, trick: core.phase === 'play' ? core.completedTricks.length + 1 : 0,
    hand: observation.hand.map(viewCard), table: observation.trick.map(viewPlay), contract: viewContract(core.contract),
  };
  const entries = [];
  if (action.type === 'announce' || (internal.type === 'play' && canAnnounce(core, seat))) {
    entries.push(declarationReview(observation, action.type === 'announce'));
  }
  if (action.type === 'play') {
    const card = observation.hand.find(candidate => candidate.id === internal.cardId);
    const call = pairCall(core, seat, card);
    if (call) {
      const word = call.blotCall === 'blot' ? 'Բլոտ' : 'Ռեբլոտ';
      const suggested = `«${word}»՝ ${nativeLabel(card)} թղթով`;
      const spoken = internal.blot;
      entries.push({
        kind: 'bid', pairCall: call.blotCall, priorBlotMissed: call.priorBlotMissed, spoken, grade: spoken ? 'best' : 'inaccuracy',
        actual: spoken ? suggested : `${nativeLabel(card)}՝ առանց «${word}» ասելու`,
        better: suggested,
        explanation: call.blotCall === 'blot'
          ? 'Կոզրի թագավորն ու դաման երկուսն էլ ձեռքիդ էին։ Առաջինն իջեցնելիս ասում ես «Բլոտ», իսկ երկրորդի հետ՝ «Ռեբլոտ»։'
          : call.priorBlotMissed ? 'Առաջին թղթի հետ «Բլոտ» չասվեց։ Միայն երկրորդ կանչով զույգի 20 միավորը չի հաշվվում։' :
            'Առաջին թղթի հետ «Բլոտ» ասել էիր։ Երկրորդ թղթի հետ «Ռեբլոտ» կանչն է ամբողջացնում զույգի հայտարարությունը։',
      });
    }
    entries.push(playReview(observation, action));
  }
  else if (action.type !== 'announce') entries.push(bidReview(observation, action));
  return entries.map(entry => ({ ...snapshot, ...entry }));
}

export function applyAction(state, seat, action, { automated = false } = {}) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3 || state.phase === 'finished') throw new Error('Այս քայլը հասանելի չէ։');
  if (state.phase !== 'roundEnd' && state.turn !== seat) throw new Error('Այժմ ուրիշ խաղացողի հերթն է։');
  const internal = internalAction(state.core, seat, action);
  let next;
  try {
    next = advance(state.core, internal);
  } catch {
    throw new Error('Այս քայլը չի համապատասխանում սեղանի կանոններին։');
  }
  const records = automated || action.type === 'next' ? [] : recordDecisions(state, action, internal);
  // Completed tricks stay in the public history for animation and instant replay.
  if (next.phase === 'trickEnd') next = advance(next, { type: 'collect' });
  if (internal.type === 'play' && internal.blot) {
    const card = state.core.hands[seat].find(candidate => candidate.id === internal.cardId);
    const { blotCall } = pairCall(state.core, seat, card);
    state.calls ??= publicCalls(state);
    state.calls.push({ seat, cardId: action.cardId, blotCall, trick: state.core.completedTricks.length + 1 });
  }
  if (next.handNo !== state.core.handNo) state.calls = [];
  state.records[seat].push(...records);
  state.core = next;
  if (next.roundResult) settleReviews(state, next);
  if (state.target === 0 && next.roundResult && next.phase === 'handEnd') {
    next.phase = 'matchEnd';
    next.winner = next.scores[0] > next.scores[1] ? 0 : next.scores[1] > next.scores[0] ? 1 : null;
  }
  state.phase = ({ auction: 'bidding', doubleResponse: 'bidding', play: 'playing', handEnd: 'roundEnd', matchEnd: 'finished' })[next.phase];
  state.turn = ['roundEnd', 'finished'].includes(state.phase) ? null : next.turn;
  return state;
}

function coachingSummary(decisions) {
  const choices = decisions.filter(entry => entry.grade !== 'forced');
  if (!choices.length) return decisions.length ? 'Քո բոլոր անձնական քայլերը պարտադիր էին։ Ճշգրտությունը հաշվարկելու համար ընտրություն չկար։' :
    'Գնահատելու անձնական ընտրություն չի գրանցվել այս խաղում։';
  const focus = choices.find(entry => entry.grade === 'mistake') ?? choices.find(entry => entry.grade === 'inaccuracy');
  const highlight = focus ?? choices.find(entry => entry.kind === 'play' && entry.grade === 'best') ?? choices[0];
  const moment = `Բաժանում ${highlight.round}, ${highlight.trick ? `ձեռք ${highlight.trick}` : 'բազար'}`;
  let summary = `${moment}․ ${highlight.kind === 'play' ? 'խաղացիր' : 'քո ընտրությունը՝'} ${highlight.actual}։`;
  if (focus?.better && focus.better !== focus.actual) summary += ` Այստեղ առաջարկը՝ ${focus.better}։`;
  if (!focus) summary += ' Այս ընտրությունը լավ գնահատվեց։';
  const areas = ['bid', 'play'].map(kind => {
    const area = choices.filter(entry => entry.kind === kind);
    return { kind, total: area.length, strong: area.filter(entry => ['best', 'good'].includes(entry.grade)).length };
  }).filter(area => area.total >= 2 && area.strong / area.total >= 0.75)
    .sort((a, b) => b.strong / b.total - a.strong / a.total || b.total - a.total);
  if (areas.length) {
    const area = areas[0];
    summary += ` ${area.kind === 'bid' ? 'Խոսքի' : 'Քարտերի խաղարկման'} ${area.total} ընտրություններից ${area.strong}-ը լավ գնահատվեցին։`;
  }
  return summary;
}

function reviewFor(state, seat) {
  const decisions = state.records[seat].filter(entry => state.phase === 'finished' || entry.round === state.core.handNo);
  const counts = { best: 0, good: 0, inaccuracy: 0, mistake: 0, forced: 0 };
  decisions.forEach(entry => counts[entry.grade]++);
  const choices = decisions.length - counts.forced;
  const accuracy = choices ? Math.round(100 * (counts.best + counts.good + counts.inaccuracy * 0.65 + counts.mistake * 0.25) / choices) : null;
  return { decisions, counts, accuracy, summary: coachingSummary(decisions) };
}

export function viewFor(state, seat) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) throw new Error('Խաղացողի տեղը սխալ է։');
  const core = state.core;
  const observation = getObservation(core, seat);
  const end = ['roundEnd', 'finished'].includes(state.phase);
  const result = core.roundResult;
  const calls = publicCalls(state);
  const bids = observation.auction.map(entry => ({
    seat: entry.seat, ...(entry.kind === 'accept' ? { type: 'accept' } : externalAction(entry)),
  }));
  const withCall = play => {
    const item = viewPlay(play);
    const spoken = calls.find(call => call.cardId === item.card.id);
    return spoken ? { ...item, blotCall: spoken.blotCall } : item;
  };
  return {
    phase: state.phase, turn: state.turn, response: core.phase === 'doubleResponse', seat, dealer: core.dealer,
    round: core.handNo, names: [...state.names], scores: [...core.scores], target: state.target, winner: core.winner,
    hand: observation.hand.map(viewCard), handCounts: observation.handCounts, contract: viewContract(core.contract),
    trick: (end ? [] : observation.trick).map(withCall),
    tricks: observation.completedTricks.map(trick => ({ winner: trick.winner, points: trick.points, plays: trick.plays.map(withCall) })),
    calls: calls.map(call => ({ ...call })),
    bids, speech: speechFor(core.handNo, core.dealer, core.announced, core.declarations, bids, calls),
    announced: observation.announced,
    declarations: observation.publicDeclarations.map(sets => sets.map(set => ({ name: set.name, points: set.points, cards: set.cards.map(viewCard) }))),
    legalActions: legalActions(state, seat),
    roundResult: result && { points: [...result.rawPoints], bonuses: result.bonuses.map(raw => raw / 10), awarded: [...result.awarded],
      made: result.made, winner: result.made ? result.declaringTeam : 1 - result.declaringTeam,
      contract: viewContract(core.contract), explanations: [...result.explanations], tricks: [...result.tricks], reverseKaput: result.reverseKaput },
    review: end ? reviewFor(state, seat) : null,
  };
}
