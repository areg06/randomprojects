import { Lightbulb, MessageCircleQuestion, TriangleAlert } from 'lucide-react';
import { LESSON_SUPPORT } from '../content/lesson-support';
import '../teaching.css';
export function LessonSupport({ lessonId }: { lessonId: string }) {
  const support = LESSON_SUPPORT[lessonId];
  if (!support) return null;
  return <div className="lesson-support"><div className="lesson-vocabulary"><span className="eyebrow">ՆՈՐ ԲԱՌԵՐԸ՝ ՊԱՐԶ ԱՍԱԾ</span><div>{support.terms.map(item => <details key={item.term}><summary>{item.term}<span>+</span></summary><p>{item.definition}</p></details>)}</div><p className="vocabulary-instruction">Սեղմիր բառին՝ բացատրությունը կարդալու համար։</p></div><div className="common-confusion"><TriangleAlert size={19}/><div><strong>Այստեղ հաճախ են շփոթվում</strong><p>{support.misconception}</p></div></div><div className="think-prompt"><MessageCircleQuestion size={19}/><div><strong>Քայլից առաջ ինքդ քեզ հարցրու</strong><p>{support.think}</p></div><Lightbulb size={15}/></div></div>;
}
