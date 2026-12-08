import { RANKS, SUITS, nextSeat, teamOf } from './types';
import type { Card, Declaration, GameAction, GameState, Observation, Play, Rank, RoundResult, Seat, Team, Trump } from './types';

const ORDINARY: Rank[] = ['7', '8', '9', 'J', 'Q', 'K', '10', 'A'];
const TRUMP: Rank[] = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'];
const VALUES: Record<Rank, number> = { '7': 0, '8': 0, '9': 0, '10': 10, J: 2, Q: 3, K: 4, A: 11 };
export const makeCard = (rank: Rank, suit: Card['suit']): Card => ({ id: `${suit}-${rank}`, suit, rank });
export const createDeck = (): Card[] => SUITS.flatMap(suit => RANKS.map(rank => makeCard(rank, suit)));
export function cardPoints(card: Card, trump: Trump): number {
  if (trump === 'nt' && card.rank === 'A') return 19;
  if (card.suit === trump && card.rank === 'J') return 20;
  if (card.suit === trump && card.rank === '9') return 14;
  return VALUES[card.rank];
}
export const cardStrength = (card: Card, trump: Trump): number => card.suit === trump ? 8 + TRUMP.indexOf(card.rank) : ORDINARY.indexOf(card.rank);
export function sortHand(hand: Card[], trump?: Trump): Card[] {
  return [...hand].sort((a, b) => {
    const as = a.suit === trump ? 4 : SUITS.indexOf(a.suit);
    const bs = b.suit === trump ? 4 : SUITS.indexOf(b.suit);
    return as - bs || cardStrength(b, trump ?? 'nt') - cardStrength(a, trump ?? 'nt');
  });
}
function rng(seed: number): () => number {
  let value = seed >>> 0;
  return () => { value += 0x6D2B79F5; let t = value; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function deal(seed: number): Card[][] {
  const deck = createDeck(); const random = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return [0, 1, 2, 3].map(seat => sortHand(deck.slice(seat * 8, seat * 8 + 8)));
}
export function createGame(seed = Date.now(), target: 101 | 301 = 301): GameState {
  const hands = deal(seed);
  return { version: 1, seed, dealer: 3, turn: 0, phase: 'auction', hands, originalHands: structuredClone(hands), trick: [], completedTricks: [], contract: null, passes: 0, scores: [0, 0], handNo: 1, target, auction: [], announced: [false, false, false, false], declarations: [[], [], [], []], blotCalled: [false, false, false, false], roundResult: null, winner: null, lastAction: 'Խաղաթղթերը բաժանված են։ Սկսվում է բազարը։', decisions: [] };
}
export function trickWinner(plays: Play[], trump: Trump): Seat {
  if (!plays.length) throw new Error('Դատարկ ձեռքը հաղթող չունի։');
  const led = plays[0].card.suit;
  return plays.reduce((winner, play) => {
    if (play.card.suit === winner.card.suit) return cardStrength(play.card, trump) > cardStrength(winner.card, trump) ? play : winner;
    if (play.card.suit === trump) return play;
    if (winner.card.suit === trump) return winner;
    return play.card.suit === led && winner.card.suit !== led ? play : winner;
  }).seat;
}
export function legalCards(hand: Card[], trick: Play[], trump: Trump, seat: Seat): Card[] {
  if (!trick.length) return [...hand];
  const following = hand.filter(card => card.suit === trick[0].card.suit);
  const winner = trickWinner(trick, trump);
  const winningCard = trick.find(play => play.seat === winner)!.card;
  if (following.length) {
    if (trick[0].card.suit === trump) {
      const higher = following.filter(card => cardStrength(card, trump) > cardStrength(winningCard, trump));
      if (higher.length) return higher;
    }
    return following;
  }
  if (trump === 'nt' || teamOf(winner) === teamOf(seat)) return [...hand];
  const trumps = hand.filter(card => card.suit === trump);
  if (!trumps.length) return [...hand];
  const higher = trumps.filter(card => winningCard.suit !== trump || cardStrength(card, trump) > cardStrength(winningCard, trump));
  return higher.length ? higher : trumps;
}
export function roundSai(raw: number): number { return Math.floor(raw / 10) + (raw % 10 > 5 ? 1 : 0); }

function compareDeclarations(a: Declaration, b: Declaration): number {
  if (a.kind !== b.kind) return a.kind === 'four' ? 1 : -1;
  const topOrder = a.kind === 'four' ? ORDINARY : [...RANKS];
  return a.points - b.points || topOrder.indexOf(a.top) - topOrder.indexOf(b.top) || Number(a.trump) - Number(b.trump);
}
/** Maximum-value mutually disjoint declarations. Blot is tracked independently. */
export function getDeclarations(hand: Card[], trump: Trump): Declaration[] {
  const candidates: Declaration[] = [];
  for (const suit of SUITS) {
    for (let start = 0; start < 6; start++) for (let length = 3; start + length <= 8; length++) {
      const cards = RANKS.slice(start, start + length).map(rank => hand.find(card => card.suit === suit && card.rank === rank));
      if (cards.some(card => !card)) continue;
      const points = length === 3 ? 20 : length === 4 ? 50 : 100;
      candidates.push({ id: `sequence-${suit}-${start}-${length}`, name: points === 20 ? 'Թերզ' : points === 50 ? 'Հիսուն' : 'Հարյուր', cards: cards as Card[], points, kind: 'sequence', top: RANKS[start + length - 1], trump: suit === trump });
    }
  }
  for (const rank of RANKS) {
    const cards = hand.filter(card => card.rank === rank);
    if (cards.length !== 4) continue;
    const points = trump === 'nt' ? (rank === 'A' ? 190 : ['J', '10', 'K', 'Q'].includes(rank) ? 100 : 0) : rank === 'J' ? 200 : rank === '9' ? 140 : rank === 'A' ? 110 : ['10', 'K', 'Q'].includes(rank) ? 100 : 0;
    if (points) candidates.push({ id: `four-${rank}`, name: 'Չորս թուղթ', cards, points, kind: 'four', top: rank, trump: false });
  }
  candidates.sort((a, b) => compareDeclarations(b, a) || a.id.localeCompare(b.id));
  const masks = candidates.map(d => d.cards.reduce((mask, card) => mask | 1 << hand.findIndex(c => c.id === card.id), 0));
  const memo = new Map<number, { points: number; selected: number[] }>();
  function best(used: number): { points: number; selected: number[] } {
    const cached = memo.get(used); if (cached) return cached;
    let result = { points: 0, selected: [] as number[] };
    candidates.forEach((candidate, index) => {
      if (used & masks[index]) return;
      const rest = best(used | masks[index]);
      const points = candidate.points + rest.points;
      if (points > result.points) result = { points, selected: [index, ...rest.selected] };
    });
    memo.set(used, result); return result;
  }
  return best(0).selected.map(index => candidates[index]).sort((a, b) => compareDeclarations(b, a));
}
export type HandToScore = Pick<GameState, 'contract' | 'completedTricks' | 'dealer' | 'announced' | 'declarations' | 'blotCalled' | 'originalHands'>;
export function scoreHand(state: HandToScore): RoundResult {
  if (!state.contract || state.completedTricks.length !== 8) throw new Error('Հաշվարկի համար պետք է ավարտել բոլոր ութ ձեռքերը։');
  const contract = state.contract;
  const declaringTeam = teamOf(contract.seat);
  const defendingTeam = (1 - declaringTeam) as Team;
  const rawPoints: [number, number] = [0, 0]; const tricks: [number, number] = [0, 0];
  state.completedTricks.forEach((trick, index) => { const team = teamOf(trick.winner); tricks[team]++; rawPoints[team] += trick.plays.reduce((n, play) => n + cardPoints(play.card, contract.trump), 0) + (index === 7 ? 10 : 0); });
  let strongest: { seat: Seat; declaration: Declaration } | null = null;
  for (let offset = 1; offset <= 4; offset++) {
    const seat = ((state.dealer + offset) % 4) as Seat;
    if (!state.announced[seat]) continue;
    for (const declaration of state.declarations[seat]) {
      if (!strongest || compareDeclarations(declaration, strongest.declaration) > 0) strongest = { seat, declaration };
    }
  }
  const bonuses: [number, number] = [0, 0];
  if (strongest) {
    const winningTeam = teamOf(strongest.seat);
    for (let seat = 0; seat < 4; seat++) if (seat % 2 === winningTeam && state.announced[seat]) bonuses[winningTeam] += state.declarations[seat].reduce((n, d) => n + d.points, 0);
  }
  state.blotCalled.forEach((called, seat) => {
    const originalPair = state.originalHands[seat].filter(card => card.suit === contract.trump && ['K', 'Q'].includes(card.rank));
    if (called && originalPair.length === 2) bonuses[seat % 2 as Team] += 20;
  });
  const kaput = tricks.includes(8); const reverseKaput = tricks[declaringTeam] === 0;
  const contractRaw = tricks[declaringTeam] === 8 ? 250 : rawPoints[declaringTeam];
  const made = !reverseKaput && contractRaw + bonuses[declaringTeam] >= contract.bid * 10 && (!contract.kaput || tricks[declaringTeam] === 8);
  const multiplier = (contract.trump === 'nt' ? [2, 3, 5] : [1, 2, 4])[contract.doubling];
  const base = kaput ? 25 : 16;
  const capturedSai: [number, number] = [0, 0];
  capturedSai[defendingTeam] = kaput ? (tricks[defendingTeam] === 8 ? 25 : 0) : roundSai(rawPoints[defendingTeam]);
  capturedSai[declaringTeam] = base - capturedSai[defendingTeam];
  const awarded: [number, number] = [0, 0];
  if (made && contract.doubling === 0) {
    awarded[declaringTeam] = contract.bid * multiplier + capturedSai[declaringTeam] + bonuses[declaringTeam] / 10;
    awarded[defendingTeam] = capturedSai[defendingTeam] + bonuses[defendingTeam] / 10;
  } else {
    const winningTeam = made ? declaringTeam : defendingTeam;
    awarded[winningTeam] = contract.bid * multiplier + base + (bonuses[0] + bonuses[1]) / 10;
  }
  const explanations = [
    `Թղթերով՝ ${rawPoints[0]} : ${rawPoints[1]}։ Վերջին ձեռքի 10 միավորն ընդգրկված է։`,
    `Հաշվարկվող համադրություններ՝ ${bonuses[0]} : ${bonuses[1]}։`,
    `Պայմանի համար՝ ${contractRaw} + ${bonuses[declaringTeam]} = ${contractRaw + bonuses[declaringTeam]} միավոր։ Պահանջվում էր ${contract.bid * 10}${contract.kaput ? ' և բոլոր ութ ձեռքերը' : ''}։ Պայմանը ${made ? 'կատարվեց' : 'չկատարվեց'}։`,
    `Պայմանի բազմապատկիչը՝ ×${multiplier}։ Գրանցվում է ${awarded[0]} : ${awarded[1]}։`,
  ];
  if (kaput) explanations.push('Բոլոր ութ ձեռքերը վերցնելու բազային հաշիվը 25 է՝ 16-ի փոխարեն։');
  if (reverseKaput) explanations.push('Թարս կապուտ․ պայմանը վերցրած թիմը ոչ մի ձեռք չի տարել և պարտվում է խաղը։');
  return { made, rawPoints, tricks, bonuses, capturedSai, awarded, multiplier, kaput, reverseKaput, declaringTeam, explanations };
}
function beginPlay(state: GameState): void {
  state.phase = 'play'; state.turn = nextSeat(state.dealer); state.passes = 0;
  state.declarations = state.originalHands.map(hand => getDeclarations(hand, state.contract!.trump));
  state.hands = state.hands.map(hand => sortHand(hand, state.contract!.trump));
}
function nextHand(state: GameState): GameState {
  const seed = (state.seed + 0x9E3779B9) >>> 0;
  const fresh = createGame(seed, state.target);
  fresh.dealer = nextSeat(state.dealer); fresh.turn = nextSeat(fresh.dealer); fresh.handNo = state.handNo + 1; fresh.scores = [...state.scores];
  fresh.matchId = state.matchId; fresh.advancedOnly = state.advancedOnly;
  return fresh;
}
export function applyAction(state: GameState, action: GameAction): GameState {
  const fail = (): never => { throw new Error(`Այս քայլը հասանելի չէ՝ ${action.type} (${state.phase})։`); };
  const next = structuredClone(state);
  const seat = next.turn;
  if (action.type === 'nextHand') { if (state.phase !== 'handEnd') return fail(); return nextHand(state); }
  if (action.type === 'collect') {
    if (state.phase !== 'trickEnd') return fail();
    if (next.completedTricks.length < 8) { next.trick = []; next.phase = 'play'; next.lastAction = 'Ձեռքը վերցնողը սկսում է հաջորդը։'; return next; }
    const result = scoreHand(next); next.roundResult = result;
    next.scores = [next.scores[0] + result.awarded[0], next.scores[1] + result.awarded[1]];
    if (result.reverseKaput) next.winner = (1 - result.declaringTeam) as Team;
    else if (Math.max(...next.scores) >= next.target && next.scores[0] !== next.scores[1]) next.winner = next.scores[0] > next.scores[1] ? 0 : 1;
    next.phase = next.winner === null ? 'handEnd' : 'matchEnd'; next.lastAction = result.made ? 'Պայմանը կատարված է։' : 'Պայմանը չի կատարվել։'; return next;
  }
  if (state.phase === 'auction') {
    if (action.type === 'pass') {
      next.auction.push({ seat, kind: 'pass' }); next.passes++; next.turn = nextSeat(seat); next.lastAction = 'Լավ եմ։';
      if (next.passes >= 4) { if (next.contract) beginPlay(next); else return nextHand(next); }
      return next;
    }
    if (action.type === 'bid') {
      if (!Number.isSafeInteger(action.bid) || action.bid < 8 || ![...SUITS, 'nt'].includes(action.trump) || (next.contract && action.bid <= next.contract.bid) || (action.kaput && action.bid < 25) || (next.contract?.kaput && !action.kaput)) return fail();
      next.contract = { bid: action.bid, trump: action.trump, seat, doubling: 0, kaput: !!action.kaput };
      next.auction.push({ seat, kind: 'bid', bid: action.bid, trump: action.trump, kaput: !!action.kaput }); next.passes = 0; next.turn = nextSeat(seat); next.lastAction = `${action.bid} ${action.trump}${action.kaput ? ' կապուտ' : ''}`; return next;
    }
    if (action.type === 'kontra' && next.contract && teamOf(next.contract.seat) !== teamOf(seat)) {
      next.contract.doubling = 1; next.auction.push({ seat, kind: 'kontra' }); next.phase = 'doubleResponse'; next.turn = next.contract.seat; next.lastAction = 'Քուանշ․ ընդունե՞լ, թե՞ սրել։'; return next;
    }
    return fail();
  }
  if (state.phase === 'doubleResponse' && (action.type === 'accept' || action.type === 'rekontra')) {
    next.auction.push({ seat, kind: action.type }); if (action.type === 'rekontra') next.contract!.doubling = 2; beginPlay(next); next.lastAction = action.type === 'rekontra' ? 'Սուր։' : 'Քուանշն ընդունված է։'; return next;
  }
  if (state.phase === 'play' && next.contract) {
    if (action.type === 'announce') {
      if (next.completedTricks.length || next.trick.some(play => play.seat === seat) || next.announced[seat]) return fail();
      next.announced[seat] = true; next.lastAction = 'Համադրությունները հայտարարված են։'; return next;
    }
    if (action.type !== 'play') return fail();
    const card = next.hands[seat].find(candidate => candidate.id === action.cardId);
    if (!card || !legalCards(next.hands[seat], next.trick, next.contract.trump, seat).some(candidate => candidate.id === card.id)) return fail();
    const isPairCard = card.suit === next.contract.trump && ['K', 'Q'].includes(card.rank);
    const originallyBoth = next.originalHands[seat].filter(candidate => candidate.suit === next.contract!.trump && ['K', 'Q'].includes(candidate.rank)).length === 2;
    if (action.blot && (!isPairCard || !originallyBoth)) return fail();
    if (isPairCard && originallyBoth) {
      const firstPairCard = next.hands[seat].filter(candidate => candidate.suit === next.contract!.trump && ['K', 'Q'].includes(candidate.rank)).length === 2;
      next.blotCalled[seat] = firstPairCard ? !!action.blot : next.blotCalled[seat] && !!action.blot;
    }
    next.hands[seat] = next.hands[seat].filter(candidate => candidate.id !== card.id); next.trick.push({ seat, card }); next.lastAction = `${card.rank} ${card.suit}${action.blot ? ' · Բլոտ-ռեբլոտ' : ''}`;
    if (next.trick.length === 4) {
      const winner = trickWinner(next.trick, next.contract.trump);
      const points = next.trick.reduce((n, play) => n + cardPoints(play.card, next.contract!.trump), 0) + (next.completedTricks.length === 7 ? 10 : 0);
      next.completedTricks.push({ plays: structuredClone(next.trick), winner, points }); next.turn = winner; next.phase = 'trickEnd';
    } else next.turn = nextSeat(seat);
    return next;
  }
  return fail();
}
export function getObservation(state: GameState, seat: Seat): Observation {
  const publicDeclarations = state.declarations.map((declarations, owner) => owner === seat || state.completedTricks.length >= 1 && state.announced[owner] ? declarations : []);
  return structuredClone({ seat, hand: state.hands[seat], trick: state.trick, completedTricks: state.completedTricks, contract: state.contract, turn: state.turn, dealer: state.dealer, phase: state.phase, auction: state.auction, handCounts: state.hands.map(hand => hand.length), announced: state.announced, publicDeclarations, scores: state.scores, blotCalled: state.blotCalled });
}
