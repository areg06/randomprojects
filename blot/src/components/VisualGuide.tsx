import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronRight, Compass, Crown, Eye, GitBranch, Layers3, Lightbulb, Map, MousePointer2, RotateCcw, Sparkles, Users } from 'lucide-react';
import { cardPoints, cardStrength, getDeclarations, legalCards, makeCard, trickWinner } from '../game/engine';
import { explainCardMove } from '../game/explain';
import { RANKS, SEAT_NAMES, SUITS, SUIT_NAMES, SUIT_SYMBOLS } from '../game/types';
import type { Rank, Seat, Suit, Trump } from '../game/types';
import { GUIDE_SCENARIOS, TRICK_STORIES, decisionPath, storyPoints } from '../content/guide-scenarios';
import type { GuideScenario, TrickStory } from '../content/guide-scenarios';
import { CardView } from './Card';
import './visual-guide.css';

type GuideTopic = 'seats' | 'cards' | 'trick' | 'decision' | 'flow';
const TOPICS = [
  { id: 'seats' as const, title: 'Սեղանը', subtitle: 'Ո՞վ ում հետ է', icon: Users },
  { id: 'cards' as const, title: 'Խաղաթղթերը', subtitle: 'Ուժն ու միավորը', icon: Layers3 },
  { id: 'trick' as const, title: 'Ո՞վ է տանում', subtitle: 'Մեկ քայլ՝ մեկ անգամ', icon: Eye },
  { id: 'decision' as const, title: 'Քայլի քարտեզ', subtitle: 'Ի՞նչ կարող եմ տալ', icon: GitBranch },
  { id: 'flow' as const, title: 'Բաժանման ուղին', subtitle: 'Սկզբից մինչև հաշիվ', icon: Compass },
];
export function VisualGuide({ navigate }: { navigate: (path: string) => void }) {
  const [topic, setTopic] = useState<GuideTopic>('seats');
  const current = TOPICS.find(item => item.id === topic)!;
  return <div className="visual-guide-page">
    <header className="visual-guide-header"><div><span className="eyebrow"><Map size={14}/> ԲԼՈՏԸ՝ ՊԱՏԿԵՐՈՎ</span><h1>Տես, հասկացիր, հետո խաղա։</h1><p>Կանոնները միանգամից անգիր սովորել պետք չէ։ Սեղմիր, համեմատիր ու բացիր ամեն հաջորդ քայլը։</p></div><button className="button secondary" onClick={() => navigate('lesson/l01')}><BookOpen size={17}/> Սկսել առաջին դասը</button></header>
    <nav className="visual-guide-topics" aria-label="Պատկերային ուղեցույցի բաժինները">{TOPICS.map((item, i) => <button key={item.id} onClick={() => setTopic(item.id)} aria-pressed={topic === item.id} className={topic === item.id ? 'active' : ''}><span className="vg-topic-number">{i + 1}</span><item.icon size={19}/><strong>{item.title}</strong><small>{item.subtitle}</small></button>)}</nav>
    <section className="panel visual-guide-panel" aria-labelledby="visual-topic-title"><div className="visual-module-heading"><span className="icon-square"><current.icon size={23}/></span><div><span className="eyebrow">ՔԱՅԼ {TOPICS.indexOf(current) + 1} / 5</span><h2 id="visual-topic-title">{current.title}</h2></div><span className="vg-play-label"><MousePointer2 size={15}/> Փորձիր ինքդ</span></div><TopicView key={topic} topic={topic}/></section>
    <div className="visual-guide-bottom"><p><Lightbulb size={17}/> Այս օրինակները չեն փոխում քո դասերի արդյունքները։ Այստեղ կարող ես փորձել այնքան, որքան պետք է։</p>{TOPICS.indexOf(current) < TOPICS.length - 1 ? <button className="button primary" onClick={() => { setTopic(TOPICS[TOPICS.indexOf(current) + 1].id); document.querySelector('.visual-guide-topics')?.scrollIntoView({ behavior: 'instant', block: 'start' }); }}>Հաջորդ պատկերը <ArrowRight size={17}/></button> : <button className="button primary" onClick={() => navigate('walkthrough')}>Խաղանք մեկ բաժանում միասին <ArrowRight size={17}/></button>}</div>
  </div>;
}

function TopicView({ topic, compact = false, initialIndex = 0 }: { topic: GuideTopic; compact?: boolean; initialIndex?: number }) {
  if (topic === 'seats') return <SeatingMap compact={compact}/>;
  if (topic === 'cards') return <CardExplorer compact={compact} initialTrump={initialIndex === 1} basic={initialIndex === -1} modes={compact ? initialIndex === 1 ? ['ordinary', 'trump'] : ['ordinary'] : undefined}/>;
  if (topic === 'trick') return <TrickReplay compact={compact}/>;
  if (topic === 'decision') return <DecisionMap compact={compact} initialIndex={initialIndex}/>;
  return <DealJourney compact={compact} initialIndex={initialIndex}/>;
}

export function LessonVisual({ lessonId }: { lessonId: string }) {
  const mapping: Record<string, [GuideTopic, number]> = { l01: ['seats', 0], l02: ['cards', -1], l03: ['trick', 0], l04: ['cards', 0], l05: ['cards', 1], l06: ['decision', 0], l07: ['decision', 1], l08: ['flow', 3], l09: ['flow', 1], l10: ['flow', 1], l11: ['flow', 2], l12: ['flow', 4] };
  const visual = mapping[lessonId];
  if (!visual) return null;
  return <section className="lesson-visual"><div className="lesson-visual-heading"><span className="eyebrow"><Sparkles size={14}/> ԴԱՍԸ՝ ՊԱՏԿԵՐՈՎ</span><a href="#guide">Բացել ամբողջ ուղեցույցը <ChevronRight size={14}/></a></div><TopicView topic={visual[0]} initialIndex={visual[1]} compact/></section>;
}

function SeatingMap({ compact = false }: { compact?: boolean }) {
  const [selected, setSelected] = useState<Seat | null>(null);
  const [turn, setTurn] = useState(0);
  const correct = selected === 2;
  return <div className={`vg-module vg-seating ${compact ? 'vg-compact' : ''}`}>
    <p className="vg-lead">Չորս խաղացող, երկու թիմ։ Դիմացդ քո գործընկերն է։ Հերթը գնում է սլաքների ուղղությամբ։</p>
    <div className="vg-seat-map"><svg viewBox="0 0 400 320" aria-hidden="true"><defs><marker id={`vg-arrow-${compact ? 'lesson' : 'guide'}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1 9 5 0 9" fill="none" stroke="currentColor" strokeWidth="1.5"/></marker></defs><path className="vg-team-line" d="M200 66V254"/><path className="vg-rival-line" d="M72 160H328"/>{['M160 260 Q75 265 66 208', 'M61 119 Q65 57 148 50', 'M248 50 Q331 53 339 116', 'M339 207 Q335 263 251 267'].map(d => <path key={d} className="vg-order-arrow" d={d} markerEnd={`url(#vg-arrow-${compact ? 'lesson' : 'guide'})`}/>)}</svg><div className="vg-seat-center"><Users size={24}/><strong>Դու + Անի</strong><span>մեկ թիմ, ընդհանուր միավորներ</span></div>{([0, 1, 2, 3] as Seat[]).map(seat => <button key={seat} className={`vg-seat-node vg-seat-${seat} ${seat % 2 === 0 ? 'vg-our-seat' : ''} ${selected === seat ? 'vg-seat-selected' : ''} ${turn === seat ? 'vg-turn-active' : ''}`} onClick={() => setSelected(seat)} aria-pressed={selected === seat} aria-label={`${SEAT_NAMES[seat]}${seat === 0 ? '՝ դու' : ''}`}><span>{SEAT_NAMES[seat][0]}{turn === seat && <i>{seat + 1}</i>}</span><strong>{SEAT_NAMES[seat]}</strong><small>{seat === 0 ? 'քո տեղը' : seat === 2 ? 'քո գործընկերը' : 'մրցակից'}</small></button>)}</div>
    <div className="vg-seat-controls"><span><span className="vg-tiny-dot"/>{turn === 0 ? 'Քո հերթն է' : `${SEAT_NAMES[turn]}ի հերթն է`}</span><button className="button secondary small-button" onClick={() => setTurn(t => (t + 1) % 4)}>Փոխանցել հերթը <ArrowRight size={15}/></button></div>
    <div className={`vg-feedback ${correct ? 'vg-success' : ''}`} aria-live="polite">{selected === null ? <><MousePointer2 size={18}/><p><strong>Փոքր փորձ.</strong> Սեղմիր քո գործընկերոջ տեղը։</p></> : correct ? <><CheckCircle2 size={20}/><p><strong>Ճիշտ է՝ Անին։</strong> Նա դիմացդ է նստած։ Նրա շահած միավորները նաև ձեր թիմինն են։</p></> : <><Lightbulb size={19}/><p>{selected === 0 ? 'Սա քո տեղն է։ Քո գործընկերոջը փնտրիր ուղիղ դիմացդ։' : `${SEAT_NAMES[selected]}ը մրցակից է։ Քո գործընկերը կողքիդ չէ, այլ ուղիղ դիմացդ։`}</p></>}</div>
  </div>;
}

function CardExplorer({ compact = false, initialTrump = false, basic = false, modes = ['ordinary', 'trump', 'nt'] }: { compact?: boolean; initialTrump?: boolean; basic?: boolean; modes?: ('ordinary' | 'trump' | 'nt')[] }) {
  const [suit, setSuit] = useState<Suit>('hearts');
  const [mode, setMode] = useState<'ordinary' | 'trump' | 'nt'>(initialTrump ? 'trump' : 'ordinary');
  const [selected, setSelected] = useState<Rank>('J');
  const trump: Trump = mode === 'nt' ? 'nt' : mode === 'trump' ? suit : suit === 'spades' ? 'clubs' : 'spades';
  const rankNames: Record<Rank, string> = { '7': 'Յոթ', '8': 'Ութ', '9': 'Ինը', '10': 'Տաս', J: 'Վալետ', Q: 'Դամա', K: 'Թագավոր', A: 'Տուզ' };
  const ranked = RANKS.map(rank => makeCard(rank, suit)).sort((a, b) => basic ? RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) : cardStrength(b, trump) - cardStrength(a, trump));
  const jack = makeCard('J', suit); const ace = makeCard('A', suit);
  const comparison = trickWinner([{ seat: 3, card: jack }, { seat: 0, card: ace }], trump);
  return <div className={`vg-module vg-card-explorer ${compact ? 'vg-compact' : ''}`}><p className="vg-lead">{basic ? 'Մաստը թղթի նշանն է՝ ♣, ♦, ♥ կամ ♠։ Ամեն մաստից կա ութ թուղթ՝ 7-ից մինչև A։ Փոխիր մաստը և սեղմիր թղթին՝ անունը սովորելու համար։' : 'Մաստը թղթի նշանն է։ Ուժը որոշում է՝ ով կտանի։ Արժեքը ցույց է տալիս՝ թուղթը քանի թղթային միավոր է բերում վերցվածքին։ Դրանք տարբեր բաներ են։'}</p><div className="vg-card-settings"><div className="vg-suit-picker" aria-label="Ընտրիր մաստը">{SUITS.map(s => <button key={s} className={`${s === suit ? 'active' : ''} ${s === 'hearts' || s === 'diamonds' ? 'red-suit' : ''}`} aria-pressed={s === suit} onClick={() => setSuit(s)}><span>{SUIT_SYMBOLS[s]}</span><small>{SUIT_NAMES[s]}</small></button>)}</div>{!basic && modes.length > 1 && <div className="vg-mode-picker" aria-label="Համեմատման կանոնը">{([{ id: 'ordinary', title: 'Սովորական մաստ' }, { id: 'trump', title: 'Այս մաստը կոզիր է' }, { id: 'nt', title: 'Բոյ՝ առանց կոզրի' }] as const).filter(item => modes.includes(item.id)).map(item => <button key={item.id} className={mode === item.id ? 'active' : ''} aria-pressed={mode === item.id} onClick={() => setMode(item.id)}>{item.title}</button>)}</div>}</div>
    <div className="vg-ranking-label">{basic ? <span>ՄԵԿ ՄԱՍՏ · ՈՒԹ ՏԱՐԲԵՐ ԹՈՒՂԹ</span> : <><span>ԱՄԵՆԱՈՒԺԵՂԸ</span><ArrowRight size={16}/><span>ԱՄԵՆԱԹՈՒՅԼԸ</span></>}</div><div className="vg-rank-grid">{ranked.map((card, i) => <div key={card.id} className={selected === card.rank ? 'vg-rank-selected' : ''}><span className="vg-rank-place">{i + 1}</span><CardView card={card} size="sm" selected={selected === card.rank} onClick={() => setSelected(card.rank)}/><span className="vg-rank-points">{basic ? <small>{rankNames[card.rank]}</small> : <>{cardPoints(card, trump)} <small>միավոր</small></>}</span></div>)}</div>
    <div className="vg-feedback" aria-live="polite"><Eye size={19}/><p>{basic ? <><strong>{SUIT_SYMBOLS[suit]} {selected} · {rankNames[selected]}</strong>։ Սա {SUIT_NAMES[suit]} մաստի թուղթ է։ Չորս մաստերը միասին ունեն 4 × 8 = 32 թուղթ։ Ուժն ու միավորները կսովորենք հաջորդ դասերում։</> : <><strong>{SUIT_SYMBOLS[suit]} {selected}</strong> · ուժով {ranked.findIndex(card => card.rank === selected) + 1}-րդը այս մաստում, արժեքը՝ <strong>{cardPoints(makeCard(selected, suit), trump)} միավոր</strong>։ {mode === 'trump' ? 'Կոզրում J-ն ու 9-ը բարձրանում են A-ից վեր։' : mode === 'nt' ? 'Բոյում A-ն ամենաուժեղն է և 19 միավոր արժե։' : 'Սովորական մաստում A-ն ամենաուժեղն է, իսկ 10-ը՝ երկրորդը։'}</>}</p></div>
    {!basic && <div className="vg-comparison"><div><CardView card={jack} size="sm"/><span>{cardPoints(jack, trump)} միավոր</span></div><span className="vg-vs">թե՞</span><div><CardView card={ace} size="sm"/><span>{cardPoints(ace, trump)} միավոր</span></div><p><Crown size={18}/><strong>{comparison === 3 ? 'J-ն է հաղթում' : 'A-ն է հաղթում'}</strong><span>{mode === 'trump' ? 'Այս մաստը կոզիր է։ J-ն կոզրի ամենաուժեղն է։' : 'Այս մաստը կոզիր չէ։ A-ն ուժեղ է J-ից։'} {modes.length > 1 ? 'Փոխիր վերևի կանոնը և տես տարբերությունը։' : 'Թղթի միավորը և ուժի հերթականությունը տարբեր բաներ են։'}</span></p></div>}
  </div>;
}

function TrickReplay({ compact = false }: { compact?: boolean }) {
  const [storyIndex, setStoryIndex] = useState(0);
  return <div className={`vg-module ${compact ? 'vg-compact' : ''}`}><p className="vg-lead">«Վերցվածքը» չորս թուղթ է՝ յուրաքանչյուրից մեկը։ Ամեն քայլից հետո հաղթողը կարող է փոխվել։</p><label className="vg-example-select">Օրինակը<select aria-label="Վերցվածքի օրինակը" value={storyIndex} onChange={event => setStoryIndex(Number(event.target.value))}>{TRICK_STORIES.map((story, index) => <option key={story.id} value={index}>{story.title}</option>)}</select></label><StoryReplay key={TRICK_STORIES[storyIndex].id} story={TRICK_STORIES[storyIndex]}/></div>;
}
function StoryReplay({ story }: { story: TrickStory }) {
  const [shown, setShown] = useState(0);
  const visible = story.plays.slice(0, shown);
  const winner = visible.length ? trickWinner(visible, story.trump) : null;
  return <div className="vg-story"><p className="vg-story-description">{story.description}</p><div className="vg-replay-table"><div className="vg-replay-center"><span>{shown} / 4</span><small>{story.trump === 'nt' ? 'Բոյ՝ կոզիր չկա' : `Կոզիր՝ ${SUIT_SYMBOLS[story.trump]}`}</small></div>{story.plays.map((play, index) => <div key={play.card.id} className={`vg-replay-seat vg-replay-${play.seat} ${winner === play.seat ? 'vg-current-winner' : ''}`}><strong>{index + 1}. {SEAT_NAMES[play.seat]}</strong>{index < shown ? <CardView card={play.card} size="sm"/> : <div className="vg-unplayed"><span>?</span><small>դեռ չի խաղացել</small></div>}{winner === play.seat && <span className="vg-winner-badge"><Crown size={11}/> տանում է</span>}</div>)}</div><div className="vg-replay-controls"><button className="button secondary small-button" aria-label="Հետ՝ մեկ թուղթ" disabled={shown === 0} onClick={() => setShown(n => n - 1)}><ArrowLeft size={16}/> Հետ</button><button className="text-button" onClick={() => setShown(0)} aria-label="Կրկնել վերցվածքը"><RotateCcw size={16}/></button><button className="button primary small-button" disabled={shown === 4} onClick={() => setShown(n => n + 1)}>{shown === 0 ? 'Բացել առաջին թուղթը' : 'Հաջորդ թուղթը'}<ArrowRight size={16}/></button></div><div className={`vg-feedback ${shown === 4 ? 'vg-success' : ''}`} aria-live="polite"><Eye size={19}/><p>{shown ? story.captions[shown - 1] : 'Սեղանը դեռ դատարկ է։ Բացիր առաջին թուղթը և հետևիր կանաչ շրջանակին։'}</p></div><div className="vg-trick-summary"><span>Բացված թղթերի միավորները՝ <strong>{storyPoints(story, shown)}</strong></span><span>{shown === 4 ? winner === 0 ? 'Դու ես սկսում հաջորդ վերցվածքը։' : `${SEAT_NAMES[winner!]}${winner === 2 ? 'ն' : 'ը'} է սկսում հաջորդ վերցվածքը։` : 'Արդյունքը վերջնական է միայն չորրորդ թղթից հետո։'}</span></div><p className="vg-small-note">Վերջին՝ ութերորդ վերցվածքը շահող թիմը ստանում է ևս 10 միավոր։ Այս օրինակում այդ հավելումը չի հաշվվում։</p></div>;
}

function DecisionMap({ compact = false, initialIndex = 0 }: { compact?: boolean; initialIndex?: number }) {
  const [index, setIndex] = useState(initialIndex < GUIDE_SCENARIOS.length ? initialIndex : 0);
  return <div className={`vg-module ${compact ? 'vg-compact' : ''}`}><p className="vg-lead">Քայլ ընտրելուց առաջ գնա հարցերի ճանապարհով։ «Օրինական» նշանակում է՝ կանոնով թույլատրված. դա դեռ միակ լավագույն քայլը չէ։</p><label className="vg-example-select">Իրավիճակը<select aria-label="Քայլի քարտեզի իրավիճակը" value={index} onChange={event => setIndex(Number(event.target.value))}>{GUIDE_SCENARIOS.map((scenario, i) => <option key={scenario.id} value={i}>{scenario.title}</option>)}</select></label><DecisionWalk key={GUIDE_SCENARIOS[index].id} scenario={GUIDE_SCENARIOS[index]}/></div>;
}
function DecisionWalk({ scenario }: { scenario: GuideScenario }) {
  const path = decisionPath(scenario);
  const [revealed, setRevealed] = useState(1);
  const [chosen, setChosen] = useState<string | null>(null);
  const complete = revealed === path.length;
  const legal = legalCards(scenario.hand, scenario.trick, scenario.trump, 0);
  const selected = scenario.hand.find(card => card.id === chosen);
  const explanation = selected ? explainCardMove(scenario.hand, scenario.trick, scenario.trump, 0, selected) : null;
  return <div className="vg-decision-walk"><p className="vg-situation">{scenario.situation}</p><div className="vg-decision-grid"><div className="vg-decision-path" aria-label="Քայլի որոշման ճանապարհը">{path.slice(0, revealed).map((step, i) => <div className="vg-path-step" key={step.question}><div className="vg-question-box"><span>{i + 1}</span><strong>{step.question}</strong><b>{step.answer}</b></div><p>{step.detail}</p>{i < revealed - 1 && <ArrowDown size={17}/>}</div>)}{!complete ? <button className="button secondary small-button vg-next-question" onClick={() => setRevealed(n => n + 1)}>Հաջորդ հարցը <ArrowDown size={15}/></button> : <div className="vg-path-result"><CheckCircle2 size={18}/><span>{legal.length} թույլատրելի թուղթ։ Տես կանաչ եզրերը։</span></div>}</div><div className="vg-decision-cards"><span className="eyebrow">ՍԵՂԱՆԻՆ</span><div className="vg-public-trick">{scenario.trick.length ? scenario.trick.map(play => <div key={play.card.id}><span>{SEAT_NAMES[play.seat]}</span><CardView card={play.card} size="xs"/></div>) : <span className="vg-no-cards">Դատարկ սեղան. դու ես բացում։</span>}</div><span className="eyebrow">ՔՈ ԹՂԹԵՐԸ · ՍԵՂՄԻՐ՝ ՊԱՏՃԱՌԸ ՏԵՍՆԵԼՈՒ ՀԱՄԱՐ</span><div className="vg-decision-hand">{scenario.hand.map(card => <CardView key={card.id} card={card} size="sm" selected={card.id === chosen} onClick={() => setChosen(card.id)} className={complete && legal.some(item => item.id === card.id) ? 'vg-legal-card' : ''}/>)}</div><span className="vg-contract-note">{scenario.trump === 'nt' ? 'Բոյ՝ կոզիր չկա' : `Կոզիր՝ ${SUIT_SYMBOLS[scenario.trump]} ${SUIT_NAMES[scenario.trump]}`}</span></div></div>{explanation && <div className={`vg-feedback ${explanation.legal ? 'vg-success' : 'vg-caution'}`} aria-live="polite">{explanation.legal ? <CheckCircle2 size={19}/> : <Lightbulb size={19}/>}<p><strong>{explanation.legal ? 'Կանոնով թույլատրված է։' : 'Այս թուղթը հիմա չի թույլատրվում։'}</strong> {explanation.reason}</p></div>}{complete && <p className="vg-lesson-note"><Lightbulb size={17}/>{scenario.explanation}</p>}</div>;
}

const PHASES = [
  { title: 'Բաժանում', short: '32 → 4 × 8', text: 'Ամեն մարդ ստանում է ութ թուղթ։ Գործընկերները նստում են իրար դիմաց։ Մի բաժանումը կտևի ութ վերցվածք։' },
  { title: 'Աճուրդ', short: 'Ընտրում ենք պայմանը', text: 'Խաղացողները հերթով խոսք են ասում կամ պաս։ Ամեն նոր խոսք պետք է նախորդից բարձր լինի։ Խոսքը որոշում է կոզիրն ու թիմի պարտավորությունը։' },
  { title: 'Հայտարարություն', short: 'Ձեռքի համադրությունները', text: 'Քո առաջին թուղթը խաղալուց առաջ հայտարարիր ունեցած համադրությունները։ Դրանք կարող են հավելյալ միավորներ բերել։ Հաջորդ վերցվածքից առաջ հայտարարված թղթերը բացվում են։' },
  { title: 'Ութ վերցվածք', short: 'Ամեն անգամ՝ 4 թուղթ', text: 'Յուրաքանչյուրը հերթով մեկ թուղթ է դնում։ Ամենաուժեղ թուղթը շահում է այդ քառյակը։ Շահողը սկսում է հաջորդ վերցվածքը։' },
  { title: 'Հաշվարկ', short: 'Ստուգում ենք խոսքը', text: 'Նախ հաշվում ենք թղթային միավորներն ու հաշվվող համադրությունները։ Դրանք բավականացրի՞ն խոսքը կատարելու համար։ Միայն հետո ստանում ենք խաղի հաշվին ավելացող միավորները։' },
];
function DealJourney({ compact = false, initialIndex = 0 }: { compact?: boolean; initialIndex?: number }) {
  const [phase, setPhase] = useState(Math.min(initialIndex, PHASES.length - 1));
  const [tricks, setTricks] = useState(1);
  const declaration = getDeclarations([makeCard('7', 'hearts'), makeCard('8', 'hearts'), makeCard('9', 'hearts')], 'clubs')[0];
  return <div className={`vg-module vg-deal-journey ${compact ? 'vg-compact' : ''}`}><p className="vg-lead">Ահա մեկ ամբողջ բաժանման ճանապարհը։ Սեղմիր հանգրվանները՝ տեսնելու, թե ինչ է կատարվում և ինչու։</p><ol className="vg-deal-phases">{PHASES.map((item, i) => <li key={item.title}><button className={phase === i ? 'active' : ''} aria-pressed={phase === i} onClick={() => setPhase(i)}><span>{i + 1}</span><strong>{item.title}</strong><small>{item.short}</small></button>{i < PHASES.length - 1 && <ArrowRight size={16}/>}</li>)}</ol><div className="vg-phase-explainer" aria-live="polite"><div><span className="eyebrow">ՀԱՆԳՐՎԱՆ {phase + 1} / 5</span><h3>{PHASES[phase].title}</h3><p>{PHASES[phase].text}</p></div>
    {phase === 0 && <div className="vg-deal-example">{SEAT_NAMES.map((name, i) => <div key={name}><span>{name}</span><div><CardView faceDown size="xs"/><CardView faceDown size="xs"/></div><strong>8 թուղթ</strong><small>{i % 2 ? 'մրցակից թիմ' : 'քո թիմը'}</small></div>)}</div>}
    {phase === 1 && <div className="vg-auction-example"><div className="vg-bid-timeline"><span>Դու <b>8 ♥</b></span><ArrowRight size={16}/><span>Արամ <b>10 ♣</b></span><ArrowRight size={16}/><span>Անի <b>Պաս</b></span></div><div className="vg-contract-example"><strong>10 ♣ = 100</strong><p>Եթե աճուրդն այս խոսքի վրա ավարտվի, խաչը կդառնա կոզիր։ Արամի թիմը պետք է առնվազն 100 հաշվարկվող միավոր հավաքի։ Հաշվվող համադրություններն էլ կարող են օգնել։</p></div></div>}
    {phase === 2 && <div className="vg-declaration-example"><div>{declaration.cards.map(card => <CardView key={card.id} card={card} size="sm"/>)}</div><strong>{declaration.name} · {declaration.points} միավոր</strong><p>Նույն մաստի երեք հաջորդական թուղթ։ Հայտարարում ես քո առաջին քայլից առաջ։ Հակառակորդի ավելի ուժեղ համադրությունը կարող է չեզոքացնել այն։</p></div>}
    {phase === 3 && <div className="vg-eight-tricks"><div>{Array.from({ length: 8 }, (_, i) => <button key={i} aria-label={`Վերցվածք ${i + 1}`} aria-pressed={tricks === i + 1} className={i < tricks ? 'filled' : ''} onClick={() => setTricks(i + 1)}>{i + 1}</button>)}</div><p><strong>{tricks} × 4 = {tricks * 4} թուղթ</strong> արդեն խաղացվել է։ {tricks === 8 ? 'Բոլոր 32 թղթերը խաղացված են։ Վերջին վերցվածքի թիմը ստանում է ևս 10 միավոր։' : `Մնում է ${8 - tricks} վերցվածք։`}</p></div>}
    {phase === 4 && <div className="vg-score-example"><span className="vg-example-caption">Օրինակ՝ քո թիմի խոսքը 10 է, քուանշ չկա։</span><div className="vg-score-raw"><span><small>Քո թիմի թղթերը</small><strong>112</strong></span><b>+</b><span><small>Հաշվվող թերզ</small><strong>20</strong></span><b>=</b><span className="vg-score-made"><small>100-ից շատ է</small><strong>132 <Check size={15}/></strong></span></div><p>Խոսքը կատարված է։ Պաշտպանները թղթերով 50 են հավաքել՝ 5 խաղային միավոր։ Քեզ հասնում է մյուս 11-ը։</p><div className="vg-score-final"><span>Քո թիմը՝ <strong>10 + 11 + 2 = 23</strong></span><span>Մրցակիցները՝ <strong>5</strong></span></div><small>112 + 50 = 162 թղթային միավոր։ Թերզի 20-ը խաղի հաշվին դառնում է 2։ Թղթային 132-ը անմիջապես խաղի հաշվին չի ավելացվում։</small></div>}
    </div><div className="vg-flow-navigation"><button className="button secondary small-button" disabled={phase === 0} onClick={() => setPhase(n => n - 1)}><ArrowLeft size={15}/> Նախորդը</button>{phase < PHASES.length - 1 ? <button className="button primary small-button" onClick={() => setPhase(n => n + 1)}>Հաջորդ հանգրվանը <ArrowRight size={15}/></button> : <button className="button secondary small-button" onClick={() => setPhase(0)}><RotateCcw size={15}/> Նոր բաժանում</button>}</div></div>;
}
