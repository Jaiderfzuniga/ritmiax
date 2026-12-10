import { AudioPlaylist, createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';
import { shuffleArray } from './format';
import { getTrack, usePlayer, useUser } from './store';
import { showToast } from './toast';
import { startWidgetSync } from '../widgets/sync';
import { attachEq, retryEq } from './eq';
import { cancelSleep, SLEEP_FADE_SECS, useSleep } from './sleep';
import type { RepeatMode, Track } from './types';

/**
 * Motor de reproducción.
 * Usa una sola AudioPlaylist nativa: así el paso a la siguiente canción ocurre en el
 * sistema (también con la pantalla apagada) y los botones anterior/siguiente aparecen
 * en la notificación y la pantalla de bloqueo.
 * El store `usePlayer` refleja el orden de la cola de la playlist nativa.
 */

let pl: AudioPlaylist | null = null;

/* Ganchos para el modo DJ (vive en dj.ts; así se evita una importación circular). */
type PlayerHooks = {
  /** Empezó a sonar una canción. */
  onTrackStarted?: (trackId: string) => void;
  /** Se cargó una cola nueva; `source` dice quién la cargó (p. ej. 'dj'). */
  onQueueReplaced?: (source?: string) => void;
};
let hooks: PlayerHooks = {};
export function setPlayerHooks(h: PlayerHooks) {
  hooks = h;
}
/** Volumen máximo mientras habla el DJ (1 = sin bajar). */
let duck = 1;
export function setDuck(v: number) {
  duck = v;
}
/** Fundido forzado entre canciones (segundos), aunque esté apagado en Ajustes. 0 = no. */
let forcedFade = 0;
export function setForcedFade(secs: number) {
  forcedFade = secs;
}
let lockScreenOn = false;
/** Mientras reorganizamos la cola, ignoramos los eventos intermedios de cambio de pista. */
let quietUntil = 0;
function quiet(ms = 400) {
  quietUntil = Math.max(quietUntil, Date.now() + ms);
}


/**
 * Cuando una canción falla (formato no soportado, archivo dañado…), el reproductor nativo
 * de Android queda detenido para siempre: ninguna otra canción vuelve a sonar.
 * Por eso, ante un error, se marca como "roto" y se reconstruye desde cero.
 */
let broken = false;
let consecutiveFailures = 0;
let handlingError = false;
const MAX_FAILURES = 4;

const LOOP: Record<RepeatMode, 'none' | 'single' | 'all'> = { off: 'none', one: 'single', all: 'all' };

/** Escapa los caracteres que rompen una ruta file:// (#, ?, % sueltos). */
export function safeUri(uri: string): string {
  if (!uri.startsWith('file://')) return uri;
  return uri.replace(/%(?![0-9A-Fa-f]{2})/g, '%25').replace(/#/g, '%23').replace(/\?/g, '%3F');
}

function source(t: Track) {
  return { uri: safeUri(t.uri), name: t.title };
}

function metadata(t: Track) {
  return {
    title: t.title,
    artist: t.artist,
    albumTitle: t.album,
    artworkUrl: t.artwork,
  };
}

export async function initPlayer() {
  if (pl) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    });
  } catch {}

  const st = usePlayer.getState();
  createNative();

  // Restaurar la última cola sin reproducir
  const tracks = st.queue.map(getTrack);
  if (tracks.length && tracks.every(Boolean)) {
    for (const t of tracks) pl!.add(source(t!));
    if (st.index > 0) pl!.skipTo(st.index);
    if (st.position > 0) pl!.seekTo(st.position).catch(() => {});
  } else if (st.queue.length) {
    // La biblioteca cambió: descartamos la cola guardada
    usePlayer.getState().set({ queue: [], baseQueue: [], index: -1, position: 0 });
  }
  startWidgetSync();
}

/** Crea la playlist nativa y conecta sus eventos. */
function createNative() {
  const created = createAudioPlaylist({ updateInterval: 250, loop: LOOP[usePlayer.getState().repeat] });
  pl = created;
  currentVolume = 1;
  attachEq(created);
  // La playlist nueva empieza a velocidad normal
  if (usePlayer.getState().rate !== 1) applyRate(usePlayer.getState().rate);

  created.addListener('playlistStatusUpdate', (s) => {
    if (pl !== created) return; // evento de una playlist ya descartada
    const err = (s as typeof s & { error?: { message?: string } | null }).error;
    if (err) {
      onPlaybackError(err.message);
      return;
    }
    if (s.playing && s.currentTime > 1) consecutiveFailures = 0;
    if (s.playing) {
      retryEq();
      if (checkSleepTimer()) return;
      applyVolume(volumeFor(s.currentTime, s.duration));
    }
    usePlayer.getState().set({
      playing: s.playing,
      position: s.currentTime,
      duration: s.duration,
      buffering: s.isBuffering,
    });
  });

  created.addListener('trackChanged', ({ currentIndex }) => {
    if (pl !== created || Date.now() < quietUntil) return;
    const p = usePlayer.getState();
    if (currentIndex === p.index) return;
    p.set({ index: currentIndex, position: 0 });
    if (useSleep.getState().endOfTrack) {
      // Temporizador "al terminar la canción": la anterior ya terminó
      created.pause();
      created.seekTo(0).catch(() => {});
      cancelSleep();
      showToast('Temporizador: música pausada');
    }
    onTrackStarted();
  });
}

/* ───────── Volumen: fundido entre canciones y temporizador ───────── */

let currentVolume = 1;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function applyVolume(v: number) {
  if (!pl || v === currentVolume) return;
  currentVolume = v;
  try {
    pl.volume = v;
  } catch {}
}

/** Volumen según la posición: baja al final de la canción y sube al empezar la siguiente. */
function volumeFor(time: number, duration: number): number {
  let v = duck;
  const st = useUser.getState().settings;
  if (st.crossfade || forcedFade) {
    const f = forcedFade || st.crossfadeSecs || 4;
    if (duration > f * 3) v = Math.min(v, clamp01((duration - time) / f));
    v = Math.min(v, clamp01(time / f));
  }
  const endsAt = useSleep.getState().endsAt;
  if (endsAt) v = Math.min(v, clamp01((endsAt - Date.now()) / (SLEEP_FADE_SECS * 1000)));
  return Math.round(v * 50) / 50;
}

/** Pausa si el temporizador llegó a su hora. Devuelve true si pausó. */
function checkSleepTimer(): boolean {
  const endsAt = useSleep.getState().endsAt;
  if (!endsAt || Date.now() < endsAt || !pl) return false;
  pl.pause();
  cancelSleep();
  applyVolume(1);
  usePlayer.getState().set({ playing: false });
  showToast('Temporizador: música pausada');
  return true;
}

/** Descarta la playlist nativa y crea otra con la misma cola, empezando en `index`. */
function rebuild(index: number, autoplay: boolean) {
  const old = pl;
  try {
    if (lockScreenOn) old?.clearLockScreenControls();
  } catch {}
  lockScreenOn = false;
  try {
    old?.destroy();
  } catch {}

  createNative();
  broken = false;
  const s = usePlayer.getState();
  quiet();
  for (const id of s.queue) {
    const t = getTrack(id);
    if (t) pl!.add(source(t));
  }
  const i = Math.max(0, Math.min(index, s.queue.length - 1));
  if (i > 0) pl!.skipTo(i);
  s.set({ index: i, position: 0, playing: autoplay, buffering: autoplay });
  if (autoplay) {
    pl!.play();
    onTrackStarted();
  }
}

function onPlaybackError(message?: string) {
  if (handlingError) return;
  handlingError = true;
  setTimeout(() => (handlingError = false), 800);

  broken = true;
  consecutiveFailures++;
  const p = usePlayer.getState();
  const failed = currentTrack();
  console.warn('[Ritmiax] error de reproducción:', failed?.filename, message);

  const nextIndex = p.index + 1;
  const hasNext = nextIndex < p.queue.length || (p.repeat === 'all' && p.queue.length > 1);
  if (consecutiveFailures >= MAX_FAILURES || !hasNext) {
    consecutiveFailures = 0;
    rebuild(p.index, false);
    showToast(
      hasNext ? 'Varias canciones seguidas no se pudieron reproducir' : `No se pudo reproducir "${failed?.title ?? 'la canción'}"`,
      'error',
    );
    return;
  }
  showToast(`No se pudo reproducir "${failed?.title ?? 'la canción'}". Pasando a la siguiente…`, 'error');
  setTimeout(() => rebuild(nextIndex < p.queue.length ? nextIndex : 0, true), 250);
}

// Sólo en desarrollo web: permite simular un fallo de reproducción para probar la recuperación.
if (__DEV__ && Platform.OS === 'web') {
  (globalThis as { __ritmiaxSimulateError?: () => void }).__ritmiaxSimulateError = () => onPlaybackError('simulado');
}

/** Si el reproductor quedó roto por un error, lo reconstruye antes de una acción del usuario. */
function healIfBroken(index: number, autoplay: boolean): boolean {
  if (!broken) return false;
  rebuild(index, autoplay);
  return true;
}

function onTrackStarted() {
  const t = currentTrack();
  if (!t || !pl) return;
  useUser.getState().registerPlay(t.id);
  updateLockScreen();
  try {
    hooks.onTrackStarted?.(t.id);
  } catch {}
}

/** Aplica el volumen al instante (por ejemplo, al bajar la música cuando habla el DJ). */
export function refreshVolume() {
  const s = usePlayer.getState();
  applyVolume(volumeFor(s.position, s.duration));
}

function updateLockScreen() {
  const t = currentTrack();
  if (!pl || !t || Platform.OS === 'web') return;
  const wanted = useUser.getState().settings.lockScreenControls;
  try {
    if (wanted) {
      if (!lockScreenOn) {
        pl.setActiveForLockScreen(true, metadata(t), { showNextTrack: true, showPreviousTrack: true });
        lockScreenOn = true;
      } else {
        pl.updateLockScreenMetadata(metadata(t));
      }
    } else if (lockScreenOn) {
      pl.clearLockScreenControls();
      lockScreenOn = false;
    }
  } catch {}
}

export function refreshLockScreen() {
  updateLockScreen();
}

export function currentTrack(): Track | undefined {
  const s = usePlayer.getState();
  return getTrack(s.queue[s.index]);
}

export function useCurrentTrack(): Track | undefined {
  const id = usePlayer((s) => s.queue[s.index]);
  return getTrack(id);
}

/** Carga una lista de canciones en la cola y empieza a reproducir. */
export function playTracks(tracks: Track[], startIndex = 0, opts: { shuffle?: boolean; source?: string } = {}) {
  if (!pl || !tracks.length) return;
  try {
    hooks.onQueueReplaced?.(opts.source);
  } catch {}
  const base = tracks.map((t) => t.id);
  const shuffle = opts.shuffle ?? usePlayer.getState().shuffle;
  let order = base;
  let index = Math.max(0, Math.min(startIndex, base.length - 1));
  if (shuffle) {
    const first = opts.shuffle && startIndex === 0 ? undefined : base[index];
    const rest = shuffleArray(base.filter((id) => id !== first));
    order = first ? [first, ...rest] : rest;
    index = 0;
  }

  consecutiveFailures = 0;
  cancelShuffleChange(shuffle);
  usePlayer.getState().set({ baseQueue: base, queue: order, index, shuffle, position: 0 });
  if (healIfBroken(index, true)) return;

  quiet();
  pl.clear();
  for (const id of order) pl.add(source(getTrack(id)!));
  pl.skipTo(index);
  pl.play();
  onTrackStarted();
}

export function shufflePlay(tracks: Track[]) {
  playTracks(tracks, 0, { shuffle: true });
}

export function togglePlay() {
  if (!pl) return;
  const s = usePlayer.getState();
  if (healIfBroken(s.index, true)) return;
  if (pl.playing) pl.pause();
  else if (s.index >= 0) {
    pl.play();
    if (!lockScreenOn) updateLockScreen();
  }
}

export function next() {
  if (!pl) return;
  const s = usePlayer.getState();
  const last = s.index >= s.queue.length - 1;
  if (last && s.repeat === 'off') return;
  if (last || broken) {
    skipTo(last ? 0 : s.index + 1);
    return;
  }
  pl.next();
}

export function previous() {
  if (!pl) return;
  const s = usePlayer.getState();
  if (broken) {
    rebuild(Math.max(0, s.index - 1), true);
    return;
  }
  if (pl.currentTime > 3 || s.index <= 0) {
    pl.seekTo(0).catch(() => {});
    return;
  }
  pl.previous();
}

export function skipTo(index: number) {
  if (!pl) return;
  consecutiveFailures = 0;
  if (healIfBroken(index, true)) return;
  quiet();
  pl.skipTo(index);
  usePlayer.getState().set({ index, position: 0 });
  if (!pl.playing) pl.play();
  onTrackStarted();
}

export function seek(seconds: number) {
  usePlayer.getState().set({ position: seconds });
  pl?.seekTo(seconds).catch(() => {});
}

/* ───────── Velocidad ───────── */

export const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function applyRate(rate: number) {
  if (!pl) return;
  try {
    pl.playbackRate = rate;
  } catch {}
}

/** Cambia la velocidad de reproducción (0.5x a 2x); se mantiene entre canciones. */
export function setRate(rate: number) {
  const r = Math.min(2, Math.max(0.5, rate));
  usePlayer.getState().set({ rate: r });
  applyRate(r);
}

/** "1,25x" */
export function formatRate(rate: number) {
  return `${String(rate).replace('.', ',')}x`;
}

export function cycleRepeat() {
  const order: RepeatMode[] = ['off', 'all', 'one'];
  const cur = usePlayer.getState().repeat;
  const repeat = order[(order.indexOf(cur) + 1) % order.length];
  usePlayer.getState().set({ repeat });
  if (pl) pl.loop = LOOP[repeat];
}

/* ───────── Aleatorio ─────────
 * Reordenar la cola nativa significa quitar y volver a añadir cada canción, una por una.
 * Con colas largas eso tarda, y varios toques seguidos acumulaban miles de operaciones y
 * congelaban la app. Ahora el botón cambia al instante y la cola se reordena una sola vez,
 * cuando dejas de tocarlo (y nunca antes de que termine el reordenamiento anterior).
 */
let shuffleTimer: ReturnType<typeof setTimeout> | null = null;
/** Orden que tiene ahora la cola nativa (null = el guardado en el store). */
let appliedShuffle: boolean | null = null;
let shuffleBusyUntil = 0;

function cancelShuffleChange(applied: boolean) {
  if (shuffleTimer) clearTimeout(shuffleTimer);
  shuffleTimer = null;
  appliedShuffle = applied;
}

/** Activa/desactiva el modo aleatorio sin cortar la canción actual. */
export function toggleShuffle() {
  const s = usePlayer.getState();
  if (appliedShuffle === null) appliedShuffle = s.shuffle;
  s.set({ shuffle: !s.shuffle });
  scheduleShuffle(350);
}

function scheduleShuffle(delay: number) {
  if (shuffleTimer) clearTimeout(shuffleTimer);
  const wait = Math.max(delay, shuffleBusyUntil - Date.now());
  shuffleTimer = setTimeout(applyShuffle, wait);
}

function applyShuffle() {
  shuffleTimer = null;
  const s = usePlayer.getState();
  const shuffle = s.shuffle;
  if (shuffle === appliedShuffle) return; // se tocó un número par de veces: nada que cambiar
  appliedShuffle = shuffle;
  if (!pl || s.index < 0 || !s.queue.length) return;

  const n = s.queue.length;
  // Tiempo aproximado que tarda el reproductor nativo en procesar la cola completa
  const busy = Math.min(4000, 300 + n * 6);
  shuffleBusyUntil = Date.now() + busy;
  // Los cambios de pista intermedios (mientras se quitan y añaden canciones) no son reales
  quiet(Math.min(1500, 400 + n * 2));

  const currentId = s.queue[s.index];
  // Dejar sólo la canción actual en la playlist nativa
  for (let i = n - 1; i > s.index; i--) pl.remove(i);
  for (let i = s.index - 1; i >= 0; i--) pl.remove(i);

  let order: string[];
  let index: number;
  if (shuffle) {
    order = [currentId, ...shuffleArray(s.baseQueue.filter((id) => id !== currentId))];
    index = 0;
    for (const id of order.slice(1)) pl.add(source(getTrack(id)!));
  } else {
    order = s.baseQueue.includes(currentId) ? s.baseQueue : [currentId, ...s.baseQueue];
    index = order.indexOf(currentId);
    order.slice(0, index).forEach((id, i) => pl!.insert(source(getTrack(id)!), i));
    for (const id of order.slice(index + 1)) pl.add(source(getTrack(id)!));
  }
  s.set({ queue: order, index });
}

export function playNext(trackId: string) {
  const t = getTrack(trackId);
  const s = usePlayer.getState();
  if (!t || !pl) return;
  if (s.index < 0) {
    playTracks([t]);
    return;
  }
  quiet();
  pl.insert(source(t), s.index + 1);
  const queue = [...s.queue];
  queue.splice(s.index + 1, 0, trackId);
  s.set({ queue, baseQueue: s.baseQueue.includes(trackId) ? s.baseQueue : [...s.baseQueue, trackId] });
}

export function addToQueue(trackId: string) {
  const t = getTrack(trackId);
  const s = usePlayer.getState();
  if (!t || !pl) return;
  if (s.index < 0) {
    playTracks([t]);
    return;
  }
  pl.add(source(t));
  s.set({ queue: [...s.queue, trackId], baseQueue: [...s.baseQueue, trackId] });
}

export function removeFromQueue(index: number) {
  const s = usePlayer.getState();
  if (!pl || index === s.index || index < 0 || index >= s.queue.length) return;
  quiet();
  pl.remove(index);
  const queue = s.queue.filter((_, i) => i !== index);
  s.set({ queue, index: index < s.index ? s.index - 1 : s.index });
}

/** Quita una canción (borrada del teléfono) de la cola sin cortar la música si no es la actual. */
export function dropFromQueue(trackId: string) {
  const s = usePlayer.getState();
  if (!s.queue.includes(trackId)) return;
  const baseQueue = s.baseQueue.filter((id) => id !== trackId);
  const currentId = s.queue[s.index];
  if (currentId !== trackId) {
    if (!pl) return s.set({ queue: s.queue.filter((id) => id !== trackId), baseQueue });
    quiet();
    for (let i = s.queue.length - 1; i >= 0; i--) if (s.queue[i] === trackId) pl.remove(i);
    const queue = s.queue.filter((id) => id !== trackId);
    s.set({ queue, baseQueue, index: queue.indexOf(currentId) });
    return;
  }
  // Se borra la que suena: se pasa a la siguiente
  const before = s.queue.slice(0, s.index).filter((id) => id !== trackId).length;
  const queue = s.queue.filter((id) => id !== trackId);
  const wasPlaying = s.playing;
  s.set({ queue, baseQueue, index: queue.length ? Math.min(before, queue.length - 1) : -1 });
  if (!pl) return;
  if (!queue.length) {
    quiet();
    pl.pause();
    pl.clear();
    s.set({ playing: false, position: 0 });
    return;
  }
  rebuild(Math.min(before, queue.length - 1), wasPlaying);
}
