import { useId, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Check, FileCheck2, HardDrive, LoaderCircle, X } from 'lucide-react';
import type { Progress } from '../store';
import { clearGame, readGame, saveGame } from '../store';
import { LESSONS } from '../content/curriculum';
import { PUZZLES } from '../content/puzzles';
import { createBackup, MAX_BACKUP_BYTES, parseBackup } from './backup';
import type { BlotBackup } from './backup';
import './backup.css';

const PROGRESS_KEY = 'blot-school-progress-v1';
const GAME_KEY = 'blot-school-match-v1';

export function ProgressBackup({ progress }: { progress: Progress }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const [review, setReview] = useState<{ backup: BlotBackup; filename: string } | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [reading, setReading] = useState(false);
  const [restoring, setRestoring] = useState(false);

  function download() {
    setError(''); setStatus('');
    try {
      const backup = createBackup(progress, readGame());
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `blot-progress-${backup.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Պահուստային պատճենը պատրաստ է։ Պահիր ներբեռնված JSON ֆայլը քո սարքում։');
    } catch { setError('Պահուստային պատճենը չհաջողվեց պատրաստել։ Փորձիր նորից։'); }
  }
  async function chooseFile(file: File | undefined) {
    if (!file) return;
    setError(''); setStatus(''); setReview(null); setReading(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('Ֆայլը չափազանց մեծ է։ Պահուստային պատճենի սահմանը 2 ՄԲ է։');
      let value: unknown;
      try { value = JSON.parse(await file.text()); }
      catch { throw new Error('Ֆայլը կարդալ չի հաջողվել։ Ընտրիր վավեր JSON պահուստային պատճեն։'); }
      setReview({ backup: parseBackup(value), filename: file.name });
      window.requestAnimationFrame(() => reviewRef.current?.focus());
    } catch (err) { setError(err instanceof Error ? err.message : 'Պատճենը բացել չի հաջողվել։ Քո տվյալները չեն փոխվել։'); }
    finally { setReading(false); }
  }
  function restore() {
    if (!review || restoring) return;
    setError(''); setStatus(''); setRestoring(true);
    let previousProgress: string | null = null;
    let previousGame: string | null = null;
    let captured = false;
    try {
      // Validate again before touching either saved record.
      const backup = parseBackup(review.backup);
      previousProgress = localStorage.getItem(PROGRESS_KEY);
      previousGame = localStorage.getItem(GAME_KEY);
      captured = true;
      if (backup.game) {
        if (!saveGame(backup.game)) throw new Error('save-game-failed');
      } else {
        clearGame();
        if (localStorage.getItem(GAME_KEY) !== null) throw new Error('clear-game-failed');
      }
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(backup.progress));
      // Reload synchronously after both writes; React cannot overwrite the import with stale in-memory state.
      window.location.reload();
    } catch {
      if (captured) {
        try {
          if (previousProgress === null) localStorage.removeItem(PROGRESS_KEY); else localStorage.setItem(PROGRESS_KEY, previousProgress);
          if (previousGame === null) localStorage.removeItem(GAME_KEY); else localStorage.setItem(GAME_KEY, previousGame);
        } catch { /* Surface the storage error below; do not claim that restoration succeeded. */ }
      }
      setRestoring(false);
      setError('Ներմուծումը չհաջողվեց պահել։ Ստուգիր՝ բրաուզերում տեղային պահպանումը թույլատրվա՞ծ է, և փորձիր նորից։');
    }
  }
  const completed = review ? LESSONS.filter(lesson => review.backup.progress.lessons[lesson.id]?.completed).length : 0;
  const solved = review ? PUZZLES.filter(puzzle => review.backup.progress.puzzles[puzzle.id]?.solved).length : 0;
  return <section className="progress-backup" aria-labelledby={`${id}-title`}>
    <div className="backup-heading"><HardDrive size={18}/><h3 id={`${id}-title`}>Քո առաջընթացի պահուստային պատճենը</h3></div>
    <p className="backup-description">Դասերն ու ընթացիկ խաղը ինքնաշխատ պահպանվում են այս բրաուզերում։ Պահիր պատճենը՝ հետո վերականգնելու կամ հեռախոսի ու համակարգչի միջև տեղափոխելու համար։</p>
    <div className="backup-actions"><button className="button secondary small-button" onClick={download} disabled={reading || restoring}><ArrowDownToLine size={15}/> Արտահանել պատճենը</button><button className="button secondary small-button" onClick={() => inputRef.current?.click()} disabled={reading || restoring}>{reading ? <LoaderCircle size={15} className="backup-reading-icon"/> : <ArrowUpFromLine size={15}/>} {reading ? 'Կարդում ենք…' : 'Ներմուծել պատճենը'}</button></div>
    <input ref={inputRef} hidden type="file" accept="application/json,.json" aria-label="Ընտրել առաջընթացի պահուստային պատճենը" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void chooseFile(file); }}/>
    {review && <div className="backup-review" ref={reviewRef} tabIndex={-1} aria-labelledby={`${id}-review-title`}>
      <div className="backup-review-title"><FileCheck2 size={18}/><strong id={`${id}-review-title`}>Պատճենը պատրաստ է ներմուծման</strong></div>
      <p className="backup-filename" title={review.filename}>{review.filename}</p>
      <dl><div><dt>Պատճենի ամսաթիվը</dt><dd>{new Date(review.backup.exportedAt).toLocaleDateString('hy-AM', { year: 'numeric', month: 'long', day: 'numeric' })}</dd></div><div><dt>Ավարտված դասեր</dt><dd>{completed} / {LESSONS.length}</dd></div><div><dt>Լուծված մարտահրավերներ</dt><dd>{solved} / {PUZZLES.length}</dd></div><div><dt>Տեսադասի դիրքը</dt><dd>{review.backup.progress.video ? review.backup.progress.video.completed ? 'Ամբողջությամբ դիտված է' : `${Math.floor(review.backup.progress.video.time / 60)}:${String(Math.floor(review.backup.progress.video.time % 60)).padStart(2, '0')}` : 'Դեռ չի սկսվել'}</dd></div><div><dt>Ուսուցողական բաժանում</dt><dd>{review.backup.progress.walkthrough ? review.backup.progress.walkthrough.completed ? 'Ավարտված է' : `${review.backup.progress.walkthrough.game.completedTricks.length} / 8 վերցվածք` : 'Դեռ չի սկսվել'}</dd></div><div><dt>Պահված խաղ</dt><dd>{review.backup.game ? `Բաժանում ${review.backup.game.handNo} · ${review.backup.game.scores[0]} : ${review.backup.game.scores[1]}` : 'Չկա'}</dd></div></dl>
      <p className="backup-replace-note">Այս պատճենը կփոխարինի սարքի ուսուցման առաջընթացն ու ընթացիկ խաղը։ {review.backup.game ? 'Պահված խաղը նույնպես կվերականգնվի։' : 'Այս պատճենում խաղ չկա. սարքի ընթացիկ խաղը կջնջվի։'} Էջը կվերաբեռնվի։</p>
      <div className="backup-review-actions"><button className="button secondary small-button" onClick={() => { setReview(null); setError(''); inputRef.current?.parentElement?.querySelector<HTMLButtonElement>('.backup-actions button:last-child')?.focus(); }} disabled={restoring}><X size={14}/> Չեղարկել</button><button className="button primary small-button" onClick={restore} disabled={restoring}><Check size={15}/> {restoring ? 'Պահպանում ենք…' : 'Փոխարինել և վերականգնել'}</button></div>
    </div>}
    {error && <p className="backup-error" role="alert">{error}</p>}
    {status && <p className="backup-status" role="status">{status}</p>}
    <p className="backup-privacy">Տվյալները մնում են քո սարքում։ Սարքերի միջև ինքնաշխատ համաժամացում չկա։</p>
  </section>;
}
