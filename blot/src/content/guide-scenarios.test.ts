import { describe, expect, it } from 'vitest';
import { cardPoints, legalCards, trickWinner } from '../game/engine';
import { nextSeat } from '../game/types';
import { GUIDE_SCENARIOS, TRICK_STORIES, decisionPath, explainIllegalCard, storyPoints } from './guide-scenarios';

const legalExpected: Record<string, string[]> = {
  follow: ['clubs-8'], overtrump: ['hearts-J'], partner: ['diamonds-10', 'hearts-7', 'spades-A'],
  undertrump: ['hearts-7'], boy: ['hearts-7', 'clubs-A', 'spades-J'],
  'lower-trump': ['hearts-7', 'hearts-8'], 'raise-cut': ['hearts-9'],
  discard: ['diamonds-A', 'spades-J', 'clubs-7'], lead: ['hearts-J', 'clubs-A', 'spades-7'],
};
const answersExpected: Record<string, string[]> = {
  follow: ['Այո', 'Ոչ'], overtrump: ['Այո', 'Այո', 'Այո'], partner: ['Ոչ', 'Այո'],
  undertrump: ['Ոչ', 'Ոչ', 'Այո', 'Ոչ'], boy: ['Ոչ', 'Այո'],
  'lower-trump': ['Այո', 'Այո', 'Ոչ'], 'raise-cut': ['Ոչ', 'Ոչ', 'Այո', 'Այո'],
  discard: ['Ոչ', 'Ոչ', 'Ոչ'], lead: ['Այո'],
};

describe('visual decision-map scenarios', () => {
  it('keeps every example physically possible and stops immediately before the learner', () => {
    expect(new Set(GUIDE_SCENARIOS.map(scenario => scenario.id)).size).toBe(9);
    for (const scenario of GUIDE_SCENARIOS) {
      const cards = [...scenario.hand, ...scenario.trick.map(play => play.card)];
      expect(new Set(cards.map(card => card.id)).size, scenario.id).toBe(cards.length);
      expect(scenario.hand.length, scenario.id).toBeGreaterThan(0);
      expect(scenario.trick.every(play => play.seat !== 0), scenario.id).toBe(true);
      for (let i = 1; i < scenario.trick.length; i++) expect(scenario.trick[i].seat, scenario.id).toBe(nextSeat(scenario.trick[i - 1].seat));
      if (scenario.trick.length) expect(nextSeat(scenario.trick.at(-1)!.seat), scenario.id).toBe(0);
      expect(scenario.explanation, scenario.id).toMatch(/[Ա-Ֆա-ֆև]/u);
    }
  });
  for (const scenario of GUIDE_SCENARIOS) {
    it(`teaches the actual allowed cards and decision branches for ${scenario.id}`, () => {
      expect(legalCards(scenario.hand, scenario.trick, scenario.trump, 0).map(card => card.id).sort()).toEqual([...legalExpected[scenario.id]].sort());
      expect(decisionPath(scenario).map(step => step.answer)).toEqual(answersExpected[scenario.id]);
      for (const card of scenario.hand) {
        if (legalExpected[scenario.id].includes(card.id)) expect(explainIllegalCard(scenario, card)).toBeNull();
        else expect(explainIllegalCard(scenario, card)).toMatch(/[Ա-Ֆա-ֆև]/u);
      }
    });
  }
});

describe('one-card-at-a-time trick stories', () => {
  const prefixes = [[0, 0, 0, 3], [0, 1, 2, 2], [0, 1, 2, 3]];
  const totals = [15, 45, 32];
  TRICK_STORIES.forEach((story, index) => {
    it(`keeps narrative, winning seat and raw points consistent for ${story.id}`, () => {
      expect(story.plays).toHaveLength(4);
      expect(story.captions).toHaveLength(4);
      expect(new Set(story.plays.map(play => play.card.id)).size).toBe(4);
      expect(storyPoints(story, 0)).toBe(0);
      for (let count = 1; count <= 4; count++) {
        expect(story.plays[count - 1].seat).toBe(count - 1);
        expect(trickWinner(story.plays.slice(0, count), story.trump)).toBe(prefixes[index][count - 1]);
        expect(storyPoints(story, count)).toBe(story.plays.slice(0, count).reduce((sum, play) => sum + cardPoints(play.card, story.trump), 0));
        expect(story.captions[count - 1]).toMatch(/[Ա-Ֆա-ֆև]/u);
      }
      expect(storyPoints(story, 4)).toBe(totals[index]);
    });
  });
});
