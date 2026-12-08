import { describe, expect, it } from 'vitest';
import { applyAction, cardPoints, createDeck, createGame, getDeclarations, getObservation, legalCards, makeCard, roundSai, scoreHand, trickWinner } from './engine';
import { chooseBotAction } from './ai';
import type { Card, GameState, Play, Seat, Trump } from './types';

const c = makeCard;
function scoringFixture(): GameState {
  const state = createGame(44, 101); const deck = createDeck();
  state.contract = { bid: 10, trump: 'hearts', seat: 0, doubling: 0, kaput: false };
  const bidderWins = new Set([0, 1, 3, 4, 5]);
  state.completedTricks = Array.from({ length: 8 }, (_, i) => {
    const plays = deck.slice(i * 4, i * 4 + 4).map((card, seat) => ({ card, seat: seat as Seat }));
    return { plays, winner: (bidderWins.has(i) ? 0 : 1) as Seat, points: plays.reduce((n, p) => n + cardPoints(p.card, 'hearts'), 0) + (i === 7 ? 10 : 0) };
  });
  state.phase = 'trickEnd'; state.hands = [[], [], [], []]; state.trick = state.completedTricks[7].plays; return state;
}
function physicalCards(state: GameState): Card[] {
  return [...state.hands.flat(), ...state.completedTricks.flatMap(trick => trick.plays.map(play => play.card)), ...(state.phase === 'trickEnd' || state.phase === 'handEnd' || state.phase === 'matchEnd' ? [] : state.trick.map(play => play.card))];
}
describe('deck and legal play', () => {
  it('deals reproducible unique decks with player opening', () => {
    expect(createDeck()).toHaveLength(32); expect(new Set(createDeck().map(card => card.id)).size).toBe(32);
    expect(createGame(99)).toEqual(createGame(99)); expect(createGame(99).hands).not.toEqual(createGame(100).hands);
    expect(createGame(99).turn).toBe(0); expect(createGame(99).dealer).toBe(3);
    for (const trump of ['clubs', 'diamonds', 'hearts', 'spades', 'nt'] as Trump[]) expect(createDeck().reduce((n, card) => n + cardPoints(card, trump), 0)).toBe(152);
  });
  it('follows suit before trumping and never lets unrelated high cards win', () => {
    const trick: Play[] = [{ seat: 0, card: c('7', 'clubs') }];
    expect(legalCards([c('8', 'clubs'), c('J', 'hearts')], trick, 'hearts', 1)).toEqual([c('8', 'clubs')]);
    expect(trickWinner([...trick, { seat: 1, card: c('A', 'spades') }], 'nt')).toBe(0);
    expect(trickWinner([...trick, { seat: 1, card: c('7', 'hearts') }], 'hearts')).toBe(1);
  });
  it('requires overtrumping a trump lead even when partner wins', () => {
    const trick: Play[] = [{ seat: 0, card: c('9', 'hearts') }, { seat: 1, card: c('7', 'hearts') }];
    expect(legalCards([c('J', 'hearts'), c('8', 'hearts'), c('A', 'clubs')], trick, 'hearts', 2)).toEqual([c('J', 'hearts')]);
  });
  it('permits partner-winning discard but requires undertrump against opponent', () => {
    const hand = [c('8', 'hearts'), c('A', 'spades')];
    const trick: Play[] = [{ seat: 0, card: c('A', 'clubs') }, { seat: 1, card: c('J', 'hearts') }];
    expect(legalCards(hand, trick, 'hearts', 2)).toEqual([c('8', 'hearts')]);
    expect(legalCards(hand, trick, 'hearts', 3)).toEqual(hand);
    expect(legalCards(hand, trick, 'nt', 2)).toEqual(hand);
  });
});
describe('auction and transitions', () => {
  it('rejects invalid actions without mutating input', () => {
    const state = createGame(5); const before = JSON.stringify(state);
    expect(() => applyAction(state, { type: 'bid', bid: 7, trump: 'clubs' })).toThrow();
    expect(() => applyAction(state, { type: 'collect' })).toThrow(); expect(JSON.stringify(state)).toBe(before);
    const bid = applyAction(state, { type: 'bid', bid: 8, trump: 'clubs' });
    expect(() => applyAction(bid, { type: 'bid', bid: 8, trump: 'hearts' })).toThrow();
    expect(() => applyAction(state, { type: 'bid', bid: 9.5, trump: 'clubs' })).toThrow();
  });
  it('allows pass reentry and closes with four passes', () => {
    let state = createGame(3);
    state = applyAction(state, { type: 'pass' }); state = applyAction(state, { type: 'bid', bid: 8, trump: 'hearts' });
    state = applyAction(state, { type: 'pass' }); state = applyAction(state, { type: 'pass' });
    expect(state.turn).toBe(0); state = applyAction(state, { type: 'bid', bid: 9, trump: 'clubs' });
    for (let i = 0; i < 4; i++) state = applyAction(state, { type: 'pass' });
    expect(state.phase).toBe('play'); expect(state.turn).toBe(0); expect(state.contract!.bid).toBe(9);
  });
  it('rotates dealer on a passed-out deal and freezes bids on kontra', () => {
    let state = createGame(3); for (let i = 0; i < 4; i++) state = applyAction(state, { type: 'pass' });
    expect(state.dealer).toBe(0); expect(state.turn).toBe(1); expect(state.handNo).toBe(2);
    state = applyAction(state, { type: 'bid', bid: 8, trump: 'nt' }); state = applyAction(state, { type: 'kontra' });
    expect(state.phase).toBe('doubleResponse'); expect(state.turn).toBe(1);
    expect(() => applyAction(state, { type: 'bid', bid: 9, trump: 'clubs' })).toThrow();
    state = applyAction(state, { type: 'rekontra' }); expect(state.contract!.doubling).toBe(2); expect(state.phase).toBe('play');
  });
  it('requires calls on both original trump pair cards', () => {
    let state = createGame(1); state.phase = 'play'; state.turn = 0;
    state.contract = { bid: 8, trump: 'hearts', seat: 0, doubling: 0, kaput: false };
    state.originalHands[0] = [c('K', 'hearts'), c('Q', 'hearts')]; state.hands[0] = [...state.originalHands[0]];
    state = applyAction(state, { type: 'play', cardId: 'hearts-K', blot: true }); expect(state.blotCalled[0]).toBe(true);
    state.turn = 0; state.trick = []; state = applyAction(state, { type: 'play', cardId: 'hearts-Q' }); expect(state.blotCalled[0]).toBe(false);
  });
});
describe('declarations and scoring', () => {
  it('finds maximum disjoint sequence awards and distinct Armenian four-kind values', () => {
    const straight = createDeck().filter(card => card.suit === 'hearts');
    const declarations = getDeclarations(straight, 'hearts');
    expect(declarations.reduce((n, d) => n + d.points, 0)).toBe(120);
    expect(new Set(declarations.flatMap(d => d.cards.map(card => card.id))).size).toBe(8);
    expect(getDeclarations(createDeck().filter(card => card.rank === '9'), 'hearts')[0].points).toBe(140);
    expect(getDeclarations(createDeck().filter(card => card.rank === 'A'), 'nt')[0].points).toBe(190);
    expect(getDeclarations(createDeck().filter(card => card.rank === '9'), 'nt')).toEqual([]);
  });
  it('rounds half down, checks raw threshold, and adds bid bonus only once', () => {
    expect([112, 115, 116].map(roundSai)).toEqual([11, 11, 12]);
    const state = scoringFixture(); let result = scoreHand(state);
    expect(result.rawPoints).toEqual([112, 50]); expect(result.capturedSai).toEqual([11, 5]); expect(result.awarded).toEqual([21, 5]);
    state.contract!.bid = 12; result = scoreHand(state); expect(result.made).toBe(false); expect(result.awarded).toEqual([0, 28]);
    state.announced[0] = true; state.declarations[0] = getDeclarations([c('7', 'clubs'), c('8', 'clubs'), c('9', 'clubs')], 'hearts');
    result = scoreHand(state); expect(result.made).toBe(true); expect(result.bonuses).toEqual([20, 0]); expect(result.awarded).toEqual([25, 5]);
  });
  it('gives only strongest team declarations and counts independent blot', () => {
    const state = scoringFixture(); state.announced = [true, true, false, false];
    state.declarations[0] = getDeclarations([c('7', 'clubs'), c('8', 'clubs'), c('9', 'clubs')], 'hearts');
    state.declarations[1] = getDeclarations([c('8', 'spades'), c('9', 'spades'), c('10', 'spades')], 'hearts');
    state.originalHands[0] = [c('K', 'hearts'), c('Q', 'hearts')]; state.blotCalled[0] = true;
    expect(scoreHand(state).bonuses).toEqual([20, 20]);
  });
  it('uses suit and Boy doubling multipliers for the bid component', () => {
    const state = scoringFixture(); state.contract!.doubling = 1;
    expect(scoreHand(state).awarded).toEqual([36, 0]);
    state.contract!.doubling = 2; expect(scoreHand(state).awarded).toEqual([56, 0]);
    state.contract!.trump = 'nt'; state.contract!.bid = 8;
    expect(scoreHand(state).multiplier).toBe(5); expect(scoreHand(state).awarded).toEqual([56, 0]);
  });
  it('awards kaput 25 and uses 250 raw for fulfillment; reverse kaput ends match', () => {
    const state = scoringFixture(); state.completedTricks.forEach(trick => trick.winner = 0); state.contract!.bid = 25; state.contract!.kaput = true;
    expect(scoreHand(state).made).toBe(true); expect(scoreHand(state).awarded).toEqual([50, 0]);
    state.completedTricks.forEach(trick => trick.winner = 1);
    const ended = applyAction(state, { type: 'collect' }); expect(ended.winner).toBe(1); expect(ended.phase).toBe('matchEnd');
    state.contract!.bid = 8; state.contract!.kaput = false;
    state.announced[0] = true;
    state.declarations[0] = getDeclarations([c('J', 'clubs'), c('J', 'spades'), c('J', 'diamonds'), c('J', 'hearts')], 'hearts');
    expect(scoreHand(state).made).toBe(false);
    expect(scoreHand(state).awarded).toEqual([0, 53]);
  });
  it('continues a simultaneous target tie; next hand retains scores', () => {
    const state = scoringFixture(); state.scores = [80, 96];
    const ended = applyAction(state, { type: 'collect' }); expect(ended.scores).toEqual([101, 101]); expect(ended.phase).toBe('handEnd');
    const next = applyAction(ended, { type: 'nextHand' }); expect(next.scores).toEqual([101, 101]); expect(next.dealer).toBe(0); expect(next.roundResult).toBeNull();
  });
  it('scores the odd partnership symmetrically and keeps Boy bid multipliers separate', () => {
    const state = scoringFixture(); state.completedTricks.forEach(trick => trick.winner = (1 - trick.winner) as Seat); state.contract!.seat = 1;
    expect(scoreHand(state).rawPoints).toEqual([50, 112]); expect(scoreHand(state).awarded).toEqual([5, 21]);
    state.contract!.trump = 'nt'; state.contract!.bid = 8;
    expect(scoreHand(state).awarded).toEqual([6, 26]);
  });
  it('keeps own potential declarations visible and opponents hidden until first trick completes', () => {
    const state = scoringFixture(); state.completedTricks = []; state.trick = []; state.phase = 'play';
    state.declarations[0] = getDeclarations([c('7', 'clubs'), c('8', 'clubs'), c('9', 'clubs')], 'hearts');
    state.declarations[1] = getDeclarations([c('8', 'spades'), c('9', 'spades'), c('10', 'spades')], 'hearts');
    state.announced[1] = true;
    const before = getObservation(state, 0); expect(before.publicDeclarations[0]).toHaveLength(1); expect(before.publicDeclarations[1]).toEqual([]);
    before.publicDeclarations[0][0].cards[0].rank = 'A'; expect(state.declarations[0][0].cards[0].rank).toBe('7');
    state.completedTricks = scoringFixture().completedTricks.slice(0, 1);
    expect(getObservation(state, 0).publicDeclarations[1]).toHaveLength(1);
    state.announced[1] = false; expect(getObservation(state, 0).publicDeclarations[1]).toEqual([]);
  });
});
describe('seeded complete hands', () => {
  it('conserves every card, allows only legal moves, pauses every trick, and scores 162 raw', () => {
    for (let seed = 1; seed <= 24; seed++) {
      let state = createGame(seed); let steps = 0; let pauses = 0;
      while (!['handEnd', 'matchEnd'].includes(state.phase) && steps++ < 800) {
        const cards = physicalCards(state); expect(cards).toHaveLength(32); expect(new Set(cards.map(card => card.id)).size).toBe(32);
        const observation = getObservation(state, state.turn);
        const action = chooseBotAction(observation, 'intermediate', seed + steps);
        if (action.type === 'play') expect(legalCards(state.hands[state.turn], state.trick, state.contract!.trump, state.turn).some(card => card.id === action.cardId)).toBe(true);
        if (state.phase === 'trickEnd') { pauses++; expect(state.trick).toHaveLength(4); }
        const previous = JSON.stringify(state); const oldState = state;
        state = applyAction(state, action); expect(JSON.stringify(oldState)).toBe(previous);
      }
      expect(steps).toBeLessThan(800); expect(pauses).toBe(8); expect(state.completedTricks).toHaveLength(8);
      expect(state.roundResult!.rawPoints.reduce((a, b) => a + b, 0)).toBe(162); expect(state.hands.flat()).toHaveLength(0);
      expect(state.roundResult!.awarded.every(Number.isInteger)).toBe(true);
    }
  });
});
