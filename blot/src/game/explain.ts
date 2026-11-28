import { cardStrength, legalCards, trickWinner } from './engine';
import { SUIT_NAMES, SUIT_SYMBOLS, teamOf } from './types';
import type { Card, Play, Seat, Trump } from './types';
export interface MoveExplanation { legal: boolean; title: string; reason: string; rule: 'lead' | 'follow' | 'raise' | 'partner' | 'trump' | 'discard' }
export const cardLabel = (card: Card): string => `${SUIT_SYMBOLS[card.suit]} ${card.rank}`;
/** Explain the actual public rule behind a card, without knowing any other hand. */
export function explainCardMove(hand: Card[], trick: Play[], trump: Trump, seat: Seat, card: Card): MoveExplanation {
  if (!hand.some(c => c.id === card.id)) return { legal: false, rule: 'discard', title: 'Այս թուղթը քո ձեռքում չէ', reason: 'Ընտրիր քո ձեռքում եղած թղթերից մեկը։ Սեղանին արդեն դրված թուղթը նորից խաղալ հնարավոր չէ։' };
  const legal = legalCards(hand, trick, trump, seat).some(c => c.id === card.id);
  if (!trick.length) return { legal, rule: 'lead', title: 'Դու ես բացում', reason: 'Դատարկ սեղանի առաջին թուղթը կարող ես ընտրել ձեռքիդ ցանկացած մաստից։ Հաջորդ խաղացողները պետք է հետևեն քո բացած մաստին։' };
  const led = trick[0].card.suit;
  const sameSuit = hand.filter(c => c.suit === led);
  const winningSeat = trickWinner(trick, trump);
  const winning = trick.find(p => p.seat === winningSeat)!.card;
  const hasHigher = hand.some(c => c.suit === trump && (winning.suit !== trump || cardStrength(c, trump) > cardStrength(winning, trump)));
  if (sameSuit.length) {
    if (card.suit !== led) return { legal: false, rule: 'follow', title: 'Նախ՝ բացված մաստը', reason: `${SUIT_NAMES[led]}ով են սկսել։ Ձեռքիդ այդ մաստից ${sameSuit.length} թուղթ կա, ուստի պետք է դրանցից մեկը խաղաս։ Նույնիսկ ամենաուժեղ կոզիրը հիմա այդ պահանջը չի փոխում։` };
    if (led === trump && hasHigher && !legal) return { legal: false, rule: 'raise', title: 'Պարտադիր բարձր կոզիր', reason: `Կոզիրով են սկսել, իսկ ${cardLabel(winning)}ից բարձր կոզիր ունես։ Պետք է բարձրացնես, նույնիսկ եթե հիմա գործընկերդ է տանում։` };
    return { legal: true, rule: 'follow', title: led === trump && hasHigher ? 'Կոզիրը բարձրացնում ես' : 'Հետևում ես բացված մաստին', reason: led === trump && hasHigher ? `Քո ընտրած կոզիրը բարձր է սեղանի ${cardLabel(winning)}ից։ Այդպես կատարում ես պարտադիր բարձրացնելու կանոնը։` : led === trump ? 'Կոզիրով են սկսել։ Ավելի բարձր կոզիր չունես, ուստի կարող ես ձեռքիդ ցանկացած կոզիրը տալ։' : `${SUIT_NAMES[led]}ով են սկսել, և դու նույն մաստից ես տալիս։ Ոչ կոզրային մաստով պարտադիր չէ բարձրացնել. կարող ես նույն մաստի փոքր թուղթն էլ տալ։` };
  }
  if (trump === 'nt') return { legal, rule: 'discard', title: 'Բոյում չախել չկա', reason: `Բացված ${SUIT_NAMES[led]}ից չունես։ Բոյում կոզիր չկա, ուստի կարող ես ցանկացած այլ մաստից թուղթ տալ։` };
  if (teamOf(winningSeat) === teamOf(seat)) return { legal, rule: 'partner', title: 'Գործընկերդ արդեն տանում է', reason: `Բացված մաստից չունես, իսկ սեղանի ամենաուժեղ թուղթը գործընկերոջդ ${cardLabel(winning)}ն է։ Չախելը պարտադիր չէ. կարող ես նաև այլ մաստից տալ։` };
  const trumps = hand.filter(c => c.suit === trump);
  if (trumps.length) {
    if (card.suit !== trump) return { legal: false, rule: 'trump', title: 'Հիմա կոզիրն է պարտադիր', reason: `Բացված մաստից չունես, մրցակիցն է տանում, իսկ ձեռքիդ կոզիր կա։ Պետք է կոզիր տաս՝ նույնիսկ եթե այն չի հաղթում։` };
    if (hasHigher && !legal) return { legal: false, rule: 'raise', title: 'Ունես ավելի բարձր կոզիր', reason: `${cardLabel(winning)}ից բարձր կոզիր ունես։ Ընտրիր այնպիսի կոզիր, որը հաղթում է սեղանի կոզրին։` };
    return { legal, rule: 'trump', title: hasHigher ? 'Չախում ես և բարձրացնում' : 'Ցածր կոզիրն էլ է պարտադիր', reason: hasHigher ? 'Բացված մաստից չունես, և քո կոզիրը հաղթում է սեղանի թղթերին։ Այստեղ չախելը պարտադիր է։' : 'Բացված մաստից չունես, մրցակիցն է տանում։ Այս կանոններով կոզիր տալը պարտադիր է, նույնիսկ երբ դրանով չես կարող հաղթել։' };
  }
  return { legal, rule: 'discard', title: 'Կարող ես դեն տալ', reason: 'Ո՛չ բացված մաստից ունես, ո՛չ կոզիր։ Կարող ես ցանկացած թուղթ տալ։ Մտածիր՝ որ միավորներն ու հաղթող թղթերն արժե պահել։' };
}
