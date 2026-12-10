import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { cleanName } from './format';
import { refreshLockScreen } from './player';
import { useLibrary, useUser } from './store';
import { showToast } from './toast';
import { UNKNOWN, type Track, type TrackEdit } from './types';

/** Arregla nombres feos ("Artista_-_Cancion_MP3") que vienen del nombre del archivo. */
export function polishTrack(t: Track): Track {
  let title = cleanName(t.title) || t.title;
  let artist = t.artist === UNKNOWN ? UNKNOWN : cleanName(t.artist) || t.artist;
  if (artist === UNKNOWN) {
    const parts = title.split(/\s+[-–]\s+/);
    if (parts.length >= 2 && parts[0].length <= 40) {
      artist = parts[0].trim();
      title = parts.slice(1).join(' - ').trim();
    }
  }
  return title === t.title && artist === t.artist ? t : { ...t, title, artist };
}

/** Pone encima de cada canción los cambios hechos a mano. */
export function applyEdits(tracks: Track[], edits = useUser.getState().edits): Track[] {
  return tracks.map((t) => {
    const e = edits[t.id];
    if (!e) return t;
    return {
      ...t,
      title: e.title ?? t.title,
      artist: e.artist ?? t.artist,
      album: e.album ?? t.album,
      artwork: e.artwork ?? t.artwork,
    };
  });
}

function patchLibrary(ids: Set<string>, fn: (t: Track) => Track) {
  useLibrary.setState((s) => ({ tracks: s.tracks.map((t) => (ids.has(t.id) ? fn(t) : t)) }));
  refreshLockScreen();
}

type Patch = { title?: string; artist?: string; album?: string; artwork?: string };

/** Guarda cambios de una o varias canciones. */
export function editTracks(ids: string[], patch: Patch) {
  const lib = useLibrary.getState().tracks;
  const user = useUser.getState();
  const set = new Set(ids);
  for (const t of lib) {
    if (!set.has(t.id)) continue;
    const prev = user.edits[t.id];
    const orig = prev?.orig ?? { title: t.title, artist: t.artist, album: t.album, artwork: t.artwork };
    const next: TrackEdit = { ...prev, ...patch, orig };
    user.setEdit(t.id, next);
  }
  patchLibrary(set, (t) => ({ ...t, ...patch }));
}

/** Vuelve a los datos originales de la canción. */
export function resetTrack(id: string) {
  const e = useUser.getState().edits[id];
  if (!e) return;
  useUser.getState().setEdit(id, null);
  patchLibrary(new Set([id]), (t) => ({ ...t, ...e.orig }));
}

/** Abre la galería y devuelve una copia guardada de la imagen elegida. */
export async function pickCover(): Promise<string | null> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted && Platform.OS !== 'web') {
      showToast('Necesito permiso para ver tus fotos', 'error');
      return null;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (res.canceled || !res.assets?.[0]) return null;
    const uri = res.assets[0].uri;
    if (Platform.OS === 'web') return uri;
    const dir = new Directory(Paths.document, 'covers');
    if (!dir.exists) dir.create({ intermediates: true });
    const dest = new File(dir, `cover-${Date.now()}.jpg`);
    new File(uri).copy(dest);
    return dest.uri;
  } catch {
    showToast('No se pudo usar esa imagen', 'error');
    return null;
  }
}

/** Cambia la portada de varias canciones (una canción o un álbum entero). */
export async function changeCover(ids: string[]) {
  const uri = await pickCover();
  if (!uri) return;
  editTracks(ids, { artwork: uri });
  showToast(ids.length > 1 ? 'Portada del álbum cambiada' : 'Portada cambiada');
}
