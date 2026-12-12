import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_ACCENT, DEFAULT_WALLPAPER } from './themes';
import type { Playlist, RepeatMode, SmartList, Track, TrackEdit } from './types';

const storage = createJSONStorage(() => AsyncStorage);

/* ───────────── Biblioteca ───────────── */

type LibraryState = {
  tracks: Track[];
  scanning: boolean;
  lastScan: number;
  setTracks: (t: Track[]) => void;
  setScanning: (v: boolean) => void;
};

export const useLibrary = create<LibraryState>()(
  persist(
    (set) => ({
      tracks: [],
      scanning: false,
      lastScan: 0,
      setTracks: (tracks) => set({ tracks, lastScan: Date.now() }),
      setScanning: (scanning) => set({ scanning }),
    }),
    {
      name: 'library-v1',
      storage,
      // Las canciones importadas en web usan URLs temporales: no se guardan.
      partialize: (s) => ({ tracks: s.tracks.filter((t) => !t.id.startsWith('web_')), lastScan: s.lastScan }),
    },
  ),
);

/* ───────────── Datos del usuario ───────────── */

export type Settings = {
  pauseOnDisconnect: boolean;
  keepScreenOn: boolean;
  lockScreenControls: boolean;
  minDuration: number; // segundos; se ocultan audios más cortos (notas de voz, etc.)
  hiddenFolders: string[];
  /** Fundido: la canción que termina baja de volumen y la siguiente entra subiendo. */
  crossfade: boolean;
  crossfadeSecs: number;
  /** Nombre para el saludo al entrar ('' = sin saludo). */
  userName: string;
  /** Ya se le preguntó el nombre la primera vez. */
  askedName: boolean;
  /** Ya vio la bienvenida de la primera vez. */
  onboarded: boolean;
};

export type ThemeState = {
  accent: string;
  wallpaper: string; // id de WALLPAPERS o 'custom'
  customWallpaper?: string;
  blur: number; // 0–30
  dim: number; // 0–0.9
  /** Modo de color: oscuro, claro o automático (claro de día, oscuro de noche). */
  mode: 'dark' | 'light' | 'auto';
  /** Cómo se ve el reproductor. */
  playerStyle: 'vinyl' | 'cassette' | 'cover';
  /** Animación de fondo detrás de toda la app. */
  motion: 'none' | 'aurora' | 'stars';
};

type UserState = {
  favorites: string[];
  playlists: Playlist[];
  recent: string[];
  playCounts: Record<string, number>;
  /** 'YYYY-MM' → { trackId: reproducciones } */
  monthly: Record<string, Record<string, number>>;
  settings: Settings;
  theme: ThemeState;
  /** Icono (emoji) elegido para una canción, para distinguirla. */
  trackIcons: Record<string, string>;
  /** Cambios hechos a mano en título, artista, álbum o portada. */
  edits: Record<string, TrackEdit>;
  /** Qué canción se escuchó justo después de cuál (para la radio). */
  transitions: Record<string, Record<string, number>>;
  /** Reproducciones por momento del día: [madrugada, mañana, tarde, noche]. */
  hours: Record<string, number[]>;
  /** Cuándo sonó cada canción por última vez (ms). */
  lastPlayed: Record<string, number>;
  /** 'YYYY' → reproducciones por hora del día (24 casillas). */
  clock: Record<string, number[]>;
  /** Listas que se arman solas con reglas del usuario. */
  smartLists: SmartList[];

  toggleFavorite: (id: string) => void;
  createPlaylist: (name: string, trackIds?: string[]) => string;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (id: string, trackIds: string[]) => void;
  removeFromPlaylist: (id: string, trackId: string) => void;
  registerPlay: (trackId: string) => void;
  setSettings: (s: Partial<Settings>) => void;
  setTheme: (t: Partial<ThemeState>) => void;
  setTrackIcon: (id: string, icon: string | null) => void;
  setEdit: (id: string, edit: TrackEdit | null) => void;
  forgetTrack: (id: string) => void;
  saveSmartList: (list: SmartList) => void;
  deleteSmartList: (id: string) => void;
};

/** Momento del día: 0 madrugada (0–5 h), 1 mañana (5–12 h), 2 tarde (12–19 h), 3 noche (19–24 h). */
export function daySlot(d = new Date()): number {
  const h = d.getHours();
  return h < 5 ? 0 : h < 12 ? 1 : h < 19 ? 2 : 3;
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const useUser = create<UserState>()(
  persist(
    (set, get) => ({
      favorites: [],
      playlists: [],
      recent: [],
      playCounts: {},
      monthly: {},
      settings: {
        pauseOnDisconnect: true,
        keepScreenOn: false,
        lockScreenControls: true,
        minDuration: 20,
        hiddenFolders: [],
        crossfade: false,
        crossfadeSecs: 4,
        userName: '',
        askedName: false,
        onboarded: false,
      },
      trackIcons: {},
      edits: {},
      transitions: {},
      hours: {},
      lastPlayed: {},
      clock: {},
      smartLists: [],
      theme: { accent: DEFAULT_ACCENT, wallpaper: DEFAULT_WALLPAPER, blur: 18, dim: 0.45, mode: 'dark', playerStyle: 'vinyl', motion: 'none' },

      toggleFavorite: (id) =>
        set((s) => ({
          favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [id, ...s.favorites],
        })),

      createPlaylist: (name, trackIds = []) => {
        const id = `pl_${Date.now().toString(36)}`;
        set((s) => ({ playlists: [...s.playlists, { id, name, trackIds, createdAt: Date.now() }] }));
        return id;
      },
      renamePlaylist: (id, name) =>
        set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, name } : p)) })),
      deletePlaylist: (id) => set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })),
      addToPlaylist: (id, trackIds) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === id ? { ...p, trackIds: [...p.trackIds, ...trackIds.filter((t) => !p.trackIds.includes(t))] } : p,
          ),
        })),
      removeFromPlaylist: (id, trackId) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === id ? { ...p, trackIds: p.trackIds.filter((t) => t !== trackId) } : p,
          ),
        })),

      registerPlay: (trackId) => {
        const s = get();
        const key = monthKey();
        // Aprende el orden de escucha y la hora del día
        const prev = s.recent[0];
        let transitions = s.transitions;
        if (prev && prev !== trackId) {
          const row = { ...(transitions[prev] ?? {}) };
          row[trackId] = (row[trackId] ?? 0) + 1;
          const trimmed = Object.fromEntries(Object.entries(row).sort((a, b) => b[1] - a[1]).slice(0, 20));
          transitions = { ...transitions, [prev]: trimmed };
        }
        const slot = daySlot();
        const h = [...(s.hours[trackId] ?? [0, 0, 0, 0])];
        h[slot]++;
        const hours = { ...s.hours, [trackId]: h };
        const month = { ...(s.monthly[key] ?? {}) };
        month[trackId] = (month[trackId] ?? 0) + 1;
        const now = new Date();
        const year = String(now.getFullYear());
        const clock = [...(s.clock[year] ?? new Array(24).fill(0))];
        clock[now.getHours()]++;
        set({
          lastPlayed: { ...s.lastPlayed, [trackId]: now.getTime() },
          clock: { ...s.clock, [year]: clock },
          recent: [trackId, ...s.recent.filter((r) => r !== trackId)].slice(0, 99),
          playCounts: { ...s.playCounts, [trackId]: (s.playCounts[trackId] ?? 0) + 1 },
          monthly: { ...s.monthly, [key]: month },
          transitions,
          hours,
        });
      },

      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      setTheme: (p) => set((s) => ({ theme: { ...s.theme, ...p } })),
      setTrackIcon: (id, icon) =>
        set((s) => {
          const trackIcons = { ...s.trackIcons };
          if (icon) trackIcons[id] = icon;
          else delete trackIcons[id];
          return { trackIcons };
        }),
      setEdit: (id, e) =>
        set((s) => {
          const edits = { ...s.edits };
          if (e) edits[id] = e;
          else delete edits[id];
          return { edits };
        }),
      /** Borra todo rastro de una canción eliminada del teléfono. */
      forgetTrack: (id) =>
        set((s) => {
          const trackIcons = { ...s.trackIcons };
          delete trackIcons[id];
          const playCounts = { ...s.playCounts };
          delete playCounts[id];
          const edits = { ...s.edits };
          delete edits[id];
          const lastPlayed = { ...s.lastPlayed };
          delete lastPlayed[id];
          return {
            lastPlayed,
            favorites: s.favorites.filter((f) => f !== id),
            recent: s.recent.filter((r) => r !== id),
            playlists: s.playlists.map((p) => (p.trackIds.includes(id) ? { ...p, trackIds: p.trackIds.filter((t) => t !== id) } : p)),
            trackIcons,
            playCounts,
            edits,
          };
        }),
      saveSmartList: (list) =>
        set((s) => ({
          smartLists: s.smartLists.some((l) => l.id === list.id)
            ? s.smartLists.map((l) => (l.id === list.id ? list : l))
            : [...s.smartLists, list],
        })),
      deleteSmartList: (id) => set((s) => ({ smartLists: s.smartLists.filter((l) => l.id !== id) })),
    }),
    {
      name: 'user-v1',
      storage,
      // Mezcla los ajustes guardados con los nuevos valores por defecto (opciones añadidas después)
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<UserState>;
        return {
          ...current,
          ...p,
          // Quien ya usaba la app (hay datos guardados) no necesita la bienvenida
          settings: { ...current.settings, ...(persisted ? { onboarded: true } : {}), ...(p.settings ?? {}) },
          theme: { ...current.theme, ...(p.theme ?? {}) },
          trackIcons: p.trackIcons ?? {},
          edits: p.edits ?? {},
          transitions: p.transitions ?? {},
          hours: p.hours ?? {},
          lastPlayed: p.lastPlayed ?? {},
          clock: p.clock ?? {},
          smartLists: p.smartLists ?? [],
        };
      },
    },
  ),
);

/* ───────────── Estado del reproductor ───────────── */

type PlayerState = {
  /** Orden original de la cola. */
  baseQueue: string[];
  /** Cola en el orden en que se reproduce (mezclada o no). */
  queue: string[];
  index: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playing: boolean;
  position: number;
  duration: number;
  buffering: boolean;
  /** Velocidad de reproducción (1 = normal). */
  rate: number;
  set: (p: Partial<PlayerState>) => void;
};

export const usePlayer = create<PlayerState>()(
  persist(
    (set) => ({
      baseQueue: [],
      queue: [],
      index: -1,
      shuffle: false,
      repeat: 'off',
      playing: false,
      position: 0,
      duration: 0,
      buffering: false,
      rate: 1,
      set: (p) => set(p),
    }),
    {
      name: 'player-v1',
      storage,
      partialize: (s) => ({
        baseQueue: s.baseQueue,
        queue: s.queue,
        index: s.index,
        shuffle: s.shuffle,
        repeat: s.repeat,
        position: s.position,
        rate: s.rate,
      }),
    },
  ),
);

/* ───────────── Selectores útiles ───────────── */

export function useTrackMap(): Map<string, Track> {
  const tracks = useLibrary((s) => s.tracks);
  return memoMap(tracks);
}

let lastTracks: Track[] | null = null;
let lastMap = new Map<string, Track>();
function memoMap(tracks: Track[]) {
  if (tracks !== lastTracks) {
    lastTracks = tracks;
    lastMap = new Map(tracks.map((t) => [t.id, t]));
  }
  return lastMap;
}

export function getTrack(id: string | undefined): Track | undefined {
  if (!id) return undefined;
  return memoMap(useLibrary.getState().tracks).get(id);
}

/** Canciones visibles según los ajustes (oculta carpetas y audios muy cortos). */
export function useVisibleTracks(): Track[] {
  const tracks = useLibrary((s) => s.tracks);
  const hidden = useUser((s) => s.settings.hiddenFolders);
  const min = useUser((s) => s.settings.minDuration);
  return memoFiltered(tracks, hidden, min);
}

let fKey: unknown[] = [];
let fVal: Track[] = [];
function memoFiltered(tracks: Track[], hidden: string[], min: number) {
  if (fKey[0] !== tracks || fKey[1] !== hidden || fKey[2] !== min) {
    fKey = [tracks, hidden, min];
    fVal = tracks.filter((t) => !hidden.includes(t.folder) && (t.duration === 0 || t.duration >= min));
  }
  return fVal;
}
