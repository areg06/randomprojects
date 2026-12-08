// src/game/types.ts
var SUITS = ["clubs", "diamonds", "hearts", "spades"];
var RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"];
var SUIT_SYMBOLS = { clubs: "\u2663", diamonds: "\u2666", hearts: "\u2665", spades: "\u2660", nt: "\u0532" };
var SUIT_NAMES = { clubs: "\u053D\u0561\u0579", diamonds: "\u0554\u0575\u0561\u0580", hearts: "\u054D\u056B\u0580\u057F", spades: "\u0542\u0561\u057C", nt: "\u0532\u0578\u0575" };
var SEAT_NAMES = ["\u0534\u0578\u0582", "\u0531\u0580\u0561\u0574", "\u0531\u0576\u056B", "\u0534\u0561\u057E\u056B\u0569"];
var teamOf = (seat) => seat % 2;
var nextSeat = (seat) => (seat + 1) % 4;

// src/game/engine.ts
var ORDINARY = ["7", "8", "9", "J", "Q", "K", "10", "A"];
var TRUMP = ["7", "8", "Q", "K", "10", "A", "9", "J"];
var VALUES = { "7": 0, "8": 0, "9": 0, "10": 10, J: 2, Q: 3, K: 4, A: 11 };
var makeCard = (rank, suit) => ({ id: `${suit}-${rank}`, suit, rank });
var createDeck = () => SUITS.flatMap((suit) => RANKS.map((rank) => makeCard(rank, suit)));
function cardPoints(card, trump) {
  if (trump === "nt" && card.rank === "A") return 19;
  if (card.suit === trump && card.rank === "J") return 20;
  if (card.suit === trump && card.rank === "9") return 14;
  return VALUES[card.rank];
}
var cardStrength = (card, trump) => card.suit === trump ? 8 + TRUMP.indexOf(card.rank) : ORDINARY.indexOf(card.rank);
function sortHand(hand, trump) {
  return [...hand].sort((a, b) => {
    const as = a.suit === trump ? 4 : SUITS.indexOf(a.suit);
    const bs = b.suit === trump ? 4 : SUITS.indexOf(b.suit);
    return as - bs || cardStrength(b, trump ?? "nt") - cardStrength(a, trump ?? "nt");
  });
}
function rng(seed) {
  let value = seed >>> 0;
  return () => {
    value += 1831565813;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function deal(seed) {
  const deck = createDeck();
  const random = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, 1, 2, 3].map((seat) => sortHand(deck.slice(seat * 8, seat * 8 + 8)));
}
function createGame(seed = Date.now(), target = 301) {
  const hands = deal(seed);
  return { version: 1, seed, dealer: 3, turn: 0, phase: "auction", hands, originalHands: structuredClone(hands), trick: [], completedTricks: [], contract: null, passes: 0, scores: [0, 0], handNo: 1, target, auction: [], announced: [false, false, false, false], declarations: [[], [], [], []], blotCalled: [false, false, false, false], roundResult: null, winner: null, lastAction: "\u053D\u0561\u0572\u0561\u0569\u0572\u0569\u0565\u0580\u0568 \u0562\u0561\u056A\u0561\u0576\u057E\u0561\u056E \u0565\u0576\u0589 \u054D\u056F\u057D\u057E\u0578\u0582\u0574 \u0567 \u0562\u0561\u0566\u0561\u0580\u0568\u0589", decisions: [] };
}
function trickWinner(plays, trump) {
  if (!plays.length) throw new Error("\u0534\u0561\u057F\u0561\u0580\u056F \u0571\u0565\u057C\u0584\u0568 \u0570\u0561\u0572\u0569\u0578\u0572 \u0579\u0578\u0582\u0576\u056B\u0589");
  const led = plays[0].card.suit;
  return plays.reduce((winner, play) => {
    if (play.card.suit === winner.card.suit) return cardStrength(play.card, trump) > cardStrength(winner.card, trump) ? play : winner;
    if (play.card.suit === trump) return play;
    if (winner.card.suit === trump) return winner;
    return play.card.suit === led && winner.card.suit !== led ? play : winner;
  }).seat;
}
function legalCards(hand, trick, trump, seat) {
  if (!trick.length) return [...hand];
  const following = hand.filter((card) => card.suit === trick[0].card.suit);
  const winner = trickWinner(trick, trump);
  const winningCard = trick.find((play) => play.seat === winner).card;
  if (following.length) {
    if (trick[0].card.suit === trump) {
      const higher2 = following.filter((card) => cardStrength(card, trump) > cardStrength(winningCard, trump));
      if (higher2.length) return higher2;
    }
    return following;
  }
  if (trump === "nt" || teamOf(winner) === teamOf(seat)) return [...hand];
  const trumps = hand.filter((card) => card.suit === trump);
  if (!trumps.length) return [...hand];
  const higher = trumps.filter((card) => winningCard.suit !== trump || cardStrength(card, trump) > cardStrength(winningCard, trump));
  return higher.length ? higher : trumps;
}
function roundSai(raw) {
  return Math.floor(raw / 10) + (raw % 10 > 5 ? 1 : 0);
}
function compareDeclarations(a, b) {
  if (a.kind !== b.kind) return a.kind === "four" ? 1 : -1;
  const topOrder = a.kind === "four" ? ORDINARY : [...RANKS];
  return a.points - b.points || topOrder.indexOf(a.top) - topOrder.indexOf(b.top) || Number(a.trump) - Number(b.trump);
}
function getDeclarations(hand, trump) {
  const candidates = [];
  for (const suit of SUITS) {
    for (let start = 0; start < 6; start++) for (let length = 3; start + length <= 8; length++) {
      const cards = RANKS.slice(start, start + length).map((rank) => hand.find((card) => card.suit === suit && card.rank === rank));
      if (cards.some((card) => !card)) continue;
      const points = length === 3 ? 20 : length === 4 ? 50 : 100;
      candidates.push({ id: `sequence-${suit}-${start}-${length}`, name: points === 20 ? "\u0539\u0565\u0580\u0566" : points === 50 ? "\u0540\u056B\u057D\u0578\u0582\u0576" : "\u0540\u0561\u0580\u0575\u0578\u0582\u0580", cards, points, kind: "sequence", top: RANKS[start + length - 1], trump: suit === trump });
    }
  }
  for (const rank of RANKS) {
    const cards = hand.filter((card) => card.rank === rank);
    if (cards.length !== 4) continue;
    const points = trump === "nt" ? rank === "A" ? 190 : ["J", "10", "K", "Q"].includes(rank) ? 100 : 0 : rank === "J" ? 200 : rank === "9" ? 140 : rank === "A" ? 110 : ["10", "K", "Q"].includes(rank) ? 100 : 0;
    if (points) candidates.push({ id: `four-${rank}`, name: "\u0549\u0578\u0580\u057D \u0569\u0578\u0582\u0572\u0569", cards, points, kind: "four", top: rank, trump: false });
  }
  candidates.sort((a, b) => compareDeclarations(b, a) || a.id.localeCompare(b.id));
  const masks = candidates.map((d) => d.cards.reduce((mask, card) => mask | 1 << hand.findIndex((c) => c.id === card.id), 0));
  const memo = /* @__PURE__ */ new Map();
  function best(used) {
    const cached = memo.get(used);
    if (cached) return cached;
    let result = { points: 0, selected: [] };
    candidates.forEach((candidate, index) => {
      if (used & masks[index]) return;
      const rest = best(used | masks[index]);
      const points = candidate.points + rest.points;
      if (points > result.points) result = { points, selected: [index, ...rest.selected] };
    });
    memo.set(used, result);
    return result;
  }
  return best(0).selected.map((index) => candidates[index]).sort((a, b) => compareDeclarations(b, a));
}
function scoreHand(state) {
  if (!state.contract || state.completedTricks.length !== 8) throw new Error("\u0540\u0561\u0577\u057E\u0561\u0580\u056F\u056B \u0570\u0561\u0574\u0561\u0580 \u057A\u0565\u057F\u0584 \u0567 \u0561\u057E\u0561\u0580\u057F\u0565\u056C \u0562\u0578\u056C\u0578\u0580 \u0578\u0582\u0569 \u0571\u0565\u057C\u0584\u0565\u0580\u0568\u0589");
  const contract = state.contract;
  const declaringTeam = teamOf(contract.seat);
  const defendingTeam = 1 - declaringTeam;
  const rawPoints = [0, 0];
  const tricks = [0, 0];
  state.completedTricks.forEach((trick, index) => {
    const team = teamOf(trick.winner);
    tricks[team]++;
    rawPoints[team] += trick.plays.reduce((n, play) => n + cardPoints(play.card, contract.trump), 0) + (index === 7 ? 10 : 0);
  });
  let strongest = null;
  for (let offset = 1; offset <= 4; offset++) {
    const seat = (state.dealer + offset) % 4;
    if (!state.announced[seat]) continue;
    for (const declaration of state.declarations[seat]) {
      if (!strongest || compareDeclarations(declaration, strongest.declaration) > 0) strongest = { seat, declaration };
    }
  }
  const bonuses = [0, 0];
  if (strongest) {
    const winningTeam = teamOf(strongest.seat);
    for (let seat = 0; seat < 4; seat++) if (seat % 2 === winningTeam && state.announced[seat]) bonuses[winningTeam] += state.declarations[seat].reduce((n, d) => n + d.points, 0);
  }
  state.blotCalled.forEach((called, seat) => {
    const originalPair = state.originalHands[seat].filter((card) => card.suit === contract.trump && ["K", "Q"].includes(card.rank));
    if (called && originalPair.length === 2) bonuses[seat % 2] += 20;
  });
  const kaput = tricks.includes(8);
  const reverseKaput = tricks[declaringTeam] === 0;
  const contractRaw = tricks[declaringTeam] === 8 ? 250 : rawPoints[declaringTeam];
  const made = !reverseKaput && contractRaw + bonuses[declaringTeam] >= contract.bid * 10 && (!contract.kaput || tricks[declaringTeam] === 8);
  const multiplier = (contract.trump === "nt" ? [2, 3, 5] : [1, 2, 4])[contract.doubling];
  const base = kaput ? 25 : 16;
  const capturedSai = [0, 0];
  capturedSai[defendingTeam] = kaput ? tricks[defendingTeam] === 8 ? 25 : 0 : roundSai(rawPoints[defendingTeam]);
  capturedSai[declaringTeam] = base - capturedSai[defendingTeam];
  const awarded = [0, 0];
  if (made && contract.doubling === 0) {
    awarded[declaringTeam] = contract.bid * multiplier + capturedSai[declaringTeam] + bonuses[declaringTeam] / 10;
    awarded[defendingTeam] = capturedSai[defendingTeam] + bonuses[defendingTeam] / 10;
  } else {
    const winningTeam = made ? declaringTeam : defendingTeam;
    awarded[winningTeam] = contract.bid * multiplier + base + (bonuses[0] + bonuses[1]) / 10;
  }
  const explanations = [
    `\u0539\u0572\u0569\u0565\u0580\u0578\u057E\u055D ${rawPoints[0]} : ${rawPoints[1]}\u0589 \u054E\u0565\u0580\u057B\u056B\u0576 \u0571\u0565\u057C\u0584\u056B 10 \u0574\u056B\u0561\u057E\u0578\u0580\u0576 \u0568\u0576\u0564\u0563\u0580\u056F\u057E\u0561\u056E \u0567\u0589`,
    `\u0540\u0561\u0577\u057E\u0561\u0580\u056F\u057E\u0578\u0572 \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u055D ${bonuses[0]} : ${bonuses[1]}\u0589`,
    `\u054A\u0561\u0575\u0574\u0561\u0576\u056B \u0570\u0561\u0574\u0561\u0580\u055D ${contractRaw} + ${bonuses[declaringTeam]} = ${contractRaw + bonuses[declaringTeam]} \u0574\u056B\u0561\u057E\u0578\u0580\u0589 \u054A\u0561\u0570\u0561\u0576\u057B\u057E\u0578\u0582\u0574 \u0567\u0580 ${contract.bid * 10}${contract.kaput ? " \u0587 \u0562\u0578\u056C\u0578\u0580 \u0578\u0582\u0569 \u0571\u0565\u057C\u0584\u0565\u0580\u0568" : ""}\u0589 \u054A\u0561\u0575\u0574\u0561\u0576\u0568 ${made ? "\u056F\u0561\u057F\u0561\u0580\u057E\u0565\u0581" : "\u0579\u056F\u0561\u057F\u0561\u0580\u057E\u0565\u0581"}\u0589`,
    `\u054A\u0561\u0575\u0574\u0561\u0576\u056B \u0562\u0561\u0566\u0574\u0561\u057A\u0561\u057F\u056F\u056B\u0579\u0568\u055D \xD7${multiplier}\u0589 \u0533\u0580\u0561\u0576\u0581\u057E\u0578\u0582\u0574 \u0567 ${awarded[0]} : ${awarded[1]}\u0589`
  ];
  if (kaput) explanations.push("\u0532\u0578\u056C\u0578\u0580 \u0578\u0582\u0569 \u0571\u0565\u057C\u0584\u0565\u0580\u0568 \u057E\u0565\u0580\u0581\u0576\u0565\u056C\u0578\u0582 \u0562\u0561\u0566\u0561\u0575\u056B\u0576 \u0570\u0561\u0577\u056B\u057E\u0568 25 \u0567\u055D 16-\u056B \u0583\u0578\u056D\u0561\u0580\u0565\u0576\u0589");
  if (reverseKaput) explanations.push("\u0539\u0561\u0580\u057D \u056F\u0561\u057A\u0578\u0582\u057F\u2024 \u057A\u0561\u0575\u0574\u0561\u0576\u0568 \u057E\u0565\u0580\u0581\u0580\u0561\u056E \u0569\u056B\u0574\u0568 \u0578\u0579 \u0574\u056B \u0571\u0565\u057C\u0584 \u0579\u056B \u057F\u0561\u0580\u0565\u056C \u0587 \u057A\u0561\u0580\u057F\u057E\u0578\u0582\u0574 \u0567 \u056D\u0561\u0572\u0568\u0589");
  return { made, rawPoints, tricks, bonuses, capturedSai, awarded, multiplier, kaput, reverseKaput, declaringTeam, explanations };
}
function beginPlay(state) {
  state.phase = "play";
  state.turn = nextSeat(state.dealer);
  state.passes = 0;
  state.declarations = state.originalHands.map((hand) => getDeclarations(hand, state.contract.trump));
  state.hands = state.hands.map((hand) => sortHand(hand, state.contract.trump));
}
function nextHand(state) {
  const seed = state.seed + 2654435769 >>> 0;
  const fresh = createGame(seed, state.target);
  fresh.dealer = nextSeat(state.dealer);
  fresh.turn = nextSeat(fresh.dealer);
  fresh.handNo = state.handNo + 1;
  fresh.scores = [...state.scores];
  fresh.matchId = state.matchId;
  fresh.advancedOnly = state.advancedOnly;
  return fresh;
}
function applyAction(state, action) {
  const fail = () => {
    throw new Error(`\u0531\u0575\u057D \u0584\u0561\u0575\u056C\u0568 \u0570\u0561\u057D\u0561\u0576\u0565\u056C\u056B \u0579\u0567\u055D ${action.type} (${state.phase})\u0589`);
  };
  const next = structuredClone(state);
  const seat = next.turn;
  if (action.type === "nextHand") {
    if (state.phase !== "handEnd") return fail();
    return nextHand(state);
  }
  if (action.type === "collect") {
    if (state.phase !== "trickEnd") return fail();
    if (next.completedTricks.length < 8) {
      next.trick = [];
      next.phase = "play";
      next.lastAction = "\u0541\u0565\u057C\u0584\u0568 \u057E\u0565\u0580\u0581\u0576\u0578\u0572\u0568 \u057D\u056F\u057D\u0578\u0582\u0574 \u0567 \u0570\u0561\u057B\u0578\u0580\u0564\u0568\u0589";
      return next;
    }
    const result = scoreHand(next);
    next.roundResult = result;
    next.scores = [next.scores[0] + result.awarded[0], next.scores[1] + result.awarded[1]];
    if (result.reverseKaput) next.winner = 1 - result.declaringTeam;
    else if (Math.max(...next.scores) >= next.target && next.scores[0] !== next.scores[1]) next.winner = next.scores[0] > next.scores[1] ? 0 : 1;
    next.phase = next.winner === null ? "handEnd" : "matchEnd";
    next.lastAction = result.made ? "\u054A\u0561\u0575\u0574\u0561\u0576\u0568 \u056F\u0561\u057F\u0561\u0580\u057E\u0561\u056E \u0567\u0589" : "\u054A\u0561\u0575\u0574\u0561\u0576\u0568 \u0579\u056B \u056F\u0561\u057F\u0561\u0580\u057E\u0565\u056C\u0589";
    return next;
  }
  if (state.phase === "auction") {
    if (action.type === "pass") {
      next.auction.push({ seat, kind: "pass" });
      next.passes++;
      next.turn = nextSeat(seat);
      next.lastAction = "\u053C\u0561\u057E \u0565\u0574\u0589";
      if (next.passes >= 4) {
        if (next.contract) beginPlay(next);
        else return nextHand(next);
      }
      return next;
    }
    if (action.type === "bid") {
      if (!Number.isSafeInteger(action.bid) || action.bid < 8 || ![...SUITS, "nt"].includes(action.trump) || next.contract && action.bid <= next.contract.bid || action.kaput && action.bid < 25 || next.contract?.kaput && !action.kaput) return fail();
      next.contract = { bid: action.bid, trump: action.trump, seat, doubling: 0, kaput: !!action.kaput };
      next.auction.push({ seat, kind: "bid", bid: action.bid, trump: action.trump, kaput: !!action.kaput });
      next.passes = 0;
      next.turn = nextSeat(seat);
      next.lastAction = `${action.bid} ${action.trump}${action.kaput ? " \u056F\u0561\u057A\u0578\u0582\u057F" : ""}`;
      return next;
    }
    if (action.type === "kontra" && next.contract && teamOf(next.contract.seat) !== teamOf(seat)) {
      next.contract.doubling = 1;
      next.auction.push({ seat, kind: "kontra" });
      next.phase = "doubleResponse";
      next.turn = next.contract.seat;
      next.lastAction = "\u0554\u0578\u0582\u0561\u0576\u0577\u2024 \u0568\u0576\u0564\u0578\u0582\u0576\u0565\u055E\u056C, \u0569\u0565\u055E \u057D\u0580\u0565\u056C\u0589";
      return next;
    }
    return fail();
  }
  if (state.phase === "doubleResponse" && (action.type === "accept" || action.type === "rekontra")) {
    next.auction.push({ seat, kind: action.type });
    if (action.type === "rekontra") next.contract.doubling = 2;
    beginPlay(next);
    next.lastAction = action.type === "rekontra" ? "\u054D\u0578\u0582\u0580\u0589" : "\u0554\u0578\u0582\u0561\u0576\u0577\u0576 \u0568\u0576\u0564\u0578\u0582\u0576\u057E\u0561\u056E \u0567\u0589";
    return next;
  }
  if (state.phase === "play" && next.contract) {
    if (action.type === "announce") {
      if (next.completedTricks.length || next.trick.some((play) => play.seat === seat) || next.announced[seat]) return fail();
      next.announced[seat] = true;
      next.lastAction = "\u0540\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u0568 \u0570\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u057E\u0561\u056E \u0565\u0576\u0589";
      return next;
    }
    if (action.type !== "play") return fail();
    const card = next.hands[seat].find((candidate) => candidate.id === action.cardId);
    if (!card || !legalCards(next.hands[seat], next.trick, next.contract.trump, seat).some((candidate) => candidate.id === card.id)) return fail();
    const isPairCard = card.suit === next.contract.trump && ["K", "Q"].includes(card.rank);
    const originallyBoth = next.originalHands[seat].filter((candidate) => candidate.suit === next.contract.trump && ["K", "Q"].includes(candidate.rank)).length === 2;
    if (action.blot && (!isPairCard || !originallyBoth)) return fail();
    if (isPairCard && originallyBoth) {
      const firstPairCard = next.hands[seat].filter((candidate) => candidate.suit === next.contract.trump && ["K", "Q"].includes(candidate.rank)).length === 2;
      next.blotCalled[seat] = firstPairCard ? !!action.blot : next.blotCalled[seat] && !!action.blot;
    }
    next.hands[seat] = next.hands[seat].filter((candidate) => candidate.id !== card.id);
    next.trick.push({ seat, card });
    next.lastAction = `${card.rank} ${card.suit}${action.blot ? " \xB7 \u0532\u056C\u0578\u057F-\u057C\u0565\u0562\u056C\u0578\u057F" : ""}`;
    if (next.trick.length === 4) {
      const winner = trickWinner(next.trick, next.contract.trump);
      const points = next.trick.reduce((n, play) => n + cardPoints(play.card, next.contract.trump), 0) + (next.completedTricks.length === 7 ? 10 : 0);
      next.completedTricks.push({ plays: structuredClone(next.trick), winner, points });
      next.turn = winner;
      next.phase = "trickEnd";
    } else next.turn = nextSeat(seat);
    return next;
  }
  return fail();
}
function getObservation(state, seat) {
  const publicDeclarations = state.declarations.map((declarations, owner) => owner === seat || state.completedTricks.length >= 1 && state.announced[owner] ? declarations : []);
  return structuredClone({ seat, hand: state.hands[seat], trick: state.trick, completedTricks: state.completedTricks, contract: state.contract, turn: state.turn, dealer: state.dealer, phase: state.phase, auction: state.auction, handCounts: state.hands.map((hand) => hand.length), announced: state.announced, publicDeclarations, scores: state.scores, blotCalled: state.blotCalled });
}

// src/game/ai.ts
function randomFor(seed) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s ^ s >>> 15, 2246822519);
    s = Math.imul(s ^ s >>> 13, 3266489917);
    s = (s ^ s >>> 16) + 2654435769 >>> 0;
    return s / 4294967296;
  };
}
function shuffled(values, random) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
var cost = (card, trump) => cardPoints(card, trump) * 3 + cardStrength(card, trump);
function policy(hand, trick, trump, seat) {
  const legal = legalCards(hand, trick, trump, seat);
  if (!legal.length) throw new Error("\u053D\u0561\u0572\u0561\u0581\u0578\u0572\u0568 \u0584\u0561\u0580\u057F \u0579\u0578\u0582\u0576\u056B\u0589");
  const cheap = [...legal].sort((a, b) => cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id));
  if (!trick.length) {
    const aces = legal.filter((card) => card.rank === "A" && card.suit !== trump);
    if (aces.length) return aces[0];
    if (hand.filter((card) => card.suit === trump).length >= 4) {
      const jack = legal.find((card) => card.suit === trump && card.rank === "J");
      if (jack) return jack;
    }
    return cheap[0];
  }
  const partnerWinning = teamOf(trickWinner(trick, trump)) === teamOf(seat);
  if (partnerWinning) {
    const nonOvertaking = legal.filter((card) => teamOf(trickWinner([...trick, { seat, card }], trump)) === teamOf(seat));
    if (trick.length === 3 && nonOvertaking.length) return nonOvertaking.sort((a, b) => cardPoints(b, trump) - cardPoints(a, trump) || cost(a, trump) - cost(b, trump))[0];
    return cheap[0];
  }
  const winners = cheap.filter((card) => trickWinner([...trick, { seat, card }], trump) === seat);
  return winners[0] ?? cheap[0];
}
function estimateBid(hand, trump) {
  let expected = trump === "nt" ? 18 : 22;
  for (const suit of SUITS) {
    const cards = hand.filter((card) => card.suit === suit);
    const has = (rank) => cards.some((card) => card.rank === rank);
    if (suit === trump) {
      if (has("J")) expected += 24;
      if (has("9")) expected += has("J") ? 19 : 11;
      if (has("A")) expected += has("J") && has("9") ? 14 : 8;
      if (has("10")) expected += has("A") ? 10 : 4;
      if (has("K")) expected += 2;
      if (has("Q")) expected += 1;
      expected += Math.max(0, cards.length - 2) * 7;
      if (has("K") && has("Q")) expected += 14;
    } else {
      if (has("A")) expected += trump === "nt" ? 21 : 12;
      if (has("10")) expected += has("A") ? 10 : 3;
      if (has("K") && has("A") && has("10")) expected += 4;
      if (cards.length === 0 && trump !== "nt") expected += 3;
    }
  }
  expected += getDeclarations(hand, trump).reduce((sum, declaration) => sum + declaration.points * 0.65, 0);
  return Math.max(0, Math.floor(expected / 10));
}
function sampleHands(observation, random) {
  const seen = new Set([...observation.completedTricks.flatMap((trick) => trick.plays), ...observation.trick].map((play) => play.card.id));
  const own = new Set(observation.hand.map((card) => card.id));
  const voids = [/* @__PURE__ */ new Set(), /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set()];
  const forbidden = [/* @__PURE__ */ new Set(), /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set()];
  const trump = observation.contract?.trump ?? "nt";
  for (const plays of [...observation.completedTricks.map((trick) => trick.plays), observation.trick]) {
    if (!plays.length) continue;
    plays.forEach((play, index) => {
      const led = plays[0].card.suit;
      if (play.card.suit !== led) voids[play.seat].add(led);
      if (!index || trump === "nt") return;
      const prefix = plays.slice(0, index);
      const winningSeat = trickWinner(prefix, trump);
      const winningCard = prefix.find((previous) => previous.seat === winningSeat).card;
      const mustTrump = led === trump || play.card.suit !== led && teamOf(winningSeat) !== teamOf(play.seat);
      if (!mustTrump) return;
      if (play.card.suit !== trump) voids[play.seat].add(trump);
      else if (winningCard.suit === trump && cardStrength(play.card, trump) < cardStrength(winningCard, trump)) {
        createDeck().filter((card) => card.suit === trump && cardStrength(card, trump) > cardStrength(winningCard, trump)).forEach((card) => forbidden[play.seat].add(card.id));
      }
    });
  }
  const hands = [[], [], [], []];
  hands[observation.seat] = [...observation.hand];
  const fixed = /* @__PURE__ */ new Set();
  for (let seat = 0; seat < 4; seat++) if (seat !== observation.seat) {
    const exposed = observation.publicDeclarations[seat].flatMap((declaration) => declaration.cards);
    if (observation.blotCalled?.[seat]) exposed.push(...createDeck().filter((card) => card.suit === trump && ["K", "Q"].includes(card.rank)));
    for (const card of exposed) {
      if (!seen.has(card.id) && !own.has(card.id) && !fixed.has(card.id)) {
        hands[seat].push(card);
        fixed.add(card.id);
      }
    }
    if (hands[seat].length > observation.handCounts[seat]) return null;
  }
  const unknown = shuffled(createDeck().filter((card) => !seen.has(card.id) && !own.has(card.id) && !fixed.has(card.id)), random);
  const slots = shuffled(observation.handCounts.flatMap((count, seat) => seat === observation.seat ? [] : Array.from({ length: Math.max(0, count - hands[seat].length) }, () => seat)), random);
  if (slots.length !== unknown.length) return null;
  const matched = Array(slots.length).fill(void 0);
  function assign(cardIndex, visited) {
    for (let slot = 0; slot < slots.length; slot++) {
      if (visited.has(slot) || voids[slots[slot]].has(unknown[cardIndex].suit) || forbidden[slots[slot]].has(unknown[cardIndex].id)) continue;
      visited.add(slot);
      if (matched[slot] === void 0 || assign(matched[slot], visited)) {
        matched[slot] = cardIndex;
        return true;
      }
    }
    return false;
  }
  for (let i = 0; i < unknown.length; i++) if (!assign(i, /* @__PURE__ */ new Set())) return null;
  matched.forEach((cardIndex, index) => {
    if (cardIndex !== void 0) hands[slots[index]].push(unknown[cardIndex]);
  });
  return hands;
}
function projectedScoring(observation, sampled) {
  const trump = observation.contract.trump;
  const played = [...observation.completedTricks.flatMap((trick) => trick.plays), ...observation.trick];
  const originalHands = sampled.map((hand, seat) => [...hand, ...played.filter((play) => play.seat === seat).map((play) => play.card)]);
  const announced = sampled.map((_, seat) => observation.announced[seat] || seat !== observation.seat && !observation.completedTricks.length && !observation.trick.some((play) => play.seat === seat));
  const declarations = originalHands.map((hand, seat) => {
    if (!announced[seat]) return [];
    return observation.publicDeclarations[seat].length ? observation.publicDeclarations[seat] : getDeclarations(hand, trump);
  });
  const blotCalled = sampled.map((hand, seat) => Boolean(observation.blotCalled?.[seat]) || hand.filter((card) => card.suit === trump && ["K", "Q"].includes(card.rank)).length === 2);
  return { contract: observation.contract, dealer: observation.dealer, originalHands, announced, declarations, blotCalled };
}
function rollout(observation, initialHands, candidate, scoring) {
  const trump = observation.contract.trump;
  const hands = initialHands.map((hand) => [...hand]);
  let trick = [...observation.trick];
  let turn = observation.seat;
  const completedTricks = [...observation.completedTricks];
  let first = true;
  while (hands.some((hand) => hand.length) || trick.length) {
    if (trick.length === 4) {
      const winner = trickWinner(trick, trump);
      const points = trick.reduce((sum, play) => sum + cardPoints(play.card, trump), 0) + (completedTricks.length === 7 ? 10 : 0);
      completedTricks.push({ plays: trick, points, winner });
      trick = [];
      turn = winner;
      continue;
    }
    if (!hands[turn].length) break;
    const card = first ? candidate : policy(hands[turn], trick, trump, turn);
    first = false;
    hands[turn] = hands[turn].filter((c) => c.id !== card.id);
    trick.push({ seat: turn, card });
    turn = nextSeat(turn);
  }
  const ownTeam = teamOf(observation.seat);
  const { awarded } = scoreHand({ ...scoring, completedTricks });
  return 10 * (awarded[ownTeam] - awarded[1 - ownTeam]);
}
function recommendCard(observation, difficulty = "intermediate", seed = 1) {
  const trump = observation.contract?.trump ?? "nt";
  const legal = legalCards(observation.hand, observation.trick, trump, observation.seat);
  if (!legal.length) throw new Error("\u0531\u057C\u0561\u057B\u0561\u0580\u056F\u056B \u0570\u0561\u0574\u0561\u0580 \u0561\u0576\u0570\u0580\u0561\u056A\u0565\u0577\u057F \u0567 \u056D\u0561\u0572\u0561\u0569\u0578\u0582\u0572\u0569\u0589");
  if (legal.length === 1) return { card: legal[0], reason: "\u053F\u0561\u0576\u0578\u0576\u0578\u057E \u0561\u0575\u057D \u057A\u0561\u0570\u056B\u0576 \u0574\u056B\u0561\u0575\u0576 \u0561\u0575\u057D \u0584\u0561\u0580\u057F\u0576 \u0567 \u0569\u0578\u0582\u0575\u056C\u0561\u057F\u0580\u0565\u056C\u056B\u0589", confidence: "forced" };
  let card;
  let alternatives;
  if (difficulty === "beginner") card = [...legal].sort((a, b) => cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id))[0];
  else if (difficulty !== "advanced" || !observation.contract) card = policy(observation.hand, observation.trick, trump, observation.seat);
  else {
    const random = randomFor(seed);
    const scores = new Map(legal.map((candidate) => [candidate.id, 0]));
    const outcomes = new Map(legal.map((candidate) => [candidate.id, []]));
    let samples = 0;
    for (let i = 0; i < 32; i++) {
      const hands = sampleHands(observation, random);
      if (!hands) continue;
      const scoring = projectedScoring(observation, hands);
      samples++;
      for (const candidate of legal) {
        const result = rollout(observation, hands, candidate, scoring);
        scores.set(candidate.id, scores.get(candidate.id) + result);
        outcomes.get(candidate.id).push(result);
      }
    }
    card = samples ? [...legal].sort((a, b) => scores.get(b.id) - scores.get(a.id) || cost(a, trump) - cost(b, trump) || a.id.localeCompare(b.id))[0] : policy(observation.hand, observation.trick, trump, observation.seat);
    if (samples > 1) {
      const preferred = outcomes.get(card.id);
      alternatives = legal.map((candidate) => {
        const paired = outcomes.get(candidate.id).map((value, index) => preferred[index] - value);
        const loss = paired.reduce((sum, value) => sum + value, 0) / samples;
        const variance = paired.reduce((sum, value) => sum + (value - loss) ** 2, 0) / (samples - 1);
        return { cardId: candidate.id, loss, standardError: Math.sqrt(variance / samples) };
      });
    }
  }
  let reason = "\u054A\u0561\u0570\u057A\u0561\u0576\u056B\u0580 \u0561\u0580\u056A\u0565\u0584\u0561\u057E\u0578\u0580 \u0584\u0561\u0580\u057F\u0565\u0580\u0568 \u0587 \u0561\u0575\u057D \u0571\u0565\u057C\u0584\u056B\u0576 \u056E\u0561\u056D\u057D\u056B\u0580 \u0561\u0576\u0570\u0580\u0561\u056A\u0565\u0577\u057F \u0576\u057E\u0561\u0566\u0561\u0563\u0578\u0582\u0575\u0576\u0568\u0589";
  if (observation.trick.length) {
    const winner = trickWinner(observation.trick, trump);
    const nextWinner = trickWinner([...observation.trick, { seat: observation.seat, card }], trump);
    if (teamOf(winner) === teamOf(observation.seat)) reason = "\u0538\u0576\u056F\u0565\u0580\u0564 \u0561\u0575\u057D \u057A\u0561\u0570\u056B\u0576 \u0570\u0561\u0572\u0569\u0578\u0582\u0574 \u0567\u2024 \u0561\u057B\u0561\u056F\u0581\u056B\u0580 \u0569\u056B\u0574\u056B\u0576 \u0587 \u056D\u0576\u0561\u0575\u056B\u0580 \u0578\u0582\u056A\u0565\u0572 \u056F\u0578\u0566\u0580\u0565\u0580\u0568\u0589";
    else if (nextWinner === observation.seat) reason = "\u0531\u0575\u057D \u0584\u0561\u0580\u057F\u0578\u057E \u0561\u057C\u0561\u057B \u0565\u057D \u0561\u0576\u0581\u0576\u0578\u0582\u0574\u2024 \u0569\u056B\u0574\u0564 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0567 \u057D\u057F\u0561\u0576\u0578\u0582\u0574 \u057E\u0565\u0580\u0581\u0576\u0565\u056C \u0571\u0565\u057C\u0584\u056B \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0568\u0589";
    else reason = "\u0531\u0575\u057D \u0571\u0565\u057C\u0584\u0568 \u0570\u056B\u0574\u0561 \u0579\u0565\u057D \u0570\u0561\u0572\u0569\u0578\u0582\u0574\u2024 \u056D\u0576\u0561\u0575\u056B\u0580 \u0578\u0582\u056A\u0565\u0572 \u0584\u0561\u0580\u057F\u0565\u0580\u0564 \u0570\u0561\u057B\u0578\u0580\u0564 \u0571\u0565\u057C\u0584\u0565\u0580\u056B \u0570\u0561\u0574\u0561\u0580\u0589";
  } else if (card.rank === "A" && card.suit !== trump) reason = "\u0531\u057D\u0578\u057E \u0562\u0561\u0581\u0565\u056C\u0568 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0567 \u057F\u0561\u056C\u056B\u057D \u0570\u0561\u057E\u0561\u0584\u0565\u056C \u0561\u0575\u057D \u0574\u0561\u057D\u057F\u056B \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0568\u055D \u0574\u056B\u0576\u0579\u0587 \u0574\u0580\u0581\u0561\u056F\u056B\u0581\u0576\u0565\u0580\u0568 \u0579\u0561\u056D\u0565\u0576\u0589";
  if (difficulty === "advanced") reason += " \u0540\u0561\u0577\u057E\u056B \u0565\u0576 \u0561\u057C\u0576\u057E\u0565\u056C \u0574\u056B\u0561\u0575\u0576 \u057F\u0565\u057D\u0561\u0576\u0565\u056C\u056B \u056D\u0561\u0572\u0568, \u0562\u0561\u0581\u057E\u0561\u056E \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u0568 \u0587 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580 \u0583\u0561\u056F \u0562\u0561\u0577\u056D\u0578\u0582\u0574\u0576\u0565\u0580\u0568\u0589";
  return { card, reason, confidence: "suggested", alternatives };
}
function chooseBotAction(observation, difficulty = "intermediate", seed = 1) {
  if (observation.turn !== observation.seat && !["trickEnd", "handEnd"].includes(observation.phase)) throw new Error("\u0531\u0575\u057D \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u056B \u0570\u0565\u0580\u0569\u0568 \u0579\u0567\u0589");
  if (observation.phase === "trickEnd") return { type: "collect" };
  if (observation.phase === "handEnd") return { type: "nextHand" };
  if (observation.phase === "doubleResponse") {
    const confident = estimateBid(observation.hand, observation.contract.trump) >= observation.contract.bid + 3;
    return { type: difficulty === "advanced" && confident ? "rekontra" : "accept" };
  }
  if (observation.phase === "auction") {
    const contract = observation.contract;
    if (difficulty !== "beginner" && contract && teamOf(contract.seat) !== teamOf(observation.seat) && !contract.kaput && estimateBid(observation.hand, contract.trump) * 10 > 162 - contract.bid * 10 + 65) return { type: "kontra" };
    const options = [...SUITS, "nt"].map((trump) => ({ trump, estimate: estimateBid(observation.hand, trump) })).sort((a, b) => b.estimate - a.estimate);
    const required = Math.max(8, (contract?.bid ?? 7) + 1);
    if (!contract?.kaput && options[0].estimate >= required && !(contract && teamOf(contract.seat) === teamOf(observation.seat) && options[0].estimate < required + 2)) return { type: "bid", bid: required, trump: options[0].trump };
    return { type: "pass" };
  }
  if (observation.phase !== "play" || !observation.contract) throw new Error("\u0532\u0578\u057F\u0568 \u0561\u0575\u057D \u0583\u0578\u0582\u056C\u0578\u0582\u0574 \u0584\u0561\u0575\u056C \u0579\u0578\u0582\u0576\u056B\u0589");
  if (!observation.announced[observation.seat] && !observation.completedTricks.length && !observation.trick.some((play) => play.seat === observation.seat) && observation.publicDeclarations[observation.seat].length) return { type: "announce" };
  const card = recommendCard(observation, difficulty, seed).card;
  const ownPlayed = [...observation.completedTricks.flatMap((trick) => trick.plays), ...observation.trick].filter((play) => play.seat === observation.seat).map((play) => play.card);
  const originalPair = [...observation.hand, ...ownPlayed].filter((c) => c.suit === observation.contract.trump && ["K", "Q"].includes(c.rank)).length === 2;
  return { type: "play", cardId: card.id, blot: originalPair && card.suit === observation.contract.trump && ["K", "Q"].includes(card.rank) };
}

// src/game/explain.ts
var cardLabel = (card) => `${SUIT_SYMBOLS[card.suit]} ${card.rank}`;
function explainCardMove(hand, trick, trump, seat, card) {
  if (!hand.some((c) => c.id === card.id)) return { legal: false, rule: "discard", title: "\u0531\u0575\u057D \u0569\u0578\u0582\u0572\u0569\u0568 \u0584\u0578 \u0571\u0565\u057C\u0584\u0578\u0582\u0574 \u0579\u0567", reason: "\u0538\u0576\u057F\u0580\u056B\u0580 \u0584\u0578 \u0571\u0565\u057C\u0584\u0578\u0582\u0574 \u0565\u0572\u0561\u056E \u0569\u0572\u0569\u0565\u0580\u056B\u0581 \u0574\u0565\u056F\u0568\u0589 \u054D\u0565\u0572\u0561\u0576\u056B\u0576 \u0561\u0580\u0564\u0565\u0576 \u0564\u0580\u057E\u0561\u056E \u0569\u0578\u0582\u0572\u0569\u0568 \u0576\u0578\u0580\u056B\u0581 \u056D\u0561\u0572\u0561\u056C \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580 \u0579\u0567\u0589" };
  const legal = legalCards(hand, trick, trump, seat).some((c) => c.id === card.id);
  if (!trick.length) return { legal, rule: "lead", title: "\u0534\u0578\u0582 \u0565\u057D \u0562\u0561\u0581\u0578\u0582\u0574", reason: "\u0534\u0561\u057F\u0561\u0580\u056F \u057D\u0565\u0572\u0561\u0576\u056B \u0561\u057C\u0561\u057B\u056B\u0576 \u0569\u0578\u0582\u0572\u0569\u0568 \u056F\u0561\u0580\u0578\u0572 \u0565\u057D \u0568\u0576\u057F\u0580\u0565\u056C \u0571\u0565\u057C\u0584\u056B\u0564 \u0581\u0561\u0576\u056F\u0561\u0581\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581\u0589 \u0540\u0561\u057B\u0578\u0580\u0564 \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u0576\u0565\u0580\u0568 \u057A\u0565\u057F\u0584 \u0567 \u0570\u0565\u057F\u0587\u0565\u0576 \u0584\u0578 \u0562\u0561\u0581\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0576\u0589" };
  const led = trick[0].card.suit;
  const sameSuit = hand.filter((c) => c.suit === led);
  const winningSeat = trickWinner(trick, trump);
  const winning = trick.find((p) => p.seat === winningSeat).card;
  const hasHigher = hand.some((c) => c.suit === trump && (winning.suit !== trump || cardStrength(c, trump) > cardStrength(winning, trump)));
  if (sameSuit.length) {
    if (card.suit !== led) return { legal: false, rule: "follow", title: "\u0546\u0561\u056D\u055D \u0562\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u0568", reason: `${SUIT_NAMES[led]}\u0578\u057E \u0565\u0576 \u057D\u056F\u057D\u0565\u056C\u0589 \u0541\u0565\u057C\u0584\u056B\u0564 \u0561\u0575\u0564 \u0574\u0561\u057D\u057F\u056B\u0581 ${sameSuit.length} \u0569\u0578\u0582\u0572\u0569 \u056F\u0561, \u0578\u0582\u057D\u057F\u056B \u057A\u0565\u057F\u0584 \u0567 \u0564\u0580\u0561\u0576\u0581\u056B\u0581 \u0574\u0565\u056F\u0568 \u056D\u0561\u0572\u0561\u057D\u0589 \u0546\u0578\u0582\u0575\u0576\u056B\u057D\u056F \u0561\u0574\u0565\u0576\u0561\u0578\u0582\u056A\u0565\u0572 \u056F\u0578\u0566\u056B\u0580\u0568 \u0570\u056B\u0574\u0561 \u0561\u0575\u0564 \u057A\u0561\u0570\u0561\u0576\u057B\u0568 \u0579\u056B \u0583\u0578\u056D\u0578\u0582\u0574\u0589` };
    if (led === trump && hasHigher && !legal) return { legal: false, rule: "raise", title: "\u054A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0562\u0561\u0580\u0571\u0580 \u056F\u0578\u0566\u056B\u0580", reason: `\u053F\u0578\u0566\u056B\u0580\u0578\u057E \u0565\u0576 \u057D\u056F\u057D\u0565\u056C, \u056B\u057D\u056F ${cardLabel(winning)}\u056B\u0581 \u0562\u0561\u0580\u0571\u0580 \u056F\u0578\u0566\u056B\u0580 \u0578\u0582\u0576\u0565\u057D\u0589 \u054A\u0565\u057F\u0584 \u0567 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0565\u057D, \u0576\u0578\u0582\u0575\u0576\u056B\u057D\u056F \u0565\u0569\u0565 \u0570\u056B\u0574\u0561 \u0563\u0578\u0580\u056E\u0568\u0576\u056F\u0565\u0580\u0564 \u0567 \u057F\u0561\u0576\u0578\u0582\u0574\u0589` };
    return { legal: true, rule: "follow", title: led === trump && hasHigher ? "\u053F\u0578\u0566\u056B\u0580\u0568 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0578\u0582\u0574 \u0565\u057D" : "\u0540\u0565\u057F\u0587\u0578\u0582\u0574 \u0565\u057D \u0562\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0576", reason: led === trump && hasHigher ? `\u0554\u0578 \u0568\u0576\u057F\u0580\u0561\u056E \u056F\u0578\u0566\u056B\u0580\u0568 \u0562\u0561\u0580\u0571\u0580 \u0567 \u057D\u0565\u0572\u0561\u0576\u056B ${cardLabel(winning)}\u056B\u0581\u0589 \u0531\u0575\u0564\u057A\u0565\u057D \u056F\u0561\u057F\u0561\u0580\u0578\u0582\u0574 \u0565\u057D \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0565\u056C\u0578\u0582 \u056F\u0561\u0576\u0578\u0576\u0568\u0589` : led === trump ? "\u053F\u0578\u0566\u056B\u0580\u0578\u057E \u0565\u0576 \u057D\u056F\u057D\u0565\u056C\u0589 \u0531\u057E\u0565\u056C\u056B \u0562\u0561\u0580\u0571\u0580 \u056F\u0578\u0566\u056B\u0580 \u0579\u0578\u0582\u0576\u0565\u057D, \u0578\u0582\u057D\u057F\u056B \u056F\u0561\u0580\u0578\u0572 \u0565\u057D \u0571\u0565\u057C\u0584\u056B\u0564 \u0581\u0561\u0576\u056F\u0561\u0581\u0561\u056E \u056F\u0578\u0566\u056B\u0580\u0568 \u057F\u0561\u056C\u0589" : `${SUIT_NAMES[led]}\u0578\u057E \u0565\u0576 \u057D\u056F\u057D\u0565\u056C, \u0587 \u0564\u0578\u0582 \u0576\u0578\u0582\u0575\u0576 \u0574\u0561\u057D\u057F\u056B\u0581 \u0565\u057D \u057F\u0561\u056C\u056B\u057D\u0589 \u0548\u0579 \u056F\u0578\u0566\u0580\u0561\u0575\u056B\u0576 \u0574\u0561\u057D\u057F\u0578\u057E \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0579\u0567 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0565\u056C. \u056F\u0561\u0580\u0578\u0572 \u0565\u057D \u0576\u0578\u0582\u0575\u0576 \u0574\u0561\u057D\u057F\u056B \u0583\u0578\u0584\u0580 \u0569\u0578\u0582\u0572\u0569\u0576 \u0567\u056C \u057F\u0561\u056C\u0589` };
  }
  if (trump === "nt") return { legal, rule: "discard", title: "\u0532\u0578\u0575\u0578\u0582\u0574 \u0579\u0561\u056D\u0565\u056C \u0579\u056F\u0561", reason: `\u0532\u0561\u0581\u057E\u0561\u056E ${SUIT_NAMES[led]}\u056B\u0581 \u0579\u0578\u0582\u0576\u0565\u057D\u0589 \u0532\u0578\u0575\u0578\u0582\u0574 \u056F\u0578\u0566\u056B\u0580 \u0579\u056F\u0561, \u0578\u0582\u057D\u057F\u056B \u056F\u0561\u0580\u0578\u0572 \u0565\u057D \u0581\u0561\u0576\u056F\u0561\u0581\u0561\u056E \u0561\u0575\u056C \u0574\u0561\u057D\u057F\u056B\u0581 \u0569\u0578\u0582\u0572\u0569 \u057F\u0561\u056C\u0589` };
  if (teamOf(winningSeat) === teamOf(seat)) return { legal, rule: "partner", title: "\u0533\u0578\u0580\u056E\u0568\u0576\u056F\u0565\u0580\u0564 \u0561\u0580\u0564\u0565\u0576 \u057F\u0561\u0576\u0578\u0582\u0574 \u0567", reason: `\u0532\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0579\u0578\u0582\u0576\u0565\u057D, \u056B\u057D\u056F \u057D\u0565\u0572\u0561\u0576\u056B \u0561\u0574\u0565\u0576\u0561\u0578\u0582\u056A\u0565\u0572 \u0569\u0578\u0582\u0572\u0569\u0568 \u0563\u0578\u0580\u056E\u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 ${cardLabel(winning)}\u0576 \u0567\u0589 \u0549\u0561\u056D\u0565\u056C\u0568 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0579\u0567. \u056F\u0561\u0580\u0578\u0572 \u0565\u057D \u0576\u0561\u0587 \u0561\u0575\u056C \u0574\u0561\u057D\u057F\u056B\u0581 \u057F\u0561\u056C\u0589` };
  const trumps = hand.filter((c) => c.suit === trump);
  if (trumps.length) {
    if (card.suit !== trump) return { legal: false, rule: "trump", title: "\u0540\u056B\u0574\u0561 \u056F\u0578\u0566\u056B\u0580\u0576 \u0567 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580", reason: `\u0532\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0579\u0578\u0582\u0576\u0565\u057D, \u0574\u0580\u0581\u0561\u056F\u056B\u0581\u0576 \u0567 \u057F\u0561\u0576\u0578\u0582\u0574, \u056B\u057D\u056F \u0571\u0565\u057C\u0584\u056B\u0564 \u056F\u0578\u0566\u056B\u0580 \u056F\u0561\u0589 \u054A\u0565\u057F\u0584 \u0567 \u056F\u0578\u0566\u056B\u0580 \u057F\u0561\u057D\u055D \u0576\u0578\u0582\u0575\u0576\u056B\u057D\u056F \u0565\u0569\u0565 \u0561\u0575\u0576 \u0579\u056B \u0570\u0561\u0572\u0569\u0578\u0582\u0574\u0589` };
    if (hasHigher && !legal) return { legal: false, rule: "raise", title: "\u0548\u0582\u0576\u0565\u057D \u0561\u057E\u0565\u056C\u056B \u0562\u0561\u0580\u0571\u0580 \u056F\u0578\u0566\u056B\u0580", reason: `${cardLabel(winning)}\u056B\u0581 \u0562\u0561\u0580\u0571\u0580 \u056F\u0578\u0566\u056B\u0580 \u0578\u0582\u0576\u0565\u057D\u0589 \u0538\u0576\u057F\u0580\u056B\u0580 \u0561\u0575\u0576\u057A\u056B\u057D\u056B \u056F\u0578\u0566\u056B\u0580, \u0578\u0580\u0568 \u0570\u0561\u0572\u0569\u0578\u0582\u0574 \u0567 \u057D\u0565\u0572\u0561\u0576\u056B \u056F\u0578\u0566\u0580\u056B\u0576\u0589` };
    return { legal, rule: "trump", title: hasHigher ? "\u0549\u0561\u056D\u0578\u0582\u0574 \u0565\u057D \u0587 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0578\u0582\u0574" : "\u0551\u0561\u056E\u0580 \u056F\u0578\u0566\u056B\u0580\u0576 \u0567\u056C \u0567 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580", reason: hasHigher ? "\u0532\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0579\u0578\u0582\u0576\u0565\u057D, \u0587 \u0584\u0578 \u056F\u0578\u0566\u056B\u0580\u0568 \u0570\u0561\u0572\u0569\u0578\u0582\u0574 \u0567 \u057D\u0565\u0572\u0561\u0576\u056B \u0569\u0572\u0569\u0565\u0580\u056B\u0576\u0589 \u0531\u0575\u057D\u057F\u0565\u0572 \u0579\u0561\u056D\u0565\u056C\u0568 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0567\u0589" : "\u0532\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0579\u0578\u0582\u0576\u0565\u057D, \u0574\u0580\u0581\u0561\u056F\u056B\u0581\u0576 \u0567 \u057F\u0561\u0576\u0578\u0582\u0574\u0589 \u0531\u0575\u057D \u056F\u0561\u0576\u0578\u0576\u0576\u0565\u0580\u0578\u057E \u056F\u0578\u0566\u056B\u0580 \u057F\u0561\u056C\u0568 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0567, \u0576\u0578\u0582\u0575\u0576\u056B\u057D\u056F \u0565\u0580\u0562 \u0564\u0580\u0561\u0576\u0578\u057E \u0579\u0565\u057D \u056F\u0561\u0580\u0578\u0572 \u0570\u0561\u0572\u0569\u0565\u056C\u0589" };
  }
  return { legal, rule: "discard", title: "\u053F\u0561\u0580\u0578\u0572 \u0565\u057D \u0564\u0565\u0576 \u057F\u0561\u056C", reason: "\u0548\u055B\u0579 \u0562\u0561\u0581\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0578\u0582\u0576\u0565\u057D, \u0578\u055B\u0579 \u056F\u0578\u0566\u056B\u0580\u0589 \u053F\u0561\u0580\u0578\u0572 \u0565\u057D \u0581\u0561\u0576\u056F\u0561\u0581\u0561\u056E \u0569\u0578\u0582\u0572\u0569 \u057F\u0561\u056C\u0589 \u0544\u057F\u0561\u056E\u056B\u0580\u055D \u0578\u0580 \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0576 \u0578\u0582 \u0570\u0561\u0572\u0569\u0578\u0572 \u0569\u0572\u0569\u0565\u0580\u0576 \u0561\u0580\u056A\u0565 \u057A\u0561\u0570\u0565\u056C\u0589" };
}

// play/engine-adapter.mjs
var suits = { S: "spades", H: "hearts", D: "diamonds", C: "clubs", N: "nt" };
var suitCode = Object.fromEntries(Object.entries(suits).map(([key, value]) => [value, key]));
var SUIT_NAMES2 = Object.fromEntries(Object.entries(suits).map(([key, suit]) => [key, SUIT_NAMES[suit]]));
var SUIT_SYMBOLS2 = Object.fromEntries(Object.entries(suits).map(([key, suit]) => [key, SUIT_SYMBOLS[suit]]));
var viewCard = (card) => ({ id: suitCode[card.suit] + card.rank, suit: suitCode[card.suit], rank: card.rank });
var viewPlay = ({ seat, card }) => ({ seat, card: viewCard(card) });
var cardLabel2 = (card) => `${SUIT_SYMBOLS2[card.suit]} ${card.rank}`;
var bidName = (amount, suit) => `${amount} ${SUIT_NAMES2[suit].toLowerCase()}`;
var labels = { pass: "\u053C\u0561\u057E \u0565\u0574", double: "\u0554\u0578\u0582\u0561\u0576\u0577", redouble: "\u054D\u0578\u0582\u0580", announce: "\u0540\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0565\u056C \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568", next: "\u0540\u0561\u057B\u0578\u0580\u0564 \u0562\u0561\u056A\u0561\u0576\u0578\u0582\u0574", accept: "\u0538\u0576\u0564\u0578\u0582\u0576\u0565\u056C \u0584\u0578\u0582\u0561\u0576\u0577\u0568" };
function actionLabel(action) {
  if (action.type === "bid") return bidName(action.amount, action.suit) + (action.kaput ? " \xB7 \u056F\u0561\u057A\u0578\u0582\u057F" : "");
  if (action.type === "play") return cardLabel2({ suit: action.cardId[0], rank: action.cardId.slice(1) });
  return labels[action.type] ?? "";
}
function viewContract(contract) {
  if (!contract) return null;
  return {
    seat: contract.seat,
    amount: contract.bid,
    suit: suitCode[contract.trump],
    kaput: contract.kaput,
    doubling: contract.doubling,
    multiplier: (contract.trump === "nt" ? [2, 3, 5] : [1, 2, 4])[contract.doubling]
  };
}
function externalAction(action) {
  const type = action.type ?? action.kind;
  if (type === "bid") return { type, amount: action.bid, suit: suitCode[action.trump], kaput: Boolean(action.kaput) };
  if (type === "play") {
    const [suit, rank] = action.cardId.split("-");
    return { type, cardId: suitCode[suit] + rank, blot: action.blot };
  }
  return { type: { kontra: "double", rekontra: "redouble", accept: "pass", nextHand: "next" }[type] ?? type };
}
function createGame2({ names = SEAT_NAMES, target = 101, dealer = 3, rng: rng2, difficulty = "intermediate" } = {}) {
  const seed = rng2 ? Math.floor(rng2() * 4294967296) : globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  const core = createGame(seed, target || 101);
  if (!Number.isInteger(dealer) || dealer < 0 || dealer > 3 || ![0, 101, 151, 201, 301].includes(target)) throw new Error("\u054D\u0565\u0572\u0561\u0576\u056B \u056F\u0561\u0580\u0563\u0561\u057E\u0578\u0580\u0578\u0582\u0574\u0568 \u057D\u056D\u0561\u056C \u0567\u0589");
  core.dealer = dealer;
  core.turn = (dealer + 1) % 4;
  return { core, names: [...names], phase: "bidding", turn: core.turn, target, difficulty, calls: [], records: [[], [], [], []] };
}
function canAnnounce(core, seat) {
  return core.phase === "play" && !core.completedTricks.length && !core.announced[seat] && core.declarations[seat].length > 0;
}
function pairCall(core, seat, card) {
  if (core.phase !== "play" || card.suit !== core.contract.trump || !["K", "Q"].includes(card.rank)) return null;
  const isPairCard = (candidate) => candidate.suit === card.suit && ["K", "Q"].includes(candidate.rank);
  if (core.originalHands[seat].filter(isPairCard).length !== 2) return null;
  const first = core.hands[seat].filter(isPairCard).length === 2;
  return { blotCall: first ? "blot" : "reblot", priorBlotMissed: !first && !core.blotCalled[seat] };
}
function publicCalls(state) {
  if (Array.isArray(state.calls)) return state.calls;
  const core = state.core;
  const calls = [];
  const tricks = core.completedTricks.map((trick) => trick.plays);
  if (core.phase === "play") tricks.push(core.trick);
  for (const [index, plays] of tricks.entries()) {
    for (const { seat, card } of plays) {
      if (core.blotCalled[seat] && card.suit === core.contract?.trump && ["K", "Q"].includes(card.rank)) {
        const blotCall = calls.some((call) => call.seat === seat) ? "reblot" : "blot";
        calls.push({ seat, cardId: viewCard(card).id, blotCall, trick: index + 1 });
      }
    }
  }
  return calls;
}
function speechFor(round, dealer, announced, declarations, bids, calls) {
  const events = [];
  const say = (seat, type, text, trick) => events.push({ id: events.length + 1, round, seat, type, text, trick });
  const pair = (call) => say(call.seat, call.blotCall, call.blotCall === "blot" ? "\u0532\u056C\u0578\u057F" : "\u054C\u0565\u0562\u056C\u0578\u057F", call.trick);
  for (const [index, bid] of bids.entries()) {
    const type = bid.type === "pass" && bids[index - 1]?.type === "double" ? "accept" : bid.type;
    say(bid.seat, type, type === "accept" ? "\u0538\u0576\u0564\u0578\u0582\u0576\u0578\u0582\u0574 \u0565\u0574 \u0584\u0578\u0582\u0561\u0576\u0577\u0568" : actionLabel(bid), 0);
  }
  for (let offset = 1; offset <= 4; offset++) {
    const seat = (dealer + offset) % 4;
    if (announced[seat]) {
      const names = (declarations[seat] ?? []).map((set) => set.name);
      say(seat, "announce", names.join(" \u0587 ") || "\u0540\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576", 1);
    }
    const call = calls.find((item) => item.trick === 1 && item.seat === seat);
    if (call) pair(call);
  }
  for (const call of calls) if (call.trick > 1) pair(call);
  return events;
}
function deriveSpeech(view) {
  if (Array.isArray(view.speech)) return view.speech;
  let calls = view.calls;
  if (!Array.isArray(calls)) {
    const tricks = (view.tricks ?? []).map((trick) => trick.plays);
    if (view.trick?.length) tricks.push(view.trick);
    calls = tricks.flatMap((plays, index) => plays.filter((play) => play.blotCall).map((play) => ({
      seat: play.seat,
      blotCall: play.blotCall,
      trick: index + 1
    })));
  }
  return speechFor(view.round, view.dealer, view.announced ?? [], view.declarations ?? [], view.bids ?? [], calls);
}
function legalActions(state, seat = state.turn) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) return [];
  if (state.phase === "roundEnd") return [{ type: "next" }];
  if (state.phase === "finished" || seat !== state.turn) return [];
  const core = state.core;
  if (core.phase === "doubleResponse") return [{ type: "pass" }, { type: "redouble" }];
  if (core.phase === "play") {
    const actions = legalCards(core.hands[seat], core.trick, core.contract.trump, seat).map((card) => ({
      type: "play",
      cardId: viewCard(card).id,
      ...pairCall(core, seat, card)
    }));
    if (canAnnounce(core, seat)) actions.push({ type: "announce" });
    return actions;
  }
  const options = [{ type: "pass" }];
  if (core.contract && core.contract.seat % 2 !== seat % 2) options.push({ type: "double" });
  const start = (core.contract?.bid ?? 7) + 1;
  for (let offset = 0; offset < Math.max(12, 36 - start); offset++) {
    const amount = start + offset;
    if (!Number.isSafeInteger(amount)) break;
    for (const suit of Object.keys(suits)) {
      if (!core.contract?.kaput) options.push({ type: "bid", suit, amount });
      if (amount >= 25) options.push({ type: "bid", suit, amount, kaput: true });
    }
  }
  return options;
}
function internalAction(core, seat, action) {
  switch (action?.type) {
    case "pass":
      return { type: core.phase === "doubleResponse" ? "accept" : "pass" };
    case "bid":
      if (!Object.hasOwn(suits, action.suit) || typeof action.amount !== "number" || action.kaput !== void 0 && typeof action.kaput !== "boolean") break;
      return { type: "bid", trump: suits[action.suit], bid: action.amount, kaput: action.kaput === true };
    case "double":
      return { type: "kontra" };
    case "redouble":
      return { type: "rekontra" };
    case "next":
      return { type: "nextHand" };
    case "announce":
      if (canAnnounce(core, seat)) return { type: "announce" };
      break;
    case "play": {
      const card = core.hands[seat].find((candidate) => viewCard(candidate).id === action.cardId);
      if (!card) break;
      if (action.blot !== void 0 && typeof action.blot !== "boolean") break;
      const eligible = Boolean(pairCall(core, seat, card));
      if (action.blot === true && !eligible) break;
      return { type: "play", cardId: card.id, blot: action.blot ?? eligible };
    }
  }
  throw new Error("\u0531\u0575\u057D \u0584\u0561\u0575\u056C\u0568 \u0570\u0561\u057D\u0561\u0576\u0565\u056C\u056B \u0579\u0567\u0589");
}
function publicSeed(observation) {
  const key = JSON.stringify([
    observation.seat,
    observation.hand.map((card) => card.id),
    observation.auction,
    observation.completedTricks.map((trick) => trick.plays.map((play) => play.card.id)),
    observation.trick.map((play) => play.card.id)
  ]);
  let seed = 2166136261;
  for (let index = 0; index < key.length; index++) seed = Math.imul(seed ^ key.charCodeAt(index), 16777619);
  return seed >>> 0;
}
function botAction(state, seat = state.turn) {
  if (state.phase === "roundEnd") return { type: "next" };
  if (state.phase === "finished" || state.turn !== seat) throw new Error("\u0531\u0575\u057D \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u056B \u0570\u0565\u0580\u0569\u0568 \u0579\u0567\u0589");
  const observation = getObservation(state.core, seat);
  return externalAction(chooseBotAction(observation, state.difficulty, publicSeed(observation)));
}
function declarationReview(observation, announced) {
  const sets = observation.publicDeclarations[observation.seat];
  const label = sets.map((set) => `${set.name} (${set.points})`).join(", ");
  return {
    kind: "bid",
    grade: announced ? "best" : "inaccuracy",
    missedDeclaration: !announced,
    actual: announced ? label : "\u0531\u057C\u0561\u057B\u056B\u0576 \u0569\u0578\u0582\u0572\u0569\u0576 \u0561\u057C\u0561\u0576\u0581 \u0570\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0578\u0582\u0569\u0575\u0561\u0576",
    better: announced ? label : `\u0540\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0565\u056C\u055D ${label}`,
    explanation: announced ? "\u0540\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568 \u056A\u0561\u0574\u0561\u0576\u0561\u056F\u056B\u0576 \u0570\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0565\u0581\u056B\u0580\u0589 \u0531\u0575\u0576 \u056F\u0570\u0561\u0577\u057E\u057E\u056B, \u0565\u0569\u0565 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576 \u0561\u0576\u0581\u0576\u056B\u0589" : "\u0531\u057C\u0561\u057B\u056B\u0576 \u0569\u0578\u0582\u0572\u0569\u0568 \u0564\u0576\u0565\u056C\u0578\u0582\u0581 \u0561\u057C\u0561\u057B \u056F\u0561\u0580\u0578\u0572 \u0567\u056B\u0580 \u0570\u0561\u0575\u057F\u0576\u0565\u056C \u0561\u0575\u057D \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568\u0589 \u0532\u0561\u0581 \u0569\u0578\u0572\u0576\u0565\u056C\u0578\u0582 \u0564\u0565\u057A\u0584\u0578\u0582\u0574 \u0561\u0575\u0576 \u0561\u0575\u056C\u0587\u057D \u0579\u056B \u0574\u0561\u057D\u0576\u0561\u056F\u0581\u0578\u0582\u0574 \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u056B \u0570\u0561\u0577\u057E\u0561\u0580\u056F\u056B\u0576\u0589"
  };
}
var nativeLabel = (card) => cardLabel2(viewCard(card));
function bidEvidence(hand, suit) {
  const trump = suits[suit];
  if (suit === "N") {
    const aces = hand.filter((card) => card.rank === "A");
    return aces.length ? `\u0532\u0578\u0575\u0578\u0582\u0574 \u0571\u0565\u057C\u0584\u056B\u0564 \u0561\u0574\u0565\u0576\u0561\u0561\u0580\u056A\u0565\u0584\u0561\u057E\u0578\u0580 \u0569\u0572\u0569\u0565\u0580\u0576 \u0567\u056B\u0576 \u057F\u0578\u0582\u0566\u0565\u0580\u0568\u055D ${aces.map(nativeLabel).join(", ")}\u0589` : "\u0541\u0565\u057C\u0584\u056B\u0564 \u057F\u0578\u0582\u0566 \u0579\u056F\u0561\u0580\u2024 \u0562\u0578\u0575\u0578\u0582\u0574 \u0575\u0578\u0582\u0580\u0561\u0584\u0561\u0576\u0579\u0575\u0578\u0582\u0580 \u057F\u0578\u0582\u0566 19 \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0574\u056B\u0561\u057E\u0578\u0580 \u0567\u0589";
  }
  const held = hand.filter((card) => card.suit === trump).sort((a, b) => cardStrength(b, trump) - cardStrength(a, trump));
  return held.length ? `\u0541\u0565\u057C\u0584\u056B\u0564 ${held.length} \u056F\u0578\u0566\u0580 \u056F\u0561\u0580, \u0561\u0574\u0565\u0576\u0561\u0578\u0582\u056A\u0565\u0572\u0568\u055D ${nativeLabel(held[0])}\u0589` : "\u0538\u0576\u057F\u0580\u057E\u0561\u056E \u0574\u0561\u057D\u057F\u056B\u0581 \u0569\u0578\u0582\u0572\u0569 \u0579\u0578\u0582\u0576\u0565\u056B\u0580\u2024 \u056F\u0578\u0566\u0580\u0578\u057E \u0571\u0565\u057C\u0584 \u057E\u0565\u0580\u0581\u0576\u0565\u056C\u0568 \u056F\u0561\u056D\u057E\u0561\u056E \u0567\u0580 \u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 \u0569\u0572\u0569\u0565\u0580\u056B\u0581\u0589";
}
function bidReview(observation, action) {
  const best = externalAction(chooseBotAction(observation, "advanced", publicSeed(observation)));
  const response = observation.phase === "doubleResponse";
  const display = (candidate) => response && candidate.type === "pass" ? labels.accept : actionLabel(candidate);
  const record = { kind: "bid", actual: display(action), better: display(best) };
  const estimate = (suit) => estimateBid(observation.hand, suits[suit]);
  const partnerOwns = observation.contract?.seat % 2 === observation.seat % 2;
  if (action.type === "bid") {
    const ceiling = estimate(action.suit);
    const excess = action.amount - ceiling;
    const betterSuit = best.type === "bid" && estimate(best.suit) >= ceiling + 2;
    let grade = "good";
    if (excess >= 4) grade = "mistake";
    else if (excess >= 2 || betterSuit || partnerOwns && best.type === "pass") grade = "inaccuracy";
    else if (best.type === "bid" && best.suit === action.suit && best.amount === action.amount) grade = "best";
    let explanation = `${bidEvidence(observation.hand, action.suit)} \u0531\u0575\u057D \u0574\u0561\u057D\u057F\u0578\u057E \u0563\u0576\u0561\u0570\u0561\u057F\u057E\u0561\u056E \u0570\u0561\u0575\u057F\u0568 \u0574\u0578\u057F ${ceiling} \u0567\u0580\u0589 ${action.amount} \u0561\u057D\u0565\u056C\u0578\u057E\u055D \u0569\u056B\u0574\u056B\u0564 \u0570\u0561\u0574\u0561\u0580 \u057E\u0565\u0580\u0581\u0580\u056B\u0580 ${action.amount * 10} \u0574\u056B\u0561\u057E\u0578\u0580\u056B \u057A\u0561\u0580\u057F\u0561\u057E\u0578\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0589`;
    if (action.kaput) explanation += " \u053F\u0561\u057A\u0578\u0582\u057F\u056B \u0570\u0561\u0574\u0561\u0580 \u0561\u0576\u0570\u0580\u0561\u056A\u0565\u0577\u057F \u0567\u056B\u0576 \u0576\u0561\u0587 \u0562\u0578\u056C\u0578\u0580 \u0578\u0582\u0569 \u0571\u0565\u057C\u0584\u0565\u0580\u0568\u0589";
    if (betterSuit) explanation += ` \xAB${SUIT_NAMES2[best.suit]}\xBB \u057F\u0561\u0580\u0562\u0565\u0580\u0561\u056F\u056B \u0563\u0576\u0561\u0570\u0561\u057F\u0561\u056F\u0561\u0576\u0576 \u0561\u057E\u0565\u056C\u056B \u0562\u0561\u0580\u0571\u0580 \u0567\u0580\u055D \u0574\u0578\u057F ${estimate(best.suit)}\u0589`;
    else if (excess >= 2) explanation += " \u0531\u0575\u057D\u0584\u0561\u0576 \u0562\u0561\u0580\u0571\u0580 \u056D\u0578\u057D\u0584\u0568 \u0574\u0565\u056E\u0561\u057A\u0565\u057D \u056F\u0561\u056D\u057E\u0561\u056E \u0567\u0580 \u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 \u0583\u0561\u056F \u0584\u0561\u0580\u057F\u0565\u0580\u056B\u0581\u0589";
    else if (partnerOwns && best.type === "pass") explanation += " \u0538\u0576\u056F\u0565\u0580\u0564 \u0561\u0580\u0564\u0565\u0576 \u057E\u0565\u0580\u0581\u0580\u0565\u056C \u0567\u0580 \u057A\u0561\u0575\u0574\u0561\u0576\u0568, \u0587 \u0561\u0575\u0576 \u0562\u0561\u0580\u0571\u0580\u0561\u0581\u0576\u0565\u056C\u0568 \u0574\u0565\u056E\u0561\u0581\u0580\u0565\u0581 \u0569\u056B\u0574\u056B \u057A\u0561\u0580\u057F\u0561\u057E\u0578\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568\u0589";
    else explanation += " \u0540\u0561\u0575\u057F\u0568 \u057F\u0565\u0572\u0561\u057E\u0578\u0580\u057E\u0578\u0582\u0574 \u0567\u0580 \u0571\u0565\u057C\u0584\u056B\u0564 \u0563\u0576\u0561\u0570\u0561\u057F\u057E\u0561\u056E \u0578\u0582\u056A\u056B \u057D\u0561\u0570\u0574\u0561\u0576\u0578\u0582\u0574\u0589";
    return { ...record, grade, explanation };
  }
  if (response || action.type === "double" || best.type === "double") {
    const capacity = estimate(suitCode[observation.contract.trump]);
    const same = action.type === best.type;
    const contract = observation.contract;
    const defenseTarget = Math.max(0, 163 - contract.bid * 10);
    const explanation = `\u054A\u0561\u0575\u0574\u0561\u0576\u0568\u055D ${bidName(contract.bid, suitCode[contract.trump])}\u0589 ${bidEvidence(observation.hand, suitCode[contract.trump])} ` + (response ? `\u0541\u0565\u057C\u0584\u056B\u0564 \u0563\u0576\u0561\u0570\u0561\u057F\u0561\u056F\u0561\u0576\u0568 \u0574\u0578\u057F ${capacity} \u0567\u0580\u0589 \u054D\u0578\u0582\u0580\u0568 \u0574\u0565\u056E\u0561\u0581\u0576\u0578\u0582\u0574 \u0567\u0580 \u0587\u055B \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580 \u0577\u0561\u0570\u0578\u0582\u0574\u0568, \u0587\u055B \u0571\u0561\u056D\u0578\u0572\u0574\u0561\u0576 \u0563\u056B\u0576\u0568\u0589` : `\u0531\u057C\u0561\u0576\u0581 \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u056B\u055D \u057A\u0561\u0577\u057F\u057A\u0561\u0576\u057E\u0578\u0572 \u0569\u056B\u0574\u056B\u0576 \u057A\u0565\u057F\u0584 \u0567\u0580 \u0561\u057C\u0576\u057E\u0561\u0566\u0576 ${defenseTarget} \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0574\u056B\u0561\u057E\u0578\u0580\u055D \u057A\u0561\u0575\u0574\u0561\u0576\u0568 \u0571\u0561\u056D\u0578\u0572\u0565\u056C\u0578\u0582 \u0570\u0561\u0574\u0561\u0580\u0589 \u0554\u0578\u0582\u0561\u0576\u0577\u056B \u0564\u0565\u057A\u0584\u0578\u0582\u0574 \u0570\u0561\u0572\u0569\u0578\u0572 \u056F\u0578\u0572\u0574\u0576 \u0561\u0574\u0562\u0578\u0572\u057B \u0562\u0561\u056A\u0561\u0576\u0574\u0561\u0576 \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0576 \u0567 \u057D\u057F\u0561\u0576\u0578\u0582\u0574\u0589`);
    return { ...record, grade: same ? "best" : "inaccuracy", explanation };
  }
  if (best.type === "bid") {
    const supported = estimate(best.suit);
    return {
      ...record,
      grade: supported >= best.amount + 3 ? "mistake" : "inaccuracy",
      explanation: `\u0546\u057E\u0561\u0566\u0561\u0563\u0578\u0582\u0575\u0576 \u0576\u0578\u0580 \u0570\u0561\u0575\u057F\u0568 ${best.amount} \u0567\u0580\u0589 ${bidEvidence(observation.hand, best.suit)} \xAB${SUIT_NAMES2[best.suit]}\xBB \u057F\u0561\u0580\u0562\u0565\u0580\u0561\u056F\u056B \u0563\u0576\u0561\u0570\u0561\u057F\u0561\u056F\u0561\u0576\u0568 \u0574\u0578\u057F ${supported} \u0567\u0580\u0589 \u0553\u0561\u057D\u0578\u057E \u0562\u0561\u0581 \u0569\u0578\u0572\u0565\u0581\u056B\u0580 \u0561\u0575\u0564 \u057F\u0561\u0580\u0562\u0565\u0580\u0561\u056F\u0576 \u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 \u0561\u057C\u0561\u057B\u0561\u0580\u056F\u0565\u056C\u0578\u0582 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568\u0589`
    };
  }
  const floor = (observation.contract?.bid ?? 7) + 1;
  return { ...record, grade: "best", explanation: partnerOwns ? "\u0532\u0561\u0580\u0571\u0580 \u0570\u0561\u0575\u057F\u0568 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B\u0576\u0576 \u0567\u0580\u0589 \u0553\u0561\u057D\u0568 \u057A\u0561\u0570\u0565\u0581 \u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 \u057A\u0561\u0575\u0574\u0561\u0576\u0568 \u0587 \u0569\u056B\u0574\u056B\u0581 \u0570\u0561\u057E\u0565\u056C\u0575\u0561\u056C \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580 \u0579\u057A\u0561\u0570\u0561\u0576\u057B\u0565\u0581\u0589" : `\u0540\u0561\u057B\u0578\u0580\u0564 \u0570\u0561\u0575\u057F\u0568 \u057D\u056F\u057D\u057E\u0578\u0582\u0574 \u0567\u0580 ${floor}-\u056B\u0581\u0589 \u0541\u0565\u057C\u0584\u056B\u0564 \u0578\u0582\u056A\u0568 \u0584\u056B\u0579 \u0570\u056B\u0574\u0584 \u0567\u0580 \u057F\u0561\u056C\u056B\u057D \u0561\u057E\u0565\u056C\u056B \u0562\u0561\u0580\u0571\u0580 \u056D\u0578\u057D\u0584\u056B \u0570\u0561\u0574\u0561\u0580\u0589` };
}
function whyPlay(observation, card) {
  const { trick, seat, contract } = observation;
  const trump = contract.trump;
  const face = nativeLabel(card);
  const value = cardPoints(card, trump);
  if (!trick.length) {
    if (card.suit === trump && card.rank === "J") return "\u053F\u0578\u0566\u0580\u056B \u057E\u0561\u056C\u0565\u057F\u056B\u0581 \u0578\u0582\u056A\u0565\u0572 \u0569\u0578\u0582\u0572\u0569 \u0579\u056F\u0561\u0589 \u0534\u0580\u0561\u0576\u0578\u057E \u0562\u0561\u0581\u0565\u056C\u0578\u057E\u055D \u0574\u0575\u0578\u0582\u057D \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u0576\u0565\u0580\u056B\u0581 \u056F\u0578\u0566\u0580 \u0565\u057D \u0570\u0561\u0576\u0578\u0582\u0574 \u0587 \u057A\u0561\u0570\u0578\u0582\u0574 \u0571\u0565\u057C\u0584\u0568\u0589";
    if (card.rank === "A" && card.suit !== trump) return `${face} \u0562\u0561\u0581\u0565\u056C\u0578\u057E\u055D \u0583\u0578\u0580\u0571\u0578\u0582\u0574 \u0565\u057D \u057E\u0565\u0580\u0581\u0576\u0565\u056C \u0574\u0561\u057D\u057F\u056B\u0564 \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0568, \u0584\u0561\u0576\u056B \u0564\u0565\u057C \u0574\u0575\u0578\u0582\u057D\u0576\u0565\u0580\u0568 \u0576\u0578\u0582\u0575\u0576 \u0574\u0561\u057D\u057F\u056B\u0581 \u0578\u0582\u0576\u0565\u0576\u0589`;
    if (card.suit === trump) return `\u053F\u0578\u0566\u0580\u0578\u057E \u0562\u0561\u0581\u0565\u056C\u056B\u057D \u0574\u0575\u0578\u0582\u057D\u0576\u0565\u0580\u0568 \u057A\u0561\u0580\u057F\u0561\u057E\u0578\u0580 \u0565\u0576 \u056F\u0578\u0566\u0580 \u057F\u0561\u056C, \u0565\u0569\u0565 \u0578\u0582\u0576\u0565\u0576\u0589 \u0531\u0575\u0564\u057A\u0565\u057D \u0576\u0580\u0561\u0576\u0581 \u0574\u0578\u057F \u0561\u057E\u0565\u056C\u056B \u0584\u056B\u0579 \u056F\u0578\u0566\u0580 \u056F\u0574\u0576\u0561 \u0570\u0565\u057F\u0578 \u0579\u0561\u056D\u0565\u056C\u0578\u0582 \u0570\u0561\u0574\u0561\u0580\u0589`;
    return `${face} \u0574\u0561\u057D\u057F\u0576 \u0567 \u0578\u0580\u0578\u0577\u0578\u0582\u0574 \u0561\u0575\u057D \u0571\u0565\u057C\u0584\u056B \u0570\u0561\u0574\u0561\u0580\u0589 \u0531\u0575\u0564 \u0569\u0578\u0582\u0572\u0569\u0568 ${value} \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0574\u056B\u0561\u057E\u0578\u0580 \u0561\u0580\u056A\u0565\u0589`;
  }
  const previous = trickWinner(trick, trump);
  const next = trickWinner([...trick, { seat, card }], trump);
  const last = trick.length === 3;
  if (previous % 2 === seat % 2) {
    if (last) return `\u0544\u056B\u0576\u0579\u0587 \u057E\u0565\u0580\u057B\u056B\u0576 \u0584\u0561\u0575\u056C\u0564 \u0568\u0576\u056F\u0565\u0580\u0564 \u0561\u0580\u0564\u0565\u0576 \u057F\u0561\u0576\u0578\u0582\u0574 \u0567\u0580\u0589 ${face} \u0569\u0572\u0569\u056B ${value} \u0574\u056B\u0561\u057E\u0578\u0580\u0576 \u0567\u056C \u056F\u0574\u0576\u0561 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B\u0576\u0589`;
    if (next === seat) return `${face} \u0569\u0578\u0582\u0572\u0569\u0568 \u0563\u0565\u0580\u0561\u0566\u0561\u0576\u0581\u0578\u0582\u0574 \u0567 \u0568\u0576\u056F\u0565\u0580\u0578\u057B\u0564 \u0569\u0578\u0582\u0572\u0569\u0568\u0589 \u0539\u056B\u0574\u0564 \u0561\u057C\u0561\u0575\u056A\u0574 \u057F\u0561\u0576\u0578\u0582\u0574 \u0567, \u0562\u0561\u0575\u0581 \u0571\u0565\u057C\u0584\u0568 \u0564\u0565\u057C \u0579\u056B \u0561\u057E\u0561\u0580\u057F\u057E\u0565\u056C\u0589`;
    return `\u0544\u056B\u0576\u0579\u0587 \u0584\u0578 \u0584\u0561\u0575\u056C\u0568 \u057F\u0561\u0576\u0578\u0582\u0574 \u0567\u0580 \u0568\u0576\u056F\u0565\u0580\u0564\u0589 ${face} \u0569\u0572\u0569\u0578\u057E \u0569\u056B\u0574\u056B \u0561\u057C\u0561\u057B\u0561\u057F\u0561\u0580 \u0569\u0578\u0582\u0572\u0569\u0568 \u0574\u0576\u0578\u0582\u0574 \u0567 \u0576\u0580\u0561 \u0574\u0578\u057F\u0589`;
  }
  if (next === seat) return last ? `${face} \u0569\u0572\u0569\u0578\u057E \u057E\u0565\u0580\u057B\u056B\u0576\u0576 \u0565\u057D \u056D\u0561\u0572\u0578\u0582\u0574 \u0578\u0582 \u0571\u0565\u057C\u0584\u0568 \u057E\u0565\u0580\u0581\u0576\u0578\u0582\u0574 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B \u0570\u0561\u0574\u0561\u0580\u0589` : `${face} \u0569\u0578\u0582\u0572\u0569\u0568 \u0570\u0561\u0572\u0569\u0578\u0582\u0574 \u0567 \u0574\u0580\u0581\u0561\u056F\u0581\u056B \u0562\u0561\u0581\u0561\u056E \u0569\u0572\u0569\u056B\u0576\u0589 \u0540\u0561\u057B\u0578\u0580\u0564 \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u0568 \u0564\u0565\u057C \u056F\u0561\u0580\u0578\u0572 \u0567 \u0583\u0578\u056D\u0565\u056C \u0561\u0580\u0564\u0575\u0578\u0582\u0576\u0584\u0568\u0589`;
  return `${face} \u0569\u0578\u0582\u0572\u0569\u0568 \u0579\u056B \u0563\u0565\u0580\u0561\u0566\u0561\u0576\u0581\u0578\u0582\u0574 \u057D\u0565\u0572\u0561\u0576\u056B \u0578\u0582\u056A\u0565\u0572\u0561\u0563\u0578\u0582\u0575\u0576 \u0569\u0578\u0582\u0572\u0569\u0568\u0589 \u0534\u0580\u0561 \u0561\u0580\u056A\u0565\u0584\u0568 ${value} \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0574\u056B\u0561\u057E\u0578\u0580 \u0567\u0589`;
}
function playReview(observation, action) {
  const played = observation.hand.find((card) => viewCard(card).id === action.cardId);
  const suggestion = recommendCard(observation, "advanced", publicSeed(observation));
  const best = suggestion.card;
  const actual = cardLabel2(viewCard(played));
  const better = cardLabel2(viewCard(best));
  const record = { kind: "play", actual, better };
  if (suggestion.confidence === "forced") {
    const rule = explainCardMove(observation.hand, observation.trick, observation.contract.trump, observation.seat, played);
    return { ...record, grade: "forced", explanation: observation.hand.length === 1 ? `\u0541\u0565\u057C\u0584\u056B\u0564 \u057E\u0565\u0580\u057B\u056B\u0576 \u0569\u0578\u0582\u0572\u0569\u0568 ${actual} \u0567\u0580\u0589 \u0531\u0575\u056C \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0579\u0578\u0582\u0576\u0565\u056B\u0580\u0589` : `${rule.reason} \u0554\u0578 \u0574\u056B\u0561\u056F \u0569\u0578\u0582\u0575\u056C\u0561\u057F\u0580\u0565\u056C\u056B \u0584\u0561\u0575\u056C\u0568 ${actual} \u0567\u0580\u0589` };
  }
  const reason = whyPlay(observation, best);
  if (played.id === best.id) return { ...record, grade: "best", explanation: `${actual} \u0569\u0572\u0569\u0578\u057E \u056D\u0561\u0572\u0568 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580 \u0562\u0561\u0577\u056D\u0578\u0582\u0574\u0576\u0565\u0580\u0578\u0582\u0574 \u056C\u0561\u057E\u0561\u0563\u0578\u0582\u0575\u0576 \u0574\u056B\u057B\u056B\u0576 \u0561\u0580\u0564\u0575\u0578\u0582\u0576\u0584\u0576 \u0567\u0580 \u057F\u0561\u056C\u056B\u057D\u0589 ${reason}` };
  const estimate = suggestion.alternatives?.find((value) => value.cardId === played.id);
  const advantage = estimate ? Math.max(0, estimate.loss - 1.5 * estimate.standardError) : 0;
  const grade = advantage >= 28 ? "mistake" : advantage >= 9 ? "inaccuracy" : "good";
  let explanation = grade === "good" ? "\u0553\u0578\u0580\u0571\u0561\u0580\u056F\u057E\u0561\u056E \u0562\u0561\u0577\u056D\u0578\u0582\u0574\u0576\u0565\u0580\u0578\u057E \u0561\u0575\u057D \u0565\u0580\u056F\u0578\u0582 \u0584\u0561\u0575\u056C\u0565\u0580\u056B \u0574\u056B\u057B\u0587 \u057E\u057D\u057F\u0561\u0570\u0565\u056C\u056B \u0574\u0565\u056E \u057F\u0561\u0580\u0562\u0565\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0579\u0565\u0580\u0587\u0561\u0581\u0589" : `\u0546\u0578\u0582\u0575\u0576 \u0570\u0576\u0561\u0580\u0561\u057E\u0578\u0580 \u0562\u0561\u0577\u056D\u0578\u0582\u0574\u0576\u0565\u0580\u0568 \u0565\u0580\u056F\u0578\u0582 \u0569\u0572\u0569\u0578\u057E \u0567\u056C \u056D\u0561\u0572\u0561\u0580\u056F\u0565\u056C\u056B\u057D\u055D ${better} \u0584\u0561\u0575\u056C\u0578\u057E \u0569\u056B\u0574\u0565\u0580\u056B \u0574\u056B\u057B\u0587 \u0570\u0561\u0577\u057E\u056B \u057F\u0561\u0580\u0562\u0565\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568 \u0574\u056B\u057B\u056B\u0576\u0578\u0582\u0574 \u0574\u0578\u057F ${Number((estimate.loss / 10).toFixed(1))} \u0574\u056B\u0561\u057E\u0578\u0580\u0578\u057E \u0561\u057E\u0565\u056C\u056B \u0562\u0561\u0580\u0565\u0576\u057A\u0561\u057D\u057F \u0567\u0580 \u0584\u0578 \u0569\u056B\u0574\u056B \u0570\u0561\u0574\u0561\u0580\u0589`;
  const trump = observation.contract.trump;
  if (observation.trick.length === 3) {
    const winnerAfter = (card) => trickWinner([...observation.trick, { seat: observation.seat, card }], trump) % 2;
    const ours = observation.seat % 2;
    if (winnerAfter(played) !== ours && winnerAfter(best) === ours) {
      const points = observation.trick.reduce((sum, play) => sum + cardPoints(play.card, trump), cardPoints(best, trump)) + (observation.completedTricks.length === 7 ? 10 : 0);
      explanation += ` \u0534\u0578\u0582 \u057E\u0565\u0580\u057B\u056B\u0576\u0576 \u0567\u056B\u0580 \u056D\u0561\u0572\u0578\u0582\u0574\u0589 ${better} \u0569\u0572\u0569\u0578\u057E \u0569\u056B\u0574\u0564 \u0570\u0565\u0576\u0581 \u0561\u0575\u057D \u0571\u0565\u057C\u0584\u0578\u0582\u0574 \u056F\u057E\u0565\u0580\u0581\u0576\u0565\u0580 ${points} \u0574\u056B\u0561\u057E\u0578\u0580\u0589`;
      return { ...record, grade, explanation };
    }
  }
  explanation += " " + reason;
  return { ...record, grade, explanation };
}
function settlePair(core, seat, entries) {
  const calls = entries.filter((entry) => entry.round === core.handNo && entry.pairCall);
  if (!calls.length) return;
  const team = seat % 2;
  const actual = core.roundResult;
  const missed = calls.filter((entry) => !entry.spoken);
  const credited = core.blotCalled[seat];
  const blotCalled = [...core.blotCalled];
  blotCalled[seat] = !credited;
  const comparison = scoreHand({ ...core, blotCalled });
  const scoreline = (result) => `${result.awarded[team]}\u2013${result.awarded[1 - team]}`;
  if (credited) {
    calls.at(-1).explanation += ` \u0536\u0578\u0582\u0575\u0563\u056B 20 \u0574\u056B\u0561\u057E\u0578\u0580\u0568 \u0563\u0578\u0582\u0574\u0561\u0580\u057E\u0565\u0581 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B \u0570\u0561\u0577\u057E\u057E\u0578\u0572 \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u056B\u0576\u0589 \u0533\u0580\u0561\u0576\u0581\u057E\u0565\u0581 ${scoreline(actual)}, \u056B\u057D\u056F \u0561\u057C\u0561\u0576\u0581 \u0566\u0578\u0582\u0575\u0563\u056B\u055D ${scoreline(comparison)}\u0589`;
    return;
  }
  if (!missed.length) {
    calls.at(-1).explanation += " \u0531\u0575\u057D \u056F\u0561\u0576\u0579\u0568 \u0573\u056B\u0577\u057F \u0567\u0580\u0589 \u0536\u0578\u0582\u0575\u0563\u056B \u0574\u0575\u0578\u0582\u057D \u056F\u0561\u0576\u0579\u0568 \u0562\u0561\u0581 \u0569\u0578\u0572\u0576\u057E\u0565\u0581, \u0587 \u0561\u0575\u0576 \u0574\u056B\u0561\u057E\u0578\u0580 \u0579\u0562\u0565\u0580\u0565\u0581\u0589";
    return;
  }
  if (missed.length === 1 && missed[0].pairCall === "reblot" && missed[0].priorBlotMissed) {
    missed[0].grade = "good";
    missed[0].better = missed[0].actual;
    missed[0].explanation += " \u0544\u056B\u0561\u0575\u0576 \u0561\u0575\u057D \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568 \u0583\u0578\u056D\u0565\u056C\u0568 \u057E\u0565\u0580\u057B\u0576\u0561\u056F\u0561\u0576 \u0570\u0561\u0577\u057E\u056B \u057E\u0580\u0561 \u0579\u0567\u0580 \u0561\u0566\u0564\u056B\u0589";
    return;
  }
  const delta = comparison.awarded[team] - comparison.awarded[1 - team] - (actual.awarded[team] - actual.awarded[1 - team]);
  missed[0].grade = delta >= 5 ? "mistake" : delta > 0 ? "inaccuracy" : "good";
  missed[0].explanation += ` \u0535\u0580\u056F\u0578\u0582 \u0573\u056B\u0577\u057F \u056F\u0561\u0576\u0579\u056B \u0564\u0565\u057A\u0584\u0578\u0582\u0574 \u0587\u057D 20 \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0574\u056B\u0561\u057E\u0578\u0580 \u056F\u0570\u0561\u0577\u057E\u057E\u0565\u0580\u055D \u0561\u0576\u056F\u0561\u056D \u0574\u0575\u0578\u0582\u057D \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u056B\u0581\u0589 \u0531\u0575\u057D \u0576\u0578\u0582\u0575\u0576 \u056D\u0561\u0572\u0561\u0580\u056F\u0574\u0561\u0574\u0562 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B \u057F\u0565\u057D\u0561\u0576\u056F\u0575\u0578\u0582\u0576\u056B\u0581 \u0570\u0561\u0577\u056B\u057E\u0568 \u056F\u056C\u056B\u0576\u0565\u0580 ${scoreline(comparison)}\u0589 \u0533\u0580\u0561\u0576\u0581\u057E\u0565\u0581 ${scoreline(actual)}\u0589`;
  if (missed.length === 2) {
    missed[1].grade = "good";
    missed[1].better = missed[1].actual;
    missed[1].explanation += " \u0536\u0578\u0582\u0575\u0563\u056B \u0562\u0561\u0581\u0569\u0578\u0572\u0578\u0582\u0574\u0576 \u0561\u0580\u0564\u0565\u0576 \u0563\u0576\u0561\u0570\u0561\u057F\u057E\u0561\u056E \u0567 \u0561\u057C\u0561\u057B\u056B\u0576 \u0569\u0572\u0569\u056B \u0574\u0578\u057F\u0589";
  }
}
function settleReviews(state, core) {
  const actual = core.roundResult;
  const declarer = core.contract.seat;
  const team = declarer % 2;
  const finalBid = actionLabel(externalAction({ ...core.contract, type: "bid" }));
  const bidRecord = state.records[declarer].find((entry) => entry.round === core.handNo && entry.kind === "bid" && entry.actual === finalBid);
  if (bidRecord) {
    const captured = actual.tricks[team] === 8 ? 250 : actual.rawPoints[team];
    bidRecord.explanation += ` \u0532\u0561\u056A\u0561\u0576\u0574\u0561\u0576 \u057E\u0565\u0580\u057B\u0578\u0582\u0574 \u0571\u0565\u0580 \u0569\u056B\u0574\u0576 \u0578\u0582\u0576\u0565\u0580 ${captured} \u0584\u0561\u0580\u057F\u0561\u0575\u056B\u0576 \u0587 ${actual.bonuses[team]} \u0570\u0561\u057E\u0565\u056C\u0575\u0561\u056C \u0574\u056B\u0561\u057E\u0578\u0580\u0589 \u054A\u0561\u0575\u0574\u0561\u0576\u0568 ${actual.made ? "\u056F\u0561\u057F\u0561\u0580\u057E\u0565\u0581" : "\u0579\u056F\u0561\u057F\u0561\u0580\u057E\u0565\u0581"}\u0589`;
  }
  for (let seat = 0; seat < 4; seat++) {
    settlePair(core, seat, state.records[seat]);
    const missed = state.records[seat].find((entry) => entry.round === core.handNo && entry.missedDeclaration);
    if (!missed) continue;
    const announced = [...core.announced];
    announced[seat] = true;
    const alternative = scoreHand({ ...core, announced });
    const team2 = seat % 2;
    const benefit = alternative.awarded[team2] - alternative.awarded[1 - team2] - (actual.awarded[team2] - actual.awarded[1 - team2]);
    if (benefit > 0) {
      missed.grade = benefit >= 5 ? "mistake" : "inaccuracy";
      missed.explanation += ` \u0546\u0578\u0582\u0575\u0576 \u056D\u0561\u0572\u0561\u0580\u056F\u0574\u0561\u0576 \u0564\u0565\u057A\u0584\u0578\u0582\u0574 \u0570\u0561\u0577\u056B\u057E\u0568 \u0571\u0565\u0580 \u0569\u056B\u0574\u056B \u057F\u0565\u057D\u0561\u0576\u056F\u0575\u0578\u0582\u0576\u056B\u0581 \u056F\u056C\u056B\u0576\u0565\u0580 ${alternative.awarded[team2]}\u2013${alternative.awarded[1 - team2]}\u0589 \u0533\u0580\u0561\u0576\u0581\u057E\u0565\u0581 ${actual.awarded[team2]}\u2013${actual.awarded[1 - team2]}\u0589`;
    } else if (benefit === 0) {
      missed.grade = "good";
      missed.explanation += " \u0531\u057E\u0561\u0580\u057F\u057E\u0561\u056E \u0562\u0561\u056A\u0561\u0576\u0578\u0582\u0574\u0576 \u0561\u0575\u057D \u0570\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0578\u0582\u0569\u0575\u0561\u0574\u0562 \u057E\u0565\u0580\u0561\u0570\u0561\u0577\u057E\u0565\u056C\u056B\u057D \u0565\u0580\u056F\u0578\u0582 \u0569\u056B\u0574\u0565\u0580\u056B \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0568 \u0576\u0578\u0582\u0575\u0576\u0576 \u0565\u0576 \u0574\u0576\u0578\u0582\u0574\u0589";
    } else {
      missed.grade = "good";
      missed.better = missed.actual;
      missed.explanation += ` \u0531\u0575\u057D \u0562\u0561\u056A\u0561\u0576\u0574\u0561\u0576 \u0565\u056C\u0584\u0578\u057E \u0570\u0561\u0574\u0561\u0564\u0580\u0578\u0582\u0569\u0575\u0561\u0576 \u0570\u0561\u057E\u0565\u056C\u0575\u0561\u056C \u0574\u056B\u0561\u057E\u0578\u0580\u0576\u0565\u0580\u0568 \u056F\u057D\u057F\u0561\u0576\u0561\u0575\u056B\u0576 \u0574\u0580\u0581\u0561\u056F\u056B\u0581\u0576\u0565\u0580\u0568\u055D ${actual.awarded[1 - team2]}-\u056B \u0583\u0578\u056D\u0561\u0580\u0565\u0576 ${alternative.awarded[1 - team2]}\u0589`;
    }
  }
}
function recordDecisions(state, action, internal) {
  const core = state.core;
  const seat = core.turn;
  const observation = getObservation(core, seat);
  const snapshot = {
    round: core.handNo,
    trick: core.phase === "play" ? core.completedTricks.length + 1 : 0,
    hand: observation.hand.map(viewCard),
    table: observation.trick.map(viewPlay),
    contract: viewContract(core.contract)
  };
  const entries = [];
  if (action.type === "announce" || internal.type === "play" && canAnnounce(core, seat)) {
    entries.push(declarationReview(observation, action.type === "announce"));
  }
  if (action.type === "play") {
    const card = observation.hand.find((candidate) => candidate.id === internal.cardId);
    const call = pairCall(core, seat, card);
    if (call) {
      const word = call.blotCall === "blot" ? "\u0532\u056C\u0578\u057F" : "\u054C\u0565\u0562\u056C\u0578\u057F";
      const suggested = `\xAB${word}\xBB\u055D ${nativeLabel(card)} \u0569\u0572\u0569\u0578\u057E`;
      const spoken = internal.blot;
      entries.push({
        kind: "bid",
        pairCall: call.blotCall,
        priorBlotMissed: call.priorBlotMissed,
        spoken,
        grade: spoken ? "best" : "inaccuracy",
        actual: spoken ? suggested : `${nativeLabel(card)}\u055D \u0561\u057C\u0561\u0576\u0581 \xAB${word}\xBB \u0561\u057D\u0565\u056C\u0578\u0582`,
        better: suggested,
        explanation: call.blotCall === "blot" ? "\u053F\u0578\u0566\u0580\u056B \u0569\u0561\u0563\u0561\u057E\u0578\u0580\u0576 \u0578\u0582 \u0564\u0561\u0574\u0561\u0576 \u0565\u0580\u056F\u0578\u0582\u057D\u0576 \u0567\u056C \u0571\u0565\u057C\u0584\u056B\u0564 \u0567\u056B\u0576\u0589 \u0531\u057C\u0561\u057B\u056B\u0576\u0576 \u056B\u057B\u0565\u0581\u0576\u0565\u056C\u056B\u057D \u0561\u057D\u0578\u0582\u0574 \u0565\u057D \xAB\u0532\u056C\u0578\u057F\xBB, \u056B\u057D\u056F \u0565\u0580\u056F\u0580\u0578\u0580\u0564\u056B \u0570\u0565\u057F\u055D \xAB\u054C\u0565\u0562\u056C\u0578\u057F\xBB\u0589" : call.priorBlotMissed ? "\u0531\u057C\u0561\u057B\u056B\u0576 \u0569\u0572\u0569\u056B \u0570\u0565\u057F \xAB\u0532\u056C\u0578\u057F\xBB \u0579\u0561\u057D\u057E\u0565\u0581\u0589 \u0544\u056B\u0561\u0575\u0576 \u0565\u0580\u056F\u0580\u0578\u0580\u0564 \u056F\u0561\u0576\u0579\u0578\u057E \u0566\u0578\u0582\u0575\u0563\u056B 20 \u0574\u056B\u0561\u057E\u0578\u0580\u0568 \u0579\u056B \u0570\u0561\u0577\u057E\u057E\u0578\u0582\u0574\u0589" : "\u0531\u057C\u0561\u057B\u056B\u0576 \u0569\u0572\u0569\u056B \u0570\u0565\u057F \xAB\u0532\u056C\u0578\u057F\xBB \u0561\u057D\u0565\u056C \u0567\u056B\u0580\u0589 \u0535\u0580\u056F\u0580\u0578\u0580\u0564 \u0569\u0572\u0569\u056B \u0570\u0565\u057F \xAB\u054C\u0565\u0562\u056C\u0578\u057F\xBB \u056F\u0561\u0576\u0579\u0576 \u0567 \u0561\u0574\u0562\u0578\u0572\u057B\u0561\u0581\u0576\u0578\u0582\u0574 \u0566\u0578\u0582\u0575\u0563\u056B \u0570\u0561\u0575\u057F\u0561\u0580\u0561\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568\u0589"
      });
    }
    entries.push(playReview(observation, action));
  } else if (action.type !== "announce") entries.push(bidReview(observation, action));
  return entries.map((entry) => ({ ...snapshot, ...entry }));
}
function applyAction2(state, seat, action, { automated = false } = {}) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3 || state.phase === "finished") throw new Error("\u0531\u0575\u057D \u0584\u0561\u0575\u056C\u0568 \u0570\u0561\u057D\u0561\u0576\u0565\u056C\u056B \u0579\u0567\u0589");
  if (state.phase !== "roundEnd" && state.turn !== seat) throw new Error("\u0531\u0575\u056A\u0574 \u0578\u0582\u0580\u056B\u0577 \u056D\u0561\u0572\u0561\u0581\u0578\u0572\u056B \u0570\u0565\u0580\u0569\u0576 \u0567\u0589");
  const internal = internalAction(state.core, seat, action);
  let next;
  try {
    next = applyAction(state.core, internal);
  } catch {
    throw new Error("\u0531\u0575\u057D \u0584\u0561\u0575\u056C\u0568 \u0579\u056B \u0570\u0561\u0574\u0561\u057A\u0561\u057F\u0561\u057D\u056D\u0561\u0576\u0578\u0582\u0574 \u057D\u0565\u0572\u0561\u0576\u056B \u056F\u0561\u0576\u0578\u0576\u0576\u0565\u0580\u056B\u0576\u0589");
  }
  const records = automated || action.type === "next" ? [] : recordDecisions(state, action, internal);
  if (next.phase === "trickEnd") next = applyAction(next, { type: "collect" });
  if (internal.type === "play" && internal.blot) {
    const card = state.core.hands[seat].find((candidate) => candidate.id === internal.cardId);
    const { blotCall } = pairCall(state.core, seat, card);
    state.calls ??= publicCalls(state);
    state.calls.push({ seat, cardId: action.cardId, blotCall, trick: state.core.completedTricks.length + 1 });
  }
  if (next.handNo !== state.core.handNo) state.calls = [];
  state.records[seat].push(...records);
  state.core = next;
  if (next.roundResult) settleReviews(state, next);
  if (state.target === 0 && next.roundResult && next.phase === "handEnd") {
    next.phase = "matchEnd";
    next.winner = next.scores[0] > next.scores[1] ? 0 : next.scores[1] > next.scores[0] ? 1 : null;
  }
  state.phase = { auction: "bidding", doubleResponse: "bidding", play: "playing", handEnd: "roundEnd", matchEnd: "finished" }[next.phase];
  state.turn = ["roundEnd", "finished"].includes(state.phase) ? null : next.turn;
  return state;
}
function coachingSummary(decisions) {
  const choices = decisions.filter((entry) => entry.grade !== "forced");
  if (!choices.length) return decisions.length ? "\u0554\u0578 \u0562\u0578\u056C\u0578\u0580 \u0561\u0576\u0571\u0576\u0561\u056F\u0561\u0576 \u0584\u0561\u0575\u056C\u0565\u0580\u0568 \u057A\u0561\u0580\u057F\u0561\u0564\u056B\u0580 \u0567\u056B\u0576\u0589 \u0543\u0577\u0563\u0580\u057F\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568 \u0570\u0561\u0577\u057E\u0561\u0580\u056F\u0565\u056C\u0578\u0582 \u0570\u0561\u0574\u0561\u0580 \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0579\u056F\u0561\u0580\u0589" : "\u0533\u0576\u0561\u0570\u0561\u057F\u0565\u056C\u0578\u0582 \u0561\u0576\u0571\u0576\u0561\u056F\u0561\u0576 \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576 \u0579\u056B \u0563\u0580\u0561\u0576\u0581\u057E\u0565\u056C \u0561\u0575\u057D \u056D\u0561\u0572\u0578\u0582\u0574\u0589";
  const focus = choices.find((entry) => entry.grade === "mistake") ?? choices.find((entry) => entry.grade === "inaccuracy");
  const highlight = focus ?? choices.find((entry) => entry.kind === "play" && entry.grade === "best") ?? choices[0];
  const moment = `\u0532\u0561\u056A\u0561\u0576\u0578\u0582\u0574 ${highlight.round}, ${highlight.trick ? `\u0571\u0565\u057C\u0584 ${highlight.trick}` : "\u0562\u0561\u0566\u0561\u0580"}`;
  let summary = `${moment}\u2024 ${highlight.kind === "play" ? "\u056D\u0561\u0572\u0561\u0581\u056B\u0580" : "\u0584\u0578 \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568\u055D"} ${highlight.actual}\u0589`;
  if (focus?.better && focus.better !== focus.actual) summary += ` \u0531\u0575\u057D\u057F\u0565\u0572 \u0561\u057C\u0561\u057B\u0561\u0580\u056F\u0568\u055D ${focus.better}\u0589`;
  if (!focus) summary += " \u0531\u0575\u057D \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0568 \u056C\u0561\u057E \u0563\u0576\u0561\u0570\u0561\u057F\u057E\u0565\u0581\u0589";
  const areas = ["bid", "play"].map((kind) => {
    const area = choices.filter((entry) => entry.kind === kind);
    return { kind, total: area.length, strong: area.filter((entry) => ["best", "good"].includes(entry.grade)).length };
  }).filter((area) => area.total >= 2 && area.strong / area.total >= 0.75).sort((a, b) => b.strong / b.total - a.strong / a.total || b.total - a.total);
  if (areas.length) {
    const area = areas[0];
    summary += ` ${area.kind === "bid" ? "\u053D\u0578\u057D\u0584\u056B" : "\u0554\u0561\u0580\u057F\u0565\u0580\u056B \u056D\u0561\u0572\u0561\u0580\u056F\u0574\u0561\u0576"} ${area.total} \u0568\u0576\u057F\u0580\u0578\u0582\u0569\u0575\u0578\u0582\u0576\u0576\u0565\u0580\u056B\u0581 ${area.strong}-\u0568 \u056C\u0561\u057E \u0563\u0576\u0561\u0570\u0561\u057F\u057E\u0565\u0581\u056B\u0576\u0589`;
  }
  return summary;
}
function reviewFor(state, seat) {
  const decisions = state.records[seat].filter((entry) => state.phase === "finished" || entry.round === state.core.handNo);
  const counts = { best: 0, good: 0, inaccuracy: 0, mistake: 0, forced: 0 };
  decisions.forEach((entry) => counts[entry.grade]++);
  const choices = decisions.length - counts.forced;
  const accuracy = choices ? Math.round(100 * (counts.best + counts.good + counts.inaccuracy * 0.65 + counts.mistake * 0.25) / choices) : null;
  return { decisions, counts, accuracy, summary: coachingSummary(decisions) };
}
function viewFor(state, seat) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) throw new Error("\u053D\u0561\u0572\u0561\u0581\u0578\u0572\u056B \u057F\u0565\u0572\u0568 \u057D\u056D\u0561\u056C \u0567\u0589");
  const core = state.core;
  const observation = getObservation(core, seat);
  const end = ["roundEnd", "finished"].includes(state.phase);
  const result = core.roundResult;
  const calls = publicCalls(state);
  const bids = observation.auction.map((entry) => ({
    seat: entry.seat,
    ...entry.kind === "accept" ? { type: "accept" } : externalAction(entry)
  }));
  const withCall = (play) => {
    const item = viewPlay(play);
    const spoken = calls.find((call) => call.cardId === item.card.id);
    return spoken ? { ...item, blotCall: spoken.blotCall } : item;
  };
  return {
    phase: state.phase,
    turn: state.turn,
    response: core.phase === "doubleResponse",
    seat,
    dealer: core.dealer,
    round: core.handNo,
    names: [...state.names],
    scores: [...core.scores],
    target: state.target,
    winner: core.winner,
    hand: observation.hand.map(viewCard),
    handCounts: observation.handCounts,
    contract: viewContract(core.contract),
    trick: (end ? [] : observation.trick).map(withCall),
    tricks: observation.completedTricks.map((trick) => ({ winner: trick.winner, points: trick.points, plays: trick.plays.map(withCall) })),
    calls: calls.map((call) => ({ ...call })),
    bids,
    speech: speechFor(core.handNo, core.dealer, core.announced, core.declarations, bids, calls),
    announced: observation.announced,
    declarations: observation.publicDeclarations.map((sets) => sets.map((set) => ({ name: set.name, points: set.points, cards: set.cards.map(viewCard) }))),
    legalActions: legalActions(state, seat),
    roundResult: result && {
      points: [...result.rawPoints],
      bonuses: result.bonuses.map((raw) => raw / 10),
      awarded: [...result.awarded],
      made: result.made,
      winner: result.made ? result.declaringTeam : 1 - result.declaringTeam,
      contract: viewContract(core.contract),
      explanations: [...result.explanations],
      tricks: [...result.tricks],
      reverseKaput: result.reverseKaput
    },
    review: end ? reviewFor(state, seat) : null
  };
}
export {
  SUIT_NAMES2 as SUIT_NAMES,
  SUIT_SYMBOLS2 as SUIT_SYMBOLS,
  actionLabel,
  applyAction2 as applyAction,
  botAction,
  cardLabel2 as cardLabel,
  createGame2 as createGame,
  deriveSpeech,
  legalActions,
  viewFor
};
