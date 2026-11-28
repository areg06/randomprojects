import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, getObservation } from './game/engine';
import { chooseBotAction } from './game/ai';
import { emptyProgress, parseGame, parseProgress, readGame, readProgress, saveGame } from './store';
import type { GameState } from './game/types';

afterEach(() => vi.unstubAllGlobals());
function throughPlay(seed = 18) {
  let state = createGame(seed); state = applyAction(state, { type: 'bid', bid: 8, trump: 'hearts' });
  for (let i = 0; i < 4; i++) state = applyAction(state, { type: 'pass' }); return state;
}
describe('progress sanitation', () => {
  it('defaults incompatible versions and malformed outer values safely', () => {
    for (const value of [null, [], '', 10, { version: 2 }, { version: 1, lessons: [], puzzles: false, attempts: 'bad', matches: NaN }]) expect(parseProgress(value)).toEqual(emptyProgress());
  });
  it('salvages valid nested records and drops malformed entries', () => {
    const result = parseProgress({ version: 1,
      lessons: { l01: { completed: true, checkpoint: 3, firstScore: 2, exercises: ['e1', false, 'e1', 'e2'] }, bad: { completed: true, checkpoint: '3', firstScore: 1, exercises: [] } },
      puzzles: { p1: { solved: true, assisted: false }, p2: null, p3: { solved: 'yes', assisted: false } },
      attempts: [{ correct: true, assisted: false, skill: 'Հաշվարկ', at: 5 }, null, { correct: true, skill: 'Հաշվարկ', at: 6 }, { correct: false, assisted: true, skill: 3, at: 7 }],
      matches: 4, advancedMatches: 10, recordedMatches: ['match-a', null, 'match-a', 'match-b'], lastLesson: 'l01',
      settings: { difficulty: 'impossible', target: 102, reducedMotion: 'false' },
    });
    expect(result.lessons).toEqual({ l01: { completed: true, checkpoint: 3, firstScore: 2, exercises: ['e1', 'e2'] } });
    expect(result.puzzles).toEqual({ p1: { solved: true, assisted: false } }); expect(result.attempts).toHaveLength(1);
    expect(result.matches).toBe(4); expect(result.advancedMatches).toBe(4); expect(result.recordedMatches).toEqual(['match-a', 'match-b']);
    expect(result.settings).toEqual(emptyProgress().settings); expect(result.lastLesson).toBe('l01');
  });
  it('retains the most recent600 valid attempts and rejects dangerous dictionary keys', () => {
    const result = parseProgress(JSON.parse(JSON.stringify({ version: 1, lessons: { ['__proto__']: { completed: true, checkpoint: 3, firstScore: 3, exercises: [] } }, attempts: Array.from({ length: 610 }, (_, at) => ({ correct: true, assisted: false, skill: 'Գույն', at })) })));
    expect(result.attempts).toHaveLength(600); expect(result.attempts[0].at).toBe(10); expect(Object.keys(result.lessons)).toEqual([]);
    expect({}).not.toHaveProperty('completed');
  });
  it('falls back when storage is corrupt or denied', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{bad json', setItem: () => { throw new Error('denied'); } });
    expect(readProgress()).toEqual(emptyProgress()); expect(readGame()).toBeNull(); expect(saveGame(createGame(1))).toBe(false);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); } }); expect(readProgress()).toEqual(emptyProgress()); expect(readGame()).toBeNull();
  });
});
describe('saved match validation', () => {
  it('round-trips every real phase, trick pause and result while preserving metadata', () => {
    for (const seed of [18, 61, 93]) {
      let state = createGame(seed); state.matchId = `match-${seed}`; state.advancedOnly = true;
      let steps = 0; const phases = new Set<string>();
      while (steps++ < 200) {
        phases.add(state.phase); const restored = parseGame(JSON.parse(JSON.stringify(state)));
        expect(restored, `${seed} step${steps} ${state.phase}`).toEqual(state);
        if (state.phase === 'handEnd' || state.phase === 'matchEnd') break;
        state = applyAction(state, chooseBotAction(getObservation(state, state.turn), 'intermediate', seed + steps));
      }
      expect(steps).toBeLessThan(200); expect(phases.has('trickEnd')).toBe(true); expect(state.roundResult).not.toBeNull();
      if (state.phase === 'handEnd') { state = applyAction(state, { type: 'nextHand' }); expect(state.matchId).toBe(`match-${seed}`); expect(state.advancedOnly).toBe(true); expect(parseGame(state)).toEqual(state); }
    }
  });
  it('accepts legacy metadata conservatively and preserves IDs through passed-out deals', () => {
    const legacy = parseGame(createGame(2)); expect(legacy).not.toBeNull(); expect(legacy!.advancedOnly).toBe(false); expect(legacy!.matchId).toBeUndefined();
    let state = createGame(4); state.matchId = 'persistent-match'; state.advancedOnly = false;
    for (let i = 0; i < 4; i++) state = applyAction(state, { type: 'pass' });
    expect(state.matchId).toBe('persistent-match'); expect(state.advancedOnly).toBe(false); expect(parseGame(state)).toEqual(state);
  });
  it('rejects invalid scalar values, missing contracts and short seat arrays', () => {
    const good = throughPlay();
    for (const patch of [{ turn: -1 }, { turn: 4 }, { dealer: 8 }, { seed: NaN }, { seed: Infinity }, { target: 100 }, { phase: 'oops' }, { contract: null }, { handNo: 0 }, { passes: 4 }, { scores: [0] }, { scores: [0, '1'] }, { announced: [] }, { declarations: [] }, { blotCalled: [] }, { advancedOnly: 'yes' }, { matchId: 22 }, { decisions: null }]) expect(parseGame({ ...good, ...patch }), JSON.stringify(patch)).toBeNull();
  });
  it('rejects duplicate, missing, mismatched-ID and wrong-owner cards', () => {
    const base = createGame(5);
    const cases: GameState[] = [];
    let bad = structuredClone(base); bad.hands[0][0] = bad.hands[0][1]; cases.push(bad);
    bad = structuredClone(base); bad.originalHands[0][0] = bad.originalHands[1][0]; cases.push(bad);
    bad = structuredClone(base); bad.hands[0].pop(); cases.push(bad);
    bad = structuredClone(base); bad.hands[0][0].id = 'hearts-not-a-card'; cases.push(bad);
    bad = structuredClone(base); [bad.hands[0][0], bad.hands[1][0]] = [bad.hands[1][0], bad.hands[0][0]]; cases.push(bad);
    cases.forEach(value => expect(parseGame(value)).toBeNull());
  });
  it('validates kontra response state and rejects forged declaration/review records', () => {
    let state = createGame(9); state = applyAction(state, { type: 'bid', bid: 8, trump: 'nt' }); state = applyAction(state, { type: 'kontra' });
    expect(parseGame(state)).not.toBeNull(); expect(parseGame({ ...state, turn: 2 })).toBeNull();
    state = applyAction(state, { type: 'accept' }); expect(parseGame(state)).not.toBeNull();
    const declaration = structuredClone(state); declaration.declarations[0] = [{ id: 'fake', name: 'fake', cards: state.hands[0].slice(0, 3), points: 9000, kind: 'sequence', top: 'A', trump: false }];
    expect(parseGame(declaration)).toBeNull(); expect(parseGame({ ...state, decisions: [null] })).toBeNull();
  });
  it('allows the intentional trickEnd duplicate while rejecting altered trick history', () => {
    let state = throughPlay();
    while (state.phase !== 'trickEnd') state = applyAction(state, chooseBotAction(getObservation(state, state.turn), 'beginner'));
    expect(parseGame(state)).not.toBeNull();
    const wrongPoints = structuredClone(state); wrongPoints.completedTricks[0].points++; expect(parseGame(wrongPoints)).toBeNull();
    const wrongWinner = structuredClone(state); wrongWinner.completedTricks[0].winner = ((wrongWinner.completedTricks[0].winner + 1) % 4) as 0; expect(parseGame(wrongWinner)).toBeNull();
    const wrongDuplicate = structuredClone(state); wrongDuplicate.trick.reverse(); expect(parseGame(wrongDuplicate)).toBeNull();
  });
});

describe('tutorial progress compatibility', () => {
  it('preserves existing version-one progress without inventing a tutorial entry', () => {
    const prior = emptyProgress();
    prior.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 2, exercises: ['l01-practice-1', 'l01-practice-2'] };
    expect(parseProgress(JSON.parse(JSON.stringify(prior)))).toEqual(prior);
    expect(parseProgress(prior)).not.toHaveProperty('walkthrough');
  });
  it('round-trips the tutorial independently of the current practice match', () => {
    const practice = createGame(1234, 101);
    const game = throughPlay(18);
    const progress = { ...emptyProgress(), walkthrough: { version: 1, game, completed: false } };
    const restored = parseProgress(JSON.parse(JSON.stringify(progress)));
    expect(restored.walkthrough?.game).toEqual(parseGame(game));
    expect(restored.matches).toBe(0);
    expect(practice).toEqual(createGame(1234, 101));
  });
  it('drops corrupt tutorial data while retaining completed lessons', () => {
    const prior = emptyProgress();
    prior.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['a', 'b'] };
    for (const walkthrough of [null, { version: 2, game: createGame(1), completed: false }, { version: 1, game: createGame(1), completed: true }, { version: 1, game: { phase: 'play' }, completed: false }]) {
      const restored = parseProgress({ ...prior, walkthrough });
      expect(restored.lessons).toEqual(prior.lessons);
      expect(restored.walkthrough).toBeUndefined();
    }
  });
});

describe('saved video progress', () => {
  it('keeps old version-one saves unchanged and saves valid video positions', () => {
    expect(parseProgress(emptyProgress())).not.toHaveProperty('video');
    const progress = { ...emptyProgress(), video: { version: 1, time: 123.5, completed: false } };
    expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
    expect(parseProgress({ ...progress, video: { version: 1, time: 542.96, completed: true } }).video?.completed).toBe(true);
  });
  it('drops corrupt video records without losing lesson progress', () => {
    const prior = emptyProgress(); prior.lessons.l01 = { completed: true, checkpoint: 3, firstScore: 3, exercises: ['a', 'b'] };
    for (const video of [null, { version: 2, time: 1, completed: false }, { version: 1, time: -1, completed: false }, { version: 1, time: Infinity, completed: true }, { version: 1, time: 1, completed: 'true' }]) {
      const restored = parseProgress({ ...prior, video });
      expect(restored.video).toBeUndefined(); expect(restored.lessons).toEqual(prior.lessons);
    }
  });
});
