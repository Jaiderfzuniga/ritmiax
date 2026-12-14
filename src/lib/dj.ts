import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { SonoraEq } from '../../modules/sonora-eq';
import { buildSlotMix } from './discover';
import { shuffleArray } from './format';
import { addToQueue, type MixCue, playNext, playTracks, refreshVolume, setDuck, setMixPlan, setPlayerHooks, useMix } from './player';
import { daySlot, getTrack, useLibrary, usePlayer, useUser } from './store';
import { logError } from './errorLog';
import { showToast } from './toast';
import { UNKNOWN, type Track } from './types';

/**
 * DJ Melo Caramelo: arma una sesión continua con tus canciones (favoritas, las que más
 * escuchas, joyas olvidadas…), las mezcla como un DJ (la siguiente entra mientras la actual
 * se va, y corta cada canción donde quiera) y te habla entre canción y canción.
 */

export type DjVibe = 'melo' | 'clasicos' | 'redescubre' | 'sorpresa';
type Reason = 'fav' | 'top' | 'rediscover' | 'fresh' | 'slot' | 'random';

export const VIBES: { id: DjVibe; name: string; emoji: string; hint: string }[] = [
  { id: 'melo', name: 'Melo', emoji: '🍬', hint: 'Un poco de todo' },
  { id: 'clasicos', name: 'Tus clásicos', emoji: '🔥', hint: 'Favoritas y las que más suenan' },
  { id: 'redescubre', name: 'Redescubre', emoji: '💫', hint: 'Lo que hace rato no escuchas' },
  { id: 'sorpresa', name: 'Sorpréndeme', emoji: '🎁', hint: 'Lo que casi nunca pones' },
];

/** Cómo mezcla: cuánto deja sonar cada canción. */
export type MixStyle = 'rapida' | 'normal' | 'completa';

export const STYLES: { id: MixStyle; name: string; emoji: string; hint: string }[] = [
  { id: 'rapida', name: 'Rápida', emoji: '⚡', hint: 'Cortes de un minuto, como en fiesta' },
  { id: 'normal', name: 'Normal', emoji: '🎚️', hint: 'Corta cada canción a la mitad o un poco después' },
  { id: 'completa', name: 'Completa', emoji: '💿', hint: 'Canciones casi enteras, unidas con mezclas largas' },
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
  style: MixStyle;
};

/** Se guarda: si Android cierra la app con el DJ sonando, al volver sigue en cabina. */
export const useDj = create<DjState>()(
  persist(
    (): DjState => ({
      active: false,
      vibe: 'melo',
      line: null,
      lineId: 0,
      reasons: {},
      voice: true,
      speaking: false,
      style: 'normal',
    }),
    {
      name: 'dj-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        active: s.active,
        vibe: s.vibe,
        voice: s.voice,
        style: s.style,
        reasons: Object.fromEntries(Object.entries(s.reasons).slice(-80)),
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.active) setMixPlan(planFor);
      },
    },
  ),
);

const SET_SIZE = 20;

/* ───────── Dónde corta cada canción ───────── */

let testCut = 0;
// Sólo en desarrollo web: cortes de pocos segundos para probar las mezclas sin esperar
if (__DEV__ && Platform.OS === 'web') {
  (globalThis as { __ritmiaxDjTest?: (secs: number) => void }).__ritmiaxDjTest = (secs) => (testCut = secs);
}

/**
 * Elige dónde entra la canción y dónde empieza a mezclarse con la siguiente. Sin analizar el
 * audio no se sabe dónde está el coro, así que se corta en puntos razonables con algo de azar.
 */
function planFor(id: string, runtime: number): MixCue {
  if (testCut) return { cueIn: 2, cueOut: testCut, fade: 3 };
  const d = getTrack(id)?.duration || runtime || 0;
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  // Audios cortos o sin duración conocida: completos
  if (d < 50) return { cueIn: 0, cueOut: Math.max(0, d - 4), fade: Math.max(1, Math.min(3, d / 4)) };
  let cueIn = 0;
  let cueOut: number;
  let fade: number;
  switch (useDj.getState().style) {
    case 'rapida':
      fade = Math.random() < 0.35 ? 1.5 : 5; // a veces un corte seco
      cueIn = d > 120 ? r(12, Math.min(45, d * 0.25)) : 0;
      cueOut = cueIn + r(50, 80);
      break;
    case 'completa':
      fade = 10;
      cueOut = d - fade - r(1, 6);
      break;
    default:
      fade = Math.random() < 0.2 ? 2 : 8;
      cueIn = d > 150 ? r(0, Math.min(15, d * 0.07)) : 0;
      cueOut = d * r(0.55, 0.8);
  }
  const last = d - fade - 1;
  cueOut = Math.max(Math.min(cueOut, last), Math.min(cueIn + 30, last));
  return { cueIn: Math.round(cueIn), cueOut: Math.round(cueOut), fade };
}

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
  const mix = useMix.getState();
  const lead = !mix.mixing
    ? ''
    : mix.quick
      ? `${pick(['¡Corte! ✂️', '¡Cambio! ⚡', '¡Sin aviso! ⚡'])} `
      : Math.random() < 0.4
        ? `${pick(['Mezclando… 🎚️', 'Sin parar 🎚️', 'Seguimos en la mezcla 🎚️'])} `
        : '';
  return lead + pick(by[reason ?? 'random']) + extra;
}

/** Cuando eliges tú la canción con el DJ encendido. */
function pickedLine(t: Track): string {
  const s = songRef(t);
  return pick([`¡Buena elección! Suena ${s} 🙌`, `A pedido tuyo: ${s} 🎧`, `¡Esa me gusta! Vamos con ${s}`, `Tú mandas: ${s} 🎚️`]);
}

/** Cuando le pides una canción al DJ. */
function requestLine(t: Track): string {
  const s = songRef(t);
  return pick([
    `¡Me pidieron esta! ${s} 🎤`,
    `Llegó un pedido a la cabina: ${s} 📩`,
    `Esta va por pedido especial: ${s} 🙌`,
    `¡Pedido cumplido! Suena ${s} 🎧`,
  ]);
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

/* ───────── Voz ─────────
 * Desde el APK 12 la voz la pone el módulo propio de la app (no se apaga cuando Android cierra
 * la ventana). En APKs anteriores se usa expo-speech.
 */

const NATIVE_VOICE = !!SonoraEq?.speak;
const HAS_EXPO_VOICE = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoSpeech');
const HAS_VOICE = NATIVE_VOICE || HAS_EXPO_VOICE;
/** El teléfono puede hablar (en APKs viejos el DJ solo escribe). */
export const DJ_VOICE = HAS_VOICE;
/** Cuánto baja la música mientras habla. */
const DUCK = 0.3;

/** Quita emojis y comillas para que la voz no los lea. */
function forVoice(text: string) {
  return text
    .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/[«»"]/g, '')
    .replace(/…/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

let utterSeq = 0;
/** La frase que está diciendo (o por decir). */
let utter: { id: string; text: string; tries: number; started: boolean; path: 'native' | 'local' } | null = null;
/** Frase que se dirá en un rato (falló, o acaba de decir otra). */
let retry: { text: string; tries: number; at: number } | null = null;
/** Vigilante: si el teléfono nunca avisa que empezó o terminó de hablar, la música vuelve a su volumen. */
let speakingUntil = 0;
let lastVoiceAt = 0;
let toldNoVoice = false;

const MAX_TRIES = 3;
/** Espera antes de repetir una frase que falló (la primera vez, Google puede estar descargando la voz). */
const RETRY_MS = 5000;
/** Si en este tiempo no ha empezado a hablar, algo falló. */
const START_MS = 12000;

function endSpeech(id?: string) {
  if (id && id !== utter?.id) return;
  utter = null;
  speakingUntil = 0;
  if (useDj.getState().speaking) useDj.setState({ speaking: false });
  setDuck(1);
  refreshVolume();
}

function speechStarted(id: string) {
  if (id !== utter?.id) return;
  utter.started = true;
  toldNoVoice = false;
  speakingUntil = Date.now() + 5000 + utter.text.length * 110;
  if (utter.path === 'local' && utter.tries > 1) {
    // La voz normal falló y la descargada sí habló: se sigue con esa un rato (sin señal, por ejemplo)
    localUntil = Date.now() + LOCAL_MS;
    if (!toldLocal) {
      toldLocal = true;
      logError('warn', 'La voz normal del DJ falló; habló con la voz sin conexión', failNotes.join('\n'));
    }
  }
  failNotes = [];
}

/** La frase no sonó: se repite un rato después y, si sigue fallando, se avisa una vez. */
function speechFailed(id: string, why = 'error del motor de voz') {
  if (!utter || id !== utter.id) return;
  const { text, tries, path } = utter;
  failNotes.push(`Intento ${tries} (${path === 'native' ? 'voz normal' : `voz sin conexión ${localVoice?.id ?? 'no encontrada'}`}): ${why}`);
  if (path === 'local') localUntil = 0;
  endSpeech(id);
  if (tries < MAX_TRIES) {
    retry = { text, tries: tries + 1, at: Date.now() + RETRY_MS * tries };
  } else {
    if (!toldNoVoice) {
      const voices = esVoices.length ? `Voces en español del teléfono: ${esVoices.join(', ')}` : 'No encontré voces en español descargadas';
      logError('warn', 'La voz del DJ no respondió', [`Frase: ${text.slice(0, 120)}`, ...failNotes, voices].join('\n'));
      toldNoVoice = true;
      showToast(
        localVoice
          ? 'La voz del DJ no respondió. Si se repite, comparte el registro de errores (en Ajustes)'
          : 'La voz del DJ no respondió. Conéctate a internet un momento para que tu teléfono la descargue',
        'error',
      );
    }
    failNotes = [];
  }
}

/* ───────── Voz sin conexión ─────────
 * La voz normal (módulo propio) le pide a Google "español latino" y Google puede usar su voz
 * por internet: con mala señal se queda esperando y falla. Si eso pasa, se habla con una voz
 * ya descargada en el teléfono, elegida por nombre (las de Google terminan en "-local").
 */

let localVoice: { id: string; lang: string } | null = null;
let esVoices: string[] = [];
let voiceSearchAt = 0;
let localUntil = 0;
let toldLocal = false;
let failNotes: string[] = [];
/** Cuánto se sigue con la voz descargada después de que la normal falló. */
const LOCAL_MS = 15 * 60_000;

function regionRank(lang: string) {
  const l = lang.toLowerCase();
  return l.startsWith('es-us') ? 0 : l.startsWith('es-mx') ? 1 : l.startsWith('es-es') ? 4 : l.startsWith('es-') ? 2 : 3;
}

let voiceSearchNote = '';

/**
 * Busca una voz en español ya descargada (las de Google terminan en "-local").
 * `force` vuelve a mirar aunque haya mirado hace poco: justo después de arrancar,
 * Android a veces todavía no entrega la lista de voces.
 */
async function findLocalVoice(force = false): Promise<{ id: string; lang: string } | null> {
  if (localVoice || !HAS_EXPO_VOICE || Platform.OS === 'web') return localVoice;
  if (!force && Date.now() - voiceSearchAt < 60_000) return null;
  voiceSearchAt = Date.now();
  try {
    const Speech = await import('expo-speech');
    const all = (await Speech.getAvailableVoicesAsync()) ?? [];
    const es = all.filter((v) => v && /^es/i.test(v.language ?? '') && v.identifier && !/network/i.test(v.identifier));
    esVoices = es.map((v) => v.identifier).slice(0, 12);
    const score = (v: { identifier: string; language: string }) => (/local/i.test(v.identifier) ? 0 : 10) + regionRank(v.language);
    const best = es.sort((a, b) => score(a) - score(b))[0];
    if (best) localVoice = { id: best.identifier, lang: best.language };
    else voiceSearchNote = all.length ? `el teléfono tiene ${all.length} voces, ninguna en español descargada` : 'Android no entregó la lista de voces';
  } catch (e) {
    voiceSearchNote = `no se pudo leer la lista de voces (${errText(e)})`;
  }
  return localVoice;
}

function errText(e: unknown) {
  return String((e as Error)?.message ?? e).split('\n')[0].slice(0, 120);
}

/** Habla con la voz descargada. Devuelve false si no hay ninguna para usar. */
async function speakLocal(id: string, clean: string): Promise<boolean> {
  const Speech = await import('expo-speech');
  const v = await findLocalVoice(true);
  if (!v) return false;
  await Speech.stop();
  if (utter?.id !== id) return true;
  // Solo valores definidos: un campo vacío hace fallar a expo-speech en Android
  Speech.speak(clean, {
    language: v.lang.split('-')[0] || 'es',
    voice: v.id,
    rate: 1.02,
    pitch: 1.05,
    onStart: () => speechStarted(id),
    onDone: () => endSpeech(id),
    onStopped: () => endSpeech(id),
    onError: () => speechFailed(id, 'la voz sin conexión dio error'),
  });
  return true;
}

if (NATIVE_VOICE) {
  try {
    SonoraEq!.addListener!('onSpeech', (e) => {
      if (e.state === 'start') speechStarted(e.id);
      else if (e.state === 'error') speechFailed(e.id, 'la voz normal dio error (¿sin internet?)');
      else endSpeech(e.id);
    });
  } catch {}
}

/** Cada segundo mientras suena música. */
function voiceTick() {
  const now = Date.now();
  if (speakingUntil && now > speakingUntil) {
    if (utter && !utter.started) speechFailed(utter.id, 'no empezó a hablar en 12 segundos');
    else endSpeech();
  }
  if (retry && now >= retry.at) {
    const r = retry;
    retry = null;
    if (useDj.getState().active) speak(r.text, r.tries);
  }
}

async function speak(text: string, tries = 1) {
  retry = null;
  if (!HAS_VOICE || !useDj.getState().voice) return;
  const clean = forVoice(text);
  if (!clean) return;
  const id = `dj${++utterSeq}`;
  // Intento 1: voz normal. Intento 2: la descargada. Intento 3: la normal otra vez (por si la otra no arranca).
  // Si hace poco la normal falló y la descargada funcionó, se usa la descargada directamente.
  const local = HAS_EXPO_VOICE && Platform.OS !== 'web' && (!NATIVE_VOICE || tries === 2 || Date.now() < localUntil);
  utter = { id, text: clean, tries, started: false, path: local ? 'local' : 'native' };
  lastVoiceAt = Date.now();
  speakingUntil = lastVoiceAt + START_MS;
  useDj.setState({ speaking: true });
  setDuck(DUCK); // baja la música mientras habla, como en la radio
  refreshVolume();
  try {
    if (!local && NATIVE_VOICE) {
      const ok = await SonoraEq!.speak!(id, clean, 1.02, 1.05);
      if (!ok) speechFailed(id, 'el motor de voz no se pudo abrir');
      return;
    }
    if (Platform.OS !== 'web') {
      if (await speakLocal(id, clean)) return;
      // No hay voz descargada a mano: se prueba otra vez con la normal
      failNotes.push(`Intento ${tries}: no encontró la voz sin conexión (${voiceSearchNote || 'sin datos'})`);
      if (utter?.id !== id) return;
      utter.path = 'native';
      if (NATIVE_VOICE) {
        const ok = await SonoraEq!.speak!(id, clean, 1.02, 1.05);
        if (!ok) speechFailed(id, 'el motor de voz no se pudo abrir');
      } else {
        speechFailed(id, 'no hay voz para hablar');
      }
      return;
    }
    const Speech = await import('expo-speech');
    await Speech.stop();
    if (utter?.id !== id) return;
    Speech.speak(clean, {
      language: 'es',
      rate: 1.02,
      pitch: 1.05,
      onStart: () => speechStarted(id),
      onDone: () => endSpeech(id),
      onStopped: () => endSpeech(id),
      onError: () => speechFailed(id),
    });
  } catch {
    speechFailed(id, 'falló al pedir la frase');
  }
}

async function hush() {
  retry = null;
  utter = null;
  if (HAS_VOICE) {
    try {
      if (NATIVE_VOICE) await SonoraEq!.stopSpeaking?.();
      if (HAS_EXPO_VOICE) await (await import('expo-speech')).stop();
    } catch {}
  }
  endSpeech();
}

/** Al pasar canciones muy rápido no interrumpe cada frase: dice la de la canción en que te quedes. */
const GAP_MS = 8000;

function say(text: string, withVoice: boolean) {
  useDj.setState((s) => ({ line: text, lineId: s.lineId + 1 }));
  retry = null;
  if (!withVoice) return;
  const free = lastVoiceAt + GAP_MS;
  if (Date.now() >= free) speak(text);
  else retry = { text, tries: 1, at: free };
}

/* ───────── Sesión ───────── */

let tracksSinceVoice = 0;
let skipNextLine = false;
/** Elegiste una canción tú mismo con el DJ encendido. */
let picked = false;
let toldStay = false;

/** Canciones que le pidieron al DJ y todavía no han sonado. */
const requests = new Set<string>();

/** Arranca (o cambia de vibra) la sesión del DJ. Con `firstId` empieza por esa canción (un pedido). */
export function startDj(vibe: DjVibe = useDj.getState().vibe, firstId?: string) {
  const all = library();
  if (!all.length) return;
  const asked = firstId ? getTrack(firstId) : undefined;
  const set = buildSet(vibe, all, new Set(asked ? [asked.id] : []));
  const tracks = asked ? [asked, ...set.tracks] : set.tracks;
  const reasons = set.reasons;
  requests.clear();
  findLocalVoice(); // se busca de antemano, por si hace falta
  useDj.setState({ active: true, vibe, reasons });
  setMixPlan(planFor);
  skipNextLine = true; // la primera canción la presenta el saludo
  picked = false;
  tracksSinceVoice = 0;
  playTracks(tracks, 0, { shuffle: false, source: 'dj' });
  const first = tracks[0];
  lastVoiceAt = 0; // el saludo suena siempre
  say(asked ? `${introFor(vibe)} Y arrancamos con un pedido: ${songRef(first)} 🎤` : `${introFor(vibe)} Empezamos con ${songRef(first)}.`, true);
}

/**
 * Pídesela al DJ: la pone justo después de la que suena y la anuncia cuando entra.
 * Si el DJ está apagado, lo enciende y arranca con esa canción.
 */
export function requestSong(trackId: string) {
  const t = getTrack(trackId);
  if (!t) return;
  const dj = useDj.getState();
  if (!dj.active) {
    startDj(dj.vibe, trackId);
    showToast('El DJ entra a la cabina con tu pedido 🎤');
    return;
  }
  const p = usePlayer.getState();
  if (p.queue[p.index] === trackId) {
    showToast('¡Esa ya está sonando! 🎶');
    return;
  }
  requests.add(trackId);
  playNext(trackId);
  showToast(`Pedido recibido 🎤 «${t.title}» suena después de esta`);
}

/** Pasa a la siguiente vibra de la lista. */
export function nextVibe() {
  const i = VIBES.findIndex((v) => v.id === useDj.getState().vibe);
  startDj(VIBES[(i + 1) % VIBES.length].id);
}

export function stopDj() {
  if (!useDj.getState().active) return;
  useDj.setState({ active: false, line: null });
  requests.clear();
  setMixPlan(null);
  hush();
}

/** Cambia cómo mezcla; se nota desde la próxima canción. */
export function setDjStyle(style: MixStyle) {
  useDj.setState({ style });
}

export function setDjVoice(on: boolean) {
  useDj.setState({ voice: on });
  if (!on) hush();
}

setPlayerHooks({
  onTick: () => {
    voiceTick();
  },
  onQueueReplaced: (source) => {
    // Si pones otra canción o lista, el DJ se queda: la mezcla y la comenta
    picked = source !== 'dj' && useDj.getState().active;
    if (picked && !toldStay) {
      toldStay = true;
      showToast('El DJ sigue en la cabina 🎧 Apágalo desde el reproductor');
    }
  },
  onTrackStarted: (id) => {
    const dj = useDj.getState();
    if (!dj.active) return;
    const t = getTrack(id);
    if (!t) return;
    if (requests.has(id)) {
      requests.delete(id);
      picked = false;
      skipNextLine = false;
      tracksSinceVoice = 0;
      say(requestLine(t), true);
    } else if (picked) {
      picked = false;
      skipNextLine = false;
      tracksSinceVoice = 0;
      say(pickedLine(t), true);
    } else if (skipNextLine) {
      skipNextLine = false;
    } else {
      tracksSinceVoice++;
      // Habla en cada canción (cada dos en la mezcla rápida, que cambia muy seguido)
      const talk = tracksSinceVoice >= (dj.style === 'rapida' ? 2 : 1);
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
      addToQueue(...tracks.map((x) => x.id));
    }
  },
});
