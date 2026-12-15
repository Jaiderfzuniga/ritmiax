import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { SonoraEq, type EqInfo } from '../../modules/sonora-eq';
import { logError } from './errorLog';

/** Las 5 bandas que se muestran en pantalla (Hz). */
export const BANDS = [60, 230, 910, 3600, 14000];
export const MAX_DB = 12;

export const PRESETS: { id: string; name: string; levels: number[] }[] = [
  { id: 'normal', name: 'Normal', levels: [0, 0, 0, 0, 0] },
  { id: 'bass', name: 'Graves', levels: [6, 4, 0, 0, 0] },
  { id: 'rock', name: 'Rock', levels: [5, 2, -1, 2, 4] },
  { id: 'pop', name: 'Pop', levels: [-1, 2, 4, 2, -1] },
  { id: 'electro', name: 'Electrónica', levels: [5, 3, 0, 2, 5] },
  { id: 'reggaeton', name: 'Reguetón', levels: [6, 3, 0, 1, 2] },
  { id: 'vocal', name: 'Voces', levels: [-2, 0, 4, 3, 1] },
  { id: 'classic', name: 'Clásica', levels: [4, 2, -1, 2, 3] },
];

type EqState = {
  enabled: boolean;
  preset: string; // id de PRESETS o 'custom'
  levels: number[]; // dB por banda de BANDS
  bass: number; // 0–100
  setEnabled: (v: boolean) => void;
  choosePreset: (id: string) => void;
  setLevel: (i: number, db: number) => void;
  setBass: (v: number) => void;
  reset: () => void;
};

export const useEq = create<EqState>()(
  persist(
    (set) => ({
      enabled: false,
      preset: 'normal',
      levels: [0, 0, 0, 0, 0],
      bass: 0,
      setEnabled: (enabled) => set({ enabled }),
      choosePreset: (id) => {
        const p = PRESETS.find((x) => x.id === id);
        if (p) set({ preset: id, levels: [...p.levels], enabled: true });
      },
      setLevel: (i, db) =>
        set((s) => {
          const levels = [...s.levels];
          levels[i] = db;
          return { levels, preset: 'custom', enabled: true };
        }),
      setBass: (bass) => set({ bass, enabled: true }),
      reset: () => set({ preset: 'normal', levels: [0, 0, 0, 0, 0], bass: 0 }),
    }),
    {
      name: 'eq-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ enabled: s.enabled, preset: s.preset, levels: s.levels, bass: s.bass }),
    },
  ),
);

/** Lo que el teléfono permite (bandas reales, límites). null = aún no conectado. */
export const useEqInfo = create<{ info: EqInfo | null }>(() => ({ info: null }));

/** El ecualizador existe en esta instalación (Android con el módulo nativo). */
export const EQ_NATIVE = !!SonoraEq;

let attached: object | null = null;
let tries = 0;
let lastTry = 0;

/** Conecta el ecualizador al reproductor recién creado. */
export async function attachEq(player: object) {
  if (!SonoraEq) return;
  if (attached !== player) tries = 0;
  attached = player;
  tries += 1;
  lastTry = Date.now();
  try {
    const info = await SonoraEq.attach(player);
    if (attached !== player) return; // el reproductor ya se reemplazó
    useEqInfo.setState({ info });
    applyEq();
  } catch (e) {
    if (attached !== player) return;
    useEqInfo.setState({ info: { available: false, reason: String((e as Error)?.message ?? e) } });
    if (tries >= 3) logError('warn', 'El ecualizador no se pudo conectar', String((e as Error)?.message ?? e));
  }
}

/**
 * Android le da al reproductor su sesión de audio recién cuando empieza a sonar,
 * así que si al crearlo no se pudo conectar, se reintenta al reproducir.
 */
export function retryEq(force = false) {
  if (!SonoraEq || !attached || useEqInfo.getState().info?.available) return;
  if (!force && (tries >= 6 || Date.now() - lastTry < 2500)) return;
  attachEq(attached);
}

/** Reproductor que se está oyendo: es el que debe llevar el ecualizador. */
let target: object | null = null;

/**
 * Lleva el ecualizador al reproductor que se oye (los dos platos del DJ se turnan).
 * No se puede compartir la sesión de audio entre los dos: con el ecualizador encendido Android
 * maneja UN solo volumen por sesión, así que el plato que va en silencio se oía, o se callaban los dos.
 */
export function followEq(player: object) {
  if (target === player) return;
  target = player;
  moveEq();
}

function moveEq() {
  // Apagado no hace falta moverlo: se conecta al que suene cuando lo enciendan
  if (SonoraEq && target && attached !== target && useEq.getState().enabled) attachEq(target);
}

/** Para cada banda real del teléfono, toma el valor de la banda de pantalla más cercana. */
function deviceLevels(info: EqInfo, levels: number[]): number[] {
  return (info.bands ?? []).map((hz) => {
    let best = 0;
    let dist = Infinity;
    BANDS.forEach((b, i) => {
      const d = Math.abs(Math.log(Math.max(hz, 1)) - Math.log(b));
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    return Math.round((levels[best] ?? 0) * 100); // dB → milibelios
  });
}

export function applyEq() {
  const info = useEqInfo.getState().info;
  if (!SonoraEq || !info?.available) return;
  const s = useEq.getState();
  try {
    SonoraEq.apply(s.enabled, deviceLevels(info, s.levels), Math.round(s.bass * 10));
  } catch {}
}

useEq.subscribe(() => {
  moveEq();
  applyEq();
});
