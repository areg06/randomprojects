import { useCallback, useEffect, useState } from 'react';
import { cardPoints, getDeclarations, legalCards, scoreHand, trickWinner } from './game/engine';
import { RANKS, SUITS, nextSeat, teamOf } from './game/types';
import type { Card, Contract, Declaration, Difficulty, GameState, Play, Seat } from './game/types';
export interface Attempt { correct: boolean; assisted: boolean; skill: string; at: number }
export interface Progress {
  version: 1;
  walkthrough?: { version: 1; game: GameState; completed: boolean };
  video?: { version: 1; time: number; completed: boolean };
  lessons: Record<string, { completed: boolean; checkpoint: number; firstScore: number; exercises: string[] }>;
  puzzles: Record<string, { solved: boolean; assisted: boolean }>;
  attempts: Attempt[];
  matches: number; advancedMatches: number; recordedMatches: string[]; lastLesson: string | null;
  settings: { difficulty: Difficulty; target: 101 | 301; reducedMotion: boolean };
}
const KEY = 'blot-school-progress-v1';
const GAME_KEY = 'blot-school-match-v1';
export const emptyProgress = (): Progress => ({ version: 1, lessons: {}, puzzles: {}, attempts: [], matches: 0, advancedMatches: 0, recordedMatches: [], lastLesson: null, settings: { difficulty: 'beginner', target: 301, reducedMotion: false } });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, minimum = 0): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const text = (value: unknown): value is string => typeof value === 'string';
const key = (value: unknown): value is string => text(value) && value.length > 0 && value.length <= 200 && !['__proto__', 'constructor', 'prototype'].includes(value);
const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter(key))] : [];
const seat = (value: unknown): value is Seat => integer(value) && value < 4;
const trump = (value: unknown) => value === 'nt' || SUITS.includes(value as typeof SUITS[number]);
const card = (value: unknown): value is Card => record(value) && SUITS.includes(value.suit as Card['suit']) && RANKS.includes(value.rank as Card['rank']) && value.id === `${value.suit}-${value.rank}`;
const play = (value: unknown): value is Play => record(value) && seat(value.seat) && card(value.card);
const array = <T,>(value: unknown, check: (entry: unknown) => entry is T, length?: number): value is T[] => Array.isArray(value) && (length === undefined || value.length === length) && value.every(check);
const boolean = (value: unknown): value is boolean => typeof value === 'boolean';
const unique = (cards: Card[]) => new Set(cards.map(c => c.id)).size === cards.length;
const sameCards = (a: Card[], b: Card[]) => a.length === b.length && [...a].map(c => c.id).sort().join('|') === [...b].map(c => c.id).sort().join('|');
const samePlays = (a: Play[], b: Play[]) => a.length === b.length && a.every((p, i) => p.seat === b[i].seat && p.card.id === b[i].card.id);

/** Salvage valid learning records independently; corrupt fields never reach the UI. */
export function parseProgress(value: unknown): Progress {
  const base = emptyProgress();
  try {
    if (!record(value) || value.version !== 1) return base;
    if (record(value.lessons)) for (const [id, lesson] of Object.entries(value.lessons)) {
      if (!key(id) || !record(lesson) || !boolean(lesson.completed) || !integer(lesson.checkpoint) || !integer(lesson.firstScore, -1) || !Array.isArray(lesson.exercises)) continue;
      base.lessons[id] = { completed: lesson.completed, checkpoint: lesson.checkpoint, firstScore: lesson.firstScore, exercises: strings(lesson.exercises) };
    }
    if (record(value.puzzles)) for (const [id, puzzle] of Object.entries(value.puzzles)) {
      if (key(id) && record(puzzle) && boolean(puzzle.solved) && boolean(puzzle.assisted)) base.puzzles[id] = { solved: puzzle.solved, assisted: puzzle.assisted };
    }
    if (Array.isArray(value.attempts)) base.attempts = value.attempts.filter((a): a is Attempt => record(a) && boolean(a.correct) && boolean(a.assisted) && key(a.skill) && integer(a.at)).slice(-600).map(a => ({ correct: a.correct, assisted: a.assisted, skill: a.skill, at: a.at }));
    base.matches = integer(value.matches) ? value.matches : 0;
    base.advancedMatches = Math.min(base.matches, integer(value.advancedMatches) ? value.advancedMatches : 0);
    base.recordedMatches = strings(value.recordedMatches);
    base.lastLesson = key(value.lastLesson) ? value.lastLesson : null;
    if (record(value.settings)) {
      base.settings.difficulty = ['beginner', 'intermediate', 'advanced'].includes(value.settings.difficulty as string) ? value.settings.difficulty as Difficulty : 'beginner';
      base.settings.target = value.settings.target === 101 ? 101 : 301;
      base.settings.reducedMotion = value.settings.reducedMotion === true;
    }
    if (record(value.walkthrough) && value.walkthrough.version === 1 && boolean(value.walkthrough.completed)) {
      const game = parseGame(value.walkthrough.game);
      if (game && (!value.walkthrough.completed || game.phase === 'handEnd' || game.phase === 'matchEnd')) base.walkthrough = { version: 1, game, completed: value.walkthrough.completed };
    }
    if (record(value.video) && value.video.version === 1 && typeof value.video.time === 'number' && Number.isFinite(value.video.time) && value.video.time >= 0 && value.video.time <= 86400 && boolean(value.video.completed)) base.video = { version: 1, time: value.video.time, completed: value.video.completed };
    return base;
  } catch { return emptyProgress(); }
}
export function readProgress(): Progress {
  try {
    return parseProgress(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch { return emptyProgress(); }
}
export function useProgress() {
  const [progress, setProgress] = useState<Progress>(readProgress);
  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(progress)); setStorageFailed(false); } catch { setStorageFailed(true); } }, [progress]);
  const update = useCallback((fn: (p: Progress) => Progress) => setProgress(p => fn(p)), []);
  return { progress, update, storageFailed };
}
function validContract(value: unknown): value is Contract {
  return record(value) && integer(value.bid, 8) && trump(value.trump) && seat(value.seat) && [0, 1, 2].includes(value.doubling as number) && boolean(value.kaput) && (!value.kaput || value.bid >= 25);
}
function validDeclaration(value: unknown): value is Declaration {
  return record(value) && key(value.id) && text(value.name) && array(value.cards, card) && value.cards.length >= 3 && value.cards.length <= 8 && unique(value.cards) && integer(value.points, 1) && ['sequence', 'four'].includes(value.kind as string) && RANKS.includes(value.top as Card['rank']) && boolean(value.trump);
}
/** Validate physical card ownership and replay public actions before restoring a match. */
export function parseGame(value: unknown): GameState | null {
  try {
    const phases = ['auction', 'doubleResponse', 'play', 'trickEnd', 'handEnd', 'matchEnd'];
    if (!record(value) || value.version !== 1 || !phases.includes(value.phase as string) || !seat(value.turn) || !seat(value.dealer) || !integer(value.seed) || !integer(value.handNo, 1) || ![101, 301].includes(value.target as number) || !integer(value.passes) || value.passes > 3 || !text(value.lastAction)) return null;
    if (!array(value.hands, (h): h is Card[] => array(h, card) && h.length <= 8, 4) || !array(value.originalHands, (h): h is Card[] => array(h, card, 8), 4) || !unique(value.originalHands.flat()) || !array(value.scores, (n): n is number => integer(n), 2) || !array(value.announced, boolean, 4) || !array(value.blotCalled, boolean, 4) || !array(value.declarations, (d): d is Declaration[] => array(d, validDeclaration), 4)) return null;
    if (!array(value.trick, play) || value.trick.length > 4 || !Array.isArray(value.completedTricks) || value.completedTricks.length > 8 || !Array.isArray(value.auction) || !Array.isArray(value.decisions) || value.decisions.length > 32 || value.contract !== null && !validContract(value.contract) || value.winner !== null && value.winner !== 0 && value.winner !== 1) return null;
    if (value.matchId !== undefined && !key(value.matchId) || value.advancedOnly !== undefined && !boolean(value.advancedOnly)) return null;
    const g = value as unknown as GameState;
    const ended = g.phase === 'handEnd' || g.phase === 'matchEnd';
    const playing = ['play', 'trickEnd', 'handEnd', 'matchEnd'].includes(g.phase);
    if ((playing || g.phase === 'doubleResponse') && !g.contract) return null;
    if (g.phase === 'auction' && (g.contract?.doubling ?? 0) !== 0 || g.phase === 'doubleResponse' && (g.contract!.doubling !== 1 || g.turn !== g.contract!.seat)) return null;
    if (ended ? g.completedTricks.length !== 8 || g.hands.some(h => h.length) : g.roundResult !== null || g.winner !== null) return null;
    if (g.phase === 'handEnd' && g.winner !== null || g.phase === 'matchEnd' && g.winner === null) return null;
    if (g.phase === 'play' && (g.trick.length > 3 || g.completedTricks.length >= 8) || !playing && (g.trick.length || g.completedTricks.length || g.hands.some(h => h.length !== 8) || g.announced.some(Boolean) || g.blotCalled.some(Boolean))) return null;
    const owner = new Map(g.originalHands.flatMap((hand, ownerSeat) => hand.map(c => [c.id, ownerSeat] as const)));
    for (let ownerSeat = 0; ownerSeat < 4; ownerSeat++) if (g.hands[ownerSeat].some(c => owner.get(c.id) !== ownerSeat)) return null;
    // Replay the auction independently, including the contract-holder response window.
    let auctionTurn = nextSeat(g.dealer); let passes = 0; let auctionPhase: 'auction' | 'doubleResponse' | 'closed' = 'auction'; let contract: Contract | null = null;
    for (const entry of g.auction) {
      if (!record(entry) || !seat(entry.seat) || entry.seat !== auctionTurn || auctionPhase === 'closed') return null;
      if (auctionPhase === 'doubleResponse') {
        if (!['accept', 'rekontra'].includes(entry.kind)) return null;
        if (entry.kind === 'rekontra') contract!.doubling = 2;
        auctionPhase = 'closed'; passes = 0; continue;
      }
      if (entry.kind === 'bid') {
        if (!integer(entry.bid, 8) || !trump(entry.trump) || entry.kaput !== undefined && !boolean(entry.kaput) || entry.kaput && entry.bid < 25 || contract && (entry.bid <= contract.bid || contract.kaput && !entry.kaput)) return null;
        contract = { bid: entry.bid, trump: entry.trump!, seat: entry.seat, doubling: 0, kaput: !!entry.kaput }; passes = 0;
      } else if (entry.kind === 'pass') {
        passes++;
        if (passes === 4) { if (!contract) return null; auctionPhase = 'closed'; passes = 0; }
      } else if (entry.kind === 'kontra' && contract && teamOf(entry.seat) !== teamOf(contract.seat)) {
        contract.doubling = 1; auctionPhase = 'doubleResponse'; auctionTurn = contract.seat; continue;
      } else return null;
      auctionTurn = nextSeat(auctionTurn);
    }
    if (JSON.stringify(contract) !== JSON.stringify(g.contract) || passes !== g.passes || (g.phase === 'auction' ? auctionPhase !== 'auction' || g.turn !== auctionTurn : g.phase === 'doubleResponse' ? auctionPhase !== 'doubleResponse' : auctionPhase !== 'closed')) return null;
    const remaining = structuredClone(g.originalHands);
    let leader = nextSeat(g.dealer);
    for (let index = 0; index < g.completedTricks.length; index++) {
      const trick = g.completedTricks[index];
      if (!record(trick) || !array(trick.plays, play, 4) || !seat(trick.winner) || !integer(trick.points)) return null;
      const prefix: Play[] = [];
      for (let i = 0; i < 4; i++) {
        const p = trick.plays[i]; const expectedSeat = ((leader + i) % 4) as Seat;
        if (p.seat !== expectedSeat || owner.get(p.card.id) !== p.seat || !legalCards(remaining[p.seat], prefix, g.contract!.trump, p.seat).some(c => c.id === p.card.id)) return null;
        remaining[p.seat] = remaining[p.seat].filter(c => c.id !== p.card.id); prefix.push(p);
      }
      if (trickWinner(trick.plays, g.contract!.trump) !== trick.winner || trick.points !== trick.plays.reduce((n, p) => n + cardPoints(p.card, g.contract!.trump), 0) + (index === 7 ? 10 : 0)) return null;
      leader = trick.winner;
    }
    const duplicated = g.phase === 'trickEnd' || ended;
    if (duplicated) {
      if (!g.completedTricks.length || g.trick.length !== 4 || !samePlays(g.trick, g.completedTricks[g.completedTricks.length - 1].plays) || g.turn !== leader) return null;
    } else if (playing) {
      for (let i = 0; i < g.trick.length; i++) {
        const p = g.trick[i];
        if (p.seat !== (leader + i) % 4 || owner.get(p.card.id) !== p.seat || !legalCards(remaining[p.seat], g.trick.slice(0, i), g.contract!.trump, p.seat).some(c => c.id === p.card.id)) return null;
        remaining[p.seat] = remaining[p.seat].filter(c => c.id !== p.card.id);
      }
      if (g.turn !== (leader + g.trick.length) % 4) return null;
    }
    if (remaining.some((hand, ownerSeat) => !sameCards(hand, g.hands[ownerSeat]))) return null;
    for (let ownerSeat = 0; ownerSeat < 4; ownerSeat++) {
      const expected = playing ? getDeclarations(g.originalHands[ownerSeat], g.contract!.trump) : [];
      if (JSON.stringify(expected) !== JSON.stringify(g.declarations[ownerSeat])) return null;
      if (g.blotCalled[ownerSeat] && g.originalHands[ownerSeat].filter(c => c.suit === g.contract?.trump && ['K', 'Q'].includes(c.rank)).length !== 2) return null;
    }
    for (const decision of g.decisions) if (!record(decision) || !seat(decision.seat) || !card(decision.card) || !card(decision.recommended) || owner.get(decision.card.id) !== decision.seat || owner.get(decision.recommended.id) !== decision.seat || !text(decision.reason) || !integer(decision.trickIndex) || decision.trickIndex > 7) return null;
    if (ended) {
      if (JSON.stringify(scoreHand(g)) !== JSON.stringify(g.roundResult) || g.scores.some((n, team) => n < g.roundResult!.awarded[team])) return null;
      const expectedWinner = g.roundResult!.reverseKaput ? 1 - g.roundResult!.declaringTeam : Math.max(...g.scores) >= g.target && g.scores[0] !== g.scores[1] ? g.scores[0] > g.scores[1] ? 0 : 1 : null;
      if (g.winner !== expectedWinner) return null;
    }
    return structuredClone({ ...g, advancedOnly: g.advancedOnly ?? false });
  } catch { return null; }
}
export function readGame(): GameState | null { try { return parseGame(JSON.parse(localStorage.getItem(GAME_KEY) ?? 'null')); } catch { return null; } }
export function saveGame(game: GameState): boolean { try { localStorage.setItem(GAME_KEY, JSON.stringify(game)); return true; } catch { return false; } }
export function clearGame() { try { localStorage.removeItem(GAME_KEY); } catch { /* Memory state still resets. */ } }
export type UpdateProgress = (fn: (p: Progress) => Progress) => void;
