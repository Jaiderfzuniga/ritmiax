import AsyncStorage from '@react-native-async-storage/async-storage';
import { UNKNOWN, type Track } from './types';

export type LyricLine = { time: number; text: string };
export type Lyrics = { synced: LyricLine[] | null; plain: string | null; instrumental: boolean };

const API = 'https://lrclib.net/api';
const HEADERS = { 'Lrclib-Client': 'Ritmiax 1.0 (reproductor personal)' };
const memory = new Map<string, Lyrics | null>();

/** Convierte un texto LRC ("[01:23.45] verso") en líneas con tiempo. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) {
      out.push({ time: Number(m[1]) * 60 + Number(m[2].replace(':', '.')), text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

type Hit = { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean; duration?: number };

function toLyrics(h: Hit): Lyrics {
  return {
    synced: h.syncedLyrics ? parseLrc(h.syncedLyrics) : null,
    plain: h.plainLyrics?.trim() || null,
    instrumental: !!h.instrumental,
  };
}

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { headers: HEADERS });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Busca la letra en LRCLIB (gratis). Guarda el resultado para no volver a buscar. */
export async function findLyrics(t: Track, force = false): Promise<Lyrics | null> {
  const key = `lyrics:${t.id}:${t.title}:${t.artist}`;
  if (!force && memory.has(key)) return memory.get(key)!;
  if (!force) {
    const saved = await AsyncStorage.getItem(key);
    if (saved) {
      const v = JSON.parse(saved) as Lyrics;
      memory.set(key, v);
      return v;
    }
  }

  const title = t.title.trim();
  const artist = t.artist !== UNKNOWN ? t.artist.trim() : '';
  let result: Lyrics | null = null;

  if (artist) {
    const p = new URLSearchParams({ track_name: title, artist_name: artist });
    if (t.duration > 0) p.set('duration', String(Math.round(t.duration)));
    const hit = await getJson<Hit>(`${API}/get?${p}`);
    if (hit && (hit.syncedLyrics || hit.plainLyrics || hit.instrumental)) result = toLyrics(hit);
  }
  if (!result) {
    const q = new URLSearchParams(artist ? { track_name: title, artist_name: artist } : { q: title });
    const list = (await getJson<Hit[]>(`${API}/search?${q}`)) ?? [];
    const scored = list
      .filter((h) => h.syncedLyrics || h.plainLyrics)
      .map((h) => ({ h, d: t.duration && h.duration ? Math.abs(h.duration - t.duration) : 30, s: h.syncedLyrics ? 0 : 5 }))
      .sort((a, b) => a.d + a.s - (b.d + b.s));
    // Con artista conocido el título ya coincide; sin artista exigimos una duración parecida
    if (scored[0] && (artist || scored[0].d < 15)) result = toLyrics(scored[0].h);
  }

  memory.set(key, result);
  // Sólo se guarda lo encontrado: si no hubo letra, se vuelve a intentar otro día
  if (result) AsyncStorage.setItem(key, JSON.stringify(result)).catch(() => {});
  return result;
}
