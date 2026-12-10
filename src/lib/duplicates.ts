import { cleanName } from './format';
import { UNKNOWN, type Track } from './types';

export type DuplicateGroup = { key: string; tracks: Track[] };

/** Versiones que SÍ son canciones distintas: si el título las menciona, no se mezclan con la original. */
const VERSION = /\b(remix|mix|live|en vivo|ac[uú]stic[oa]?|acoustic|version|versi[oó]n|cover|instrumental|karaoke|sped ?up|slowed|reverb|edit|demo|remaster\w*)\b/i;

function plain(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Título comparable: sin "(con letra)", "[video oficial]", nombre del artista, tildes ni signos. */
function titleKey(t: Track): string {
  let title = cleanName(t.title);
  // Lo que va entre paréntesis o corchetes se quita, salvo que indique otra versión
  title = title.replace(/[([][^)\]]*[)\]]/g, (m) => (VERSION.test(m) ? ` ${m} ` : ' '));
  title = title.replace(/\b(con letra|letra|lyrics?|official|oficial|video|videoclip|audio|hd|hq|4k|mp3)\b/gi, ' ');
  let key = plain(title);
  const artist = t.artist && t.artist !== UNKNOWN ? plain(t.artist) : '';
  // "Artista - Canción" o "Canción - Artista" escrito en el título
  if (artist && key.startsWith(artist + ' ')) key = key.slice(artist.length + 1);
  if (artist && key.endsWith(' ' + artist)) key = key.slice(0, -artist.length - 1);
  return key.trim();
}

function artistOf(t: Track): string {
  return t.artist && t.artist !== UNKNOWN ? plain(t.artist) : '';
}

/** Dos archivos son la misma canción si los artistas no se contradicen y duran casi lo mismo. */
function same(a: Track, b: Track, artist: (t: Track) => string): boolean {
  const aa = artist(a);
  const ba = artist(b);
  if (aa && ba && aa !== ba) return false;
  if (a.duration > 0 && b.duration > 0 && Math.abs(a.duration - b.duration) > 4) return false;
  return true;
}

/** Busca canciones repetidas en la biblioteca. Cada grupo trae primero la copia que conviene conservar. */
export function findDuplicates(tracks: Track[], score: (t: Track) => number): DuplicateGroup[] {
  const keys = new Map(tracks.map((t) => [t.id, titleKey(t)]));
  const known = new Set(keys.values());
  /** Artista sacado del título cuando el archivo no lo tiene ("Maná - Rayando el sol"). */
  const guessed = new Map<string, string>();
  for (const t of tracks) {
    if (artistOf(t)) continue;
    const sides = cleanName(t.title).split(/\s+[-–]\s+/);
    if (sides.length !== 2) continue;
    for (const [i, side] of sides.entries()) {
      const k = titleKey({ ...t, title: side });
      if (k !== keys.get(t.id) && known.has(k)) {
        keys.set(t.id, k);
        guessed.set(t.id, plain(sides[1 - i]));
        break;
      }
    }
  }
  const artist = (t: Track) => artistOf(t) || guessed.get(t.id) || '';

  const byTitle = new Map<string, Track[]>();
  for (const t of tracks) {
    const k = keys.get(t.id)!;
    if (k.length < 2) continue;
    const list = byTitle.get(k);
    if (list) list.push(t);
    else byTitle.set(k, [t]);
  }

  const groups: DuplicateGroup[] = [];
  for (const [k, list] of byTitle) {
    if (list.length < 2) continue;
    // Dentro del mismo título, separar por artista y duración
    // Primero los que tienen artista, para que los que no tienen sepan a quién se parecen
    const ordered = [...list].sort((x, y) => (artist(x) ? 0 : 1) - (artist(y) ? 0 : 1));
    const clusters: Track[][] = [];
    for (const t of ordered) {
      const fits = clusters.filter((g) => g.every((x) => same(x, t, artist)));
      // Sin artista y parecida a canciones de varios artistas: no se adivina
      if (fits.length === 1 || (fits.length > 1 && artist(t))) fits[0].push(t);
      else clusters.push([t]);
    }
    clusters
      .filter((c) => c.length > 1)
      .forEach((c, i) => {
        const sorted = [...c].sort((a, b) => score(b) - score(a) || a.addedAt - b.addedAt);
        groups.push({ key: `${k}#${i}`, tracks: sorted });
      });
  }
  return groups.sort((a, b) => b.tracks.length - a.tracks.length || a.key.localeCompare(b.key));
}
