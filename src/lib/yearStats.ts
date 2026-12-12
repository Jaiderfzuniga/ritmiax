import { useMemo } from 'react';
import { useLibrary, useUser } from './store';
import { UNKNOWN, type Track } from './types';

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const SLOT_INFO = [
  { name: 'la madrugada', title: 'Eres de madrugada', emoji: '🌌' },
  { name: 'la mañana', title: 'Eres de mañanas', emoji: '☀️' },
  { name: 'la tarde', title: 'Eres de tardes', emoji: '🌤️' },
  { name: 'la noche', title: 'Eres de noche', emoji: '🌙' },
];

export type YearStats = {
  year: number;
  plays: number;
  minutes: number;
  songs: number;
  artistsCount: number;
  topTracks: { track: Track; plays: number }[];
  /** Las 50 más escuchadas del año, para reproducirlas o guardarlas. */
  topIds: string[];
  topArtists: { name: string; plays: number; songs: number; cover?: string; seed: string }[];
  topGenre?: string;
  /** Reproducciones de cada mes (12). */
  months: number[];
  bestMonth: number;
  /** Reproducciones por momento del día [madrugada, mañana, tarde, noche]. */
  slots: number[];
  bestSlot: number;
  /** Hora exacta favorita, si ya hay datos suficientes. */
  bestHour?: number;
};

/** Separa colaboraciones ("A, B", "A feat. B", "A x B") para darle crédito a cada artista. */
export function splitArtists(artist: string): string[] {
  if (!artist || artist === UNKNOWN) return [];
  return artist
    .split(/\s*(?:,|;|\/|\bfeat\.?\b|\bft\.?(?=\s)|\bfeaturing\b|\s+x\s+)\s*/i)
    .map((a) => a.trim())
    .filter(Boolean);
}

export function hourLabel(h: number): string {
  if (h === 0) return '12 de la noche';
  if (h === 12) return '12 del mediodía';
  const n = h % 12;
  const part = h < 5 ? 'de la madrugada' : h < 12 ? 'de la mañana' : h < 19 ? 'de la tarde' : 'de la noche';
  return `${n} ${part}`;
}

/** Año que conviene mostrar: el actual, o el anterior durante enero si tiene más música. */
export function summaryYear(monthly: Record<string, Record<string, number>>, now = new Date()): number {
  const y = now.getFullYear();
  if (now.getMonth() !== 0) return y;
  const total = (year: number) =>
    Object.entries(monthly)
      .filter(([k]) => k.startsWith(`${year}-`))
      .reduce((a, [, m]) => a + Object.values(m).reduce((x, n) => x + n, 0), 0);
  return total(y - 1) > total(y) ? y - 1 : y;
}

export function computeYear(year: number, tracks: Track[], u: ReturnType<typeof useUser.getState>): YearStats {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const counts = new Map<string, number>();
  const months = new Array(12).fill(0);
  for (const [key, m] of Object.entries(u.monthly)) {
    if (!key.startsWith(`${year}-`)) continue;
    const mi = Number(key.slice(5)) - 1;
    for (const [id, n] of Object.entries(m)) {
      if (!byId.has(id)) continue;
      counts.set(id, (counts.get(id) ?? 0) + n);
      if (mi >= 0 && mi < 12) months[mi] += n;
    }
  }

  let plays = 0;
  let seconds = 0;
  const artists = new Map<string, { name: string; plays: number; songs: number; cover?: string; seed: string }>();
  const genres = new Map<string, number>();
  const slots = [0, 0, 0, 0];
  for (const [id, n] of counts) {
    const t = byId.get(id)!;
    plays += n;
    seconds += n * (t.duration || 0);
    for (const name of splitArtists(t.artist)) {
      const k = name.toLowerCase();
      const a = artists.get(k) ?? { name, plays: 0, songs: 0, seed: name };
      a.plays += n;
      a.songs++;
      if (!a.cover && t.artwork) a.cover = t.artwork;
      artists.set(k, a);
    }
    if (t.genre && t.genre !== UNKNOWN) genres.set(t.genre, (genres.get(t.genre) ?? 0) + n);
    const h = u.hours[id];
    if (h) for (let i = 0; i < 4; i++) slots[i] += h[i] ?? 0;
  }

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const topTracks = ranked.slice(0, 5).map(([id, n]) => ({ track: byId.get(id)!, plays: n }));
  const topIds = ranked.slice(0, 50).map(([id]) => id);
  const topArtists = [...artists.values()].sort((a, b) => b.plays - a.plays).slice(0, 5);
  const topGenre = [...genres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const bestMonth = months.indexOf(Math.max(...months));
  const bestSlot = slots.indexOf(Math.max(...slots));
  const clock = u.clock[String(year)];
  const clockTotal = clock ? clock.reduce((a, n) => a + n, 0) : 0;
  const bestHour = clock && clockTotal >= 15 ? clock.indexOf(Math.max(...clock)) : undefined;

  return {
    year,
    plays,
    minutes: Math.round(seconds / 60),
    songs: counts.size,
    artistsCount: artists.size,
    topTracks,
    topIds,
    topArtists,
    topGenre,
    months,
    bestMonth,
    slots,
    bestSlot,
    bestHour,
  };
}

export function useYearStats(year?: number): YearStats {
  const tracks = useLibrary((s) => s.tracks);
  const monthly = useUser((s) => s.monthly);
  const hours = useUser((s) => s.hours);
  const clock = useUser((s) => s.clock);
  return useMemo(() => {
    const y = year ?? summaryYear(monthly);
    return computeYear(y, tracks, useUser.getState());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, tracks, monthly, hours, clock]);
}

/** Cantidad con separador de miles: 12.345 */
export function bigNumber(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
