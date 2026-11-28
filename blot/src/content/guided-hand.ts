import { applyAction, cardPoints, cardStrength, createGame, getObservation, legalCards, trickWinner } from '../game/engine';
import { chooseBotAction } from '../game/ai';
import { SEAT_NAMES, SUIT_NAMES, SUIT_SYMBOLS, teamOf } from '../game/types';
import type { Card, GameAction, GameState } from '../game/types';

export const GUIDED_SEED = 21;
export const createGuidedGame = (): GameState => ({ ...createGame(GUIDED_SEED, 301), advancedOnly: false });
export const guidedFinished = (game: GameState) => game.phase === 'handEnd' || game.phase === 'matchEnd';
export const cardLabel = (card: Card) => `${SUIT_SYMBOLS[card.suit]} ${card.rank}`;
export const person = (seat: number) => seat === 0 ? 'Դու' : SEAT_NAMES[seat];

/** This first deal freezes the auction at an eight-heart teaching contract. Card play remains real. */
export function nextGuidedAction(game: GameState, cardId?: string): GameAction {
  if (game.phase === 'auction') return game.contract ? { type: 'pass' } : { type: 'bid', bid: 8, trump: 'hearts' };
  if (game.phase === 'trickEnd') return { type: 'collect' };
  if (game.phase === 'play' && game.turn === 0) {
    if (!cardId) throw new Error('Սկզբում ընտրիր քո խաղաթուղթը։');
    const selected = game.hands[0].find(c => c.id === cardId);
    const pair = game.originalHands[0].filter(c => c.suit === game.contract!.trump && ['K', 'Q'].includes(c.rank)).length === 2;
    return { type: 'play', cardId, blot: !!selected && pair && selected.suit === game.contract!.trump && ['K', 'Q'].includes(selected.rank) };
  }
  if (game.phase === 'play') return chooseBotAction(getObservation(game, game.turn), 'intermediate', game.seed + game.completedTricks.length * 17 + game.trick.length);
  throw new Error('Ուսումնական բաժանումն ավարտված է։ Կարող ես կրկնել կամ անցնել ինքնուրույն խաղին։');
}
export function advanceGuidedGame(game: GameState, cardId?: string): { game: GameState; action: GameAction; explanation: string } {
  const action = nextGuidedAction(game, cardId);
  const next = applyAction(game, action);
  return { game: next, action, explanation: transitionExplanation(game, next, action) };
}
export function canAnnounceGuided(game: GameState): boolean {
  return game.phase === 'play' && game.turn === 0 && game.hands[0].length === 8 && !game.announced[0] && game.declarations[0].length > 0;
}

export interface GuidedMessage { title: string; text: string; rule?: string }
export function guidedMessage(game: GameState): GuidedMessage {
  if (guidedFinished(game)) return { title: 'Մեկ ամբողջ բաժանում՝ արդեն քո փորձի մեջ։', text: '32 խաղաթուղթը խաղացվեց։ Հիմա առանձին տեսնենք՝ քանի վերցվածք շահեցինք, քանի թղթային միավոր հավաքեցինք և ինչ գրանցվեց ընդհանուր հաշվին։' };
  if (game.phase === 'auction' && !game.contract) return { title: 'Ունես ուժեղ սիրտ։ Ի՞նչ խոստանանք։', text: 'Քո ձեռքում են սրտի J-ն, 9-ը և A-ն։ Այս օրինակում սիրտը կդարձնենք կոզիր։ «Սիրտ՝ 8» ասելով՝ ձեր թիմը պարտավորվում է հավաքել առնվազն 80 միավոր։', rule: 'Աճուրդը պայմանավորվածություն է։ Այն դեռ վերցվածք չէ, և դեռ ոչ մի թուղթ չի խաղացվում։' };
  if (game.phase === 'auction') return { title: game.turn === 0 ? 'Ավարտենք աճուրդը պասով։' : `${person(game.turn)}ի խոսքն է։`, text: game.turn === 0 ? 'Երեք խաղացողն արդեն պաս են ասել։ Մեր տարբերակում աճուրդը փակվում է չորս անընդմեջ պասից հետո։ Դու էլ պաս ասա՝ առանց քո «սիրտ՝ 8» խոսքը փոխելու։' : 'Այս ուսումնական բաժանման մեջ մյուս խաղացողները պաս են ասում։ Պասը նշանակում է՝ «Ես ավելի բարձր խոսք չեմ առաջարկում»։ Կոզիրը դեռ սիրտն է, խոսքը՝ 8։', rule: 'Սա նախապես ընտրված պարզ աճուրդ է։ Ազատ խաղում մրցակիցները կարող են նաև բարձրացնել խոսքը։' };
  if (game.phase === 'trickEnd') {
    const trick = game.completedTricks.at(-1)!;
    const ours = teamOf(trick.winner) === 0;
    return { title: `${person(trick.winner)}${trick.winner === 0 ? ' տարար' : 'ը տարավ'} այս վերցվածքը։`, text: `Չորս խաղացողն էլ մեկական թուղթ դրեցին։ ${ours ? 'Ձեր' : 'Մրցակիցների'} թիմը ստանում է ${trick.points} թղթային միավոր։ ${game.completedTricks.length === 8 ? 'Սա վերջին վերցվածքն է. 10 հավելյալ միավորն արդեն ներառված է։' : 'Հավաքիր թղթերը։ Վերցվածքը տարած խաղացողը կսկսի հաջորդը։'}`, rule: 'Վերցվածքը չորս խաղաթղթի խումբն է։ Ամբողջ բաժանումն ունի ութ այդպիսի խումբ։' };
  }
  if (game.turn !== 0) return { title: `${person(game.turn)}ի քայլն է։ Հետևենք մեկ թղթի։`, text: 'Սեղանին նայիր հերթով. ո՞ր մաստով են բացել, կա՞ կոզիր, և ո՞ւմ թուղթն է այս պահին ամենաուժեղը։ Հաջորդ կոճակը ցույց կտա միայն մեկ քայլ։' };
  if (!game.trick.length) return { title: 'Դու ես բացում այս վերցվածքը։', text: 'Սեղանը դատարկ է։ Կարող ես բացել քո ձեռքի ցանկացած թղթով։ Ընտրիր մեկը, նախ կտեսնես՝ ինչ է նշանակում ընտրությունդ, հետո հաստատիր խաղը։', rule: 'Ընտրելը դեռ խաղալ չէ։ Մինչև հաստատելը կարող ես փոխել միտքդ։' };
  return { title: 'Քո հերթն է։ Սկզբում՝ կանոնը, հետո՝ որոշումը։', text: humanRule(game), rule: 'Լուսավոր նշումով թղթերը թույլատրելի են։ Թույլատրելի լինելը դեռ չի նշանակում, որ բոլոր տարբերակները նույնքան շահավետ են։' };
}
export function humanRule(game: GameState): string {
  if (!game.contract || !game.trick.length) return 'Դու ես սկսում. կարող ես դնել քո ցանկացած թուղթը։';
  const trump = game.contract.trump;
  const led = game.trick[0].card.suit;
  const hand = game.hands[0];
  const followers = hand.filter(c => c.suit === led);
  const winningSeat = trickWinner(game.trick, trump);
  const winning = game.trick.find(p => p.seat === winningSeat)!.card;
  if (followers.length) {
    if (led === trump && followers.some(c => cardStrength(c, trump) > cardStrength(winning, trump))) return `Բացվել է ${SUIT_NAMES[led]}։ Դա կոզիրն է, և դու ունես ${cardLabel(winning)}-ից բարձր կոզիր։ Պետք է բարձրացնես՝ նույնիսկ եթե ընկերդ է առայժմ տանում։`;
    if (led === trump) return `Բացվել է կոզիր՝ ${SUIT_NAMES[led]}։ Բարձր կոզիր չունես, բայց ունես այս մաստից։ Պետք է դնես քո ունեցած կոզրերից մեկը։`;
    return `Բացվել է ${SUIT_NAMES[led]}։ Դու այդ մաստից ունես, ուրեմն պետք է նույն մաստից պատասխանես։ Կոզիր խաղալ դեռ իրավունք չունես։`;
  }
  if (trump === 'nt') return 'Բացված մաստից չունես, իսկ բոյում կոզիր չկա։ Կարող ես գցել քո ցանկացած թուղթը։';
  if (teamOf(winningSeat) === 0) return `Բացված ${SUIT_NAMES[led]}ից չունես, բայց Անին առայժմ տանում է։ Կարող ես գցել ցանկացած թուղթ. չախելը պարտադիր չէ։`;
  const trumps = hand.filter(c => c.suit === trump);
  if (!trumps.length) return `Բացված ${SUIT_NAMES[led]}ից և կոզրից չունես։ Կարող ես գցել ցանկացած թուղթ։`;
  if (trumps.some(c => winning.suit !== trump || cardStrength(c, trump) > cardStrength(winning, trump))) return `Բացված ${SUIT_NAMES[led]}ից չունես, իսկ մրցակիցն է տանում։ Ունես հաղթող կոզիր, ուրեմն պետք է չախես կամ բարձր կոզրով անցնես։`;
  return `Բացված ${SUIT_NAMES[led]}ից չունես և չես կարող բարձրանալ խաղացված կոզրի վրա։ Մեր կանոնով միևնույն է պետք է կոզիր դնես, թեկուզ ցածրը։`;
}
export function choiceExplanation(game: GameState, card: Card): { legal: boolean; text: string } {
  const trump = game.contract?.trump ?? 'hearts';
  const legal = legalCards(game.hands[0], game.trick, trump, 0).some(c => c.id === card.id);
  if (!legal) return { legal, text: `${cardLabel(card)}-ը հիմա խաղալ չի կարելի։ ${humanRule(game)}` };
  const points = cardPoints(card, trump);
  if (!game.trick.length) return { legal, text: `${cardLabel(card)}-ով կբացես նոր վերցվածքը։ Այդ թուղթը ${points} միավոր արժե։ Մյուսները պետք է քո բացած մաստին պատասխանեն, եթե այդ մաստից ունեն։` };
  const after = [...game.trick, { seat: 0 as const, card }];
  const winner = trickWinner(after, trump);
  const result = winner === 0 ? 'Այս թղթով դու առաջ ես անցնում։' : teamOf(winner) === 0 ? 'Քո խաղընկեր Անին շարունակում է տանել։' : 'Մրցակիցը շարունակում է տանել։';
  return { legal, text: `${result} Դու սեղանին կավելացնես ${points} միավոր։ ${after.length === 4 ? 'Սա չորրորդ թուղթն է, ուրեմն վերցվածքը կավարտվի։' : 'Մյուսները դեռ քայլ ունեն. այս պահին առաջ լինելը վերջնական հաղթանակ չէ։'}` };
}
export function transitionExplanation(before: GameState, after: GameState, action: GameAction): string {
  if (action.type === 'bid') return 'Դու ասացիր «սիրտ՝ 8»։ Սիրտը դարձավ պայմանով ընտրված կոզիրը. նրա ցանկացած թուղթ ավելի ուժեղ է մյուս մաստերի թղթերից։ Թիմի պարտավորությունը՝ 80 միավոր։';
  if (action.type === 'pass') return after.phase === 'play' ? 'Չորս անընդմեջ պաս. աճուրդն ավարտվեց։ Հիմա սկսվում են իրական քայլերը։ Բաժանողի ձախ կողմում դու ես, ուրեմն առաջինը դու կբացես։' : `${person(before.turn)}${before.turn === 0 ? ' պաս ասացիր' : 'ը պաս ասաց'}։ Պայմանը չի փոխվել. սպասում ենք հաջորդ խոսքին։`;
  if (action.type === 'announce') return `${person(before.turn)}${before.turn === 0 ? ' հայտարարեցիր' : 'ը հայտարարեց'} համադրությունները՝ առաջին թուղթը խաղալուց առաջ։ Դրանք կցուցադրվեն առաջին վերցվածքից հետո։`;
  if (action.type === 'collect') return guidedFinished(after) ? 'Ութերորդ վերցվածքն էլ հավաքվեց։ Հաշվենք ամբողջ բաժանումը՝ քայլ առ քայլ։' : `${person(before.turn)}${before.turn === 0 ? ' հավաքեցիր' : 'ը հավաքեց'} վերցվածքը։ Նույն խաղացողն էլ սկսում է հաջորդը։`;
  if (action.type === 'play') {
    const played = after.trick.at(-1)!;
    const winner = trickWinner(after.trick, after.contract!.trump);
    const opened = before.trick.length === 0;
    return `${person(played.seat)}${played.seat === 0 ? ' դրեցիր' : 'ը դրեց'} ${cardLabel(played.card)}։ ${opened ? `Սա բացող թուղթն է, այս վերցվածքի մաստը՝ ${SUIT_NAMES[played.card.suit]}։` : `${person(winner)}${winner === 0 ? ' ես' : 'ն է'} առայժմ տանում։`} ${after.trick.length === 4 ? 'Չորս թուղթն արդեն սեղանին են։' : 'Հերթն անցնում է հաջորդ խաղացողին։'}`;
  }
  return after.lastAction;
}
