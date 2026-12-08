import { cardPoints, cardStrength, createDeck, getDeclarations, legalCards, scoreHand, trickWinner } from './engine';
import type { HandToScore } from './engine';
import { nextSeat, SUITS, teamOf } from './types';
import type { Card, Difficulty, GameAction, Observation, Play, Recommendation, Seat, Trump } from './types';

function randomFor(seed: number): () => number { let s = seed >>> 0; return () => { s = Math.imul(s ^ s >>> 15, 2246822519); s = Math.imul(s ^ s >>> 13, 3266489917); s = (s ^ s >>> 16) + 0x9E3779B9 >>> 0; return s / 4294967296; }; }
function shuffled<T>(values: T[], random: () => number): T[] { const copy = [...values]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }
const cost = (card: Card, trump: Trump) => cardPoints(card, trump) * 3 + cardStrength(card, trump);
function policy(hand: Card[], trick: Play[], trump: Trump, seat: Seat): Card {
  const legal = legalCards(hand, trick, trump, seat);
  if (!legal.length) throw new Error('Խաղացողը քարտ չունի։');
  const cheap = [...legal].sort((a, b) => cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id));
  if (!trick.length) {
    const aces = legal.filter(card => card.rank === 'A' && card.suit !== trump);
    if (aces.length) return aces[0];
    if (hand.filter(card => card.suit === trump).length >= 4) {
      const jack = legal.find(card => card.suit === trump && card.rank === 'J'); if (jack) return jack;
    }
    return cheap[0];
  }
  const partnerWinning = teamOf(trickWinner(trick, trump)) === teamOf(seat);
  if (partnerWinning) {
    const nonOvertaking = legal.filter(card => teamOf(trickWinner([...trick, { seat, card }], trump)) === teamOf(seat));
    if (trick.length === 3 && nonOvertaking.length) return nonOvertaking.sort((a, b) => cardPoints(b, trump) - cardPoints(a, trump) || cost(a, trump) - cost(b, trump))[0];
    return cheap[0];
  }
  const winners = cheap.filter(card => trickWinner([...trick, { seat, card }], trump) === seat);
  return winners[0] ?? cheap[0];
}

/** Heuristic team contract estimate. Uses only the bidder's own eight cards. */
export function estimateBid(hand: Card[], trump: Trump): number {
  let expected = trump === 'nt' ? 18 : 22;
  for (const suit of SUITS) {
    const cards = hand.filter(card => card.suit === suit);
    const has = (rank: string) => cards.some(card => card.rank === rank);
    if (suit === trump) {
      if (has('J')) expected += 24;
      if (has('9')) expected += has('J') ? 19 : 11;
      if (has('A')) expected += has('J') && has('9') ? 14 : 8;
      if (has('10')) expected += has('A') ? 10 : 4;
      if (has('K')) expected += 2;
      if (has('Q')) expected += 1;
      expected += Math.max(0, cards.length - 2) * 7;
      if (has('K') && has('Q')) expected += 14;
    } else {
      if (has('A')) expected += trump === 'nt' ? 21 : 12;
      if (has('10')) expected += has('A') ? 10 : 3;
      if (has('K') && has('A') && has('10')) expected += 4;
      if (cards.length === 0 && trump !== 'nt') expected += 3;
    }
  }
  expected += getDeclarations(hand, trump).reduce((sum, declaration) => sum + declaration.points * 0.65, 0);
  return Math.max(0, Math.floor(expected / 10));
}

/** Assign unseen cards to public hand sizes, respecting observed voids and shown declarations.
 * A bipartite matching fills card slots without looking at a GameState or actual opponents.
 */
function sampleHands(observation: Observation, random: () => number): Card[][] | null {
  const seen = new Set([...observation.completedTricks.flatMap(trick => trick.plays), ...observation.trick].map(play => play.card.id));
  const own = new Set(observation.hand.map(card => card.id));
  const voids = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  const forbidden = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  const trump = observation.contract?.trump ?? 'nt';
  for (const plays of [...observation.completedTricks.map(trick => trick.plays), observation.trick]) {
    if (!plays.length) continue;
    plays.forEach((play, index) => {
      const led = plays[0].card.suit;
      if (play.card.suit !== led) voids[play.seat].add(led);
      if (!index || trump === 'nt') return;
      const prefix = plays.slice(0, index);
      const winningSeat = trickWinner(prefix, trump);
      const winningCard = prefix.find(previous => previous.seat === winningSeat)!.card;
      const mustTrump = led === trump || play.card.suit !== led && teamOf(winningSeat) !== teamOf(play.seat);
      if (!mustTrump) return;
      if (play.card.suit !== trump) voids[play.seat].add(trump);
      else if (winningCard.suit === trump && cardStrength(play.card, trump) < cardStrength(winningCard, trump)) {
        createDeck().filter(card => card.suit === trump && cardStrength(card, trump) > cardStrength(winningCard, trump)).forEach(card => forbidden[play.seat].add(card.id));
      }
    });
  }
  const hands: Card[][] = [[], [], [], []]; hands[observation.seat] = [...observation.hand];
  const fixed = new Set<string>();
  for (let seat = 0; seat < 4; seat++) if (seat !== observation.seat) {
    const exposed = observation.publicDeclarations[seat].flatMap(declaration => declaration.cards);
    if (observation.blotCalled?.[seat]) exposed.push(...createDeck().filter(card => card.suit === trump && ['K', 'Q'].includes(card.rank)));
    for (const card of exposed) {
      if (!seen.has(card.id) && !own.has(card.id) && !fixed.has(card.id)) { hands[seat].push(card); fixed.add(card.id); }
    }
    if (hands[seat].length > observation.handCounts[seat]) return null;
  }
  const unknown = shuffled(createDeck().filter(card => !seen.has(card.id) && !own.has(card.id) && !fixed.has(card.id)), random);
  const slots = shuffled(observation.handCounts.flatMap((count, seat) => seat === observation.seat ? [] : Array.from({ length: Math.max(0, count - hands[seat].length) }, () => seat)), random);
  if (slots.length !== unknown.length) return null;
  const matched: (number | undefined)[] = Array(slots.length).fill(undefined);
  function assign(cardIndex: number, visited: Set<number>): boolean {
    for (let slot = 0; slot < slots.length; slot++) {
      if (visited.has(slot) || voids[slots[slot]].has(unknown[cardIndex].suit) || forbidden[slots[slot]].has(unknown[cardIndex].id)) continue;
      visited.add(slot);
      if (matched[slot] === undefined || assign(matched[slot]!, visited)) { matched[slot] = cardIndex; return true; }
    }
    return false;
  }
  for (let i = 0; i < unknown.length; i++) if (!assign(i, new Set())) return null;
  matched.forEach((cardIndex, index) => { if (cardIndex !== undefined) hands[slots[index]].push(unknown[cardIndex]); });
  return hands;
}
// Reconstruct a possible original deal using only sampled cards and public plays.
// Future players in the simulations announce their available combinations.
function projectedScoring(observation: Observation, sampled: Card[][]): Omit<HandToScore, 'completedTricks'> {
  const trump = observation.contract!.trump;
  const played = [...observation.completedTricks.flatMap(trick => trick.plays), ...observation.trick];
  const originalHands = sampled.map((hand, seat) => [...hand, ...played.filter(play => play.seat === seat).map(play => play.card)]);
  const announced = sampled.map((_, seat) => observation.announced[seat] ||
    (seat !== observation.seat && !observation.completedTricks.length && !observation.trick.some(play => play.seat === seat)));
  const declarations = originalHands.map((hand, seat) => {
    if (!announced[seat]) return [];
    return observation.publicDeclarations[seat].length ? observation.publicDeclarations[seat] : getDeclarations(hand, trump);
  });
  const blotCalled = sampled.map((hand, seat) => Boolean(observation.blotCalled?.[seat]) ||
    hand.filter(card => card.suit === trump && ['K', 'Q'].includes(card.rank)).length === 2);
  return { contract: observation.contract, dealer: observation.dealer, originalHands, announced, declarations, blotCalled };
}

function rollout(observation: Observation, initialHands: Card[][], candidate: Card, scoring: Omit<HandToScore, 'completedTricks'>): number {
  const trump = observation.contract!.trump;
  const hands = initialHands.map(hand => [...hand]);
  let trick = [...observation.trick];
  let turn = observation.seat;
  const completedTricks = [...observation.completedTricks];
  let first = true;
  while (hands.some(hand => hand.length) || trick.length) {
    if (trick.length === 4) {
      const winner = trickWinner(trick, trump);
      const points = trick.reduce((sum, play) => sum + cardPoints(play.card, trump), 0) + (completedTricks.length === 7 ? 10 : 0);
      completedTricks.push({ plays: trick, points, winner });
      trick = []; turn = winner; continue;
    }
    if (!hands[turn].length) break;
    const card = first ? candidate : policy(hands[turn], trick, trump, turn);
    first = false;
    hands[turn] = hands[turn].filter(c => c.id !== card.id); trick.push({ seat: turn, card }); turn = nextSeat(turn);
  }
  const ownTeam = teamOf(observation.seat);
  const { awarded } = scoreHand({ ...scoring, completedTricks });
  return 10 * (awarded[ownTeam] - awarded[1 - ownTeam]);
}

export function recommendCard(observation: Observation, difficulty: Difficulty = 'intermediate', seed = 1): Recommendation {
  const trump = observation.contract?.trump ?? 'nt';
  const legal = legalCards(observation.hand, observation.trick, trump, observation.seat);
  if (!legal.length) throw new Error('Առաջարկի համար անհրաժեշտ է խաղաթուղթ։');
  if (legal.length === 1) return { card: legal[0], reason: 'Կանոնով այս պահին միայն այս քարտն է թույլատրելի։', confidence: 'forced' };
  let card: Card;
  let alternatives: Recommendation['alternatives'];
  if (difficulty === 'beginner') card = [...legal].sort((a, b) => cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id))[0];
  else if (difficulty !== 'advanced' || !observation.contract) card = policy(observation.hand, observation.trick, trump, observation.seat);
  else {
    const random = randomFor(seed);
    const scores = new Map(legal.map(candidate => [candidate.id, 0]));
    const outcomes = new Map(legal.map(candidate => [candidate.id, [] as number[]]));
    let samples = 0;
    for (let i = 0; i < 32; i++) {
      const hands = sampleHands(observation, random); if (!hands) continue;
      const scoring = projectedScoring(observation, hands);
      samples++;
      for (const candidate of legal) {
        const result = rollout(observation, hands, candidate, scoring);
        scores.set(candidate.id, scores.get(candidate.id)! + result);
        outcomes.get(candidate.id)!.push(result);
      }
    }
    card = samples ? [...legal].sort((a, b) => scores.get(b.id)! - scores.get(a.id)! || cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id))[0] : policy(observation.hand, observation.trick, trump, observation.seat);
    if (samples > 1) {
      const preferred = outcomes.get(card.id)!;
      alternatives = legal.map(candidate => {
        const paired = outcomes.get(candidate.id)!.map((value, index) => preferred[index] - value);
        const loss = paired.reduce((sum, value) => sum + value, 0) / samples;
        const variance = paired.reduce((sum, value) => sum + (value - loss) ** 2, 0) / (samples - 1);
        return { cardId: candidate.id, loss, standardError: Math.sqrt(variance / samples) };
      });
    }
  }
  let reason = 'Պահպանիր արժեքավոր քարտերը և այս ձեռքին ծախսիր անհրաժեշտ նվազագույնը։';
  if (observation.trick.length) {
    const winner = trickWinner(observation.trick, trump);
    const nextWinner = trickWinner([...observation.trick, { seat: observation.seat, card }], trump);
    if (teamOf(winner) === teamOf(observation.seat)) reason = 'Ընկերդ այս պահին հաղթում է․ աջակցիր թիմին և խնայիր ուժեղ կոզրերը։';
    else if (nextWinner === observation.seat) reason = 'Այս քարտով առաջ ես անցնում․ թիմդ հնարավորություն է ստանում վերցնել ձեռքի միավորները։';
    else reason = 'Այս ձեռքը հիմա չես հաղթում․ խնայիր ուժեղ քարտերդ հաջորդ ձեռքերի համար։';
  } else if (card.rank === 'A' && card.suit !== trump) reason = 'Ասով բացելը հնարավորություն է տալիս հավաքել այս մաստի միավորները՝ մինչև մրցակիցները չախեն։';
  if (difficulty === 'advanced') reason += ' Հաշվի են առնվել միայն տեսանելի խաղը, բացված համադրությունները և հնարավոր փակ բաշխումները։';
  return { card, reason, confidence: 'suggested', alternatives };
}
export function chooseBotAction(observation: Observation, difficulty: Difficulty = 'intermediate', seed = 1): GameAction {
  if (observation.turn !== observation.seat && !['trickEnd', 'handEnd'].includes(observation.phase)) throw new Error('Այս խաղացողի հերթը չէ։');
  if (observation.phase === 'trickEnd') return { type: 'collect' };
  if (observation.phase === 'handEnd') return { type: 'nextHand' };
  if (observation.phase === 'doubleResponse') {
    const confident = estimateBid(observation.hand, observation.contract!.trump) >= observation.contract!.bid + 3;
    return { type: difficulty === 'advanced' && confident ? 'rekontra' : 'accept' };
  }
  if (observation.phase === 'auction') {
    const contract = observation.contract;
    if (difficulty !== 'beginner' && contract && teamOf(contract.seat) !== teamOf(observation.seat) && !contract.kaput && estimateBid(observation.hand, contract.trump) * 10 > 162 - contract.bid * 10 + 65) return { type: 'kontra' };
    const options = [...SUITS, 'nt' as const].map(trump => ({ trump, estimate: estimateBid(observation.hand, trump) })).sort((a, b) => b.estimate - a.estimate);
    const required = Math.max(8, (contract?.bid ?? 7) + 1);
    if (!contract?.kaput && options[0].estimate >= required && !(contract && teamOf(contract.seat) === teamOf(observation.seat) && options[0].estimate < required + 2)) return { type: 'bid', bid: required, trump: options[0].trump };
    return { type: 'pass' };
  }
  if (observation.phase !== 'play' || !observation.contract) throw new Error('Բոտը այս փուլում քայլ չունի։');
  if (!observation.announced[observation.seat] && !observation.completedTricks.length && !observation.trick.some(play => play.seat === observation.seat) && observation.publicDeclarations[observation.seat].length) return { type: 'announce' };
  const card = recommendCard(observation, difficulty, seed).card;
  const ownPlayed = [...observation.completedTricks.flatMap(trick => trick.plays), ...observation.trick].filter(play => play.seat === observation.seat).map(play => play.card);
  const originalPair = [...observation.hand, ...ownPlayed].filter(c => c.suit === observation.contract!.trump && ['K', 'Q'].includes(c.rank)).length === 2;
  return { type: 'play', cardId: card.id, blot: originalPair && card.suit === observation.contract.trump && ['K', 'Q'].includes(card.rank) };
}
