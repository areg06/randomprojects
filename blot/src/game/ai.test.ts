import { describe, expect, it } from 'vitest';
import { chooseBotAction, estimateBid, recommendCard } from './ai';
import { applyAction, createGame, getObservation, legalCards, makeCard } from './engine';
import type { Difficulty } from './types';

function table(seed = 42) {
  let state = createGame(seed); state = applyAction(state, { type: 'bid', bid: 8, trump: 'hearts' });
  for (let i = 0; i < 4; i++) state = applyAction(state, { type: 'pass' }); return state;
}
describe('fair bots and hints', () => {
  it('does not expose closed hands or unshown opponent declarations', () => {
    const state = table(); const observation = getObservation(state, 0);
    expect(observation).not.toHaveProperty('hands'); expect(observation).not.toHaveProperty('originalHands');
    expect(observation.publicDeclarations.slice(1)).toEqual([[], [], []]);
    const changed = structuredClone(state); [changed.hands[1], changed.hands[3]] = [changed.hands[3], changed.hands[1]];
    expect(getObservation(changed, 0)).toEqual(observation);
    expect(recommendCard(getObservation(changed, 0), 'advanced', 9)).toEqual(recommendCard(observation, 'advanced', 9));
  });
  it('returns legal deterministic suggestions at every difficulty', () => {
    for (const difficulty of ['beginner', 'intermediate', 'advanced'] as Difficulty[]) {
      let state = table(72);
      for (let i = 0; i < 14; i++) {
        const observation = getObservation(state, state.turn);
        if (state.phase === 'play') {
          const advice = recommendCard(observation, difficulty, 99);
          expect(legalCards(observation.hand, observation.trick, observation.contract!.trump, observation.seat).map(card => card.id)).toContain(advice.card.id);
          expect(advice.reason.length).toBeGreaterThan(10); expect(recommendCard(observation, difficulty, 99)).toEqual(advice);
        }
        state = applyAction(state, chooseBotAction(observation, difficulty, 99));
      }
    }
  });
  it('derives forced confidence from legal actions, not guessed strength', () => {
    const state = table(); state.hands[0] = [makeCard('7', 'clubs'), makeCard('J', 'hearts')];
    state.turn = 0; state.trick = [{ seat: 3, card: makeCard('A', 'clubs') }];
    const recommendation = recommendCard(getObservation(state, 0), 'advanced');
    expect(recommendation.card.id).toBe('clubs-7'); expect(recommendation.confidence).toBe('forced');
  });
  it('strong trump ownership raises honest own-hand bidding estimates', () => {
    const strong = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'].map(rank => makeCard(rank as 'J', 'hearts'));
    expect(estimateBid(strong, 'hearts')).toBeGreaterThan(estimateBid(strong, 'clubs'));
    const state = createGame(42); const observation = getObservation(state, state.turn);
    expect(chooseBotAction(observation, 'advanced', 3)).toEqual(chooseBotAction(observation, 'advanced', 3));
  });
  it('finishes advanced hands using observations as public constraints accumulate', () => {
    for (const seed of [103, 309, 770]) {
      let state = table(seed); let actions = 0;
      while (!['handEnd', 'matchEnd'].includes(state.phase) && actions++ < 100) {
        const observation = getObservation(state, state.turn);
        state = applyAction(state, chooseBotAction(observation, 'advanced', seed + actions));
      }
      expect(actions).toBeLessThan(100); expect(state.completedTricks).toHaveLength(8);
      expect(state.roundResult!.rawPoints.reduce((a, b) => a + b, 0)).toBe(162);
    }
  });
});
