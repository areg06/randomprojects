import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Award, BookOpen, Brain, Check, CheckCircle2, ChevronRight, Clock3, Compass, Crown, Flag, Heart, Layers3, Lightbulb, Menu, Play, Settings2, ShieldCheck, Sparkles, Spade, Target, Trophy, Users, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { CHAPTERS, LESSONS } from './content/curriculum';
import { PUZZLES } from './content/puzzles';
import { useProgress, emptyProgress } from './store';
import type { Progress, UpdateProgress } from './store';
import { TablePreview } from './components/TablePreview';
import { CardView } from './components/Card';
import { Exercise } from './components/Exercise';
import { LessonPage } from './components/Learn';
import { PracticePage } from './components/Practice';
import { ProgressPage, RulesPage } from './components/InfoPages';
import { ProgressBackup } from './components/ProgressBackup';
import { makeCard } from './game/engine';
const NAV: { path: string; label: string; icon: LucideIcon }[] = [
  { path: 'learn', label: 'Ուսուցման ուղի', icon: Compass },
  { path: 'table', label: 'Խաղասեղան', icon: Spade },
  { path: 'challenges', label: 'Մարտահրավերներ', icon: Target },
  { path: 'progress', label: 'Իմ առաջընթացը', icon: Award },
  { path: 'rules', label: 'Կանոններ և բառարան', icon: BookOpen },
];
const CHAPTER_ICONS = [Layers3, Spade, Flag, Users, Brain, Crown];
function useRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || 'learn');
  useEffect(() => { const change = () => { setRoute(window.location.hash.slice(1) || 'learn'); window.scrollTo({ top: 0, behavior: 'instant' }); }; window.addEventListener('hashchange', change); return () => window.removeEventListener('hashchange', change); }, []);
  return { route, navigate: (path: string) => { window.location.hash = path; } };
}
export default function App() {
  const { progress, update, storageFailed } = useProgress();
  const { route, navigate } = useRoute();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [smallScreen, setSmallScreen] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => { const media = window.matchMedia('(max-width: 760px)'); const change = () => setSmallScreen(media.matches); media.addEventListener('change', change); return () => media.removeEventListener('change', change); }, []);
  const [settings, setSettings] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const settingsRef = useRef<HTMLDialogElement>(null);
  const active = route.startsWith('lesson/') ? 'learn' : route;
  const completed = LESSONS.filter(l => progress.lessons[l.id]?.completed).length;
  const currentNav = NAV.find(n => n.path === active) ?? NAV[0];
  const go = (path: string) => { navigate(path); setMobileMenu(false); };
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', progress.settings.reducedMotion); }, [progress.settings.reducedMotion]);
  useEffect(() => { if (!mobileMenu) return; document.querySelector<HTMLAnchorElement>(".sidebar .nav-link")?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMobileMenu(false); document.querySelector<HTMLButtonElement>(".mobile-menu-button")?.focus(); } }; document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key); }, [mobileMenu]);
  useEffect(() => { if (settings) settingsRef.current?.showModal(); else settingsRef.current?.close(); }, [settings]);
  useEffect(() => { document.title = `${currentNav.label} · Բլոտի դպրոց`; }, [currentNav.label]);
  useEffect(() => { document.getElementById('main-content')?.focus({ preventScroll: true }); }, [route]);
  return <div className="app-shell">
    <a className="skip-link" href="#main-content" onClick={e => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>Անցնել բովանդակությանը</a>
    {mobileMenu && <button className="sidebar-backdrop" aria-label="Փակել մենյուն" onClick={() => setMobileMenu(false)}/>}
    <aside className={`sidebar ${mobileMenu ? 'is-open' : ''}`} inert={!mobileMenu && smallScreen ? true : undefined}>
      <a className="brand" href="#learn" onClick={() => setMobileMenu(false)}><span className="brand-mark">♠<i/></span><span><strong>ԲԼՈՏԻ ԴՊՐՈՑ</strong><small>Զրոյից մինչև վարպետ</small></span></a>
      <span className="nav-caption">ՔՈ ԽԱՂԱՅԻՆ ՃԱՆԱՊԱՐՀԸ</span>
      <nav aria-label="Հիմնական մենյու">{NAV.map(({ path, label, icon: Icon }) => <a href={`#${path}`} key={path} className={`nav-link ${active === path ? 'active' : ''}`} aria-current={active === path ? 'page' : undefined} onClick={() => setMobileMenu(false)}><Icon size={20}/><span>{label}</span>{path === 'challenges' && <span className="nav-count">12</span>}</a>)}</nav>
      <div className="sidebar-progress"><div className="section-line"><span>Քո առաջընթացը</span><strong>{Math.round(completed / LESSONS.length * 100)}%</strong></div><div className="progress-track"><span style={{ width: `${completed / LESSONS.length * 100}%` }}/></div><span className="tiny muted">{completed} / {LESSONS.length} դաս ավարտված է</span></div>
      <div className="sidebar-bottom"><div className="sidebar-quote"><span className="quote-suits">♣ <b>♥</b> ♠ <b>♦</b></span><p>Ամեն լավ խաղ<br/>սկսվում է մի քայլից։</p><span>Սկսիր քո քայլից։</span></div><button className="nav-link settings-link" onClick={() => setSettings(true)}><Settings2 size={19}/><span>Կարգավորումներ</span></button><a className="nav-link all-projects-link" href="../"><Layers3 size={18}/><span>Բոլոր նախագծերը</span><ArrowUpRight size={13}/></a><div className="made-with"><span className="status-dot"/> Ստեղծված է խաղալով սովորելու համար</div></div>
    </aside>
    <div className="main-shell" inert={mobileMenu && smallScreen ? true : undefined}><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu-button" aria-label="Բացել մենյուն" onClick={() => setMobileMenu(true)}><Menu size={21}/></button><span className="breadcrumb">Քո դպրոցը <ChevronRight size={13}/> <strong>{currentNav.label}</strong></span></div><div className="topbar-right"><span className="language-pill"><span className="armenian-flag"><i/><i/><i/></span>Հայերեն</span><button className="icon-button help-button" aria-label="Կանոններ և օգնություն" onClick={() => go('rules')}><BookOpen size={18}/></button><span className="topbar-divider"/><button className="profile-button" aria-label="Կարգավորումներ" onClick={() => setSettings(true)}>Ա</button></div></header>
      <main id="main-content" tabIndex={-1} className="main-content">{storageFailed && <div className="notice warning" role="status">Առաջընթացը հնարավոր չէ պահել այս բրաուզերում։ Կարող ես սովորել, քանի դեռ էջը բաց է։</div>}
      {route === 'learn' ? <Home progress={progress} navigate={go}/> : route.startsWith('lesson/') ? <LessonPage key={route} id={route.slice(7)} progress={progress} update={update} navigate={go}/> : route === 'table' ? <PracticePage progress={progress} update={update} navigate={go}/> : route === 'challenges' ? <Challenges progress={progress} update={update}/> : route === 'progress' ? <ProgressPage progress={progress} navigate={go}/> : route === 'rules' ? <RulesPage/> : <div className="panel empty-state"><Compass size={40}/><h1>Վերադառնանք քո ճանապարհին։</h1><button className="button primary" onClick={() => go('learn')}>Ուսուցման ուղի <ArrowRight size={17}/></button></div>}
      <footer className="page-footer"><a href="#learn">♠ Բլոտի դպրոց</a><span>Սովորիր քո տեմպով։ Խաղա քո ոճով։</span><a href="#rules">Ուսուցողական բազար բլոտ v1 <ArrowUpRight size={12}/></a></footer>
      </main>
    </div>
    <dialog ref={settingsRef} className="settings-dialog" aria-labelledby="settings-title" onCancel={() => setSettings(false)} onClick={e => { if (e.target === settingsRef.current) setSettings(false); }}><div className="settings-content"><button className="modal-close icon-button" aria-label="Փակել կարգավորումները" onClick={() => setSettings(false)}><X size={20}/></button><span className="icon-square"><Settings2 size={24}/></span><h2 id="settings-title">Քո խաղը, քո տեմպը։</h2><p className="muted">Փոփոխությունները պահպանվում են այս սարքում։</p><label className="setting-row">Օգնության մակարդակ<select value={progress.settings.difficulty} onChange={e => update(p => ({ ...p, settings: { ...p.settings, difficulty: e.target.value as Progress['settings']['difficulty'] } }))}><option value="beginner">Ուսուցողական</option><option value="intermediate">Ինքնուրույն</option><option value="advanced">Առաջադեմ</option></select></label><label className="setting-row">Նոր խաղի միավորային սահման<select value={progress.settings.target} onChange={e => update(p => ({ ...p, settings: { ...p.settings, target: Number(e.target.value) as 101 | 301 } }))}><option value={301}>Ամբողջական՝ 301</option><option value={101}>Արագ՝ 101</option></select></label><label className="setting-row">Նվազեցնել շարժումները<input type="checkbox" checked={progress.settings.reducedMotion} onChange={e => update(p => ({ ...p, settings: { ...p.settings, reducedMotion: e.target.checked } }))}/></label><div className="settings-privacy"><ShieldCheck size={19}/><p>Հաշիվ պետք չէ։ Առաջընթացն ու ընթացիկ խաղը պահվում են միայն քո բրաուզերում։</p></div><ProgressBackup progress={progress}/>{confirmReset ? <div className="notice warning reset-confirm"><p>Ջնջե՞լ ավարտված դասերն ու արդյունքները։ Այս քայլը հետ վերադարձնել հնարավոր չէ։</p><div className="button-row"><button className="button secondary small-button" onClick={() => setConfirmReset(false)}>Չեղարկել</button><button className="button danger small-button" onClick={() => { update(() => emptyProgress()); setConfirmReset(false); }}>Ջնջել առաջընթացը</button></div></div> : <button className="text-button muted" onClick={() => setConfirmReset(true)}>Զրոյացնել ուսուցման առաջընթացը</button>}<button className="button primary full-width settings-done" onClick={() => setSettings(false)}>Պատրաստ է <Check size={17}/></button></div></dialog>
  </div>;
}
function Home({ progress, navigate }: { progress: Progress; navigate: (path: string) => void }) {
  const completed = LESSONS.filter(l => progress.lessons[l.id]?.completed).length;
  const nextLesson = LESSONS.find(l => !progress.lessons[l.id]?.completed) ?? LESSONS[0];
  const nextChapter = CHAPTERS.find(c => c.lessons.some(l => l.id === nextLesson.id))!;
  return <>
    <div className="welcome-line"><span><span className="welcome-spark">✦</span> ԲԱՐԻ ԳԱԼՈՒՍՏ ԲԼՈՏԻ ԴՊՐՈՑ</span><span className="muted tiny desktop-only">Սկսելու համար փորձ պետք չէ։ Միայն՝ հետաքրքրություն։</span></div>
    <section className="hero"><div className="hero-ornament" aria-hidden="true"/><div className="hero-copy"><span className="hero-eyebrow"><span/> ՄԵԾ ԽԱՂԸ ՍԿՍՎՈՒՄ Է ՓՈՔՐ ՔԱՅԼԻՑ</span><h1>Սովորիր բլոտ։<br/><em>Խաղա վստահ։</em></h1><p>Առաջին խաղաթղթից մինչև մտածված հաղթանակ։<br className="desktop-only"/> Բացահայտիր բլոտը՝ պարզ դասերով ու իրական խաղով։</p><div className="hero-actions"><button className="button cream" onClick={() => navigate(`lesson/${nextLesson.id}`)}>{completed ? 'Շարունակել սովորելը' : 'Սկսել առաջին դասը'}<ArrowUpRight size={18}/></button><button className="hero-play" onClick={() => navigate('table')}><span><Play size={13} fill="currentColor"/></span> Փորձել խաղը</button></div><div className="hero-footnote"><ShieldCheck size={14}/> Առանց գրանցման <i/> Քո տեմպով <i/> Ամբողջությամբ հայերեն</div></div><div className="hero-visual"><TablePreview onPlay={() => navigate('table')}/></div></section>
    <div className="benefits-strip"><div><span className="benefit-icon"><BookOpen size={20}/></span><div><strong>24 ինտերակտիվ դաս</strong><span>Պարզից՝ բարդ, քայլ առ քայլ</span></div></div><div><span className="benefit-icon"><Users size={21}/></span><div><strong>Քո առաջին խաղընկերը</strong><span>Սովորիր ու փորձիր համակարգչի հետ</span></div></div><div><span className="benefit-icon"><Lightbulb size={21}/></span><div><strong>Ամեն քայլի բացատրությունը</strong><span>Հասկացիր՝ ինչու, հետո՝ ինչպես</span></div></div></div>
    <div className="dashboard-body"><section className="course-section"><div className="section-heading"><div><span className="eyebrow">ՔԱՅԼ ԱՌ ՔԱՅԼ ԴԵՊԻ ԼԱՎ ԽԱՂ</span><h2>Քո ուսուցման ճանապարհը</h2></div><span className="muted small">6 փուլ · 24 դաս</span></div><div className="chapter-grid">{CHAPTERS.map((chapter, i) => {
      const Icon = CHAPTER_ICONS[i];
      const done = chapter.lessons.filter(l => progress.lessons[l.id]?.completed).length;
      const next = chapter.lessons.find(l => !progress.lessons[l.id]?.completed) ?? chapter.lessons[0];
      const isCurrent = chapter.id === nextChapter.id;
      return <article className={`chapter-card ${isCurrent ? 'current' : ''}`} key={chapter.id}><div className={`chapter-art art-${i}`}><span className="chapter-index">ՓՈՒԼ 0{i + 1}</span><span className="chapter-level">{i < 2 ? 'Սկսնակ' : i < 4 ? 'Միջին' : 'Առաջադեմ'}</span><ChapterArt index={i}/></div><div className="chapter-card-body"><div className="chapter-title"><span className="chapter-icon"><Icon size={18}/></span><h3>{chapter.title}</h3>{done === chapter.lessons.length && <CheckCircle2 size={18} className="green-text"/>}</div><p>{chapter.description}</p><div className="chapter-meta"><span><BookOpen size={13}/> {chapter.lessons.length} դաս</span><span><Clock3 size={13}/> {chapter.lessons.reduce((sum, l) => sum + l.duration, 0)} րոպե</span></div>{done > 0 && <div className="progress-track small-track"><span style={{ width: `${done / 4 * 100}%` }}/></div>}<button className={`chapter-cta ${isCurrent ? 'current' : ''}`} onClick={() => navigate(`lesson/${next.id}`)}><span>{done === 4 ? 'Կրկնել փուլը' : done ? 'Շարունակել' : 'Սկսել փուլը'}</span><ArrowRight size={17}/></button></div></article>;
    })}</div></section>
    <aside className="learning-sidebar"><div className="next-step-card"><span className="mini-icon"><Flag size={20}/></span><span className="eyebrow">ՔՈ ՀԱՋՈՐԴ ՔԱՅԼԸ</span><h3>{nextLesson.title}</h3><p>{nextLesson.objective}</p><div className="next-step-meta"><span><Clock3 size={13}/>{nextLesson.duration} րոպե</span><span>Դաս {LESSONS.indexOf(nextLesson) + 1}</span></div><button className="button primary full-width" onClick={() => navigate(`lesson/${nextLesson.id}`)}>{completed ? 'Շարունակել' : 'Սկսենք այստեղից'}<ArrowRight size={16}/></button></div>
      <div className="how-card"><span className="eyebrow">ՍՈՎՈՐԵԼՈՒ ԼԱՎ ՁԵՎԸ</span><h3>Կարդա։ Փորձիր։ Խաղա։</h3>{[{ icon: BookOpen, title: 'Հասկացիր հիմքը', text: 'Կարճ դասեր՝ հասկանալի օրինակներով։' }, { icon: Target, title: 'Գտիր ճիշտ քայլը', text: 'Փորձիր, սխալվիր ու հասկացիր պատճառը։' }, { icon: Trophy, title: 'Նստիր խաղասեղանի մոտ', text: 'Կիրառիր սովորածդ իրական բաժանումներում։' }].map(({ icon: Icon, title, text }, i) => <div className="how-step" key={title}><span><Icon size={16}/></span><div><strong>{title}</strong><p>{text}</p></div>{i < 2 && <i/>}</div>)}</div>
      <div className="tip-card"><div><Sparkles size={18}/><span>ՓՈՔՐԻԿ ՀՈՒՇՈՒՄ</span></div><p>Բլոտում ամենաուժեղ թուղթը միշտ տուզը չէ։ Երբեմն վալետն ամեն ինչ փոխում է։</p><button className="text-button" onClick={() => navigate('rules')}>Իմանալ՝ ինչու <ArrowUpRight size={15}/></button></div>
    </aside></div>
    <section className="practice-banner"><span className="banner-icon">♠</span><div><span className="eyebrow">ԱՐԴԵՆ ՈՒԶՈՒՄ ԵՍ ՓՈՐՁԵ՞Լ</span><h3>Սեղանն արդեն պատրաստ է։</h3><p>Քո խաղընկերն ու երկու մրցակիցները սպասում են։ Օգնականդ կողքիդ է։</p></div><button className="button primary" onClick={() => navigate('table')}>Անցնել խաղասեղան <ArrowUpRight size={17}/></button></section>
  </>;
}
function ChapterArt({ index }: { index: number }) {
  if (index === 0) return <div className="chapter-cards-art"><CardView card={makeCard('A', 'spades')} size="sm"/><CardView card={makeCard('K', 'hearts')} size="sm"/><CardView card={makeCard('Q', 'clubs')} size="sm"/></div>;
  if (index === 1) return <div className="chapter-cards-art trump-art"><CardView card={makeCard('9', 'hearts')} size="sm"/><CardView card={makeCard('J', 'hearts')} size="sm"/><span className="floating-art-badge"><Crown size={16}/></span></div>;
  if (index === 2) return <div className="auction-art"><span>8 <small>♣</small></span><span>10 <small>♥</small></span><span>12 <small>♠</small></span><i><ArrowUpRight size={28}/></i></div>;
  if (index === 3) return <div className="team-art"><span>Ա</span><i/><span>Դ</span><div className="team-center"><Heart size={20}/></div></div>;
  if (index === 4) return <div className="counting-art"><span>♠</span><div>{Array.from({ length: 8 }, (_, i) => <i className={i < 5 ? 'counted' : ''} key={i}/>)}</div><strong>5 / 8</strong></div>;
  return <div className="master-art"><div/><Crown size={60} strokeWidth={1}/><span>✦</span><i>✦</i></div>;
}
function Challenges({ progress, update }: { progress: Progress; update: UpdateProgress }) {
  const [active, setActive] = useState<number | null>(null);
  const solved = PUZZLES.filter(p => progress.puzzles[p.id]?.solved).length;
  const puzzle = active !== null ? PUZZLES[active] : null;
  return <div className="challenges-page"><div className="page-heading"><div><span className="eyebrow">ՄԻ ՔԱՅԼ ԱՎԵԼԻ ԽՈՐԸ</span><h1>Փոքր սեղան, մեծ որոշումներ։</h1><p>12 իրավիճակ՝ հաշվարկը, թիմային միտքն ու վերջնախաղը փորձելու համար։</p></div><span className="large-progress-pill"><Target size={19}/>{solved} / 12 լուծված</span></div>{puzzle && <div className="active-puzzle"><div className="section-line"><span className="eyebrow">ՄԱՐՏԱՀՐԱՎԵՐ {active! + 1}</span><button className="text-button" onClick={() => setActive(null)}><X size={16}/> Փակել</button></div><Exercise key={puzzle.id} exercise={puzzle} onAnswer={(correct, assisted) => update(p => ({ ...p, attempts: [...p.attempts, { correct, assisted, skill: puzzle.skill, at: Date.now() }].slice(-600), puzzles: correct ? { ...p.puzzles, [puzzle.id]: { solved: true, assisted: p.puzzles[puzzle.id]?.solved && !p.puzzles[puzzle.id].assisted ? false : assisted } } : p.puzzles }))} onNext={() => setActive(active! < PUZZLES.length - 1 ? active! + 1 : null)}/></div>}<div className="puzzle-grid">{PUZZLES.map((puzzle, i) => { const result = progress.puzzles[puzzle.id]; return <button key={puzzle.id} className={`puzzle-card ${active === i ? 'active' : ''} ${result?.solved ? 'solved' : ''}`} onClick={() => { setActive(i); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><div className="section-line"><span className="puzzle-number">{String(i + 1).padStart(2, '0')}</span>{result?.solved ? <CheckCircle2 size={21}/> : <ArrowUpRight size={20}/>}</div><span className="pill subtle">{puzzle.skill}</span><h3>{puzzle.title}</h3><p>{result?.solved ? result.assisted ? 'Լուծված է հուշումով · փորձիր ինքնուրույն' : 'Լուծված է ինքնուրույն' : 'Մի պահ կանգ առ։ Գտիր մտածված քայլը։'}</p><span className="puzzle-action">{result?.solved ? 'Կրկնել իրավիճակը' : 'Փորձել ուժերս'} <ArrowRight size={15}/></span></button>; })}</div></div>;
}
