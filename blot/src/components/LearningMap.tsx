import { useId, useState } from 'react';
import { ArrowRight, BookOpen, Brain, Check, ChevronDown, Clock3, Compass, Crown, Flag, MapPin, Route, Spade, Users } from 'lucide-react';
import { CHAPTERS, LESSONS } from '../content/curriculum';
import type { Progress } from '../store';
import './learning-map.css';

const CHAPTER_ICONS = [BookOpen, Spade, Flag, Users, Brain, Crown];
const OUTCOMES = [
  ['Կգտնես քո խաղընկերոջը և կհասկանաս՝ ինչպես է հերթը շարժվում։', 'Կճանաչես թղթերը և կտեսնես՝ ինչպես է թիմը միավոր շահում։'],
  ['Կտարբերես թղթի ուժն ու արժեքը։', 'Կիմանաս՝ երբ հետևել մաստին, երբ չախել և երբ բարձրացնել կոզիրը։'],
  ['Կհասկանաս՝ ինչ ես խոստանում աճուրդում։', 'Կտեսնես՝ ինչպես են թղթերը, համադրություններն ու խոսքը դառնում հաշիվ։'],
  ['Կընտրես բացող քայլը և կաջակցես հաղթող խաղընկերոջդ։', 'Կսովորես՝ երբ խնայել կոզիրը և երբ պահպանել հերթը։'],
  ['Կհետևես խաղացված կոզրերին և բացված տեղեկությանը։', 'Կկազմես ծրագիր՝ հաշվի առնելով նաև այն, ինչ դեռ չգիտես։'],
  ['Կհամեմատես վերջնախաղի հնարավոր ճանապարհները։', 'Կխաղաս ինքնուրույն և հետո կբացատրես քո որոշումների պատճառները։'],
];
const STAGE_NAMES = ['Ծանոթացիր', 'Հասկացիր կանոնը', 'Կապիր հաշվի հետ', 'Մտածիր թիմով', 'Հետևիր ու պլանավորիր', 'Փորձիր ինքնուրույն'];

export function LearningMap({ progress, navigate }: { progress: Progress; navigate: (path: string) => void }) {
  const mapId = useId();
  const nextLesson = LESSONS.find(lesson => !progress.lessons[lesson.id]?.completed);
  const nextChapter = nextLesson ? CHAPTERS.findIndex(chapter => chapter.lessons.some(lesson => lesson.id === nextLesson.id)) : 0;
  const [selected, setSelected] = useState<number | null>(nextChapter);
  const completed = LESSONS.filter(lesson => progress.lessons[lesson.id]?.completed).length;

  return <section className="learning-map" aria-label="Բլոտ սովորելու տեսողական քարտեզ">
    <div className="learning-map-intro">
      <span className="learning-map-emblem"><Route size={23} strokeWidth={1.6}/></span>
      <div><h3>Տես ամբողջ ճանապարհը։ Սկսիր մեկ քայլից։</h3><p>Ընտրիր փուլը՝ հասկանալու համար, թե ինչ ես սովորելու։ Համարով թուղթը բացում է համապատասխան դասը։</p></div>
    </div>
    <div className="learning-map-overview">
      <span><strong>{completed}</strong> / {LESSONS.length} դաս ավարտված է</span>
      <span className="learning-map-legend" aria-label="Քարտեզի նշանները"><span><i className="legend-done"><Check size={9}/></i>Անցած</span><span><i className="legend-current"/>Հաջորդ քայլը</span><span><i/>Առջևում</span></span>
    </div>
    <ol className="learning-map-route">
      {CHAPTERS.map((chapter, chapterIndex) => {
        const Icon = CHAPTER_ICONS[chapterIndex];
        const count = chapter.lessons.filter(lesson => progress.lessons[lesson.id]?.completed).length;
        const isCurrent = !!nextLesson && nextChapter === chapterIndex;
        const isComplete = count === chapter.lessons.length;
        const expanded = selected === chapterIndex;
        const panelId = `${mapId}-chapter-${chapter.id}`;
        const stageLabel = `Փուլ ${chapterIndex + 1}՝ ${chapter.title}`;
        return <li className={`learning-map-stage${isCurrent ? ' is-current' : ''}${isComplete ? ' is-complete' : ''}${expanded ? ' is-expanded' : ''}`} key={chapter.id}>
          <div className="learning-map-track" aria-hidden="true"><span className="learning-map-station">{isComplete ? <Check size={20}/> : <Icon size={20} strokeWidth={1.6}/>}</span></div>
          <div className="learning-map-stop">
            <button className="learning-map-stage-button" aria-expanded={expanded} aria-controls={panelId} onClick={() => setSelected(expanded ? null : chapterIndex)}>
              <span className="learning-map-stage-heading"><span className="learning-map-stage-kicker">ՓՈՒԼ {String(chapterIndex + 1).padStart(2, '0')} <span>·</span> {STAGE_NAMES[chapterIndex]}</span><strong>{chapter.title}</strong></span>
              <span className="learning-map-stage-status">{isCurrent && <span className="map-you-are-here"><MapPin size={11}/>{completed === 0 ? 'Սկսիր այստեղից' : 'Քո հաջորդ փուլը'}</span>}<span className="map-stage-count">{count} / {chapter.lessons.length}</span><ChevronDown size={17} className="map-stage-chevron"/></span>
            </button>
            <div className="learning-map-nodes" aria-label={`${stageLabel}․ չորս դասերը`}>
              {chapter.lessons.map(lesson => {
                const lessonNumber = LESSONS.indexOf(lesson) + 1;
                const done = !!progress.lessons[lesson.id]?.completed;
                const current = nextLesson?.id === lesson.id;
                const status = done ? 'ավարտված է' : current ? 'առաջարկվող հաջորդ դասը' : 'կարող ես բացել';
                return <button className={`map-lesson-node${done ? ' is-done' : ''}${current ? ' is-next' : ''}`} key={lesson.id} onClick={() => navigate(`lesson/${lesson.id}`)} title={`${lesson.title} · ${status}`} aria-label={`Դաս ${lessonNumber}՝ ${lesson.title}, ${status}`} aria-current={current ? 'step' : undefined}>
                  <span className="map-lesson-number">{String(lessonNumber).padStart(2, '0')}{done && <i><Check size={10}/></i>}{current && <i><MapPin size={10}/></i>}</span><span className="map-lesson-caption">{done ? 'Անցած է' : current ? 'Հաջորդը' : 'Դաս'}</span>
                </button>;
              })}
            </div>
            <div className="learning-map-details" id={panelId} hidden={!expanded}>
              <div className="map-outcomes"><span className="map-outcomes-label"><Compass size={15}/> Այս փուլից հետո դու կկարողանաս՝</span><ul>{OUTCOMES[chapterIndex].map(outcome => <li key={outcome}><Check size={13}/><span>{outcome}</span></li>)}</ul></div>
              <ol className="learning-map-lesson-list" aria-label={`${stageLabel}․ դասերի բացատրությունները`}>{chapter.lessons.map(lesson => {
                const number = LESSONS.indexOf(lesson) + 1;
                const done = !!progress.lessons[lesson.id]?.completed;
                const current = nextLesson?.id === lesson.id;
                return <li key={lesson.id}><button className={current ? 'is-next' : ''} onClick={() => navigate(`lesson/${lesson.id}`)}><span className={`map-detail-number${done ? ' is-done' : ''}`}>{done ? <Check size={13}/> : String(number).padStart(2, '0')}</span><span className="map-detail-copy"><strong>{lesson.title}</strong><small>{lesson.objective}</small><span><Clock3 size={11}/>{lesson.duration} րոպե {done && <b>· Ավարտված է</b>}{current && <b>· Քո հաջորդ քայլը</b>}</span></span><ArrowRight size={15}/></button></li>;
              })}</ol>
            </div>
          </div>
        </li>;
      })}
    </ol>
    <div className="learning-map-finish"><span><Flag size={17}/></span><div><strong>{completed === LESSONS.length ? 'Բոլոր դասերն անցել ես։ Շարունակիր փորձել։' : 'Ճանապարհի նպատակը՝ մտածված խաղ։'}</strong><p>Փուլերը բաց են։ Կարող ես վերադառնալ, կրկնել կամ առաջ նայել՝ առանց առաջընթացդ կորցնելու։</p></div></div>
    <button className="button primary learning-map-continue" onClick={() => navigate(`lesson/${nextLesson?.id ?? LESSONS[0].id}`)}>{nextLesson ? completed ? 'Շարունակել հաջորդ դասից' : 'Սկսել զրոյից՝ առաջին դասով' : 'Կրկնել առաջին դասը'}<ArrowRight size={17}/></button>
  </section>;
}
