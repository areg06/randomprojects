import { describe, expect, it } from 'vitest';
import { CHAPTERS, GLOSSARY, LESSONS } from './curriculum';
import { PUZZLES } from './puzzles';
import { cardPoints, cardStrength, legalCards, trickWinner } from '../game/engine';
import { RANKS, SUITS, nextSeat } from '../game/types';

const exercises = [...LESSONS.flatMap(lesson => lesson.exercises), ...PUZZLES];

describe('authored Armenian curriculum', () => {
  it('provides a complete progression with exercises and checkpoints at every stage', () => {
    expect(CHAPTERS).toHaveLength(6);
    expect(LESSONS).toHaveLength(24);
    expect(CHAPTERS.every(chapter => chapter.lessons.length === 4)).toBe(true);
    expect(LESSONS.every(lesson => lesson.exercises.length === 2 && lesson.checkpoint.length === 3)).toBe(true);
    expect(PUZZLES).toHaveLength(12);
    expect(GLOSSARY).toHaveLength(24);
    for (const lesson of LESSONS) {
      expect(lesson.paragraphs.length).toBeGreaterThanOrEqual(2);
      expect(lesson.example.cards.length).toBeGreaterThan(0);
      for (const text of [lesson.title, lesson.objective, lesson.takeaway, ...lesson.paragraphs]) {
        expect(text, lesson.id).toMatch(/[Ա-Ֆա-ֆև]/u);
      }
    }
  });

  it('uses unique persistent identifiers and valid answer choices', () => {
    const ids = [
      ...CHAPTERS.map(chapter => chapter.id), ...LESSONS.map(lesson => lesson.id),
      ...exercises.map(exercise => exercise.id),
      ...LESSONS.flatMap(lesson => lesson.checkpoint.map(question => question.id)),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const question of LESSONS.flatMap(lesson => lesson.checkpoint)) {
      expect(question.options, question.id).toHaveLength(3);
      expect(new Set(question.options).size, question.id).toBe(3);
      expect(question.correctIndex, question.id).toBeGreaterThanOrEqual(0);
      expect(question.correctIndex, question.id).toBeLessThan(question.options.length);
      expect(question.explanation, question.id).toMatch(/[Ա-Ֆա-ֆև]/u);
    }
  });

  it('contains physically possible cards and correctly ordered partial tricks', () => {
    for (const exercise of exercises) {
      const cards = [...exercise.hand, ...exercise.trick.map(play => play.card)];
      expect(new Set(cards.map(card => card.id)).size, exercise.id).toBe(cards.length);
      expect(exercise.hand.length, exercise.id).toBeLessThanOrEqual(8);
      expect(exercise.trick.length, exercise.id).toBeLessThan(4);
      for (const card of cards) {
        expect(SUITS, exercise.id).toContain(card.suit);
        expect(RANKS, exercise.id).toContain(card.rank);
        expect(card.id, exercise.id).toBe(`${card.suit}-${card.rank}`);
      }
      exercise.trick.forEach((play, i) => {
        expect(play.seat, exercise.id).not.toBe(exercise.seat);
        const following = exercise.trick[i + 1]?.seat ?? exercise.seat;
        expect(nextSeat(play.seat), exercise.id).toBe(following);
      });
    }
  });

  it.each(exercises.map(exercise => [exercise.id, exercise] as const))('%s accepts only legal cards in the stated position', (_id, exercise) => {
    const legal = legalCards(exercise.hand, exercise.trick, exercise.trump, exercise.seat).map(card => card.id);
    expect(exercise.acceptedIds.length).toBeGreaterThan(0);
    expect(new Set(exercise.acceptedIds).size).toBe(exercise.acceptedIds.length);
    for (const id of exercise.acceptedIds) expect(legal).toContain(id);
  });

  it('agrees with the engine on introductory strength and point-value decisions', () => {
    for (const id of ['l04-practice-1', 'l04-practice-2']) {
      const exercise = exercises.find(item => item.id === id)!;
      const chosen = exercise.hand.find(card => card.id === exercise.acceptedIds[0])!;
      expect(cardPoints(chosen, exercise.trump)).toBe(Math.max(...exercise.hand.map(card => cardPoints(card, exercise.trump))));
    }
    for (const id of ['l05-practice-1', 'l05-practice-2']) {
      const exercise = exercises.find(item => item.id === id)!;
      const chosen = exercise.hand.find(card => card.id === exercise.acceptedIds[0])!;
      expect(cardStrength(chosen, exercise.trump)).toBe(Math.max(...exercise.hand.map(card => cardStrength(card, exercise.trump))));
    }
  });

  it('makes each promised last-seat winning action actually win the visible trick', () => {
    for (const id of ['challenge-overtrump', 'challenge-cheapest-winner', 'challenge-cut-cheaply', 'l16-practice-1', 'l16-practice-2', 'l21-practice-2']) {
      const exercise = exercises.find(item => item.id === id)!;
      for (const id of exercise.acceptedIds) {
        const card = exercise.hand.find(item => item.id === id)!;
        expect(trickWinner([...exercise.trick, { seat: exercise.seat, card }], exercise.trump), exercise.id).toBe(exercise.seat);
      }
    }
  });

  it('teaches mandatory undertrumping and the partner exception using the same rules as the table', () => {
    const undertrump = PUZZLES.find(item => item.id === 'challenge-undertrump')!;
    expect(legalCards(undertrump.hand, undertrump.trick, undertrump.trump, undertrump.seat).map(card => card.id)).toEqual(undertrump.acceptedIds);
    const partner = exercises.find(item => item.id === 'l07-practice-2')!;
    expect(legalCards(partner.hand, partner.trick, partner.trump, partner.seat)).toHaveLength(partner.hand.length);
    expect(partner.acceptedIds).toHaveLength(partner.hand.length);
  });
});
