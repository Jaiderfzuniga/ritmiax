import type { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { useUser, useVisibleTracks } from './store';
import { UNKNOWN, type Rule, type RuleField, type RuleOp, type SmartList, type SmartSort, type Track } from './types';
import { splitArtists } from './yearStats';

/**
 * Listas inteligentes a tu medida: el usuario pone reglas ("favoritas de Bad Bunny que no
 * escucho hace un mes") y la lista se recalcula sola cada vez que cambia algo.
 */

type FieldDef = {
  id: RuleField;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  kind: 'text' | 'bool' | 'number';
  ops: { id: RuleOp; label: string }[];
  unit?: { one: string; many: string };
  initial: { op: RuleOp; value: string };
};

const TEXT_OPS = [
  { id: 'is' as const, label: 'es' },
  { id: 'contains' as const, label: 'contiene' },
  { id: 'not' as const, label: 'no es' },
];

export const FIELDS: FieldDef[] = [
  { id: 'artist', label: 'Artista', icon: 'person-outline', kind: 'text', ops: TEXT_OPS, initial: { op: 'is', value: '' } },
  { id: 'favorite', label: 'Favorita', icon: 'heart-outline', kind: 'bool', ops: [{ id: 'yes', label: 'es favorita' }, { id: 'no', label: 'no es favorita' }], initial: { op: 'yes', value: '' } },
  {
    id: 'lastPlayed',
    label: 'Última vez que sonó',
    icon: 'time-outline',
    kind: 'number',
    ops: [
      { id: 'olderThan', label: 'hace más de' },
      { id: 'within', label: 'en los últimos' },
    ],
    unit: { one: 'día', many: 'días' },
    initial: { op: 'olderThan', value: '30' },
  },
  {
    id: 'plays',
    label: 'Veces escuchada',
    icon: 'repeat-outline',
    kind: 'number',
    ops: [
      { id: 'gte', label: 'al menos' },
      { id: 'lte', label: 'como mucho' },
    ],
    unit: { one: 'vez', many: 'veces' },
    initial: { op: 'gte', value: '5' },
  },
  {
    id: 'added',
    label: 'Añadida al teléfono',
    icon: 'download-outline',
    kind: 'number',
    ops: [
      { id: 'within', label: 'en los últimos' },
      { id: 'olderThan', label: 'hace más de' },
    ],
    unit: { one: 'día', many: 'días' },
    initial: { op: 'within', value: '30' },
  },
  { id: 'album', label: 'Álbum', icon: 'disc-outline', kind: 'text', ops: TEXT_OPS, initial: { op: 'is', value: '' } },
  { id: 'genre', label: 'Género', icon: 'pricetag-outline', kind: 'text', ops: TEXT_OPS, initial: { op: 'is', value: '' } },
  { id: 'folder', label: 'Carpeta', icon: 'folder-outline', kind: 'text', ops: [TEXT_OPS[0], TEXT_OPS[2]], initial: { op: 'is', value: '' } },
  {
    id: 'title',
    label: 'Título',
    icon: 'text-outline',
    kind: 'text',
    ops: [
      { id: 'contains', label: 'contiene' },
      { id: 'notContains', label: 'no contiene' },
    ],
    initial: { op: 'contains', value: '' },
  },
  {
    id: 'duration',
    label: 'Duración',
    icon: 'hourglass-outline',
    kind: 'number',
    ops: [
      { id: 'gte', label: 'más de' },
      { id: 'lte', label: 'menos de' },
    ],
    unit: { one: 'minuto', many: 'minutos' },
    initial: { op: 'gte', value: '5' },
  },
  { id: 'icon', label: 'Icono', icon: 'happy-outline', kind: 'text', ops: [{ id: 'is', label: 'es' }], initial: { op: 'is', value: '' } },
];

export const fieldOf = (id: RuleField) => FIELDS.find((f) => f.id === id) ?? FIELDS[0];

export const SORTS: { id: SmartSort; label: string }[] = [
  { id: 'plays', label: 'Más escuchadas' },
  { id: 'recent', label: 'Sonaron hace poco' },
  { id: 'added', label: 'Añadidas hace poco' },
  { id: 'title', label: 'Título' },
  { id: 'artist', label: 'Artista' },
  { id: 'random', label: 'Al azar' },
];

export const LIMITS = [0, 25, 50, 100];

export const EMOJIS = ['✨', '🔥', '💜', '🌙', '🚗', '🏋️', '😌', '🎉', '💔', '🎸', '🌴', '⭐'];

/** Ideas para empezar. `artist` se rellena con tu artista más escuchado. */
export function templates(topArtist?: string): Omit<SmartList, 'id' | 'createdAt'>[] {
  const out: Omit<SmartList, 'id' | 'createdAt'>[] = [];
  if (topArtist) {
    out.push({
      name: `${topArtist} olvidado`,
      emoji: '💫',
      match: 'all',
      rules: [
        { field: 'artist', op: 'is', value: topArtist },
        { field: 'favorite', op: 'yes', value: '' },
        { field: 'lastPlayed', op: 'olderThan', value: '30' },
      ],
      sort: 'random',
      limit: 0,
    });
  }
  out.push(
    {
      name: 'Favoritas olvidadas',
      emoji: '💜',
      match: 'all',
      rules: [
        { field: 'favorite', op: 'yes', value: '' },
        { field: 'lastPlayed', op: 'olderThan', value: '30' },
      ],
      sort: 'random',
      limit: 0,
    },
    { name: 'Nunca escuchadas', emoji: '🎲', match: 'all', rules: [{ field: 'plays', op: 'lte', value: '0' }], sort: 'added', limit: 0 },
    { name: 'Mis 25 de siempre', emoji: '🔥', match: 'all', rules: [{ field: 'plays', op: 'gte', value: '5' }], sort: 'plays', limit: 25 },
    { name: 'Lo nuevo del mes', emoji: '✨', match: 'all', rules: [{ field: 'added', op: 'within', value: '30' }], sort: 'added', limit: 0 },
    { name: 'Para el camino largo', emoji: '🚗', match: 'all', rules: [{ field: 'duration', op: 'gte', value: '4' }], sort: 'random', limit: 50 },
  );
  return out;
}

/* ───────── Evaluación ───────── */

/** Minúsculas y sin tildes, para comparar "Reggaetón" con "reggaeton". */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

type Ctx = {
  favorites: Set<string>;
  counts: Record<string, number>;
  icons: Record<string, string>;
  last: (id: string) => number;
  now: number;
};

const DAY = 86400_000;

function textOf(t: Track, field: RuleField): string {
  switch (field) {
    case 'artist':
      return t.artist;
    case 'album':
      return t.album;
    case 'genre':
      return t.genre;
    case 'folder':
      return t.folder;
    default:
      return t.title;
  }
}

/** Una regla vacía (sin texto) no filtra nada. */
export function ruleIsEmpty(r: Rule): boolean {
  const f = fieldOf(r.field);
  if (f.kind === 'bool') return false;
  if (f.kind === 'number') return r.value.trim() === '' || Number.isNaN(Number(r.value));
  return r.value.trim() === '';
}

function test(t: Track, r: Rule, c: Ctx): boolean {
  const f = fieldOf(r.field);
  if (f.kind === 'bool') {
    const fav = c.favorites.has(t.id);
    return r.op === 'yes' ? fav : !fav;
  }
  if (f.kind === 'number') {
    const n = Number(r.value);
    switch (r.field) {
      case 'plays': {
        const p = c.counts[t.id] ?? 0;
        return r.op === 'gte' ? p >= n : p <= n;
      }
      case 'duration': {
        const m = (t.duration || 0) / 60;
        return r.op === 'gte' ? m >= n : m <= n;
      }
      case 'added': {
        const age = c.now - t.addedAt;
        return r.op === 'within' ? age <= n * DAY : age > n * DAY;
      }
      case 'lastPlayed': {
        const at = c.last(t.id);
        // Las que nunca sonaron cuentan como "hace mucho"
        if (!at) return r.op === 'olderThan';
        const age = c.now - at;
        return r.op === 'within' ? age <= n * DAY : age > n * DAY;
      }
    }
    return true;
  }
  if (r.field === 'icon') return c.icons[t.id] === r.value;
  const v = norm(r.value);
  const raw = textOf(t, r.field);
  const has = raw && raw !== UNKNOWN;
  const value = has ? norm(raw) : '';
  // En artistas, "es" también cuenta cuando sale en colaboración ("Bad Bunny, Feid")
  const parts = r.field === 'artist' ? splitArtists(raw).map(norm) : [];
  const equal = value === v || parts.includes(v);
  switch (r.op) {
    case 'is':
      return equal;
    case 'not':
      return !equal;
    case 'contains':
      return value.includes(v);
    case 'notContains':
      return !value.includes(v);
  }
  return true;
}

/** Números "al azar" pero estables durante el día, para que la lista no cambie en cada vistazo. */
function dailyRank(id: string, seed: string): number {
  const day = Math.floor(Date.now() / DAY);
  let h = 2166136261;
  const s = `${seed}|${day}|${id}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function evalSmartList(list: Pick<SmartList, 'id' | 'match' | 'rules' | 'sort' | 'limit'>, tracks: Track[], c: Ctx): Track[] {
  const rules = list.rules.filter((r) => !ruleIsEmpty(r));
  const ok = (t: Track) =>
    !rules.length || (list.match === 'all' ? rules.every((r) => test(t, r, c)) : rules.some((r) => test(t, r, c)));
  const out = tracks.filter(ok);
  const by: Record<SmartSort, (a: Track, b: Track) => number> = {
    plays: (a, b) => (c.counts[b.id] ?? 0) - (c.counts[a.id] ?? 0),
    recent: (a, b) => c.last(b.id) - c.last(a.id),
    added: (a, b) => b.addedAt - a.addedAt,
    title: (a, b) => a.title.localeCompare(b.title),
    artist: (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
    random: (a, b) => dailyRank(a.id, list.id) - dailyRank(b.id, list.id),
  };
  out.sort(by[list.sort] ?? by.plays);
  return list.limit > 0 ? out.slice(0, list.limit) : out;
}

/**
 * Cuándo sonó cada canción por última vez. Lo exacto se guarda desde esta versión;
 * para lo anterior se usa el último mes en que sonó (a fin de ese mes).
 */
export function lastPlayedLookup(u: ReturnType<typeof useUser.getState>, now = Date.now()): (id: string) => number {
  const byMonth = new Map<string, number>();
  for (const key of Object.keys(u.monthly).sort()) {
    const [y, m] = key.split('-').map(Number);
    const end = Math.min(now, new Date(y, m, 1).getTime() - 1);
    for (const id of Object.keys(u.monthly[key])) byMonth.set(id, end);
  }
  return (id) => u.lastPlayed[id] ?? byMonth.get(id) ?? 0;
}

export function ctxFrom(u: ReturnType<typeof useUser.getState>): Ctx {
  const now = Date.now();
  return { favorites: new Set(u.favorites), counts: u.playCounts, icons: u.trackIcons, last: lastPlayedLookup(u, now), now };
}

/** Canciones de una lista con reglas (se recalcula cuando cambia la biblioteca o lo que escuchas). */
export function useRuleTracks(list: Pick<SmartList, 'id' | 'match' | 'rules' | 'sort' | 'limit'> | undefined): Track[] {
  const tracks = useVisibleTracks();
  const favorites = useUser((s) => s.favorites);
  const counts = useUser((s) => s.playCounts);
  const last = useUser((s) => s.lastPlayed);
  const monthly = useUser((s) => s.monthly);
  const icons = useUser((s) => s.trackIcons);
  return useMemo(
    () => (list ? evalSmartList(list, tracks, ctxFrom(useUser.getState())) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, tracks, favorites, counts, last, monthly, icons],
  );
}

/** Todas las listas con reglas y su cantidad de canciones (para la pestaña Listas). */
export function useRuleCounts(): Record<string, number> {
  const lists = useUser((s) => s.smartLists);
  const tracks = useVisibleTracks();
  const favorites = useUser((s) => s.favorites);
  const counts = useUser((s) => s.playCounts);
  const last = useUser((s) => s.lastPlayed);
  return useMemo(() => {
    const c = ctxFrom(useUser.getState());
    return Object.fromEntries(lists.map((l) => [l.id, evalSmartList(l, tracks, c).length]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lists, tracks, favorites, counts, last]);
}

/** Frase que describe una regla: "Artista es Bad Bunny". */
export function describeRule(r: Rule): string {
  const f = fieldOf(r.field);
  const op = f.ops.find((o) => o.id === r.op)?.label ?? '';
  if (f.kind === 'bool') return `Que ${op}`;
  if (f.kind === 'number') {
    const n = Number(r.value);
    const unit = f.unit ? (n === 1 ? f.unit.one : f.unit.many) : '';
    if (r.field === 'plays' && r.op === 'lte' && n === 0) return 'Nunca escuchada';
    return `${f.label} ${op} ${r.value} ${unit}`.trim();
  }
  return `${f.label} ${op} ${r.value}`;
}

/** Sugerencias para escribir el valor de una regla de texto. */
export function suggestionsFor(field: RuleField, tracks: Track[], icons: Record<string, string>, typed: string, max = 12): string[] {
  const counts = new Map<string, number>();
  if (field === 'icon') {
    for (const i of Object.values(icons)) counts.set(i, (counts.get(i) ?? 0) + 1);
  } else {
    for (const t of tracks) {
      const vals = field === 'artist' ? splitArtists(t.artist) : [textOf(t, field)];
      for (const v of vals) if (v && v !== UNKNOWN) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
  }
  const q = norm(typed);
  return [...counts.entries()]
    .filter(([v]) => !q || norm(v).includes(q))
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([v]) => v);
}
