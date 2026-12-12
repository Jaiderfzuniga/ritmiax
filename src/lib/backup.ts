import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { applyEdits } from './edits';
import { useLibrary, useUser } from './store';
import { showToast } from './toast';
import type { SmartList, Track, TrackEdit } from './types';

/**
 * Copia de seguridad de lo que el usuario ha hecho en la app.
 * En otro teléfono los ids de las canciones cambian, así que cada canción se
 * identifica por su nombre de archivo y su duración.
 */
type BackupEdit = Omit<TrackEdit, 'orig' | 'artwork'> & { cover?: string };
type Backup = {
  /** 'sonora' en las copias hechas antes del cambio de nombre. */
  app: 'ritmiax' | 'sonora';
  version: 1;
  createdAt: string;
  favorites: string[];
  playlists: { name: string; tracks: string[]; createdAt: number }[];
  icons: Record<string, string>;
  edits: Record<string, BackupEdit>;
  playCounts: Record<string, number>;
  /** Las reglas usan nombres (artista, género…), no ids: sirven en cualquier teléfono. */
  smartLists?: SmartList[];
  settings: unknown;
  theme: unknown;
};

const keyOf = (t: Track) => `${t.filename.toLowerCase()}|${Math.round(t.duration)}`;

async function readCover(uri?: string): Promise<string | undefined> {
  if (!uri || !uri.startsWith('file://') || !uri.includes('/covers/')) return undefined;
  try {
    return await new File(uri).base64();
  } catch {
    return undefined;
  }
}

async function buildBackup(): Promise<Backup> {
  const tracks = useLibrary.getState().tracks;
  const u = useUser.getState();
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const k = (id: string) => {
    const t = byId.get(id);
    return t ? keyOf(t) : null;
  };
  const mapRecord = <V,>(rec: Record<string, V>) => {
    const out: Record<string, V> = {};
    for (const [id, v] of Object.entries(rec)) {
      const key = k(id);
      if (key) out[key] = v;
    }
    return out;
  };

  const edits: Record<string, BackupEdit> = {};
  for (const [id, e] of Object.entries(u.edits)) {
    const key = k(id);
    if (!key) continue;
    edits[key] = { title: e.title, artist: e.artist, album: e.album, cover: await readCover(e.artwork) };
  }

  return {
    app: 'ritmiax',
    version: 1,
    createdAt: new Date().toISOString(),
    favorites: u.favorites.map(k).filter(Boolean) as string[],
    playlists: u.playlists.map((p) => ({ name: p.name, createdAt: p.createdAt, tracks: p.trackIds.map(k).filter(Boolean) as string[] })),
    icons: mapRecord(u.trackIcons),
    edits,
    playCounts: mapRecord(u.playCounts),
    smartLists: u.smartLists,
    settings: u.settings,
    theme: { ...u.theme, customWallpaper: undefined, wallpaper: u.theme.wallpaper === 'custom' ? 'neon' : u.theme.wallpaper },
  };
}

function fileName() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `ritmiax-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** Guarda la copia en la carpeta que elija el usuario (por ejemplo Descargas o Google Drive). */
export async function exportBackup() {
  try {
    const data = JSON.stringify(await buildBackup());
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      a.download = fileName();
      a.click();
      showToast('Copia descargada');
      return;
    }
    let dir: Directory;
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch {
      return; // canceló
    }
    if (!dir) return;
    const file = dir.createFile(fileName(), 'application/json');
    await file.write(data);
    showToast('Copia guardada. Pásala a tu nuevo celular para restaurarla.');
  } catch {
    showToast('No se pudo guardar la copia', 'error');
  }
}

async function pickBackupText(): Promise<string | null> {
  if (Platform.OS === 'web') {
    const DocumentPicker = await import('expo-document-picker');
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/json' });
    if (res.canceled || !res.assets?.[0]) return null;
    return await (await fetch(res.assets[0].uri)).text();
  }
  const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', '*/*'] });
  if (res.canceled || !res.result) return null;
  return await res.result.text();
}

async function saveCover(b64: string): Promise<string | undefined> {
  if (Platform.OS === 'web') return `data:image/jpeg;base64,${b64}`;
  try {
    const dir = new Directory(Paths.document, 'covers');
    if (!dir.exists) dir.create({ intermediates: true });
    const f = new File(dir, `cover-${Date.now()}-${Math.round(Math.random() * 1e6)}.jpg`);
    await f.write(b64, { encoding: 'base64' });
    return f.uri;
  } catch {
    return undefined;
  }
}

/** Restaura una copia: junta listas, favoritos, iconos y cambios con lo que ya hay. */
export async function importBackup() {
  try {
    const text = await pickBackupText();
    if (!text) return;
    const b = JSON.parse(text) as Backup;
    // También se aceptan las copias hechas cuando la app se llamaba Sonora
    if (b?.app !== 'ritmiax' && b?.app !== 'sonora') {
      showToast('Ese archivo no es una copia de Ritmiax', 'error');
      return;
    }

    const tracks = useLibrary.getState().tracks;
    const byKey = new Map(tracks.map((t) => [keyOf(t), t.id]));
    const byName = new Map(tracks.map((t) => [t.filename.toLowerCase(), t.id]));
    const find = (key: string) => byKey.get(key) ?? byName.get(key.split('|')[0]);
    const ids = (keys: string[]) => keys.map(find).filter(Boolean) as string[];

    const u = useUser.getState();
    const favorites = [...new Set([...u.favorites, ...ids(b.favorites ?? [])])];

    const playlists = [...u.playlists];
    for (const p of b.playlists ?? []) {
      const found = ids(p.tracks);
      const same = playlists.findIndex((x) => x.name === p.name);
      if (same >= 0) {
        const cur = playlists[same];
        playlists[same] = { ...cur, trackIds: [...cur.trackIds, ...found.filter((id) => !cur.trackIds.includes(id))] };
      } else {
        playlists.push({ id: `pl_${Date.now().toString(36)}${playlists.length}`, name: p.name, trackIds: found, createdAt: p.createdAt ?? Date.now() });
      }
    }

    const smartLists = [...u.smartLists];
    for (const l of b.smartLists ?? []) {
      if (!l?.name || smartLists.some((x) => x.name === l.name)) continue;
      smartLists.push({ ...l, id: `sl_${Date.now().toString(36)}${smartLists.length}` });
    }

    const trackIcons = { ...u.trackIcons };
    for (const [key, icon] of Object.entries(b.icons ?? {})) {
      const id = find(key);
      if (id) trackIcons[id] = icon;
    }

    const playCounts = { ...u.playCounts };
    for (const [key, n] of Object.entries(b.playCounts ?? {})) {
      const id = find(key);
      if (id) playCounts[id] = Math.max(playCounts[id] ?? 0, n);
    }

    const edits = { ...u.edits };
    const byId = new Map(tracks.map((t) => [t.id, t]));
    for (const [key, e] of Object.entries(b.edits ?? {})) {
      const id = find(key);
      const t = id ? byId.get(id) : undefined;
      if (!id || !t) continue;
      const orig = edits[id]?.orig ?? { title: t.title, artist: t.artist, album: t.album, artwork: t.artwork };
      const artwork = e.cover ? await saveCover(e.cover) : undefined;
      edits[id] = { orig, title: e.title, artist: e.artist, album: e.album, ...(artwork ? { artwork } : {}) };
    }

    useUser.setState({
      favorites,
      playlists,
      smartLists,
      trackIcons,
      playCounts,
      edits,
      ...(b.settings ? { settings: { ...u.settings, ...(b.settings as object) } } : {}),
      ...(b.theme ? { theme: { ...u.theme, ...(b.theme as object) } } : {}),
    });
    useLibrary.setState({ tracks: applyEdits(tracks, edits) });

    const matched = ids(Object.keys(b.icons ?? {})).length + ids(b.favorites ?? []).length;
    showToast(`Copia restaurada: ${b.playlists?.length ?? 0} listas${matched ? '' : ' (no encontré canciones iguales en este teléfono)'}`);
  } catch {
    showToast('No se pudo leer la copia', 'error');
  }
}
