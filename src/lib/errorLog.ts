import { APK_LABEL } from '../../modules/sonora-eq';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { AppState, Platform, Share } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { formatTime } from './format';
import { getTrack, usePlayer } from './store';
import { versionLabel } from './updates';

/**
 * Registro de errores: anota en el teléfono lo que falla (errores de la app, canciones que no
 * se pudieron reproducir, la voz del DJ, cierres inesperados…). Nada se envía solo: el usuario
 * lo comparte si quiere, con el botón de la pantalla "Registro de errores".
 */

export type LogLevel = 'crash' | 'error' | 'warn';
export type LogEntry = { at: number; level: LogLevel; msg: string; detail?: string; count: number };

const MAX = 150;

type LogState = { entries: LogEntry[]; clear: () => void };

export const useErrorLog = create<LogState>()(
  persist(
    (set) => ({
      entries: [],
      clear: () => set({ entries: [] }),
    }),
    {
      name: 'errors-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ entries: s.entries }),
      // Lo anotado antes de terminar de cargar no se pierde
      merge: (p, c) => ({ ...c, entries: [...((p as Partial<LogState>)?.entries ?? []), ...c.entries].slice(-MAX) }),
    },
  ),
);

/** Anota algo. Si se repite lo mismo seguido, solo suma la cuenta. */
export function logError(level: LogLevel, msg: string, detail?: string) {
  const m = msg.slice(0, 300);
  const d = detail ? detail.slice(0, 2000) : undefined;
  const now = Date.now();
  useErrorLog.setState((s) => {
    const last = s.entries[s.entries.length - 1];
    if (last && last.msg === m && last.level === level && now - last.at < 10 * 60_000) {
      const entries = s.entries.slice(0, -1);
      entries.push({ ...last, at: now, count: last.count + 1, detail: d ?? last.detail });
      return { entries };
    }
    return { entries: [...s.entries, { at: now, level, msg: m, detail: d, count: 1 }].slice(-MAX) };
  });
}

function describe(e: unknown): { msg: string; stack?: string } {
  if (e instanceof Error) return { msg: `${e.name}: ${e.message}`, stack: e.stack };
  if (typeof e === 'string') return { msg: e };
  try {
    return { msg: JSON.stringify(e) };
  } catch {
    return { msg: String(e) };
  }
}

/* ───────── Captura ───────── */

let installed = false;
let insideConsole = false;

export function initErrorLog() {
  if (installed) return;
  installed = true;

  // Errores de JavaScript que nadie atrapó (los fatales cierran la app: se anotan antes)
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (EU?.getGlobalHandler) {
    const prev = EU.getGlobalHandler();
    EU.setGlobalHandler((error, isFatal) => {
      try {
        const { msg, stack } = describe(error);
        logError(isFatal ? 'crash' : 'error', isFatal ? `La app se cerró: ${msg}` : msg, stack);
      } catch {}
      // Un momento para que se alcance a guardar antes de que la app se cierre
      if (isFatal) setTimeout(() => prev?.(error, isFatal), 600);
      else prev?.(error, isFatal);
    });
  }

  // Promesas que fallaron sin que nadie las atrapara (en la app instalada)
  const H = (globalThis as { HermesInternal?: { enablePromiseRejectionTracker?(o: object): void } }).HermesInternal;
  if (!__DEV__ && H?.enablePromiseRejectionTracker) {
    try {
      H.enablePromiseRejectionTracker({
        allRejections: true,
        onUnhandled: (_id: number, err: unknown) => {
          const { msg, stack } = describe(err);
          logError('error', `Tarea sin terminar: ${msg}`, stack);
        },
        onHandled: () => {},
      });
    } catch {}
  }

  // console.error de la app instalada (en desarrollo solo lo marcado con [Ritmiax])
  const original = console.error;
  console.error = (...args: unknown[]) => {
    original(...args);
    if (insideConsole) return;
    const text = args.map((a) => (typeof a === 'string' ? a : describe(a).msg)).join(' ');
    if (__DEV__ && !text.includes('[Ritmiax]')) return;
    insideConsole = true;
    try {
      const err = args.find((a) => a instanceof Error) as Error | undefined;
      logError('error', text, err?.stack);
    } finally {
      insideConsole = false;
    }
  };

  if (Platform.OS !== 'web') watchForCrashes();
}

/* ───────── Cierres inesperados ─────────
 * Un cierre nativo (por ejemplo, del reproductor) no deja que JavaScript anote nada.
 * Por eso se guarda cada tanto "sigo viva y esto está sonando"; si al abrir la app la última
 * nota decía que sonaba música, la app se cerró sin que la pausaras.
 */

const ALIVE = 'alive-v1';
type Alive = { at: number; playing: boolean; title?: string; index: number; queue: number; pos: number; version: string };

function beat() {
  const p = usePlayer.getState();
  const t = getTrack(p.queue[p.index]);
  const a: Alive = {
    at: Date.now(),
    playing: p.playing,
    title: t ? `${t.title} — ${t.artist}` : undefined,
    index: p.index,
    queue: p.queue.length,
    pos: Math.round(p.position),
    version: versionLabel(),
  };
  AsyncStorage.setItem(ALIVE, JSON.stringify(a)).catch(() => {});
}

async function watchForCrashes() {
  try {
    const raw = await AsyncStorage.getItem(ALIVE);
    const prev = raw ? (JSON.parse(raw) as Alive) : null;
    if (prev?.playing && Date.now() - prev.at < 24 * 3600_000) {
      const when = new Date(prev.at);
      // Si al volver a abrir llegó una actualización nueva, lo más seguro es que la cerraran para recibirla
      const updated = prev.version !== versionLabel();
      logError(
        updated ? 'warn' : 'crash',
        updated ? 'La app se cerró mientras sonaba música (y abrió con una actualización)' : 'La app se cerró mientras sonaba música',
        [
          `Última señal: ${when.getDate()}/${when.getMonth() + 1} ${when.getHours()}:${String(when.getMinutes()).padStart(2, '0')}`,
          prev.title ? `Sonaba: ${prev.title}` : '',
          `Posición en la cola: ${prev.index + 1} de ${prev.queue} · minuto ${formatTime(prev.pos)}`,
          `Versión: ${prev.version}`,
          updated
            ? 'Si la cerraste tú para actualizar, no fue un error.'
            : 'Si no la cerraste tú ni apagaste el teléfono, fue un cierre inesperado.',
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }
  } catch {}
  beat();
  // Mientras suena, cada 15 s (en pausa no hace falta: la última nota ya dice que estaba en pausa)
  setInterval(() => {
    if (usePlayer.getState().playing) beat();
  }, 15_000);
  // Al pausar o cambiar de canción se anota enseguida (una pausa no es un cierre)
  usePlayer.subscribe((s, p) => {
    if (s.playing !== p.playing || s.index !== p.index) beat();
  });
  AppState.addEventListener('change', beat);
}

/* ───────── Compartir ───────── */

function stamp(ms: number) {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const LEVEL: Record<LogLevel, string> = { crash: 'CIERRE', error: 'ERROR', warn: 'AVISO' };

export function errorReport(): string {
  const c = (Platform.constants ?? {}) as { Model?: string; Manufacturer?: string; Release?: string };
  const device = Platform.OS === 'android' ? `${c.Manufacturer ?? ''} ${c.Model ?? ''} · Android ${c.Release ?? Platform.Version}`.trim() : Platform.OS;
  const entries = useErrorLog.getState().entries.slice(-80).reverse();
  const head = [
    'Registro de errores de Ritmiax',
    `Versión ${Constants.expoConfig?.version ?? '?'} · ${versionLabel()} · ${APK_LABEL}`,
    `Teléfono: ${device}`,
    `Creado: ${stamp(Date.now())}`,
    '',
  ];
  const body = entries.length
    ? entries.map(
        (e) =>
          `[${stamp(e.at)}] ${LEVEL[e.level]}${e.count > 1 ? ` ×${e.count}` : ''}\n${e.msg}${e.detail ? `\n${e.detail.split('\n').slice(0, 12).join('\n')}` : ''}`,
      )
    : ['Sin errores anotados.'];
  return [...head, ...body].join('\n').slice(0, 60_000);
}

/** Abre el menú de compartir del teléfono con el registro (el usuario elige a quién mandarlo). */
export async function shareErrorLog() {
  try {
    await Share.share({ message: errorReport(), title: 'Registro de errores de Ritmiax' });
  } catch {}
}
