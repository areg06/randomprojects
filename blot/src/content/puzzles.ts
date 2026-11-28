import type { Card, Play, Rank, Seat, Suit, Trump } from '../game/types';
import type { Exercise } from './curriculum';

const suitCodes: Record<string, Suit> = { c: 'clubs', d: 'diamonds', h: 'hearts', s: 'spades' };

/** Compact authoring notation, e.g. hJ = the jack of hearts. */
export function contentCard(code: string): Card {
  const suit = suitCodes[code[0]];
  const rank = code.slice(1) as Rank;
  if (!suit || !['7', '8', '9', '10', 'J', 'Q', 'K', 'A'].includes(rank)) {
    throw new Error(`Invalid content card: ${code}`);
  }
  return { id: `${suit}-${rank}`, rank, suit };
}

export function contentCards(codes: string): Card[] {
  return codes.trim() ? codes.trim().split(/\s+/).map(contentCard) : [];
}

export interface ExerciseSpec {
  id: string;
  title: string;
  prompt: string;
  hand: string;
  trick?: string;
  trump?: Trump;
  seat?: Seat;
  accepted: string;
  explanation: string;
  skill: string;
}

export function buildExercise(spec: ExerciseSpec): Exercise {
  const trick: Play[] = spec.trick?.trim() ? spec.trick.trim().split(/\s+/).map((item) => {
    const [seat, card] = item.split(':');
    return { seat: Number(seat) as Seat, card: contentCard(card) };
  }) : [];
  return {
    id: spec.id, title: spec.title, prompt: spec.prompt,
    hand: contentCards(spec.hand), trick, trump: spec.trump ?? 'hearts', seat: spec.seat ?? 0,
    acceptedIds: contentCards(spec.accepted).map(card => card.id),
    explanation: spec.explanation, skill: spec.skill,
  };
}

export const PUZZLES: Exercise[] = ([
  {
    id: 'challenge-count-trumps', title: 'Կոզիրը հանիր, հետո վերցրու կողայինը',
    prompt: 'Մնացել է երկու վերցվածք։ Սրտի J-ն ու 9-ը դուրս են եկել, իսկ քո A-ից բացի միակ մնացած կոզիրը մրցակիցների 10-ն է։ Ո՞ր սկզբով կապահովես երկու վերցվածքն էլ։',
    hand: 'hA cA', accepted: 'hA',
    explanation: 'Սկսիր կոզիրի A-ով. մրցակցի 10-ը պարտադիր դուրս կգա։ Հետո կոզիր չի մնա, և խաչի A-ն այլևս կտրել չեն կարող։ Խաչից սկսելը այդ երաշխիքը չի տալիս։', skill: 'Կոզիրների հաշվարկ',
  },
  {
    id: 'challenge-feed-partner', title: 'Միավորներ՝ գործընկերոջդ',
    prompt: 'Գործընկերդ՝ Անին, հաղթում է խաչի A-ով։ Դու վերջինն ես, խաչ չունես։ Փոխանցիր նրան ամենաշատ միավորները։',
    hand: 'd10 dK s7 h8', trick: '1:c7 2:cA 3:cK', accepted: 'd10',
    explanation: 'Գործընկերդ արդեն հաղթում է, ու դու վերջինն ես։ Քյարի 10-ի տասը միավորը ապահով հասնում է ձեր թիմին։', skill: 'Թիմային աջակցություն',
  },
  {
    id: 'challenge-overtrump', title: 'Պարտադիր բարձր կոզիր',
    prompt: 'Ղառն է կոզիր։ Ղառով են սկսել։ Ո՞ր խաղաքարտով պետք է բարձրացնես սեղանի կոզիրը։',
    hand: 'sJ s8 cA d10', trick: '3:s9', trump: 'spades', accepted: 'sJ',
    explanation: 'Կոզիրով սկսված վերցվածքում ավելի բարձր կոզիր ունենալու դեպքում պարտադիր բարձրացնում ես։ J-ն հաղթում է 9-ին։', skill: 'Բարձր կոզիրի պարտավորություն',
  },
  {
    id: 'challenge-undertrump', title: 'Չես հաղթում, բայց կոզիր ունես',
    prompt: 'Սիրտն է կոզիր։ Խաչ չունես, մրցակիցը սրտի J-ով հաղթում է։ Ըստ այս դպրոցի կանոնի՝ խաղա թույլատրելի ցածր կոզիրը։',
    hand: 'h7 dA s10', trick: '1:cA 2:c8 3:hJ', accepted: 'h7',
    explanation: 'Երբ մրցակիցն է հաղթում, սկսած գույնը չունես, բայց կոզիր ունես, կոզիր տալը պարտադիր է՝ նույնիսկ եթե չես կարող հաղթել։', skill: 'Օրինական քայլ',
  },
  {
    id: 'challenge-boy-support', title: 'Բոյում պահիր քո հաղթողին',
    prompt: 'Բոյ է։ Գործընկերդ սրտի A-ով հաղթում է, դու վերջինն ես։ Սրտի գույնին հետևելով՝ պահիր քո 10-ը։',
    hand: 'h7 h10 cA', trick: '1:hK 2:hA 3:hQ', trump: 'nt', accepted: 'h7',
    explanation: 'Պետք է հետևես սրտի գույնին։ Փոքր սիրտ տալով՝ պահում ես 10-ը հետագա վերցվածքի համար։', skill: 'Բոյի պլանավորում',
  },
  {
    id: 'challenge-cash-winner', title: 'Պահիր տուզը վերջինի համար',
    prompt: 'Բոյ է, մնացել է երկու վերցվածք։ Բոլոր 24 ոչ խաչ խաղաքարտերը արդեն խաղացվել են. բոլորի մնացածները խաչ են։ Քեզ պետք է հենց վերջին վերցվածքը։ Ի՞նչ տաս հիմա։',
    hand: 'cA c7', trick: '3:cQ', trump: 'nt', accepted: 'c7',
    explanation: '7-ով այժմ զիջում ես, բայց A-ն պահում ես վերջինի համար։ Քանի որ մնացած բոլորը խաչ են, հաջորդը ով էլ սկսի՝ քո A-ն հաստատ կհաղթի։ A-ն հիմա ծախսելու դեպքում վերջինում կմնաս թույլ 7-ով։', skill: 'Վերջնախաղ',
  },
  {
    id: 'challenge-save-nine', title: 'Պահպանիր տասնչորս միավորը',
    prompt: 'Սրտի J-ով են սկսել։ Հաղթել չես կարող։ Ո՞ր օրինական քայլն է ավելի քիչ միավոր տալիս մրցակցին։',
    hand: 'h9 h7 c10', trick: '3:hJ', accepted: 'h7',
    explanation: 'Երկու սիրտն էլ օրինական են, բայց 7-ը զրո միավոր է։ 9-ը պահելով՝ հիմա չես զիջում 14 միավոր։', skill: 'Միավորների պահպանում',
  },
  {
    id: 'challenge-follow-before-trump', title: 'Կոզիրը հիմա ընտրություն չէ',
    prompt: 'Քյարով են սկսել։ Կոզիրով վերցնելը գայթակղիչ է, բայց նախ ընտրիր պարտադիր գույնը։',
    hand: 'd8 hJ h9 cA', trick: '3:dA', accepted: 'd8',
    explanation: 'Սկսած գույնից խաղաքարտ ունենալու դեպքում պետք է տաս այդ գույնը։ Կոզիրի ուժը չի վերացնում այս պահանջը։', skill: 'Գույնին հետևել',
  },
  {
    id: 'challenge-cheapest-winner', title: 'Հաղթիր նվազագույն ուժով',
    prompt: 'Բոյ է։ Խաչի A-ն, 10-ն ու K-ն արդեն դուրս են եկել։ Դու վերջինն ես։ Հաղթիր J-ին՝ պահելով ավելի բարձր միավորը։',
    hand: 'cQ c9 dA', trick: '1:c7 2:c8 3:cJ', trump: 'nt', accepted: 'cQ',
    explanation: 'Q-ն բավական է J-ին հաղթելու համար, իսկ 9-ը չի հաղթում։ Այստեղ Q-ն քո միակ հաղթող օրինական քայլն է։', skill: 'Բաց տեղեկության օգտագործում',
  },
  {
    id: 'challenge-cut-cheaply', title: 'Փոքր կոզիր, մեծ վերցվածք',
    prompt: 'Դու վերջինն ես։ Ղառ չունես, մրցակիցն A-ով հաղթում է։ Վերցրու ամենափոքր բավարար կոզիրով։',
    hand: 'h7 h9 dK', trick: '1:sA 2:s8 3:s10', accepted: 'h7',
    explanation: 'Սեղանին կոզիր չկա։ Թե՛ 7-ը, թե՛ 9-ը կվերցնեն, ու փոքր կոզիր տալով՝ 9-ը պահում ես։', skill: 'Կոզիրի կառավարում',
  },
  {
    id: 'challenge-partner-trumped', title: 'Գործընկերդ արդեն կտրել է',
    prompt: 'Գործընկերդ սրտի 9-ով հաղթում է։ Խաչ չունես և վերջինն ես։ Ընտրիր միավոր բերող դեն տալը։',
    hand: 'd10 hJ s8', trick: '1:cA 2:h9 3:c10', accepted: 'd10',
    explanation: 'Գործընկերը հաղթում է, ու կոզիր տալու պարտավորություն չունես։ Քյարի 10-ը նրան տալիս է ևս 10 միավոր։', skill: 'Գործընկերոջ հաղթանակ',
  },
  {
    id: 'challenge-last-lead', title: 'Հավանականությունից մինչև հաստատություն',
    prompt: 'Բոյ է, դու սկսում ես։ Ղառի A-ն դեռ չի երևացել։ Խաչի A-ն, 10-ն ու K-ն արդեն դուրս են եկել։ Ընտրիր հիմա հաստատ հաղթող խաղաքարտը։',
    hand: 's10 cQ dK', trump: 'nt', accepted: 'cQ',
    explanation: 'Խաչի Q-ից բարձր բոլոր խաչերը տեսել ես, ու այն արդեն անպարտելի է։ Ղառի 10-ը կարող է պարտվել չերևացած A-ին։ Փոքր նշումով խաղաքարտն այստեղ ավելի հուսալի է։', skill: 'Ռիսկի գնահատում',
  },
] satisfies ExerciseSpec[]).map(buildExercise);
