import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Lightbulb, RotateCcw, Sparkles } from 'lucide-react';
import { CardView } from './Card';
import type { Exercise as ExerciseData } from '../content/curriculum';
import { legalCards } from '../game/engine';
import { SUIT_NAMES, SUIT_SYMBOLS, SEAT_NAMES } from '../game/types';
export function Exercise({ exercise: e, onAnswer, onNext, completed = false }: { exercise: ExerciseData; onAnswer: (correct: boolean, assisted: boolean) => void; onNext?: () => void; completed?: boolean }) {
  const continueRef = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [assisted, setAssisted] = useState(false);
  const [wrong, setWrong] = useState(false);
  const legal = legalCards(e.hand, e.trick, e.trump, e.seat);
  const correct = chosen !== null && e.acceptedIds.includes(chosen);
  useEffect(() => { if (correct) continueRef.current?.focus({ preventScroll: true }); }, [correct]);
  function answer(id: string) {
    if (correct) return;
    const ok = e.acceptedIds.includes(id);
    setChosen(id); setWrong(!ok); onAnswer(ok, assisted);
  }
  return <section className="exercise-card" aria-label={e.title}>
    <div className="exercise-heading"><span className="eyebrow"><Sparkles size={14} /> ՔՈ ՀԵՐԹՆ Է</span><span className="pill subtle">{SUIT_SYMBOLS[e.trump]} {e.trump === 'nt' ? 'Առանց կոզրի' : `Կոզիր՝ ${SUIT_NAMES[e.trump]}`}</span></div>
    <h3>{e.title}</h3><p className="exercise-prompt">{e.prompt}</p>
    <div className="exercise-felt">
      {e.trick.length > 0 ? <div className="exercise-trick">{e.trick.map(p => <div key={p.card.id} className="trick-person"><span>{SEAT_NAMES[p.seat]}</span><CardView card={p.card} size="sm" /></div>)}</div> : <div className="empty-trick"><span>♠</span><p>Ընտրիր քո պատասխանը ներքևի թղթերից</p></div>}
      <span className="your-cards-label">ՔՈ ԹՂԹԵՐԸ</span>
      <div className="exercise-hand" onKeyDown={event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button')); const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus(); event.preventDefault(); } }}>
        {e.hand.map(card => <CardView key={card.id} card={card} size="md" selected={chosen === card.id} onClick={() => answer(card.id)} disabled={correct} className={assisted && !legal.some(c => c.id === card.id) ? 'card-muted' : ''} />)}
      </div>
    </div>
    <div className="exercise-toolbar"><span className="muted tiny">Սեղմիր թղթի վրա՝ ընտրելու համար</span><button className="text-button" disabled={correct || assisted} onClick={() => setAssisted(true)}><Lightbulb size={16} /> {assisted ? 'Հուշումն օգտագործված է' : 'Հուշում'}</button></div>
    {assisted && !correct && <div className="notice hint"><Lightbulb size={18}/><p>{e.explanation}</p></div>}
    {chosen && <div className={`notice ${correct ? 'success' : 'warning'}`} role="status"><span>{correct ? <Check size={20}/> : <RotateCcw size={18}/>}</span><div><strong>{correct ? 'Ճիշտ մտածեցիր։' : wrong ? 'Փորձիր ևս մեկ անգամ։' : ''}</strong><p>{correct ? e.explanation : !legal.some(c => c.id === chosen) ? 'Այս թուղթն այս պահին խաղալ չի կարելի։ Եթե ունես բացված մաստից թուղթ, պետք է պատասխանես նույն մաստով։ Հաշվի առ նաև չախելու կանոնը։' : 'Այս քայլը հնարավոր է, բայց փնտրիր առաջադրանքի նպատակին ավելի համապատասխան տարբերակը։ Հուշումը կօգնի հասկանալ պատճառը։'}</p></div></div>}
    {(correct || completed) && onNext && <button ref={continueRef} className="button primary exercise-next" onClick={onNext}>Շարունակել <ChevronRight size={17}/></button>}
  </section>;
}
