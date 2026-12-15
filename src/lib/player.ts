import { AudioPlayer, AudioPlaylist, AudioStatus, createAudioPlayer, createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { shuffleArray } from './format';
import { getTrack, usePlayer, useUser } from './store';
import { logError } from './errorLog';
import { showToast } from './toast';
import { startWidgetSync } from '../widgets/sync';
import { attachEq, followEq, retryEq } from './eq';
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
  /** Mientras suena, más o menos una vez por segundo (también con la pantalla apagada). */
  onTick?: () => void;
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
let lastTick = 0;
function tick() {
  const now = Date.now();
  if (now - lastTick < 900) return;
  lastTick = now;
  try {
    hooks.onTick?.();
  } catch {}
}
let lockScreenOn = false;
/** Cuántas canciones conoce la notificación de Android (ver `growSession`). */
let sessionSize = 0;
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
  followEq(created);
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
      if (mixPlan) mixTick();
      else applyVolume(volumeFor(s.currentTime, s.duration));
      tick();
    }
    if (mixPlan) {
      syncDeck(s.playing, s.isBuffering);
      if (s.currentIndex === usePlayer.getState().index) followSeek(s.currentTime);
    }
    // Con el DJ, la posición la marca el plato que suena con la canción actual
    const mainIsCurrent = !mixPlan || cur() === 'main';
    usePlayer.getState().set(
      mainIsCurrent
        ? { playing: s.playing, position: s.currentTime, duration: s.duration, buffering: s.isBuffering }
        : { playing: s.playing, buffering: s.isBuffering },
    );
    if (mixPlan && mainIsCurrent && s.playing && s.currentIndex === usePlayer.getState().index) {
      maybeStartMix(s.currentTime, s.duration);
    }
  });

  created.addListener('trackChanged', ({ currentIndex }) => {
    if (pl !== created || Date.now() < quietUntil) return;
    const p = usePlayer.getState();
    if (currentIndex === p.index) {
      // La playlist llegó sola a la canción que ya entraba por el otro plato
      if (mixFade?.from === 'main') finishFade();
      return;
    }
    // Cambio desde la notificación (o fin de la lista): el segundo plato se calla
    if (mixPlan && (live === 'deck' || mixFade)) stopDeck();
    p.set({ index: currentIndex, position: 0 });
    if (useSleep.getState().endOfTrack) {
      // Temporizador "al terminar la canción": la anterior ya terminó
      created.pause();
      created.seekTo(0).catch(() => {});
      cancelSleep();
      showToast('Temporizador: música pausada');
    }
    onTrackStarted();
    if (mixPlan) remix();
  });
}

/* ───────── Volumen: fundido entre canciones y temporizador ───────── */

let currentVolume = 1;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Después de cambiar de canción, vuelve a aplicar el volumen aunque no haya cambiado (en web la canción precargada trae el suyo). */
function forceVolume(v: number) {
  currentVolume = -1;
  applyVolume(v);
}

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
  if (st.crossfade) {
    const f = st.crossfadeSecs || 4;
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
  pauseDeck();
  cancelSleep();
  applyVolume(1);
  usePlayer.getState().set({ playing: false });
  showToast('Temporizador: música pausada');
  return true;
}

/* ───────── Mezcla tipo DJ: dos platos ─────────
 * Con el DJ, la siguiente canción entra mientras la actual se va (suenan las dos a la vez) y
 * cada canción se corta donde diga el DJ. La playlist nativa es el plato principal: tiene la
 * notificación, la pantalla de bloqueo y el ecualizador. Un segundo reproductor hace de otro
 * plato y se turnan. Mientras suena el segundo, la playlist sigue con la misma canción en
 * silencio, así la notificación y sus botones siguen funcionando.
 * Todo avanza con los eventos de los reproductores y no con temporizadores, porque con la
 * pantalla apagada Android no ejecuta los temporizadores de la app.
 */

/** Dónde entra la canción, dónde empieza a mezclarse con la siguiente y cuánto dura esa mezcla (segundos). */
export type MixCue = { cueIn: number; cueOut: number; fade: number };
type Deck = 'main' | 'deck';

const QUICK_MIX = 2.5;
/** Lo máximo que se espera a que cargue la canción que entra. */
const MAX_ENTRY_MS = 6000;
let mixPlan: ((trackId: string, duration: number) => MixCue) | null = null;
let deck: AudioPlayer | null = null;
let deckVolume = 0;
let deckLastPos = -1;
let deckLastMove = 0;
let deckWaitSince = 0;
/** Plato que suena con la canción actual cuando no hay mezcla en curso. */
let live: Deck = 'main';
let mixFade: { from: Deck; to: Deck; secs: number; elapsed: number; last: number; since: number; entered: boolean } | null = null;
/** Corte de la canción actual. */
let liveCue: MixCue | null = null;
let liveCueId = '';

/** Para la interfaz: hay una mezcla en curso. */
export const useMix = create<{ mixing: boolean; quick: boolean }>(() => ({ mixing: false, quick: false }));

/** Enciende (con el plan de cortes del DJ) o apaga la mezcla de dos platos. */
export function setMixPlan(plan: ((trackId: string, duration: number) => MixCue) | null) {
  mixPlan = plan;
  liveCue = null;
  liveCueId = '';
  if (plan) {
    mixVolumes();
    return;
  }
  settleMix(true);
  if (deck) {
    try {
      deck.remove();
    } catch {}
    deck = null;
  }
  const s = usePlayer.getState();
  applyVolume(volumeFor(s.position, s.duration));
}

function newDeck(src: { uri: string } | null): AudioPlayer {
  const d = createAudioPlayer(src, { updateInterval: 250 });
  d.addListener('playbackStatusUpdate', (st) => onDeckStatus(d, st));
  return d;
}

/** Segundo plato que ya se conectó al servicio de música / que ya no recibe botones. */
let boundDeck: AudioPlayer | null = null;
let mutedDeck: AudioPlayer | null = null;
let muting = false;

/**
 * Cada reproductor de expo-audio se presenta ante Android como un reproductor con botones, y los de
 * audífonos o Bluetooth se los lleva el último que empezó a sonar. Si es el segundo plato, "siguiente"
 * y "pausa" no hacen nada. La única forma de quitárselos es darle un instante la notificación y
 * devolvérsela a la playlist. Se hace una vez, con la app a la vista (en segundo plano Android no deja).
 */
async function muteDeckButtons() {
  const ready = () => !!pl && !!mixPlan && lockScreenOn && AppState.currentState === 'active' && !!currentTrack();
  if (Platform.OS !== 'android' || muting || !ready() || (deck && deck === mutedDeck)) return;
  muting = true;
  try {
    const d = (deck ??= newDeck(null));
    if (boundDeck !== d) {
      boundDeck = d;
      // Sólo para que se conecte al servicio, que tarda un momento
      d.setActiveForLockScreen(true, metadata(currentTrack()!), LOCK_OPTIONS);
      d.clearLockScreenControls();
      await new Promise((r) => setTimeout(r, 1500));
      if (d !== deck || !ready()) return;
    }
    const t = currentTrack()!;
    d.setActiveForLockScreen(true, metadata(t), LOCK_OPTIONS);
    pl!.setActiveForLockScreen(true, metadata(t), LOCK_OPTIONS);
    sessionSize = usePlayer.getState().queue.length;
    mutedDeck = d;
  } catch {
  } finally {
    muting = false;
  }
}

/* Con el segundo plato sonando, la playlist va en silencio con la misma canción: si desde la
 * notificación o los audífonos la adelantan o la devuelven al comienzo, el plato la sigue. */
let mainPos = -1;
let mainAt = 0;
let ownSeekUntil = 0;

/** La app va a mover la playlist por su cuenta: eso no cuenta como un salto de afuera. */
function ownSeek() {
  ownSeekUntil = Date.now() + 2500;
}

function followSeek(pos: number) {
  const now = Date.now();
  const prev = mainPos;
  const most = prev + ((now - mainAt) / 1000) * (usePlayer.getState().rate || 1);
  mainPos = pos;
  mainAt = now;
  if (live !== 'deck' || mixFade || !deck || prev < 0 || now < ownSeekUntil || now < quietUntil) return;
  if (pos < prev - 3 || pos > most + 4) {
    deckLastMove = now;
    deck.seekTo(pos).catch(() => {});
    if (liveCue) liveCue = { ...liveCue, cueOut: Math.max(liveCue.cueOut, pos + 20) };
  }
}

/** Plato que lleva la canción que muestra la app. */
function cur(): Deck {
  return mixFade ? mixFade.to : live;
}

function deckInUse() {
  return !!deck && (live === 'deck' || !!mixFade);
}

function pauseDeck() {
  try {
    deck?.pause();
  } catch {}
}

function setDeckVolume(v: number) {
  if (!deck || v === deckVolume) return;
  deckVolume = v;
  try {
    deck.volume = v;
  } catch {}
}

function setVol(d: Deck, v: number) {
  if (d === 'main') applyVolume(v);
  else setDeckVolume(v);
}

/** Volumen máximo de ahora: baja cuando habla el DJ y al final del temporizador. */
function baseVolume(): number {
  let v = duck;
  const endsAt = useSleep.getState().endsAt;
  if (endsAt) v = Math.min(v, clamp01((endsAt - Date.now()) / (SLEEP_FADE_SECS * 1000)));
  return v;
}

const step = (v: number) => Math.round(v * 50) / 50;

/** El ecualizador va con el plato que más se oye: a mitad de la mezcla pasa al que entra. */
function moveEqToLive() {
  const d = mixFade ? (mixFade.elapsed >= mixFade.secs * 500 ? mixFade.to : mixFade.from) : live;
  const p = d === 'main' ? pl : deck;
  if (p) followEq(p);
}

function mixVolumes() {
  const base = baseVolume();
  moveEqToLive();
  if (mixFade) {
    const p = clamp01(mixFade.elapsed / (mixFade.secs * 1000));
    // Curvas de potencia constante: el volumen total no se cae a la mitad de la mezcla
    setVol(mixFade.to, step(Math.sin((p * Math.PI) / 2) * base));
    setVol(mixFade.from, step(Math.cos((p * Math.PI) / 2) * base));
  } else {
    setVol(live, step(base));
    setVol(live === 'main' ? 'deck' : 'main', 0);
  }
}

/** Como mixVolumes, pero aplicando todo de nuevo (después de cambiar de canción). */
function remix() {
  currentVolume = -1;
  deckVolume = -1;
  mixVolumes();
}

/** Avanza la mezcla en curso. Se llama con cada evento de los reproductores mientras suenan. */
function mixTick() {
  if (mixFade) {
    const now = Date.now();
    const dt = Math.min(600, Math.max(0, now - mixFade.last));
    mixFade.last = now;
    // La actual no empieza a bajar hasta que la nueva suene de verdad: si tarda en cargar, no queda un hueco
    if (!mixFade.entered) {
      mixFade.entered = !!(mixFade.to === 'main' ? pl : deck)?.playing || now - mixFade.since > MAX_ENTRY_MS;
      if (!mixFade.entered) {
        mixVolumes();
        return;
      }
    }
    mixFade.elapsed += dt * (usePlayer.getState().rate || 1);
    if (mixFade.elapsed >= mixFade.secs * 1000) {
      finishFade();
      return;
    }
  }
  mixVolumes();
}

function nextIndexOf(s: { index: number; queue: string[]; repeat: RepeatMode }) {
  if (s.index + 1 < s.queue.length) return s.index + 1;
  return s.repeat === 'all' && s.queue.length > 1 ? 0 : -1;
}

function cueFor(id: string, duration: number, pos: number): MixCue | null {
  if (!mixPlan) return null;
  if (liveCueId !== id || !liveCue) {
    const c = mixPlan(id, duration);
    // Si la canción ya iba más allá del corte (p. ej. al volver a abrir la app), se deja sonar un rato
    liveCue = pos > c.cueOut - 5 ? { ...c, cueOut: pos + 20 } : c;
    liveCueId = id;
  }
  return liveCue;
}

/** Si la canción actual llegó a su punto de corte, empieza la mezcla con la siguiente. */
function maybeStartMix(pos: number, duration: number) {
  if (!mixPlan || mixFade || Date.now() < quietUntil) return;
  const s = usePlayer.getState();
  if (s.repeat === 'one' || useSleep.getState().endOfTrack) return;
  const id = s.queue[s.index];
  const cue = id ? cueFor(id, duration, pos) : null;
  if (!cue) return;
  const out = duration > 0 ? Math.min(cue.cueOut, duration - cue.fade - 0.5) : cue.cueOut;
  if (pos >= out) startMix(cue.fade);
}

/** Hace entrar la siguiente canción por el otro plato. Devuelve false si no hay siguiente. */
function startMix(secs: number): boolean {
  if (!pl || !mixPlan) return false;
  const s = usePlayer.getState();
  const ni = nextIndexOf(s);
  const t = ni >= 0 ? getTrack(s.queue[ni]) : undefined;
  if (!t) return false;
  const cue = mixPlan(t.id, t.duration);
  const to: Deck = live === 'main' ? 'deck' : 'main';
  if (to === 'deck') {
    if (deck) deck.replace(source(t));
    else deck = newDeck(source(t));
    deckVolume = -1;
    setDeckVolume(0);
    try {
      deck.playbackRate = s.rate;
    } catch {}
    if (cue.cueIn > 0) deck.seekTo(cue.cueIn).catch(() => {});
    deck.play();
    deckLastPos = -1;
    deckLastMove = Date.now();
    deckWaitSince = 0;
  } else {
    quiet();
    pl.skipTo(ni);
    forceVolume(0);
    if (cue.cueIn > 0) pl.seekTo(cue.cueIn).catch(() => {});
    if (!pl.playing) pl.play();
  }
  mixFade = { from: live, to, secs: Math.max(0.5, secs), elapsed: 0, last: Date.now(), since: Date.now(), entered: false };
  liveCue = cue;
  liveCueId = t.id;
  useMix.setState({ mixing: true, quick: secs <= QUICK_MIX });
  s.set({ index: ni, position: cue.cueIn, duration: t.duration || 0 });
  onTrackStarted();
  mixVolumes();
  return true;
}

/** Termina la mezcla: el plato que entró queda solo. */
function finishFade() {
  const f = mixFade;
  if (!f) return;
  mixFade = null;
  live = f.to;
  useMix.setState({ mixing: false });
  if (f.from === 'main') {
    // La playlist sigue, en silencio, con la canción que ahora suena en el segundo plato
    if (pl) {
      quiet();
      ownSeek();
      pl.skipTo(usePlayer.getState().index);
      forceVolume(0);
      const pos = deck?.currentTime ?? 0;
      if (pos > 3) pl.seekTo(pos - 2).catch(() => {});
      updateLockScreen();
    }
  } else {
    pauseDeck();
    setDeckVolume(0);
  }
  mixVolumes();
}

/** Calla el segundo plato y deja sólo la playlist (sin tocar su posición). */
function stopDeck() {
  mixFade = null;
  live = 'main';
  if (useMix.getState().mixing) useMix.setState({ mixing: false });
  if (deck) {
    pauseDeck();
    setDeckVolume(0);
  }
  moveEqToLive();
}

/**
 * Antes de que el usuario cambie algo (otra canción, el orden, quitar de la cola…): termina de
 * golpe cualquier mezcla y deja sonando sólo la playlist, en el mismo punto si `keepPosition`.
 */
function settleMix(keepPosition: boolean) {
  if (!deck && !mixFade && live === 'main') return;
  if (mixFade) finishFade();
  if (live === 'deck') {
    const pos = deck?.currentTime ?? 0;
    stopDeck();
    if (keepPosition) pl?.seekTo(pos).catch(() => {});
  }
  if (mixPlan) mixVolumes();
}

/** El segundo plato sigue a la playlist cuando la pausan o reanudan desde afuera (notificación, audífonos…). */
function syncDeck(playing: boolean, buffering: boolean) {
  if (!deckInUse() || Date.now() < quietUntil) return;
  const d = deck!;
  if (!playing) {
    if (!buffering && d.playing) pauseDeck();
    deckWaitSince = 0;
    deckLastMove = Date.now();
    return;
  }
  if (!d.playing) {
    const ended = d.duration > 0 && d.currentTime >= d.duration - 0.5;
    if (ended && live === 'deck' && !mixFade) return;
    // Si el segundo plato no arranca (archivo dañado, etc.), la canción sigue por la playlist
    if (!deckWaitSince) deckWaitSince = Date.now();
    else if (Date.now() - deckWaitSince > 8000) {
      deckFailed();
      return;
    }
    deckLastMove = Date.now(); // viene de una pausa: todavía no se ha movido
    d.play();
    return;
  }
  deckWaitSince = 0;
  if (Date.now() - deckLastMove > 6000) deckFailed();
}

function deckFailed() {
  const s = usePlayer.getState();
  const inMix = !!mixFade;
  stopDeck();
  if (!pl) return;
  quiet();
  // Fuera de una mezcla, la playlist ya va por la misma canción (en silencio): sigue donde iba
  if (inMix || pl.currentIndex !== s.index) pl.skipTo(s.index);
  if (!pl.playing) pl.play();
  remix();
}

function onDeckStatus(d: AudioPlayer, st: AudioStatus) {
  if (d !== deck || !mixPlan || !(live === 'deck' || mixFade)) return;
  if ((st as AudioStatus & { error?: string | null }).error) {
    deckFailed();
    return;
  }
  if (st.currentTime !== deckLastPos) {
    deckLastPos = st.currentTime;
    deckLastMove = Date.now();
  }
  if (st.playing) mixTick();
  if (cur() === 'deck') {
    const p = usePlayer.getState();
    p.set({ position: st.currentTime, duration: st.duration || p.duration });
    if (st.playing && !mixFade) maybeStartMix(st.currentTime, st.duration);
  }
  if (st.didJustFinish && live === 'deck' && !mixFade) deckFinished();
}

/** La canción del segundo plato terminó sin mezclarse (no había siguiente o hay temporizador). */
function deckFinished() {
  const s = usePlayer.getState();
  if (s.repeat === 'one' && deck) {
    deck.seekTo(0).catch(() => {});
    deck.play();
    return;
  }
  const sleepNow = useSleep.getState().endOfTrack;
  if (!sleepNow && startMix(1)) return;
  stopDeck();
  if (!pl) return;
  const ni = nextIndexOf(s);
  quiet();
  pl.pause();
  if (ni >= 0) {
    pl.skipTo(ni);
    pl.seekTo(0).catch(() => {});
    s.set({ index: ni, position: 0, playing: false });
  } else {
    s.set({ playing: false });
  }
  if (sleepNow) {
    cancelSleep();
    showToast('Temporizador: música pausada');
  }
  remix();
}

/** Descarta la playlist nativa y crea otra con la misma cola, empezando en `index`. */
function rebuild(index: number, autoplay: boolean) {
  stopDeck();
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
  quiet();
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
  logError('error', `No se pudo reproducir «${failed?.filename ?? 'una canción'}»`, message);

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
  if (mixPlan) {
    mixVolumes();
    return;
  }
  const s = usePlayer.getState();
  applyVolume(volumeFor(s.position, s.duration));
}

const LOCK_OPTIONS = { showNextTrack: true, showPreviousTrack: true };

/**
 * Se llama después de agregar canciones a la playlist nativa y ANTES de saltar a una de ellas.
 * expo-audio 58 no le avisa a la notificación cuando la cola crece; si luego suena una canción que
 * ella no conoce, Android cierra la app ("Invalid PlayerInfo update"). Volver a activarla crea la
 * sesión de nuevo, con la cola al día.
 */
function growSession() {
  if (!pl || !lockScreenOn || Platform.OS === 'web') return;
  const size = usePlayer.getState().queue.length;
  const t = currentTrack();
  if (!t || size <= sessionSize) return;
  try {
    pl.setActiveForLockScreen(true, metadata(t), LOCK_OPTIONS);
    sessionSize = size;
  } catch {}
}

function updateLockScreen() {
  const t = currentTrack();
  if (!pl || !t || Platform.OS === 'web') return;
  const wanted = useUser.getState().settings.lockScreenControls;
  try {
    if (wanted) {
      if (!lockScreenOn) {
        pl.setActiveForLockScreen(true, metadata(t), LOCK_OPTIONS);
        lockScreenOn = true;
        sessionSize = usePlayer.getState().queue.length;
      } else {
        pl.updateLockScreenMetadata(metadata(t));
      }
      if (mixPlan) muteDeckButtons();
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
  settleMix(false);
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
  growSession();
  quiet(); // cargar una lista larga puede tardar más que el primer silencio
  pl.skipTo(index);
  pl.play();
  onTrackStarted();
  if (mixPlan) remix();
}

export function shufflePlay(tracks: Track[]) {
  playTracks(tracks, 0, { shuffle: true });
}

export function togglePlay() {
  if (!pl) return;
  const s = usePlayer.getState();
  if (healIfBroken(s.index, true)) return;
  if (pl.playing) {
    pl.pause();
    pauseDeck();
  } else if (s.index >= 0) {
    pl.play();
    if (deckInUse()) {
      deckLastMove = Date.now();
      deck!.play();
    }
    if (!lockScreenOn) updateLockScreen();
  }
}

export function next() {
  if (!pl) return;
  // Con el DJ, "siguiente" es una mezcla rápida
  if (mixPlan && !broken) {
    if (mixFade) finishFade();
    if (startMix(QUICK_MIX)) return;
  }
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
  settleMix(false);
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
  settleMix(false);
  consecutiveFailures = 0;
  if (healIfBroken(index, true)) return;
  quiet();
  pl.skipTo(index);
  usePlayer.getState().set({ index, position: 0 });
  if (!pl.playing) pl.play();
  onTrackStarted();
  if (mixPlan) remix();
}

export function seek(seconds: number) {
  usePlayer.getState().set({ position: seconds });
  if (mixPlan) {
    if (mixFade) finishFade();
    // Si adelantas hasta cerca del corte, el DJ espera un poco más antes de mezclar
    if (liveCue) liveCue = { ...liveCue, cueOut: Math.max(liveCue.cueOut, seconds + 20) };
    if (live === 'deck' && deck) {
      ownSeek();
      deck.seekTo(seconds).catch(() => {});
      pl?.seekTo(Math.max(0, seconds - 2)).catch(() => {});
      return;
    }
  }
  pl?.seekTo(seconds).catch(() => {});
}

/* ───────── Velocidad ───────── */

export const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function applyRate(rate: number) {
  if (!pl) return;
  try {
    pl.playbackRate = rate;
  } catch {}
  try {
    if (deck) deck.playbackRate = rate;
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
  settleMix(true);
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
  growSession();
  quiet();
}

export function playNext(trackId: string) {
  const t = getTrack(trackId);
  const s = usePlayer.getState();
  if (!t || !pl) return;
  if (s.index < 0) {
    playTracks([t]);
    return;
  }
  if (mixFade) finishFade();
  quiet();
  pl.insert(source(t), s.index + 1);
  const queue = [...s.queue];
  queue.splice(s.index + 1, 0, trackId);
  s.set({ queue, baseQueue: s.baseQueue.includes(trackId) ? s.baseQueue : [...s.baseQueue, trackId] });
  growSession();
}

/** Agrega una o varias canciones al final de la cola. */
export function addToQueue(...trackIds: string[]) {
  const tracks = trackIds.map(getTrack).filter(Boolean) as Track[];
  const s = usePlayer.getState();
  if (!tracks.length || !pl) return;
  if (s.index < 0) {
    playTracks(tracks, 0, { shuffle: false });
    return;
  }
  for (const t of tracks) pl.add(source(t));
  const ids = tracks.map((t) => t.id);
  s.set({ queue: [...s.queue, ...ids], baseQueue: [...s.baseQueue, ...ids] });
  growSession();
}

export function removeFromQueue(index: number) {
  if (mixFade) finishFade();
  const s = usePlayer.getState();
  if (!pl || index === s.index || index < 0 || index >= s.queue.length) return;
  quiet();
  pl.remove(index);
  const queue = s.queue.filter((_, i) => i !== index);
  s.set({ queue, index: index < s.index ? s.index - 1 : s.index });
}

/** Quita una canción (borrada del teléfono) de la cola sin cortar la música si no es la actual. */
export function dropFromQueue(trackId: string) {
  settleMix(true);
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
