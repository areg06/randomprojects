import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronRight, Clock3, Lightbulb, RotateCcw, Trophy } from 'lucide-react';
import { CHAPTERS, LESSONS } from '../content/curriculum';
import { CardView } from './Card';
import { LessonVisual } from './VisualGuide';
import { LessonSupport } from './LessonSupport';
import { Exercise } from './Exercise';
import type { Progress, UpdateProgress } from '../store';
import { SUIT_NAMES, SUIT_SYMBOLS } from '../game/types';
export function LessonPage({ id, progress, update, navigate }: { id: string; progress: Progress; update: UpdateProgress; navigate: (path: string) => void }) {
  const lesson = LESSONS.find(l => l.id === id) ?? LESSONS[0];
  const chapter = CHAPTERS.find(c => c.lessons.some(l => l.id === lesson.id))!;
  const [stage, setStage] = useState(0);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const existing = progress.lessons[lesson.id];
  const score = lesson.checkpoint.filter((q, i) => answers[i] === q.correctIndex).length;
  const passed = submitted && score === lesson.checkpoint.length;
  const next = LESSONS[LESSONS.indexOf(lesson) + 1];
  useEffect(() => { update(p => ({ ...p, lastLesson: lesson.id })); }, [lesson.id, update]);
  function exerciseAnswer(correct: boolean, assisted: boolean) {
    const exercise = lesson.exercises[exerciseIndex];
    update(p => {
      const prev = p.lessons[lesson.id] ?? { completed: false, checkpoint: 0, firstScore: -1, exercises: [] };
      return { ...p, attempts: [...p.attempts, { correct, assisted, skill: exercise.skill, at: Date.now() }].slice(-600), lessons: { ...p.lessons, [lesson.id]: { ...prev, exercises: correct ? Array.from(new Set([...prev.exercises, exercise.id])) : prev.exercises, completed: prev.completed || (correct && prev.checkpoint === lesson.checkpoint.length && lesson.exercises.every(e => e.id === exercise.id || prev.exercises.includes(e.id))) } } };
    });
  }
  function submit() {
    setSubmitted(true);
    update(p => {
      const prev = p.lessons[lesson.id] ?? { completed: false, checkpoint: 0, firstScore: -1, exercises: [] };
      return { ...p, lessons: { ...p.lessons, [lesson.id]: { ...prev, checkpoint: Math.max(score, prev.checkpoint), firstScore: prev.firstScore < 0 ? score : prev.firstScore, completed: prev.completed || (score === lesson.checkpoint.length && lesson.exercises.every(e => prev.exercises.includes(e.id))) } } };
    });
  }
  return <>
    <button className="text-button back-link" onClick={() => navigate('learn')}><ArrowLeft size={17}/> Ուսուցման ուղի</button>
    <div className="lesson-layout"><aside className="lesson-outline panel"><span className="eyebrow">ՓՈՒԼ {CHAPTERS.indexOf(chapter) + 1}</span><h3>{chapter.title}</h3><div className="outline-list">{chapter.lessons.map((l, i) => <button key={l.id} className={l.id === lesson.id ? 'active' : ''} onClick={() => navigate(`lesson/${l.id}`)}><span className={progress.lessons[l.id]?.completed ? 'step-number complete' : 'step-number'}>{progress.lessons[l.id]?.completed ? <Check size={13}/> : i + 1}</span><span>{l.title}</span>{l.id === lesson.id && <ChevronRight size={14}/>}</button>)}</div><button className="button secondary full-width lesson-guide-link" onClick={() => navigate('guide')}>Խաղը՝ պատկերներով <ArrowRight size={14}/></button><button className="text-button lesson-walkthrough-link" onClick={() => navigate('walkthrough')}>Մի բաժանում՝ միասին <ArrowRight size={14}/></button><div className="outline-note"><Lightbulb size={20}/><p>Մի շտապիր։ Ամեն քայլի պատճառը հասկանալն ավելի կարևոր է, քան արագ պատասխանելը։</p></div></aside>
    <article className="lesson-main"><div className="lesson-title"><span className="eyebrow">ԴԱՍ {LESSONS.indexOf(lesson) + 1} / 24</span><h1>{lesson.title}</h1><div className="muted lesson-meta"><span><Clock3 size={15}/> {lesson.duration} րոպե</span><span><BookOpen size={15}/> {chapter.title}</span>{existing?.completed && <span className="green-text"><CheckCircle2 size={15}/> Ավարտված է</span>}</div></div>
      <div className="lesson-tabs" aria-label="Դասի քայլերը">{['Բացատրություն', 'Փորձիր', 'Ստուգիր քեզ'].map((label, i) => <button aria-pressed={stage === i} key={label} onClick={() => setStage(i)} className={stage === i ? 'active' : ''}><span>{i + 1}</span>{label}</button>)}</div>
      {stage === 0 && <section className="panel lesson-reading"><div className="learning-objective"><span className="icon-square"><BookOpen size={20}/></span><div><span className="eyebrow">ԱՅՍ ԴԱՍԻՑ ՀԵՏՈ</span><p>{lesson.objective}</p></div></div><LessonVisual lessonId={lesson.id}/>{lesson.paragraphs.map((p, i) => <p key={i}>{p}</p>)}<div className="worked-example"><div className="section-line"><span className="eyebrow">ՏԵՍՆԵՆՔ ՕՐԻՆԱԿՈՎ</span>{lesson.example.trump && <span className="pill">{SUIT_SYMBOLS[lesson.example.trump]} {SUIT_NAMES[lesson.example.trump]}</span>}</div><h3>{lesson.example.title}</h3><div className="example-cards">{lesson.example.cards.map((c, i) => <div className="example-card-enter" key={c.id} style={{ animationDelay: `${i * 100}ms` }}><CardView card={c} size="md"/></div>)}</div><p>{lesson.example.text}</p></div><LessonSupport lessonId={lesson.id}/><div className="notice hint"><Lightbulb size={21}/><div><strong>Հիշիր ամենակարևորը</strong><p>{lesson.takeaway}</p></div></div><button className="button primary" onClick={() => setStage(1)}>Անցնենք փորձին <ArrowRight size={17}/></button></section>}
      {stage === 1 && <><div className="section-line exercise-counter"><span className="muted small">Վարժություն {exerciseIndex + 1} / {lesson.exercises.length}</span><div className="dots">{lesson.exercises.map((e, i) => <button key={e.id} aria-label={`Վարժություն ${i + 1}`} className={exerciseIndex === i ? 'active' : existing?.exercises.includes(e.id) ? 'done' : ''} onClick={() => setExerciseIndex(i)}/>)}</div></div><Exercise key={lesson.exercises[exerciseIndex].id} exercise={lesson.exercises[exerciseIndex]} completed={existing?.exercises.includes(lesson.exercises[exerciseIndex].id)} onAnswer={exerciseAnswer} onNext={() => exerciseIndex < lesson.exercises.length - 1 ? setExerciseIndex(exerciseIndex + 1) : setStage(2)} /></>}
      {stage === 2 && <section className="panel checkpoint"><div className="section-line"><h2>Ստուգիր քեզ</h2><span className="pill">{lesson.checkpoint.length} հարց</span></div><p className="muted">Ընտրիր յուրաքանչյուր հարցի պատասխանը։ Կարող ես վերադառնալ ու կրկնել դասը։</p>{lesson.checkpoint.map((q, qi) => <fieldset key={q.id} className="quiz-question"><legend><span>{qi + 1}.</span> {q.prompt}</legend>{q.options.map((option, oi) => <label key={option} className={`quiz-option ${answers[qi] === oi ? 'selected' : ''} ${submitted && oi === q.correctIndex ? 'correct' : ''} ${submitted && answers[qi] === oi && oi !== q.correctIndex ? 'incorrect' : ''}`}><input type="radio" name={`q-${q.id}`} checked={answers[qi] === oi} disabled={submitted} onChange={() => setAnswers(a => ({ ...a, [qi]: oi }))}/><span className="radio-dot"/><span>{option}</span>{submitted && oi === q.correctIndex && <Check size={18}/>}</label>)}{submitted && <p className="answer-explanation">{q.explanation}</p>}</fieldset>)}
      {!submitted ? <button className="button primary" disabled={Object.keys(answers).length !== lesson.checkpoint.length} onClick={submit}>Ստուգել պատասխանները <Check size={17}/></button> : <><div className={`notice ${passed ? 'success' : 'hint'}`} role="status"><Trophy size={24}/><div><strong>{score} / {lesson.checkpoint.length} ճիշտ պատասխան</strong><p>{passed ? existing?.completed ? 'Դասն ավարտված է։ Հաջորդ քայլն արդեն սպասում է քեզ։' : 'Հարցերը ճիշտ են։ Դասն ավարտելու համար կատարիր նաև երկու վարժությունները։' : 'Վերանայիր բացատրությունները և փորձիր նորից։ Ամեն փորձը սովորելու մաս է։'}</p></div></div><div className="button-row">{!passed && <button className="button secondary" onClick={() => { setStage(0); document.querySelector('.lesson-title')?.scrollIntoView({ block: 'start', behavior: 'instant' }); }}><BookOpen size={16}/> Կրկնել պատկերը և բացատրությունը</button>}<button className="button secondary" onClick={() => { setAnswers({}); setSubmitted(false); }}><RotateCcw size={16}/> Կրկնել</button>{passed && !existing?.completed && <button className="button primary" onClick={() => setStage(1)}>Կատարել վարժությունները <ArrowRight size={16}/></button>}{passed && existing?.completed && <button className="button primary" onClick={() => navigate(next ? `lesson/${next.id}` : 'challenges')}>{next ? 'Հաջորդ դասը' : 'Անցնել մարտահրավերներին'}<ArrowRight size={17}/></button>}</div></>}
      </section>}
    </article></div>
  </>;
}
