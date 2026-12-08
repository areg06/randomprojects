import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyAction, botAction, createGame, deriveSpeech, viewFor } from './blot-engine.mjs';

const fresh = (target = 0) => createGame({ rng: () => 0.23, target });

function finishRound(state) {
  let actions = 0;
  while (state.turn !== null && actions++ < 300) applyAction(state, state.turn, botAction(state));
  assert.ok(actions < 300);
}

describe('shared Blot table', () => {
  it('exposes only the requesting seat, keeps evaluations private, and rejects invalid moves atomically', () => {
    const state = fresh();
    const before = structuredClone(state);
    const view = viewFor(state, 1);
    assert.equal(view.hand.length, 8);
    assert.deepEqual(view.legalActions, []);
    assert.equal(view.review, null);
    for (const key of ['hands', 'originalHands', 'core', 'records', 'seed']) assert.ok(!(key in view));
    const serialized = JSON.stringify(view);
    for (const card of viewFor(state, 2).hand) assert.ok(!serialized.includes(`"id":"${card.id}"`));
    assert.throws(() => applyAction(state, 1, { type: 'pass' }));
    assert.throws(() => applyAction(state, 0, { type: 'bid', suit: 'H', amount: 7 }));
    assert.deepEqual(state, before);
  });

  it('redeals after four opening passes and returns multiple rounds in a finished match', () => {
    const state = fresh();
    for (let count = 0; count < 4; count++) applyAction(state, state.turn, { type: 'pass' });
    const next = viewFor(state, 0);
    assert.equal(next.round, 2);
    assert.equal(next.dealer, 0);
    assert.deepEqual(next.bids, []);
    assert.deepEqual(next.speech, []);
    finishRound(state);
    const result = viewFor(state, 0);
    assert.equal(result.phase, 'finished');
    assert.equal(result.roundResult.points.reduce((sum, value) => sum + value), 162);
    assert.equal(result.tricks.length, 8);
    assert.ok(result.review.decisions.some(entry => entry.round === 1));
    assert.equal(result.review.decisions.filter(entry => entry.kind === 'play').length, 8);
    assert.equal(result.review.decisions.find(entry => entry.kind === 'play').hand.length, 8);
  });

  it('replays the ordered public speech without revealing unshown cards or confusing an accepted double with a pass', () => {
    const state = createGame({ target: 0, rng: () => 1 / 4294967296 });
    for (let index = 0; index < 3; index++) applyAction(state, state.turn, { type: 'pass' });
    applyAction(state, 3, { type: 'bid', suit: 'D', amount: 8 });
    applyAction(state, 0, { type: 'double' });
    const redoubled = structuredClone(state);
    applyAction(redoubled, 3, { type: 'redouble' });
    assert.equal(viewFor(redoubled, 2).speech.at(-1).text, 'Սուր');
    applyAction(state, 3, { type: 'pass' });
    assert.equal(viewFor(state, 2).bids.at(-1).type, 'accept');
    applyAction(state, 0, { type: 'announce' });
    const early = viewFor(state, 1);
    assert.deepEqual(early.declarations[0], []);
    assert.deepEqual(early.speech.map(event => event.type), ['pass', 'pass', 'pass', 'bid', 'double', 'accept', 'announce']);
    assert.deepEqual(early.speech.map(event => event.seat), [0, 1, 2, 3, 0, 3, 0]);
    assert.equal(early.speech[5].text, 'Ընդունում եմ քուանշը');
    assert.deepEqual(early.speech.at(-1), { id: 7, seat: 0, type: 'announce', round: 1, trick: 1, text: 'Թերզ' });
    assert.equal(early.speech[3].text, '8 քյար');
    assert.equal(early.speech[0].text, 'Լավ եմ');
    const oldServerView = structuredClone(early);
    delete oldServerView.speech;
    oldServerView.bids.at(-1).type = 'pass';
    const fallback = deriveSpeech(oldServerView);
    assert.deepEqual(fallback.slice(0, -1), early.speech.slice(0, -1));
    assert.equal(fallback.at(-1).id, early.speech.at(-1).id);
    assert.equal(fallback.at(-1).text, 'Համադրություն');
    applyAction(state, 0, { type: 'play', cardId: 'DK', blot: true }, { automated: true });
    const opening = viewFor(state, 1).speech;
    assert.deepEqual(opening.slice(0, -1), early.speech);
    assert.equal(opening.at(-1).text, 'Բլոտ');
    // A pre-log save carries the proven first call through reload and its second call.
    const restored = JSON.parse(JSON.stringify(state));
    delete restored.calls;
    assert.deepEqual(viewFor(restored, 3).speech, opening);
    let previous = opening;
    while (restored.turn !== null) {
      applyAction(restored, restored.turn, botAction(restored), { automated: true });
      const feed = viewFor(restored, 2).speech;
      assert.deepEqual(feed.slice(0, previous.length), previous);
      previous = feed;
    }
    assert.ok(previous.some(event => event.seat === 0 && event.type === 'reblot'));
    assert.deepEqual(previous.map(event => event.id), previous.map((_, index) => index + 1));
    assert.deepEqual(viewFor(restored, 0).speech, previous);
    assert.deepEqual(viewFor(JSON.parse(JSON.stringify(restored)), 1).speech, previous);
    const oldFinalView = viewFor(restored, 3);
    delete oldFinalView.speech;
    delete oldFinalView.calls;
    oldFinalView.bids[5].type = 'pass';
    assert.deepEqual(deriveSpeech(oldFinalView), previous);
  });

  it('reviews actual risky speech, skipped declarations, and compulsory plays separately', () => {
    const state = createGame({ target: 0, rng: () => 1 / 4294967296 });
    applyAction(state, 0, { type: 'bid', suit: 'C', amount: 40 });
    for (let index = 0; index < 4; index++) applyAction(state, state.turn, { type: 'pass' });
    const initial = viewFor(state, 0);
    assert.ok(initial.legalActions.some(action => action.type === 'announce'));
    applyAction(state, 0, initial.legalActions.find(action => action.type === 'play'));
    finishRound(state);
    const { review } = viewFor(state, 0);
    assert.equal(review.decisions[0].grade, 'mistake');
    assert.equal(review.decisions[0].actual, '40 խաչ');
    assert.notEqual(review.decisions[0].better, review.decisions[0].actual);
    assert.match(review.summary, /Բաժանում 1, բազար/);
    assert.ok(review.summary.includes(review.decisions[0].actual));
    assert.ok(review.summary.includes(review.decisions[0].better));
    const missed = review.decisions.find(entry => entry.actual.includes('առանց հայտարարության'));
    assert.ok(missed);
    assert.match(missed.explanation, /Գրանցվեց|նույնն են մնում|կստանային մրցակիցները/);
    assert.ok(review.counts.forced > 0);
  });

  it('keeps stand-in actions on the table and excludes them from personal review accuracy', () => {
    const state = createGame({ target: 0, rng: () => 1 / 4294967296 });
    applyAction(state, 0, { type: 'bid', suit: 'D', amount: 8 }, { automated: true });
    for (let index = 0; index < 4; index++) applyAction(state, state.turn, { type: 'pass' }, { automated: true });
    applyAction(state, 0, { type: 'announce' }, { automated: true });
    applyAction(state, 0, { type: 'play', cardId: 'DK', blot: true }, { automated: true });
    assert.equal(viewFor(state, 1).trick.at(-1).blotCall, 'blot');
    let oneForcedSeat;
    while (state.turn !== null) {
      const seat = state.turn;
      const turn = viewFor(state, seat);
      const action = botAction(state);
      const eligible = turn.legalActions.find(move => move.cardId === action.cardId);
      const humanForced = oneForcedSeat === undefined && seat !== 0 && turn.hand.length === 1 && !eligible?.blotCall;
      if (humanForced) oneForcedSeat = seat;
      applyAction(state, seat, action, { automated: !humanForced });
    }
    assert.notEqual(oneForcedSeat, undefined);
    const standIn = viewFor(state, 0);
    assert.equal(standIn.review.accuracy, null);
    assert.equal(standIn.review.decisions.length, 0);
    assert.match(standIn.review.summary, /անձնական ընտրություն չի գրանցվել/);
    assert.equal(standIn.calls.filter(call => call.seat === 0).length, 2);
    assert.ok(standIn.roundResult.bonuses[0] >= 2);
    const forced = viewFor(state, oneForcedSeat).review;
    assert.equal(forced.decisions.length, 1);
    assert.equal(forced.decisions[0].grade, 'forced');
    assert.equal(forced.accuracy, null);
    assert.match(forced.summary, /պարտադիր/);
  });

  it('grades identical visible positions identically after closed hands are exchanged', () => {
    const state = fresh();
    applyAction(state, 0, { type: 'bid', suit: 'H', amount: 8 });
    for (let index = 0; index < 4; index++) applyAction(state, state.turn, { type: 'pass' });
    const changed = structuredClone(state);
    for (const field of ['hands', 'originalHands', 'declarations']) {
      [changed.core[field][1], changed.core[field][3]] = [changed.core[field][3], changed.core[field][1]];
    }
    changed.core.seed = 12;
    const position = viewFor(state, 0);
    assert.deepEqual(viewFor(changed, 0), position);
    const move = position.legalActions.find(action => action.type === 'play');
    applyAction(state, 0, move);
    applyAction(changed, 0, move);
    assert.deepEqual(changed.records[0], state.records[0]);
  });

  it('requires both spoken calls for the pair, scores it with other declarations, and preserves old clients', () => {
    function playPair(firstCall, secondCall) {
      const state = createGame({ target: 0, rng: () => 1 / 4294967296 });
      applyAction(state, 0, { type: 'bid', suit: 'D', amount: 8 });
      for (let index = 0; index < 4; index++) applyAction(state, state.turn, { type: 'pass' });
      applyAction(state, 0, { type: 'announce' });
      const king = viewFor(state, 0).legalActions.find(move => move.cardId === 'DK');
      assert.equal(king.blotCall, 'blot');
      assert.throws(() => applyAction(state, 0, { type: 'play', cardId: 'D7', blot: true }));
      applyAction(state, 0, { ...king, blot: firstCall });
      const publicMove = viewFor(state, 1).trick.at(-1);
      assert.equal(publicMove.blotCall, firstCall === false ? undefined : 'blot');
      while (state.turn !== null) {
        let action = botAction(state);
        if (state.turn === 0 && action.cardId === 'DQ') {
          const available = viewFor(state, 0).legalActions.find(option => option.cardId === 'DQ');
          assert.equal(available.blotCall, 'reblot');
          assert.equal(available.priorBlotMissed, firstCall === false);
          action = { ...action, blot: secondCall };
        }
        applyAction(state, state.turn, action);
      }
      return viewFor(state, 0);
    }
    const valid = playPair(true, true);
    const missedFirst = playPair(false, true);
    const missedSecond = playPair(true, false);
    const oldClient = playPair(undefined, undefined);
    assert.equal(valid.roundResult.bonuses[0] - missedFirst.roundResult.bonuses[0], 2);
    assert.equal(valid.roundResult.bonuses[0] - missedSecond.roundResult.bonuses[0], 2);
    assert.equal(valid.roundResult.bonuses[0], oldClient.roundResult.bonuses[0]);
    for (const result of [missedFirst, missedSecond]) {
      const review = result.review.decisions.find(entry => entry.pairCall && !entry.spoken);
      assert.match(review.explanation, /20 քարտային միավոր/);
      assert.match(review.explanation, /Գրանցվեց/);
      assert.notEqual(review.actual, review.better);
    }
    const pair = valid.review.decisions.filter(entry => entry.pairCall);
    assert.deepEqual(pair.map(entry => entry.spoken), [true, true]);
    assert.match(pair[1].explanation, /20 միավորը գումարվեց/);
  });

  it('compares distinct legal alternatives from the actual hand when a card is flagged', () => {
    const state = createGame({ target: 0, rng: () => 1 / 4294967296 });
    while (state.turn !== null) {
      let move = botAction(state);
      if (state.turn === 0 && move.type === 'play') move = viewFor(state, 0).legalActions.filter(action => action.type === 'play').at(-1);
      applyAction(state, state.turn, move);
    }
    const review = viewFor(state, 0).review;
    const flagged = review.decisions.find(entry => entry.kind === 'play' && ['mistake', 'inaccuracy'].includes(entry.grade));
    assert.ok(flagged);
    assert.notEqual(flagged.actual, flagged.better);
    assert.match(flagged.explanation, /միավորով/);
  });

  it('continues a longer table without carrying private prior review into live views', () => {
    const state = fresh(301);
    finishRound(state);
    assert.equal(state.phase, 'roundEnd');
    const old = viewFor(state, 2);
    applyAction(state, 2, { type: 'next' });
    const next = viewFor(state, 2);
    assert.deepEqual(next.scores, old.scores);
    assert.equal(next.round, old.round + 1);
    assert.equal(next.review, null);
  });
});
