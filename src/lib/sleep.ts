import { create } from 'zustand';

/** Temporizador de apagado: pausa la música a una hora o al terminar la canción. */
type SleepState = {
  /** Momento (ms) en que se pausa. null = sin temporizador por tiempo. */
  endsAt: number | null;
  /** Pausar cuando termine la canción actual. */
  endOfTrack: boolean;
};

export const useSleep = create<SleepState>(() => ({ endsAt: null, endOfTrack: false }));

export const SLEEP_OPTIONS = [15, 30, 45, 60, 90, 120];

/** Últimos segundos en los que el volumen baja poco a poco antes de pausar. */
export const SLEEP_FADE_SECS = 15;

export function setSleepTimer(minutes: number) {
  useSleep.setState({ endsAt: Date.now() + minutes * 60_000, endOfTrack: false });
}
export function setSleepEndOfTrack() {
  useSleep.setState({ endsAt: null, endOfTrack: true });
}
export function cancelSleep() {
  useSleep.setState({ endsAt: null, endOfTrack: false });
}
export function sleepActive(s: SleepState = useSleep.getState()) {
  return s.endsAt !== null || s.endOfTrack;
}

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
