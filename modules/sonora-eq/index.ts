import { requireOptionalNativeModule } from 'expo';

export type EqInfo = {
  available: boolean;
  bands?: number[]; // frecuencia central de cada banda (Hz)
  minLevel?: number; // milibelios
  maxLevel?: number;
  bass?: boolean;
  reason?: string; // por qué no se pudo conectar (para diagnóstico)
};

export type SpeechEvent = { id: string; state: 'start' | 'done' | 'stopped' | 'error' };

type Native = {
  attach(player: object): Promise<EqInfo>;
  apply(enabled: boolean, levels: number[], bassStrength: number): void;
  detach(): void;
  /* Desde el APK 12 (en los anteriores no existen): */
  share?(player: object): Promise<boolean>;
  speak?(id: string, text: string, rate: number, pitch: number): Promise<boolean>;
  stopSpeaking?(): Promise<void>;
  addListener?(event: 'onSpeech', cb: (e: SpeechEvent) => void): { remove(): void };
};

/** null en web o si el módulo nativo no está en la app instalada. */
export const SonoraEq = requireOptionalNativeModule<Native>('SonoraEq');
