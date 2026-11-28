import { describe, expect, it } from 'vitest';
import { LESSONS } from './curriculum';
import { LESSON_SUPPORT } from './lesson-support';

describe('plain-language lesson clarifiers', () => {
  it('provides concise Armenian support for every lesson without orphaned IDs', () => {
    expect(Object.keys(LESSON_SUPPORT).sort()).toEqual(LESSONS.map(lesson => lesson.id).sort());
    for (const lesson of LESSONS) {
      const support = LESSON_SUPPORT[lesson.id];
      for (const text of [support.misconception, support.think]) {
        expect(text, lesson.id).toMatch(/[Ա-Ֆա-ֆև]/u);
        expect(text.trim().length, lesson.id).toBeGreaterThan(30);
        expect(text.length, lesson.id).toBeLessThan(450);
      }
      expect(support.misconception, lesson.id).not.toBe(support.think);
      expect(support.terms.length, lesson.id).toBeGreaterThanOrEqual(2);
      expect(new Set(support.terms.map(item => item.term)).size, lesson.id).toBe(support.terms.length);
      for (const item of support.terms) {
        expect(item.term, lesson.id).toMatch(/[Ա-Ֆա-ֆև]/u);
        expect(item.definition.length, `${lesson.id}: ${item.term}`).toBeGreaterThan(30);
        expect(item.definition.length, `${lesson.id}: ${item.term}`).toBeLessThan(450);
      }
    }
  });

  it('clarifies the misleading concepts that most often block beginners', () => {
    expect(LESSON_SUPPORT.l01.misconception).toContain('ընդհանուր');
    expect(LESSON_SUPPORT.l03.misconception).toContain('չորս');
    expect(LESSON_SUPPORT.l04.misconception).toContain('Ուժեղ թուղթը');
    expect(LESSON_SUPPORT.l06.misconception).toContain('հետևել բացված մաստին');
    expect(LESSON_SUPPORT.l07.misconception).toContain('ցածր կոզիրն էլ է պարտադիր');
    expect(LESSON_SUPPORT.l09.misconception).toContain('80');
    expect(LESSON_SUPPORT.l12.misconception).toContain('ընդհանուր հաշվի');
    expect(LESSON_SUPPORT.l20.misconception).toContain('ոչ մի մաստ');
    expect(LESSON_SUPPORT.l22.misconception).toContain('հայտնի տեղեկությամբ');
  });
});
