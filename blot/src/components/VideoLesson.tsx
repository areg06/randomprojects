import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, BookOpen, ChevronDown, Clock3, Film, Headphones, Play, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import type { Progress, UpdateProgress } from '../store';
import './video-lesson.css';

interface VideoChapter { id: string; title: string; kicker: string; start: number; end: number; summary: string; transcript: string; lessonLink?: string }
interface VideoManifest { version: 1; title: string; description: string; voiceDisclosure: string; duration: number; video: string; poster: string; captions: string; chapters: VideoChapter[]; credits: { voiceModel: string; voiceModelUrl: string; license: string } }
const manifestUrl = () => new URL('./video/blot-guide.json', window.location.href).href;
const assetUrl = (name: string) => new URL(name, manifestUrl()).href;
const formatTime = (seconds: number): string => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
function validManifest(value: unknown): value is VideoManifest {
  if (!value || typeof value !== 'object') return false;
  const m = value as VideoManifest;
  return m.version === 1 && typeof m.title === 'string' && typeof m.description === 'string' && typeof m.voiceDisclosure === 'string' && Number.isFinite(m.duration) && m.duration > 0 && ['video', 'poster', 'captions'].every(key => typeof m[key as keyof VideoManifest] === 'string') && Array.isArray(m.chapters) && m.chapters.length > 0 && m.chapters.every(c => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.summary === 'string' && typeof c.transcript === 'string' && Number.isFinite(c.start) && Number.isFinite(c.end) && c.start >= 0 && c.end > c.start && c.end <= m.duration + 1) && !!m.credits && typeof m.credits.voiceModel === 'string' && typeof m.credits.voiceModelUrl === 'string' && typeof m.credits.license === 'string';
}

export function VideoLesson({ progress, update, navigate }: { progress: Progress; update: UpdateProgress; navigate: (path: string) => void }) {
  const [manifest, setManifest] = useState<VideoManifest | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mediaError, setMediaError] = useState(false);
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const [playNotice, setPlayNotice] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeApplied = useRef(false);
  const lastSaved = useRef(-Infinity);
  const pendingSeek = useRef<number | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false); setManifest(null); setMediaError(false); resumeApplied.current = false;
    fetch(manifestUrl(), { signal: controller.signal, cache: 'no-cache' }).then(response => {
      if (!response.ok) throw new Error('manifest-unavailable');
      return response.json();
    }).then((value: unknown) => {
      if (!validManifest(value)) throw new Error('manifest-invalid');
      setManifest(value);
    }).catch(error => { if (error?.name !== 'AbortError') setLoadError(true); });
    return () => controller.abort();
  }, [attempt]);
  const persist = useCallback((completed = false) => {
    const video = videoRef.current;
    if (!video || !resumeApplied.current || !Number.isFinite(video.currentTime) || !Number.isFinite(video.duration)) return;
    const savedTime = Math.max(0, Math.min(video.currentTime, video.duration));
    update(p => ({ ...p, video: { version: 1, time: savedTime, completed: !!p.video?.completed || completed } }));
    lastSaved.current = savedTime;
  }, [update]);
  useEffect(() => () => persist(), [persist]);
  const actualDuration = Number.isFinite(videoRef.current?.duration) ? videoRef.current!.duration : manifest?.duration ?? 0;
  const currentChapter = manifest?.chapters.find(c => time >= c.start && time < c.end) ?? (manifest && time >= manifest.duration - 1 ? manifest.chapters.at(-1) : manifest?.chapters[0]);
  const savedTime = Math.max(0, Math.min(progress.video?.time ?? 0, actualDuration));
  const modelLicense = manifest?.credits.license.includes('GPL-2.0') ? 'GPL-2.0' : manifest?.credits.license;
  async function playAt(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    setPlayNotice('');
    if (!resumeApplied.current) pendingSeek.current = seconds;
    video.currentTime = Math.max(0, Math.min(seconds, Number.isFinite(video.duration) ? video.duration : manifest?.duration ?? seconds));
    setTime(video.currentTime);
    try { await video.play(); }
    catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; setPlayNotice('Սեղմիր տեսանյութի խաղարկման կոճակը՝ շարունակելու համար։'); }
  }
  function loaded() {
    const video = videoRef.current;
    if (!video || resumeApplied.current) return;
    resumeApplied.current = true; setMediaError(false);
    const stored = progressRef.current.video;
    const requested = pendingSeek.current;
    pendingSeek.current = null;
    const resumeAt = Math.max(0, Math.min(requested ?? (stored?.completed ? 0 : stored?.time ?? 0), Math.max(0, video.duration - 0.25)));
    if (Number.isFinite(resumeAt) && Math.abs(video.currentTime - resumeAt) > 0.01) video.currentTime = resumeAt;
    video.playbackRate = rate;
    setTime(video.currentTime); lastSaved.current = video.currentTime;
  }
  return <div className="video-lesson-page">
    <header className="video-lesson-heading"><div><span className="eyebrow"><Film size={15}/> ՏԵՍ, ԼՍԻՐ ՈՒ ՀԱՍԿԱՑԻՐ</span><h1>Բլոտը՝ հայերեն տեսադասով։</h1><p>{manifest?.description ?? 'Խաղի հիմքերը, մտածելու հերթականությունն ու քո առաջին քայլերը՝ պատկերներով և հայերեն ձայնով։'}</p></div><button className="button secondary" onClick={() => navigate('guide')}><BookOpen size={17}/> Տեսողական ուղեցույց</button></header>
    {!manifest && !loadError && <div className="panel video-loading" role="status"><span><Film size={29}/></span><h2>Բացում ենք տեսադասը…</h2><p>Մի պահ. պատրաստում ենք բաժինների ցանկը։</p></div>}
    {loadError && <div className="panel video-loading video-load-error" role="alert"><span><RotateCcw size={28}/></span><h2>Տեսադասը հիմա չհաջողվեց բացել։</h2><p>Ստուգիր կապը և փորձիր նորից։ Մինչ այդ կարող ես բացել պատկերային ուղեցույցը։</p><div className="button-row"><button className="button primary" onClick={() => setAttempt(a => a + 1)}><RotateCcw size={16}/> Փորձել նորից</button><button className="button secondary" onClick={() => navigate('guide')}>Բացել ուղեցույցը <ArrowRight size={16}/></button></div></div>}
    {manifest && <>
      <p className="video-voice-disclosure"><Headphones size={15}/>{manifest.voiceDisclosure}</p><div className="video-lesson-facts"><span><Headphones size={16}/> Հայերեն ձայն</span><span><Clock3 size={15}/>{formatTime(manifest.duration)}</span><span><BookOpen size={15}/>{manifest.chapters.length} բաժին</span><span><ShieldCheck size={15}/> Քայլդ պահպանվում է</span></div>
      <div className="video-lesson-layout"><section className="video-main-column" aria-label="Տեսանյութը և բացատրությունները">
        <div className="video-frame"><video ref={videoRef} controls playsInline preload="metadata" poster={assetUrl(manifest.poster)} src={assetUrl(manifest.video)} aria-label={manifest.title} onLoadedMetadata={loaded} onError={() => setMediaError(true)} onTimeUpdate={() => { const video = videoRef.current; if (!video) return; setTime(video.currentTime); if (Math.abs(video.currentTime - lastSaved.current) >= 3) persist(); }} onPause={() => persist()} onEnded={() => persist(true)}><track kind="captions" src={assetUrl(manifest.captions)} srcLang="hy" label="Հայերեն"/>Քո բրաուզերը չի ցուցադրում տեսանյութը։ Կարող ես ներբեռնել այն ներքևի հղումով։</video></div>
        {mediaError && <div className="notice warning" role="alert"><div><strong>Տեսանյութը չի բեռնվել։</strong><p>Փորձիր նորից կամ ներբեռնիր ֆայլը՝ սարքիդ նվագարկիչով բացելու համար։</p><button className="text-button" onClick={() => { setMediaError(false); resumeApplied.current = false; videoRef.current?.load(); }}><RotateCcw size={15}/> Կրկին բեռնել</button></div></div>}
        <div className="video-player-toolbar"><div className="video-rate-controls" aria-label="Խոսքի արագությունը"><span>Արագություն</span>{[0.75, 1, 1.25].map(value => <button className={rate === value ? 'active' : ''} aria-pressed={rate === value} key={value} onClick={() => { setRate(value); if (videoRef.current) videoRef.current.playbackRate = value; }}>{value}×</button>)}</div><span className="video-clock">{formatTime(time)} <i>/</i> {formatTime(actualDuration)}</span></div>
        {playNotice && <p className="video-play-notice" role="status">{playNotice}</p>}
        <div className="video-save-notice"><ShieldCheck size={17}/><p>{progress.video?.completed ? 'Տեսադասը մինչև վերջ դիտել ես։ Կարող ես նորից բացել ցանկացած բաժին։' : 'Դիտելու դիրքը պահպանվում է այս բրաուզերում։ Վերադառնալիս կշարունակես պահված տեղից։'}</p>{progress.video?.completed ? <button className="text-button" onClick={() => void playAt(0)}><RotateCcw size={15}/> Սկզբից</button> : savedTime > 3 && <button className="text-button" onClick={() => void playAt(savedTime)}><Play size={15}/> {formatTime(savedTime)}-ից</button>}</div>
        <div className="video-current-section panel"><span className="eyebrow">ՀԻՄԱ ԴԻՏՈՒՄ ԵՍ</span><div className="section-line"><h2>{currentChapter?.title}</h2><span className="pill">{formatTime(currentChapter?.start ?? 0)}</span></div><p>{currentChapter?.summary}</p>{currentChapter?.lessonLink && <button className="text-button" onClick={() => navigate(currentChapter.lessonLink!.replace(/^#/, ''))}>Փորձել այս թեման դասում <ArrowRight size={15}/></button>}</div>
        <details className="panel video-transcript"><summary><span><BookOpen size={18}/> Ամբողջ խոսքը՝ գրավոր</span><ChevronDown size={18}/></summary><p className="video-transcript-intro">Կարող ես կարդալ քո տեմպով կամ սեղմել ժամանակին՝ այդ հատվածը դիտելու համար։</p>{manifest.chapters.map(chapter => <section className={currentChapter?.id === chapter.id ? 'is-current' : ''} key={chapter.id}><div><h3>{chapter.title}</h3><button className="text-button" onClick={() => void playAt(chapter.start)} aria-label={`Դիտել ${chapter.title}՝ ${formatTime(chapter.start)}-ից`}><Play size={13}/>{formatTime(chapter.start)}</button></div><p>{chapter.transcript}</p></section>)}</details>
        <div className="video-downloads"><a href={assetUrl(manifest.video)} download="blot-guide.mp4"><ArrowDownToLine size={17}/><span>Ներբեռնել տեսադասը <small>MP4 · հայերեն ձայնով</small></span></a><a href={assetUrl(manifest.captions)} download="blot-guide.hy.vtt"><ArrowDownToLine size={17}/><span>Ներբեռնել ենթագրերը <small>Հայերեն · WebVTT</small></span></a></div>
      </section><aside className="video-chapter-sidebar panel"><div className="video-chapter-title"><span className="icon-square"><Film size={21}/></span><div><span className="eyebrow">ԳՏԻՐ ՔՈ ԹԵՄԱՆ</span><h2>Տեսադասի բաժինները</h2></div></div><p>Սեղմիր բաժնին՝ հենց այդտեղից դիտելու համար։</p><ol>{manifest.chapters.map((chapter, index) => <li key={chapter.id}><button className={currentChapter?.id === chapter.id ? 'active' : ''} onClick={() => void playAt(chapter.start)} aria-current={currentChapter?.id === chapter.id ? 'step' : undefined}><span className="video-chapter-number">{String(index + 1).padStart(2, '0')}</span><span><strong>{chapter.title}</strong><small>{formatTime(chapter.start)} <i>·</i> {formatTime(chapter.end - chapter.start)}</small></span><Play size={13}/></button></li>)}</ol></aside></div>
      <section className="video-next-step"><span className="icon-square"><Sparkles size={23}/></span><div><span className="eyebrow">ԼՍԵԼՈՒՑ ՀԵՏՈ՝ ՓՈՐՁԻՐ</span><h2>Մի բաժանում՝ քո քայլերով։</h2><p>Տեսադասից հետո խաղանք մեկ ամբողջ բաժանում. յուրաքանչյուր քայլը բացատրվում և սպասում է քեզ։</p></div><button className="button primary" onClick={() => navigate('walkthrough')}>Խաղալ բացատրություններով <ArrowRight size={17}/></button></section>
      <details className="video-credits"><summary>Ձայնի և տեսադասի մասին <ChevronDown size={14}/></summary><p>{manifest.voiceDisclosure}</p><p>Սինթետիկ ձայն՝ <a href={manifest.credits.voiceModelUrl} target="_blank" rel="noreferrer">{manifest.credits.voiceModel}</a> · մոդելի արտոնագիր՝ {modelLicense}։ Ձայնը ստեղծվել է տեղային Piper գործիքով՝ GPL-3.0 արտոնագրով։ Մոդելի և գործիքի ծրագրային ֆայլերը տեսադասի մեջ չեն ներառվում։</p><p>Տեսադասը հետևում է «Ուսուցողական բազար բլոտ v1» տարբերակին։ Տարբեր սեղանների կանոնները կարող են տարբերվել։</p></details>
    </>}
  </div>;
}
