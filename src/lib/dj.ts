import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { buildSlotMix } from './discover';
import { shuffleArray } from './format';
import { addToQueue, playTracks, refreshVolume, setDuck, setForcedFade, setPlayerHooks } from './player';
import { daySlot, getTrack, useLibrary, usePlayer, useUser } from './store';
import { UNKNOWN, type Track } from './types';

/**
 * DJ Melo Caramelo: arma una sesión continua con tus canciones (favoritas, las que más
 * escuchas, joyas olvidadas…), las une con fundidos y te habla entre canción y canción.
 */

export type DjVibe = 'melo' | 'clasicos' | 'redescubre' | 'sorpresa';
type Reason = 'fav' | 'top' | 'rediscover' | 'fresh' | 'slot' | 'random';

export const VIBES: { id: DjVibe; name: string; emoji: string; hint: string }[] = [
  { id: 'melo', name: 'Melo', emoji: '🍬', hint: 'Un poco de todo' },
  { id: 'clasicos', name: 'Tus clásicos', emoji: '🔥', hint: 'Favoritas y las que más suenan' },
  { id: 'redescubre', name: 'Redescubre', emoji: '💫', hint: 'Lo que hace rato no escuchas' },
  { id: 'sorpresa', name: 'Sorpréndeme', emoji: '🎁', hint: 'Lo que casi nunca pones' },
];

const WEIGHTS: Record<DjVibe, Partial<Record<Reason, number>>> = {
  melo: { fav: 3, top: 2.5, slot: 2, rediscover: 1.5, fresh: 1 },
  clasicos: { fav: 5, top: 5, slot: 1 },
  redescubre: { rediscover: 6, fresh: 4 },
  sorpresa: { fresh: 5, random: 5 },
};

type DjState = {
  active: boolean;
  vibe: DjVibe;
  /** Lo último que dijo el DJ (lo muestra la burbuja del reproductor). */
  line: string | null;
  lineId: number;
  /** Por qué eligió cada canción (para lo que dice). */
  reasons: Record<string, Reason>;
  voice: boolean;
  speaking: boolean;
};

export const useDj = create<DjState>(() => ({
  active: false,
  vibe: 'melo',
  line: null,
  lineId: 0,
  reasons: {},
  voice: true,
  speaking: false,
}));

const FADE_SECS = 6;
const SET_SIZE = 20;

/* ───────── Elegir canciones ───────── */

function pools(all: Track[]): Record<Reason, Track[]> {
  const u = useUser.getState();
  const byId = new Map(all.map((t) => [t.id, t]));
  const recent = new Set(u.recent.slice(0, 40));
  const fav = u.favorites.map((id) => byId.get(id)).filter(Boolean) as Track[];
  const top = Object.entries(u.playCounts)
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 60)
    .map(([id]) => byId.get(id))
    .filter(Boolean) as Track[];
  const rediscover = all.filter((t) => (u.playCounts[t.id] ?? 0) > 0 && !recent.has(t.id));
  const fresh = all.filter((t) => !(u.playCounts[t.id] ?? 0));
  const slot = buildSlotMix(daySlot(), all, 30);
  return { fav, top, rediscover, fresh, slot, random: all };
}

function pickWeighted(weights: [Reason, number][]): Reason {
  const total = weights.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of weights) {
    r -= w;
    if (r <= 0) return k;
  }
  return weights[weights.length - 1][0];
}

/** Arma un bloque de canciones para la vibra elegida, sin repetir ni poner dos seguidas del mismo artista. */
function buildSet(vibe: DjVibe, all: Track[], exclude: Set<string>, size = SET_SIZE): { tracks: Track[]; reasons: Record<string, Reason> } {
  const p = pools(all);
  const shuffled = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, shuffleArray(v)])) as Record<Reason, Track[]>;
  const weights = Object.entries(WEIGHTS[vibe]).filter(([k]) => shuffled[k as Reason].length) as [Reason, number][];
  const out: Track[] = [];
  const reasons: Record<string, Reason> = {};
  const used = new Set(exclude);
  let lastArtist = '';
  for (let tries = 0; out.length < size && tries < size * 12; tries++) {
    const reason = weights.length ? pickWeighted(weights) : 'random';
    const pool = shuffled[reason].length ? shuffled[reason] : shuffled.random;
    const t = pool.find((x) => !used.has(x.id) && (x.artist === UNKNOWN || x.artist !== lastArtist || tries > size * 8));
    if (!t) continue;
    used.add(t.id);
    out.push(t);
    reasons[t.id] = shuffled[reason].length ? reason : 'random';
    lastArtist = t.artist;
  }
  // Si la biblioteca es chica, completar con lo que falte
  for (const t of shuffleArray(all)) {
    if (out.length >= Math.min(size, all.length)) break;
    if (!used.has(t.id)) {
      used.add(t.id);
      out.push(t);
      reasons[t.id] = 'random';
    }
  }
  return { tracks: out, reasons };
}

function library(): Track[] {
  // Mismas canciones que ve el usuario (sin carpetas ocultas ni audios cortos)
  const { hiddenFolders, minDuration } = useUser.getState().settings;
  return useLibrary
    .getState()
    .tracks.filter((t) => !hiddenFolders.includes(t.folder) && (!minDuration || !t.duration || t.duration >= minDuration));
}

/* ───────── Lo que dice el DJ ───────── */

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const SLOT_NAME = ['la madrugada', 'la mañana', 'la tarde', 'la noche'];

function songRef(t: Track) {
  return t.artist && t.artist !== UNKNOWN ? `«${t.title}» de ${t.artist}` : `«${t.title}»`;
}

function lineFor(t: Track, reason: Reason | undefined): string {
  const s = songRef(t);
  const by: Record<Reason, string[]> = {
    fav: [`Esta es de tus favoritas ❤️ Suena ${s}`, `Una que te sabes de memoria: ${s} 🎤`, `Ya sé que esta te encanta… ${s} ❤️`],
    top: [`De las que más suenan en tu cel 🔥 ${s}`, `Un clásico tuyo: ${s} 🔥`, `Esta no puede faltar: ${s}`],
    rediscover: [`Hace rato no la escuchabas… ${s} 💫`, `Te traigo una joya olvidada: ${s} 💎`, `¿Te acuerdas de esta? ${s} 💫`],
    fresh: [`Una que casi nunca pones: ${s}. Dale una oportunidad 👀`, `Vamos con algo distinto: ${s} 🎲`, `Esta la tenías guardadita: ${s} 👀`],
    slot: [`Perfecta para ${SLOT_NAME[daySlot()]}: ${s} 🌙`, `Para este momento del día: ${s}`, `Seguimos con ${s} 🎶`],
    random: [`Sorpresa 🎁 ${s}`, `Ahí te va: ${s} 🎲`, `Seguimos con ${s} 🎶`],
  };
  const extra = Math.random() < 0.35 ? ` ${pick(['¡Melo caramelo! 🍬', 'Esto está melo 🍬', 'Sube el volumen 🔊', '¡Qué nivel! 🙌'])}` : '';
  return pick(by[reason ?? 'random']) + extra;
}

function introFor(vibe: DjVibe): string {
  const name = useUser.getState().settings.userName.trim();
  const hi = name ? `¡Qué más, ${name}!` : '¡Qué más, parce!';
  const v: Record<DjVibe, string> = {
    melo: 'Hoy te tengo un poquito de todo: tus favoritas, tus clásicos y alguna joya escondida.',
    clasicos: 'Arrancamos con tus clásicos: puras favoritas y las que más suenan.',
    redescubre: 'Hoy vamos a rescatar canciones que hace rato no escuchas.',
    sorpresa: 'Modo sorpresa: canciones que casi nunca pones. ¡Confía en mí!',
  };
  return `${hi} Aquí DJ Melo Caramelo en la cabina 🍬🎧 ${v[vibe]}`;
}

/* ───────── Voz ───────── */

const HAS_VOICE = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoSpeech');
/** El teléfono puede hablar (en APKs viejos el DJ solo escribe). */
export const DJ_VOICE = HAS_VOICE;

/** Quita emojis y comillas para que la voz no los lea. */
function forVoice(text: string) {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/[«»"]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function speak(text: string) {
  if (!HAS_VOICE || !useDj.getState().voice) return;
  try {
    const Speech = await import('expo-speech');
    await Speech.stop();
    const done = () => {
      useDj.setState({ speaking: false });
      setDuck(1);
      refreshVolume();
    };
    useDj.setState({ speaking: true });
    setDuck(0.25); // baja la música mientras habla, como en la radio
    refreshVolume();
    Speech.speak(forVoice(text), { language: 'es-ES', rate: 1.05, pitch: 1.05, onDone: done, onStopped: done, onError: done });
  } catch {
    useDj.setState({ speaking: false });
    setDuck(1);
  }
}

async function hush() {
  if (!HAS_VOICE) return;
  try {
    const Speech = await import('expo-speech');
    await Speech.stop();
  } catch {}
  setDuck(1);
  useDj.setState({ speaking: false });
}

function say(text: string, withVoice: boolean) {
  useDj.setState((s) => ({ line: text, lineId: s.lineId + 1 }));
  if (withVoice) speak(text);
}

/* ───────── Sesión ───────── */

let tracksSinceVoice = 0;
let skipNextLine = false;

/** Arranca (o cambia de vibra) la sesión del DJ. */
export function startDj(vibe: DjVibe = useDj.getState().vibe) {
  const all = library();
  if (!all.length) return;
  const { tracks, reasons } = buildSet(vibe, all, new Set());
  useDj.setState({ active: true, vibe, reasons });
  setForcedFade(FADE_SECS);
  skipNextLine = true; // la primera canción la presenta el saludo
  tracksSinceVoice = 0;
  playTracks(tracks, 0, { shuffle: false, source: 'dj' });
  const first = tracks[0];
  say(`${introFor(vibe)} Empezamos con ${songRef(first)}.`, true);
}

/** Pasa a la siguiente vibra de la lista. */
export function nextVibe() {
  const i = VIBES.findIndex((v) => v.id === useDj.getState().vibe);
  startDj(VIBES[(i + 1) % VIBES.length].id);
}

export function stopDj() {
  if (!useDj.getState().active) return;
  useDj.setState({ active: false, line: null });
  setForcedFade(0);
  hush();
}

export function setDjVoice(on: boolean) {
  useDj.setState({ voice: on });
  if (!on) hush();
}

setPlayerHooks({
  onQueueReplaced: (source) => {
    // Si pones otra cosa, el DJ se despide
    if (source !== 'dj') stopDj();
  },
  onTrackStarted: (id) => {
    const dj = useDj.getState();
    if (!dj.active) return;
    const t = getTrack(id);
    if (!t) return;
    if (skipNextLine) {
      skipNextLine = false;
    } else {
      tracksSinceVoice++;
      // Habla cada dos o tres canciones; en las demás solo escribe
      const talk = tracksSinceVoice >= 2 && Math.random() < 0.7;
      if (talk) tracksSinceVoice = 0;
      say(lineFor(t, dj.reasons[id]), talk);
    }
    // Cuando quedan pocas, agrega otro bloque para que la fiesta no pare
    const p = usePlayer.getState();
    if (p.queue.length - p.index <= 4) {
      const all = library();
      // No repetir lo reciente; con bibliotecas chicas se deja repetir antes
      const recent = p.queue.slice(-Math.min(60, Math.floor(all.length * 0.6)));
      const { tracks, reasons } = buildSet(dj.vibe, all, new Set(recent), 12);
      useDj.setState((s) => ({ reasons: { ...s.reasons, ...reasons } }));
      for (const x of tracks) addToQueue(x.id);
    }
  },
});
