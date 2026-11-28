import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Lightbulb, RotateCcw, Sparkles } from 'lucide-react';
import { CardView } from './Card';
import type { Exercise as ExerciseData } from '../content/curriculum';
import { legalCards, trickWinner } from '../game/engine';
import { cardLabel, explainCardMove } from '../game/explain';
import { SUIT_NAMES, SUIT_SYMBOLS, SEAT_NAMES, teamOf } from '../game/types';
import '../teaching.css';
export function Exercise({ exercise: e, onAnswer, onNext, completed = false }: { exercise: ExerciseData; onAnswer: (correct: boolean, assisted: boolean) => void; onNext?: () => void; completed?: boolean }) {
  const continueRef = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const assisted = hintLevel > 0;
  const legal = legalCards(e.hand, e.trick, e.trump, e.seat);
  const selectedCard = e.hand.find(c => c.id === chosen);
  const move = selectedCard ? explainCardMove(e.hand, e.trick, e.trump, e.seat, selectedCard) : null;
  const winner = e.trick.length ? trickWinner(e.trick, e.trump) : null;
  const correct = chosen !== null && e.acceptedIds.includes(chosen);
  const firstHint = e.trick.length && legal.length ? explainCardMove(e.hand, e.trick, e.trump, e.seat, legal[0]).reason : 'Նախ կարդա՝ ինչ է խնդրում առաջադրանքը։ Համեմատի՛ր նշանները, թղթերի ուժն ու միավորները. դրանք տարբեր բաներ են։ Հաջորդ հուշումը կբացատրի հենց այս իրավիճակը։';
  useEffect(() => { if (correct) continueRef.current?.focus({ preventScroll: true }); }, [correct]);
  function answer(id: string) {
    if (correct) return;
    const ok = e.acceptedIds.includes(id);
    setChosen(id); onAnswer(ok, assisted);
  }
  return <section className="exercise-card" aria-label={e.title}>
    <div className="exercise-heading"><span className="eyebrow"><Sparkles size={14}/> ՔՈ ՀԵՐԹՆ Է</span><span className="pill subtle">{SUIT_SYMBOLS[e.trump]} {e.trump === 'nt' ? 'Առանց կոզրի' : `Կոզիր՝ ${SUIT_NAMES[e.trump]}`}</span></div>
    <h3>{e.title}</h3><p className="exercise-prompt">{e.prompt}</p>
    {e.trick.length > 0 && <div className="exercise-orientation" aria-label="Իրավիճակը քայլ առ քայլ"><div><span>1</span><p>Սկսել են<strong>{SUIT_SYMBOLS[e.trick[0].card.suit]} {SUIT_NAMES[e.trick[0].card.suit]}ով</strong></p></div><div><span>2</span><p>Հիմա տանում է<strong>{winner === e.seat ? 'Դու' : teamOf(winner!) === teamOf(e.seat) ? 'Քո գործընկերը' : 'Մրցակիցը'} · {SEAT_NAMES[winner!]}</strong></p></div><div><span>3</span><p>Հերթը<strong>Քոնն է · ընտրիր ներքևից</strong></p></div></div>}
    <div className="exercise-felt">
      {e.trick.length > 0 ? <div className="exercise-trick">{e.trick.map((p, i) => <div key={p.card.id} className="trick-person"><span>{i + 1}. {SEAT_NAMES[p.seat]} {winner === p.seat ? '· հիմա տանում է' : ''}</span><CardView card={p.card} size="sm"/></div>)}</div> : <div className="empty-trick"><span>♠</span><p>Ընտրիր քո պատասխանը ներքևի թղթերից</p></div>}
      <span className="your-cards-label">ՔՈ ԹՂԹԵՐԸ</span>
      <div className="exercise-hand" onKeyDown={event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button')); const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus(); event.preventDefault(); } }}>
        {e.hand.map(card => <CardView key={card.id} card={card} size="md" selected={chosen === card.id} onClick={() => answer(card.id)} disabled={correct} className={assisted && !legal.some(c => c.id === card.id) ? 'card-muted' : ''}/>)}
      </div>
    </div>
    <div className="exercise-toolbar"><span className="muted tiny">Սեղմիր թղթի վրա՝ ընտրելու համար</span><button className="text-button" disabled={correct || hintLevel === 2} onClick={() => setHintLevel(h => Math.min(2, h + 1))}><Lightbulb size={16}/> {hintLevel === 0 ? 'Հուշում' : hintLevel === 1 ? 'Ավելի հստակ հուշում' : 'Բոլոր հուշումները բաց են'}</button></div>
    {assisted && !correct && <div className="notice hint"><Lightbulb size={18}/><div><strong>{hintLevel === 1 ? 'Սկսիր մտածելու հերթականությունից' : 'Տեսնենք հենց այս իրավիճակը'}</strong><p>{hintLevel === 1 ? firstHint : e.explanation}</p></div></div>}
    {chosen && <div className={`notice ${correct ? 'success' : 'warning'}`} role="status"><span>{correct ? <Check size={20}/> : <RotateCcw size={18}/>}</span><div><strong>{correct ? 'Ճիշտ մտածեցիր։' : 'Փորձիր ևս մեկ անգամ։'}</strong><span className="exercise-choice-label">Քո ընտրությունը՝ {selectedCard ? cardLabel(selectedCard) : ''}</span><p>{correct ? e.explanation : move && !move.legal ? move.reason : 'Այս քայլը օրինական է։ Բայց առաջադրանքում նշված նպատակի համար փնտրիր ավելի համապատասխան տարբերակ։ Կարող ես բացել հուշումը և տեսնել մտածելու հերթականությունը։'}</p>{correct && e.trick.length > 0 && move && <p className="exercise-rule-recap"><b>Կանոնի տեսանկյունից.</b> {move.reason}</p>}</div></div>}
    {(correct || completed) && onNext && <button ref={continueRef} className="button primary exercise-next" onClick={onNext}>Շարունակել <ChevronRight size={17}/></button>}
  </section>;
}
