import { cardPoints, cardStrength, makeCard, trickWinner } from '../game/engine';
import { explainCardMove } from '../game/explain';
import { SEAT_NAMES, SUIT_NAMES, teamOf } from '../game/types';
import type { Card, Play, Trump } from '../game/types';

export interface GuideScenario {
  id: string; title: string; situation: string; trump: Trump; hand: Card[]; trick: Play[]; explanation: string;
}
export interface DecisionStep { question: string; answer: string; detail: string }
const c = makeCard;

export const GUIDE_SCENARIOS: GuideScenario[] = [
  { id: 'follow', title: 'Նախ՝ բացված մաստը', situation: 'Դավիթը խաչի A-ով բացել է։ Քո հերթն է։ Սիրտն է կոզիր։', trump: 'hearts', hand: [c('8', 'clubs'), c('J', 'hearts'), c('A', 'diamonds')], trick: [{ seat: 3, card: c('A', 'clubs') }], explanation: 'Խաչ ունես, ուրեմն պետք է խաչ տաս։ Ուժեղ կոզիր ունենալը չի թույլատրում շրջանցել բացված մաստը։' },
  { id: 'overtrump', title: 'Կոզրին՝ բարձր կոզիր', situation: 'Սրտի 9-ով են բացել։ Դու ունես սրտի J և 7։', trump: 'hearts', hand: [c('J', 'hearts'), c('7', 'hearts'), c('A', 'clubs')], trick: [{ seat: 3, card: c('9', 'hearts') }], explanation: 'Կոզիրով բացված վերցվածքում բարձր կոզիր ունենալու դեպքում պարտադիր բարձրացնում ես։ J-ն կոզրի ամենաուժեղ թուղթն է։' },
  { id: 'partner', title: 'Ընկերդ արդեն տանում է', situation: 'Խաչ չունես։ Անին՝ քո գործընկերը, խաչի A-ով հաղթում է։ Դու վերջինն ես։', trump: 'hearts', hand: [c('10', 'diamonds'), c('7', 'hearts'), c('A', 'spades')], trick: [{ seat: 1, card: c('7', 'clubs') }, { seat: 2, card: c('A', 'clubs') }, { seat: 3, card: c('K', 'clubs') }], explanation: 'Քանի որ բացված մաստը չունես, և ընկերդ արդեն տանում է, պարտադիր չէ չախել։ Բոլոր երեք թղթերն օրինական են. հետո մտածիր՝ ինչպես աջակցել թիմին։' },
  { id: 'undertrump', title: 'Չես հաղթում, բայց չախում ես', situation: 'Խաչ չունես։ Դավիթն արդեն չախել է սրտի J-ով։ Դու միայն սրտի 7 ունես։', trump: 'hearts', hand: [c('7', 'hearts'), c('A', 'diamonds'), c('10', 'spades')], trick: [{ seat: 1, card: c('A', 'clubs') }, { seat: 2, card: c('8', 'clubs') }, { seat: 3, card: c('J', 'hearts') }], explanation: 'Այս դպրոցի կանոնով՝ մրցակցի հաղթելու դեպքում, եթե բացված մաստը չունես, բայց կոզիր ունես, պետք է կոզիր տաս։ Նույնիսկ երբ ավելի բարձր չես կարող դնել։' },
  { id: 'boy', title: 'Բոյում կոզիր չկա', situation: 'Քյարով են բացել, բայց քյար չունես։ Խաղը բոյ է՝ առանց կոզրի։', trump: 'nt', hand: [c('7', 'hearts'), c('A', 'clubs'), c('J', 'spades')], trick: [{ seat: 3, card: c('K', 'diamonds') }], explanation: 'Բոյում միայն բացված մաստին հետևելն է պարտադիր։ Երբ այդ մաստը չունես, ցանկացած թուղթ կարող ես տալ. ուրիշ մաստով այս վերցվածքը չես շահի։' },
  { id: 'lower-trump', title: 'Բարձր կոզիր չունես', situation: 'Սրտի J-ով են բացել։ Դու սրտից միայն 7 և 8 ունես։', trump: 'hearts', hand: [c('7', 'hearts'), c('8', 'hearts'), c('A', 'clubs')], trick: [{ seat: 3, card: c('J', 'hearts') }], explanation: 'J-ից բարձր կոզիր չկա։ Այնուամենայնիվ սիրտ ունես և պարտավոր ես սիրտ տալ։ Այս երկու ցածր կոզրերից ցանկացածը օրինական է։' },
  { id: 'raise-cut', title: 'Մրցակիցը չախել է. բարձրացրու', situation: 'Խաչ չունես։ Դավիթը սրտի 10-ով չախել է։ Դու ունես սրտի 9 և 7։', trump: 'hearts', hand: [c('9', 'hearts'), c('7', 'hearts'), c('A', 'diamonds')], trick: [{ seat: 1, card: c('A', 'clubs') }, { seat: 2, card: c('8', 'clubs') }, { seat: 3, card: c('10', 'hearts') }], explanation: 'Քանի որ բարձր կոզիր ունես, պետք է բարձրացնես մրցակցի կոզիրը։ Այստեղ միայն սրտի 9-ն է օրինական. կոզրի 9-ը բարձր է 10-ից։' },
  { id: 'discard', title: 'Ո՛չ մաստը, ո՛չ կոզիր ունես', situation: 'Սիրտը կոզիր է։ Դավիթը սրտի A-ով բացել է։ Դու ոչ մի սիրտ չունես։', trump: 'hearts', hand: [c('A', 'diamonds'), c('J', 'spades'), c('7', 'clubs')], trick: [{ seat: 3, card: c('A', 'hearts') }], explanation: 'Բացված մաստից չունես և կոզիր էլ չունես։ Կարող ես ցանկացած թուղթ տալ։ Սովորաբար մտածում ես՝ ինչպես պահել միավորներն ու ապագա հաղթողներին։' },
  { id: 'lead', title: 'Դու ես բացում', situation: 'Նախորդ վերցվածքը դու ես շահել։ Հիմա դու ես առաջինը դնում։', trump: 'hearts', hand: [c('J', 'hearts'), c('A', 'clubs'), c('7', 'spades')], trick: [], explanation: 'Վերցվածքը սկսողը կարող է ընտրել իր ցանկացած թուղթը։ Օրինական լինելն առաջին ստուգումն է. լավագույն ռազմավարական քայլը կախված է խաղի մնացած տեղեկությունից։' },
];

export function decisionPath(scenario: GuideScenario): DecisionStep[] {
  const { hand, trick, trump } = scenario;
  if (!trick.length) return [{ question: 'Դու՞ ես վերցվածքը սկսում։', answer: 'Այո', detail: 'Կարող ես բացել քո ցանկացած թղթով։' }];
  const led = trick[0].card.suit;
  const following = hand.filter(card => card.suit === led);
  const winner = trickWinner(trick, trump);
  const winningCard = trick.find(play => play.seat === winner)!.card;
  const first: DecisionStep = { question: `Ունե՞ս բացված մաստից՝ ${SUIT_NAMES[led]}ից թուղթ։`, answer: following.length ? 'Այո' : 'Ոչ', detail: following.length ? 'Սկզբում պարտադիր հետևում ես բացված մաստին։' : 'Այդ մաստից թուղթ չունես։ Հիմա ստուգենք կոզիրն ու գործընկերոջդ։' };
  if (following.length) {
    if (led !== trump) return [first, { question: 'Բացված մաստը կոզի՞ր է։', answer: 'Ոչ', detail: 'Տուր այդ մաստի ցանկացած թուղթ։ Պարտադիր չէ ամենաուժեղը դնել։' }];
    const higher = following.some(card => cardStrength(card, trump) > cardStrength(winningCard, trump));
    return [first, { question: 'Բացված մաստը կոզի՞ր է։', answer: 'Այո', detail: 'Կոզրի դեպքում պետք է նաև բարձրացնելու հնարավորությունը ստուգես։' }, { question: 'Սեղանի ամենաբարձր կոզրից բա՞րձր ունես։', answer: higher ? 'Այո' : 'Ոչ', detail: higher ? 'Պարտադիր դիր ավելի բարձր կոզիր։' : 'Տուր քո ունեցած ցանկացած կոզիր։' }];
  }
  if (trump === 'nt') return [first, { question: 'Խաղը բո՞յ է՝ առանց կոզրի։', answer: 'Այո', detail: 'Կոզիր չկա։ Քանի որ մաստն էլ չունես, ցանկացած թուղթ կարող ես տալ։' }];
  const partner = teamOf(winner) === 0;
  const second = { question: 'Գործընկե՞րդ է հիմա տանում։', answer: partner ? 'Այո' : 'Ոչ', detail: partner ? `${SEAT_NAMES[winner]}ն է տանում։ Երբ մաստը չունես, այստեղ չախելը պարտադիր չէ։` : 'Մրցակիցն է տանում։ Ստուգիր՝ կոզիր ունե՞ս։' };
  if (partner) return [first, second];
  const trumps = hand.filter(card => card.suit === trump);
  const third = { question: 'Կոզիր ունե՞ս։', answer: trumps.length ? 'Այո' : 'Ոչ', detail: trumps.length ? 'Պետք է կոզիր խաղաս։ Մնում է պարզել՝ բարձրացնել կարո՞ղ ես։' : 'Կոզիր էլ չունես։ Կարող ես ցանկացած թուղթ տալ։' };
  if (!trumps.length) return [first, second, third];
  const higher = trumps.some(card => winningCard.suit !== trump || cardStrength(card, trump) > cardStrength(winningCard, trump));
  return [first, second, third, { question: 'Կարո՞ղ ես հաղթողից բարձր կոզիր դնել։', answer: higher ? 'Այո' : 'Ոչ', detail: higher ? 'Պարտադիր չախիր ավելի բարձր կոզրով։' : 'Դիր որևէ կոզիր, նույնիսկ եթե այն ցածր է։ Սա այս դպրոցի պայմանավորված կանոնն է։' }];
}

export function explainIllegalCard(scenario: GuideScenario, selected: Card): string | null {
  const explanation = explainCardMove(scenario.hand, scenario.trick, scenario.trump, 0, selected);
  return explanation.legal ? null : explanation.reason;
}

export interface TrickStory { id: string; title: string; trump: Trump; description: string; plays: Play[]; captions: string[] }
export const TRICK_STORIES: TrickStory[] = [
  { id: 'trump-power', title: 'Փոքր կոզիրը մեծ թղթից ուժեղ է', trump: 'hearts', description: 'Սիրտը կոզիր է։ Դավիթը խաչ չունի և կարող է չախել։ Բացիր թղթերը մեկ առ մեկ։', plays: [{ seat: 0, card: c('A', 'clubs') }, { seat: 1, card: c('7', 'clubs') }, { seat: 2, card: c('K', 'clubs') }, { seat: 3, card: c('7', 'hearts') }], captions: ['Դու խաչի A-ով բացեցիր։ Այն առայժմ ամենաուժեղն է։', 'Արամը խաչի 7 տվեց։ A-ն շարունակում է տանել։', 'Անին խաչի K տվեց։ Սովորական մաստում A-ն ուժեղ է K-ից։', 'Դավիթը սրտի 7-ով չախեց։ Ցանկացած կոզիր հաղթում է ոչ կոզիրին, նույնիսկ A-ին։'] },
  { id: 'trump-order', title: 'Կոզրի J-ն ու 9-ը', trump: 'hearts', description: 'Հիմա հենց կոզրով են սկսում։ Տես՝ ինչպես է փոխվում հաղթողը։', plays: [{ seat: 0, card: c('A', 'hearts') }, { seat: 1, card: c('9', 'hearts') }, { seat: 2, card: c('J', 'hearts') }, { seat: 3, card: c('7', 'hearts') }], captions: ['Սրտի A-ն առաջինն է։ Առայժմ դու ես տանում։', 'Կոզրի 9-ը հաղթում է կոզրի A-ին։ Արամն առաջ անցավ։', 'Կոզրի J-ն ամենաուժեղն է։ Անին՝ քո գործընկերը, հիմա տանում է։', '7-ը չի հաղթում J-ին։ Վերցվածքն ու դրա միավորները ձեր թիմինն են։'] },
  { id: 'boy-order', title: 'Բոյում սովորական ուժն է գործում', trump: 'nt', description: 'Բոյը նշանակում է՝ կոզիր չկա։ Բոլորը սրտի մաստին են հետևում։', plays: [{ seat: 0, card: c('7', 'hearts') }, { seat: 1, card: c('Q', 'hearts') }, { seat: 2, card: c('10', 'hearts') }, { seat: 3, card: c('A', 'hearts') }], captions: ['Դու սրտի 7-ով բացեցիր։ Այն որոշեց բացված մաստը՝ սիրտ։', 'Q-ն ուժեղ է 7-ից։ Արամն այժմ տանում է։', 'Սովորական մաստում 10-ը ուժեղ է Q-ից։ Հիմա Անին է տանում։', 'A-ն ուժեղ է 10-ից։ Բոյում A-ն նաև 19 միավոր արժե։ Դավիթը տարավ։'] },
];
export const storyPoints = (story: TrickStory, count: number) => story.plays.slice(0, count).reduce((sum, play) => sum + cardPoints(play.card, story.trump), 0);
