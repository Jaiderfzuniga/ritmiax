import { UNKNOWN } from './types';

export function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatDay(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Quita guiones bajos, publicidad de páginas de descarga y espacios de más. */
export function cleanName(s: string): string {
  return s
    .replace(/_+/g, ' ')
    .replace(/^\s*\[?(y2mate\.(com|is)|ytmp3\.\w+|savefrom\.net|spotdownloader\.com|mp3juices?\.\w+)\]?\s*-?\s*/i, '')
    .replace(/\[[^\]]*(official|video|audio|lyric|letra|hd|4k|mp3)[^\]]*\]/gi, '')
    .replace(/\((official|video|audio|lyrics?|letra|visuali[sz]er)[^)]*\)/gi, '')
    .replace(/\b\d{2,3}\s?kbps\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–.]+|[\s\-–.]+$/g, '')
    .trim();
}

/** "Mi_Cancion_-_Artista_MP3_128kbps.mp3" → { title: "Mi Cancion", artist: "Artista" } */
export function guessFromFilename(filename: string): { title: string; artist?: string } {
  const base = cleanName(cleanName(filename.replace(/\.[a-z0-9]{2,5}$/i, '')).replace(/\b(MP3|M4A|AAC|OGG|FLAC|WAV)\b.*$/i, ''));
  const parts = base.split(/\s+[-–]\s+/);
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  }
  return { title: base || filename };
}

/** "Artista · Álbum" sin los datos desconocidos; si no hay ninguno, la carpeta. */
export function trackSubtitle(t: { artist: string; album: string; folder: string }): string {
  const parts = [t.artist, t.album].filter((p) => p && p !== UNKNOWN);
  return parts.length ? parts.join(' · ') : t.folder;
}

export function initial(name: string): string {
  if (!name || name === UNKNOWN) return '?';
  const ch = name.trim().charAt(0);
  return ch ? ch.toUpperCase() : '?';
}

/** Color estable a partir de un texto (para avatares y portadas sin imagen). */
export function hueFrom(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function shuffleArray<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
