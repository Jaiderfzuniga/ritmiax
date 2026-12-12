import { useMemo } from 'react';
import { monthKey, useLibrary, usePlayer, useUser, useVisibleTracks } from './store';
import { buildSlotMix, SLOTS } from './discover';
import { useRuleTracks } from './rules';
import type { CollectionKind, Track } from './types';

export type Group = { name: string; tracks: Track[] };

/** Momento en que se abrió la app (referencia para "añadido recientemente"). */
const SESSION_START = Date.now();

export function groupBy(tracks: Track[], key: 'album' | 'artist' | 'folder' | 'genre'): Group[] {
  const map = new Map<string, Track[]>();
  for (const t of tracks) {
    const k = t[key];
    const arr = map.get(k);
    if (arr) arr.push(t);
    else map.set(k, [t]);
  }
  return [...map.entries()]
    .map(([name, tracks]) => ({ name, tracks }))
    .sort((a, b) => b.tracks.length - a.tracks.length || a.name.localeCompare(b.name));
}

export function useGroups(key: 'album' | 'artist' | 'folder' | 'genre'): Group[] {
  const tracks = useVisibleTracks();
  return useMemo(() => groupBy(tracks, key), [tracks, key]);
}

/** Listas inteligentes que se calculan solas. */
export const SMART = {
  favorites: { name: 'Mis favoritos', icon: 'heart', colors: ['#1d6fd1', '#0b2c66'] },
  added: { name: 'Añadido recientemente', icon: 'musical-notes', colors: ['#1fb57a', '#0b4d3a'] },
  played: { name: 'Reproducido recientemente', icon: 'time', colors: ['#7c4dff', '#2e1470'] },
  top: { name: 'Mis mejores pistas', icon: 'flame', colors: ['#ff7a2f', '#7a2a0c'] },
} as const;
export type SmartId = keyof typeof SMART;

export function useSmartLists(): Record<SmartId, Track[]> {
  const tracks = useVisibleTracks();
  const favorites = useUser((s) => s.favorites);
  const recent = useUser((s) => s.recent);
  const counts = useUser((s) => s.playCounts);
  return useMemo(() => {
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter(Boolean) as Track[];
    const monthAgo = SESSION_START - 30 * 86400_000;
    return {
      favorites: pick(favorites),
      added: tracks.filter((t) => t.addedAt >= monthAgo).sort((a, b) => b.addedAt - a.addedAt).slice(0, 99),
      played: pick(recent),
      top: Object.entries(counts)
        .filter(([id, n]) => n > 0 && byId.has(id))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 99)
        .map(([id]) => byId.get(id)!),
    };
  }, [tracks, favorites, recent, counts]);
}

/** Las más escuchadas de un mes. */
export function useMonthTop(limit = 3, key = monthKey()): Track[] {
  const tracks = useVisibleTracks();
  const month = useUser((s) => s.monthly[key]);
  return useMemo(() => {
    if (!month) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return Object.entries(month)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => byId.get(id))
      .filter(Boolean)
      .slice(0, limit) as Track[];
  }, [tracks, month, limit]);
}

/** Resuelve cualquier colección (lista, álbum, artista, carpeta, género) a sus canciones. */
export function useCollection(kind: CollectionKind, id: string): { title: string; tracks: Track[]; editable: boolean } {
  const tracks = useVisibleTracks();
  const smart = useSmartLists();
  const playlists = useUser((s) => s.playlists);
  const ruleList = useUser((s) => (kind === 'smart' && id.startsWith('rule:') ? s.smartLists.find((l) => l.id === id.slice(5)) : undefined));
  const ruleTracks = useRuleTracks(ruleList);
  return useMemo(() => {
    switch (kind) {
      case 'smart': {
        if (id.startsWith('rule:')) {
          return { title: ruleList ? `${ruleList.emoji} ${ruleList.name}` : 'Lista eliminada', tracks: ruleTracks, editable: false };
        }
        if (id.startsWith('slot')) {
          const n = Number(id.slice(4)) || 0;
          return { title: SLOTS[n]?.name ?? 'Mix', tracks: buildSlotMix(n, tracks), editable: false };
        }
        const sid = id as SmartId;
        return { title: SMART[sid]?.name ?? '', tracks: smart[sid] ?? [], editable: false };
      }
      case 'playlist': {
        const p = playlists.find((x) => x.id === id);
        const byId = new Map(tracks.map((t) => [t.id, t]));
        return {
          title: p?.name ?? 'Lista',
          tracks: (p?.trackIds.map((t) => byId.get(t)).filter(Boolean) as Track[]) ?? [],
          editable: true,
        };
      }
      default:
        return { title: id, tracks: tracks.filter((t) => t[kind] === id), editable: false };
    }
  }, [kind, id, tracks, smart, playlists, ruleList, ruleTracks]);
}

export function useQueueTracks(): Track[] {
  // Usa la biblioteca completa (no la filtrada) para que los índices coincidan con la cola.
  const queue = usePlayer((s) => s.queue);
  const tracks = useLibrary((s) => s.tracks);
  return useMemo(() => {
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return queue.map((id) => byId.get(id)).filter(Boolean) as Track[];
  }, [queue, tracks]);
}
