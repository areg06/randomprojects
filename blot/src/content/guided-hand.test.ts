import { describe, expect, it } from 'vitest';
import { applyAction, cardPoints, getObservation, legalCards, makeCard, scoreHand, trickWinner } from '../game/engine';
import { recommendCard } from '../game/ai';
import type { Card, Play } from '../game/types';
import { parseGame } from '../store';
import { advanceGuidedGame, canAnnounceGuided, choiceExplanation, createGuidedGame, guidedFinished, guidedMessage, humanRule, nextGuidedAction } from './guided-hand';

function beginPlay() {
  let g = createGuidedGame();
  for (let i = 0; i < 5; i++) g = advanceGuidedGame(g).game;
  return g;
}
function finish(policy: 'first' | 'last' | 'recommended', announce = true) {
  let g = createGuidedGame();
  const phases = new Set<string>();
  const states = [g];
  let steps = 0;
  while (!guidedFinished(g)) {
    phases.add(g.phase);
    if (++steps > 80) throw new Error('The guided deal did not finish');
    if (announce && canAnnounceGuided(g)) g = applyAction(g, { type: 'announce' });
    else if (g.phase === 'play' && g.turn === 0) {
      const legal = legalCards(g.hands[0], g.trick, g.contract!.trump, 0);
      const card = policy === 'recommended' ? recommendCard(getObservation(g, 0)).card : policy === 'first' ? legal[0] : legal.at(-1)!;
      g = advanceGuidedGame(g, card.id).game;
    } else g = advanceGuidedGame(g).game;
    states.push(g);
  }
  return { game: g, states, phases };
}
const c = (rank: Card['rank'], suit: Card['suit']) => makeCard(rank, suit);
function situation(hand: Card[], trick: Play[]) {
  return { ...beginPlay(), hands: [hand, [], [], []], trick, turn: 0 as const };
}

describe('the guided first deal', () => {
  it('deals a stable 32-card training example with a genuine strong heart hand', () => {
    const game = createGuidedGame();
    expect(game.hands.map(h => h.length)).toEqual([8, 8, 8, 8]);
    expect(new Set(game.hands.flat().map(card => card.id)).size).toBe(32);
    for (const rank of ['J', '9', 'A', '10']) expect(game.hands[0].some(card => card.suit === 'hearts' && card.rank === rank)).toBe(true);
    expect(game.advancedOnly).toBe(false);
    expect(game).toEqual(createGuidedGame());
  });

  it('shows an eight-heart bid and exactly four passes before any card is played', () => {
    let game = createGuidedGame();
    expect(nextGuidedAction(game)).toEqual({ type: 'bid', bid: 8, trump: 'hearts' });
    game = advanceGuidedGame(game).game;
    for (let passes = 0; passes < 4; passes++) {
      expect(game.phase).toBe('auction');
      expect(game.hands.flat()).toHaveLength(32);
      expect(nextGuidedAction(game)).toEqual({ type: 'pass' });
      game = advanceGuidedGame(game).game;
    }
    expect(game.phase).toBe('play');
    expect(game.turn).toBe(0);
    expect(game.contract).toMatchObject({ bid: 8, trump: 'hearts', seat: 0, doubling: 0 });
    expect(game.auction).toHaveLength(5);
  });

  it.each(['first', 'last', 'recommended'] as const)('finishes eight real tricks using %s legal human decisions', policy => {
    const { game, states, phases } = finish(policy);
    expect(game.completedTricks).toHaveLength(8);
    expect(game.hands.flat()).toHaveLength(0);
    expect(game.roundResult).toEqual(scoreHand(game));
    expect(game.roundResult!.rawPoints[0] + game.roundResult!.rawPoints[1]).toBe(162);
    expect(new Set(game.completedTricks.flatMap(t => t.plays.map(p => p.card.id))).size).toBe(32);
    expect(phases).toEqual(new Set(['auction', 'play', 'trickEnd']));
    expect(states.every(state => parseGame(JSON.parse(JSON.stringify(state))) !== null)).toBe(true);
    expect(guidedMessage(game).title).toContain('ամբողջ բաժանում');
  });

  it('advances non-human play by one action instead of hiding a complete trick', () => {
    let game = beginPlay();
    game = advanceGuidedGame(game, game.hands[0][0].id).game;
    expect(game.turn).toBe(1);
    const before = structuredClone(game);
    const { game: after, action, explanation } = advanceGuidedGame(game);
    expect(game).toEqual(before);
    if (action.type === 'play') {
      expect(after.hands.flat()).toHaveLength(before.hands.flat().length - 1);
      expect(after.trick).toHaveLength(before.trick.length + 1);
    } else {
      expect(action.type).toBe('announce');
      expect(after.hands.flat()).toHaveLength(before.hands.flat().length);
      expect(after.trick).toEqual(before.trick);
    }
    expect(explanation).toMatch(/[Ա-Ֆա-ֆ]/);
  });

  it('lets a learner announce the real terz before the first card, or omit it', () => {
    const game = beginPlay();
    expect(canAnnounceGuided(game)).toBe(true);
    expect(game.declarations[0][0].points).toBe(20);
    const declared = applyAction(game, { type: 'announce' });
    expect(canAnnounceGuided(declared)).toBe(false);
    const skipped = advanceGuidedGame(game, game.hands[0][0].id).game;
    expect(canAnnounceGuided(skipped)).toBe(false);
    expect(skipped.announced[0]).toBe(false);
    expect(finish('first', false).game.roundResult!.bonuses[0]).toBe(0);
  });

  it('rejects illegal choices without mutating the current teaching position', () => {
    const game = situation([c('7', 'clubs'), c('J', 'hearts')], [{ seat: 3, card: c('A', 'clubs') }]);
    const before = structuredClone(game);
    expect(choiceExplanation(game, game.hands[0][1]).legal).toBe(false);
    expect(() => advanceGuidedGame(game, game.hands[0][1].id)).toThrow();
    expect(game).toEqual(before);
  });

  it('previews the actual winner and card points while allowing multiple legal choices', () => {
    const game = situation([c('A', 'clubs'), c('7', 'clubs')], [{ seat: 3, card: c('10', 'clubs') }]);
    const strong = choiceExplanation(game, game.hands[0][0]);
    expect(strong.legal).toBe(true);
    expect(strong.text).toContain('դու առաջ ես անցնում');
    expect(strong.text).toContain(String(cardPoints(game.hands[0][0], 'hearts')));
    const weak = choiceExplanation(game, game.hands[0][1]);
    expect(weak.legal).toBe(true);
    expect(weak.text).toContain('Մրցակիցը շարունակում է տանել');
    expect(trickWinner([...game.trick, { seat: 0, card: game.hands[0][0] }], 'hearts')).toBe(0);
  });

  it('teaches follow-trump, mandatory undertrump and partner exemptions accurately', () => {
    const trumpLead = situation([c('7', 'hearts'), c('A', 'clubs')], [{ seat: 3, card: c('J', 'hearts') }]);
    expect(humanRule(trumpLead)).toContain('Պետք է դնես քո ունեցած կոզրերից մեկը');
    expect(humanRule(trumpLead)).not.toContain('Կոզիր խաղալ դեռ իրավունք չունես');
    const undertrump = situation([c('7', 'hearts'), c('A', 'clubs')], [{ seat: 2, card: c('A', 'diamonds') }, { seat: 3, card: c('J', 'hearts') }]);
    expect(humanRule(undertrump)).toContain('թեկուզ ցածրը');
    const partner = situation([c('7', 'hearts'), c('A', 'clubs')], [{ seat: 1, card: c('7', 'diamonds') }, { seat: 2, card: c('A', 'diamonds') }, { seat: 3, card: c('8', 'diamonds') }]);
    expect(humanRule(partner)).toContain('չախելը պարտադիր չէ');
  });

  it('does not open another hand or fabricate a next action after the result', () => {
    const { game } = finish('first');
    expect(() => advanceGuidedGame(game)).toThrow('բաժանումն ավարտված');
  });
});
