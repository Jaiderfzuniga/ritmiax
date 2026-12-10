import { requireOptionalNativeModule } from 'expo';

export type EqInfo = {
  available: boolean;
  bands?: number[]; // frecuencia central de cada banda (Hz)
  minLevel?: number; // milibelios
  maxLevel?: number;
  bass?: boolean;
  reason?: string; // por qué no se pudo conectar (para diagnóstico)
};

type Native = {
  attach(player: object): Promise<EqInfo>;
  apply(enabled: boolean, levels: number[], bassStrength: number): void;
  detach(): void;
};

/** null en web o si el módulo nativo no está en la app instalada. */
export const SonoraEq = requireOptionalNativeModule<Native>('SonoraEq');
