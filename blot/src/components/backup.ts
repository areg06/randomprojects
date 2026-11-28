import { parseGame, parseProgress } from '../store';
import type { Progress } from '../store';
import type { GameState } from '../game/types';

export const BACKUP_FORMAT = 'blot-school-backup';
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export interface BlotBackup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  progress: Progress;
  game: GameState | null;
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (object(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])]));
  return value;
}

/** Imported backups are strict: do not silently replace saved progress with salvaged defaults. */
export function parseBackup(value: unknown): BlotBackup {
  if (!object(value) || value.format !== BACKUP_FORMAT || value.version !== 1) throw new Error('Այս ֆայլը Բլոտի դպրոցի աջակցվող պահուստային պատճեն չէ։');
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) throw new Error('Պահուստային պատճենի ամսաթիվը անվավեր է։');
  if (!object(value.progress) || value.progress.version !== 1) throw new Error('Առաջընթացի տարբերակը անհամատեղելի է այս հավելվածի հետ։');
  const progress = parseProgress(value.progress);
  if (JSON.stringify(ordered(progress)) !== JSON.stringify(ordered(value.progress))) throw new Error('Առաջընթացի տվյալները վնասված կամ ոչ ամբողջական են։ Ընտրիր հավելվածից արտահանված պատճենը։');
  const game = value.game == null ? null : parseGame(value.game);
  if (value.game != null && !game) throw new Error('Պահված խաղի տվյալները անվավեր են։ Քո ընթացիկ առաջընթացը չի փոխվել։');
  return { format: BACKUP_FORMAT, version: 1, exportedAt: value.exportedAt, progress, game };
}

export function createBackup(progress: Progress, game: GameState | null, exportedAt = new Date().toISOString()): BlotBackup {
  return parseBackup({ format: BACKUP_FORMAT, version: 1, exportedAt, progress, game });
}
