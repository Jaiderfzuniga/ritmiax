import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { logError } from './errorLog';
import { guessFromFilename } from './format';
import { id3TagSize, parseId3 } from './id3';
import { applyEdits, polishTrack } from './edits';
import { useLibrary } from './store';
import { Track, UNKNOWN } from './types';

export type ScanResult = { ok: true; count: number } | { ok: false; reason: 'denied' | 'error'; message?: string };

/** Pide permiso de audio (Android 13+ usa el permiso granular READ_MEDIA_AUDIO). */
export async function ensurePermission(): Promise<boolean> {
  const res = await MediaLibrary.requestPermissionsAsync(false, ['audio']);
  return res.granted;
}

export async function getPermissionStatus(): Promise<boolean> {
  const res = await MediaLibrary.getPermissionsAsync(false, ['audio']);
  return res.granted;
}

/**
 * Escanea los audios del teléfono. Reutiliza los metadatos ya leídos
 * (etiquetas y carátulas) de escaneos anteriores para ir rápido.
 */
export async function scanLibrary(onProgress?: (done: number, total: number) => void): Promise<ScanResult> {
  if (Platform.OS === 'web') return { ok: false, reason: 'error', message: 'web' };
  const lib = useLibrary.getState();
  if (lib.scanning) return { ok: true, count: lib.tracks.length };

  try {
    if (!(await ensurePermission())) return { ok: false, reason: 'denied' };
    lib.setScanning(true);

    // Carpetas (en Android, cada "álbum" de MediaLibrary es una carpeta)
    const albums = await MediaLibrary.getAlbumsAsync();
    const folderName = new Map(albums.map((a) => [a.id, a.title]));

    const assets: MediaLibrary.Asset[] = [];
    let after: string | undefined;
    for (;;) {
      const page = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.audio,
        first: 500,
        after,
        sortBy: [[MediaLibrary.SortBy.modificationTime, false]],
      });
      assets.push(...page.assets);
      if (!page.hasNextPage) break;
      after = page.endCursor;
    }

    const previous = new Map(lib.tracks.map((t) => [t.id, t]));
    const tracks: Track[] = [];
    let done = 0;

    for (const a of assets) {
      if (!isMusicFile(a.filename)) continue;
      const prev = previous.get(a.id);
      const base: Track = {
        id: a.id,
        uri: a.uri,
        filename: a.filename,
        title: '',
        artist: UNKNOWN,
        album: UNKNOWN,
        genre: UNKNOWN,
        folder: (a.albumId && folderName.get(a.albumId)) || folderFromUri(a.uri),
        duration: a.duration ?? 0,
        addedAt: a.modificationTime || a.creationTime || Date.now(),
      };
      if (prev && prev.uri === a.uri) {
        tracks.push({ ...prev, folder: base.folder, duration: base.duration, addedAt: base.addedAt });
      } else {
        tracks.push(await readMetadata(base));
      }
      done++;
      if (onProgress && done % 10 === 0) onProgress(done, assets.length);
    }

    lib.setTracks(applyEdits(tracks.map(polishTrack)));
    return { ok: true, count: tracks.length };
  } catch (e) {
    logError('error', 'Falló el escaneo de música', (e as Error)?.stack ?? String(e));
    return { ok: false, reason: 'error', message: String(e) };
  } finally {
    useLibrary.getState().setScanning(false);
  }
}

const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|wma|amr|3gp|mka|mp4|webm|aiff?)$/i;
/** Copias de seguridad de otros reproductores que Android marca como audio pero no se pueden reproducir. */
const NOT_MUSIC = /^(autobackup|autoplaylist)/i;

/** Sólo archivos de audio reales (evita que la reproducción se quede bloqueada). */
export function isMusicFile(filename: string): boolean {
  return AUDIO_EXT.test(filename) && !NOT_MUSIC.test(filename);
}

function folderFromUri(uri: string): string {
  const parts = decodeURIComponent(uri).split('/');
  return parts[parts.length - 2] || 'Música';
}

/** Lee etiquetas ID3 del archivo; si no hay, adivina desde el nombre. */
async function readMetadata(t: Track): Promise<Track> {
  const guess = guessFromFilename(t.filename);
  const out: Track = { ...t, title: guess.title, artist: guess.artist ?? UNKNOWN };
  if (!/\.mp3$/i.test(t.filename)) return out;

  let handle: ReturnType<File['open']> | undefined;
  try {
    const file = new File(t.uri);
    handle = file.open();
    const head = await handle.readBytes(10);
    const size = id3TagSize(head);
    if (!size) return out;
    // Límite de 2 MB para no cargar carátulas enormes
    const rest = await handle.readBytes(Math.min(size, 2_000_000) - 10);
    const all = new Uint8Array(head.length + rest.length);
    all.set(head);
    all.set(rest, head.length);
    const tags = parseId3(all);
    if (!tags) return out;
    if (tags.title) out.title = tags.title;
    if (tags.artist) out.artist = tags.artist;
    if (tags.album) out.album = tags.album;
    if (tags.genre) out.genre = tags.genre;
    if (tags.picture && tags.picture.data.length > 100) {
      out.artwork = await saveArtwork(t.id, tags.picture.mime, tags.picture.data);
    }
  } catch {
    // Archivo sin acceso o etiquetas dañadas: nos quedamos con lo adivinado.
  } finally {
    try {
      handle?.close();
    } catch {}
  }
  return out;
}

async function saveArtwork(id: string, mime: string, data: Uint8Array): Promise<string | undefined> {
  try {
    const dir = new Directory(Paths.cache, 'artwork');
    if (!dir.exists) dir.create({ intermediates: true });
    const ext = mime.includes('png') ? 'png' : 'jpg';
    const file = new File(dir, `${id.replace(/[^\w-]/g, '_')}.${ext}`);
    if (!file.exists) file.create({ overwrite: true });
    await file.write(data);
    return file.uri;
  } catch {
    return undefined;
  }
}

/* ───────── Web: elegir archivos a mano (para probar en el navegador) ───────── */

export async function importFilesWeb(): Promise<number> {
  const DocumentPicker = await import('expo-document-picker');
  const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', multiple: true });
  if (res.canceled) return 0;
  const now = Date.now();
  const added: Track[] = [];
  for (const [i, f] of res.assets.entries()) {
    const guess = guessFromFilename(f.name);
    const t: Track = {
      id: `web_${now}_${i}`,
      uri: f.uri,
      filename: f.name,
      title: guess.title,
      artist: guess.artist ?? UNKNOWN,
      album: UNKNOWN,
      genre: UNKNOWN,
      folder: 'Importadas',
      duration: 0,
      addedAt: now - i,
    };
    if (f.file && /\.mp3$/i.test(f.name)) {
      try {
        const buf = new Uint8Array(await f.file.slice(0, 2_000_000).arrayBuffer());
        const tags = parseId3(buf);
        if (tags?.title) t.title = tags.title;
        if (tags?.artist) t.artist = tags.artist;
        if (tags?.album) t.album = tags.album;
        if (tags?.genre) t.genre = tags.genre;
        if (tags?.picture) {
          const blob = new Blob([tags.picture.data as Uint8Array<ArrayBuffer>], { type: tags.picture.mime });
          t.artwork = URL.createObjectURL(blob);
        }
      } catch {}
    }
    added.push(t);
  }
  const lib = useLibrary.getState();
  lib.setTracks([...added, ...lib.tracks]);
  return added.length;
}
