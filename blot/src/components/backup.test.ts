import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../game/engine';
import { emptyProgress } from '../store';
import { BACKUP_FORMAT, createBackup, parseBackup } from './backup';

const at = '2026-11-28T14:30:00.000Z';
function learnedProgress() {
  const progress = emptyProgress();
  progress.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 2, exercises: ['l01-practice-1', 'l01-practice-2'] };
  progress.puzzles['puzzle-01'] = { solved: true, assisted: false };
  progress.attempts = [{ correct: true, assisted: false, skill: 'Կոզիրի ուժ', at: 1000 }];
  progress.matches = 3; progress.advancedMatches = 1; progress.recordedMatches = ['saved-match'];
  progress.lastLesson = 'l01'; progress.settings.target = 101;
  return progress;
}
function reorder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reorder);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reorder(item)]));
  return value;
}

describe('portable progress backups', () => {
  it('round-trips all progress, settings and the current match through JSON', () => {
    let game = createGame(52, 101);
    game = applyAction(game, { type: 'bid', bid: 8, trump: 'hearts' });
    const backup = createBackup(learnedProgress(), game, at);
    const restored = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(restored).toEqual(backup);
    expect(restored.progress.lessons.l01.firstScore).toBe(2);
    expect(restored.game?.auction[0]).toMatchObject({ kind: 'bid', bid: 8, trump: 'hearts' });
  });
  it('accepts a valid backup independently of object property order', () => {
    const backup = createBackup(learnedProgress(), null, at);
    expect(parseBackup(reorder(backup))).toEqual(backup);
  });
  it('supports a learning-only backup and treats omitted optional game as absent', () => {
    const { game: _game, ...backup } = createBackup(emptyProgress(), null, at);
    expect(parseBackup(backup).game).toBeNull();
  });
  it.each([null, [], {}, { format: BACKUP_FORMAT, version: 2 }, { format: 'other-project', version: 1 }])('rejects unsupported backup envelopes: %j', value => {
    expect(() => parseBackup(value)).toThrow();
  });
  it('rejects an invalid date before an import can be reviewed', () => {
    const backup = { ...createBackup(emptyProgress(), null, at), exportedAt: 'not a date' };
    expect(() => parseBackup(backup)).toThrow('ամսաթիվը');
  });
  it('rejects unsupported progress instead of replacing it with empty defaults', () => {
    const backup = { ...createBackup(emptyProgress(), null, at), progress: { version: 2 } };
    expect(() => parseBackup(backup)).toThrow('տարբերակը');
  });
  it('rejects incomplete progress instead of silently salvaging fields', () => {
    const backup = { ...createBackup(emptyProgress(), null, at), progress: { version: 1, lessons: {} } };
    expect(() => parseBackup(backup)).toThrow('ոչ ամբողջական');
  });
  it('rejects corrupt lesson records even when the storage parser could salvage other lessons', () => {
    const backup = createBackup(learnedProgress(), null, at);
    const value: unknown = { ...backup, progress: { ...backup.progress, lessons: { ...backup.progress.lessons, l02: { completed: 'true', checkpoint: 3 } } } };
    expect(() => parseBackup(value)).toThrow('ոչ ամբողջական');
  });
  it('rejects unsafe or silently clamped counts', () => {
    const backup = createBackup(learnedProgress(), null, at);
    expect(() => parseBackup({ ...backup, progress: { ...backup.progress, advancedMatches: 20 } })).toThrow();
    expect(() => parseBackup({ ...backup, progress: { ...backup.progress, matches: -1 } })).toThrow();
  });
  it('rejects a corrupt match rather than dropping it and erasing the saved game', () => {
    const backup = createBackup(emptyProgress(), createGame(84, 301), at);
    backup.game!.hands[0][0] = backup.game!.hands[1][0];
    expect(() => parseBackup(backup)).toThrow('խաղի տվյալները');
  });
  it('does not mutate the input while validating the backup', () => {
    const backup = createBackup(learnedProgress(), createGame(4, 101), at);
    const snapshot = JSON.stringify(backup);
    const parsed = parseBackup(backup);
    parsed.progress.lessons.l01.exercises.push('local-only');
    parsed.game!.hands[0].pop();
    expect(JSON.stringify(backup)).toBe(snapshot);
  });
});

describe('tutorial backup compatibility', () => {
  it('still accepts old version-one backups with no tutorial state', () => {
    const oldBackup = { format: BACKUP_FORMAT, version: 1, exportedAt: at, progress: learnedProgress(), game: null };
    expect(parseBackup(JSON.parse(JSON.stringify(oldBackup))).progress).not.toHaveProperty('walkthrough');
  });
  it('backs up the tutorial and practice match as independent games', () => {
    const progress = learnedProgress();
    progress.walkthrough = { version: 1, game: { ...createGame(31), advancedOnly: false }, completed: false };
    const backup = createBackup(progress, createGame(42, 101), at);
    const restored = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(restored.progress.walkthrough?.game.seed).toBe(31);
    expect(restored.game?.seed).toBe(42);
    expect(restored.progress.lessons.l01.completed).toBe(true);
  });
  it('rejects a damaged embedded tutorial before replacing any progress', () => {
    const backup = createBackup(learnedProgress(), null, at);
    expect(() => parseBackup({ ...backup, progress: { ...backup.progress, walkthrough: { version: 1, game: null, completed: true } } })).toThrow();
  });
});

describe('video progress backups', () => {
  it('includes the video position while retaining the current practice match', () => {
    const progress = learnedProgress(); progress.video = { version: 1, time: 83.25, completed: false };
    const backup = parseBackup(JSON.parse(JSON.stringify(createBackup(progress, createGame(42), at))));
    expect(backup.progress.video).toEqual(progress.video);
    expect(backup.game?.seed).toBe(42); expect(backup.progress.lessons.l01.completed).toBe(true);
  });
  it('rejects invalid video state before importing the rest of the progress', () => {
    const backup = createBackup(learnedProgress(), null, at);
    expect(() => parseBackup({ ...backup, progress: { ...backup.progress, video: { version: 1, time: -9, completed: false } } })).toThrow();
  });
});
