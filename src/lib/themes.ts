/** Fondos predefinidos: degradados propios (sin imágenes de terceros). */
export type Wallpaper = { id: string; name: string; colors: [string, string, ...string[]] };

export const WALLPAPERS: Wallpaper[] = [
  { id: 'neon', name: 'Neón', colors: ['#0b1e3a', '#1b5c6b', '#7a1f5c', '#0b0b1a'] },
  { id: 'aurora', name: 'Aurora', colors: ['#03121a', '#0f5e4f', '#2a8f6a', '#061a2a'] },
  { id: 'galaxia', name: 'Galaxia', colors: ['#05030f', '#2a1250', '#5c1d6e', '#0a0618'] },
  { id: 'atardecer', name: 'Atardecer', colors: ['#2b0a1f', '#8a2a2a', '#d0662b', '#1a0712'] },
  { id: 'oceano', name: 'Océano', colors: ['#020b1c', '#0b3360', '#1a6aa0', '#04101f'] },
  { id: 'bosque', name: 'Bosque', colors: ['#050f08', '#1b3d1f', '#3c6b2b', '#07130a'] },
  { id: 'grafito', name: 'Grafito', colors: ['#0d0d10', '#24242b', '#3a3a44', '#0d0d10'] },
  { id: 'cereza', name: 'Cereza', colors: ['#14030a', '#5e0a2b', '#a3194b', '#14030a'] },
];

/** Colores de acento elegibles. */
export const ACCENTS = [
  '#FF9F0A', '#FF6B3D', '#F5C518', '#A5D61A', '#2FC85A', '#1FB5A8',
  '#3B82F6', '#6C5CE7', '#B04FE0', '#FF4D8D', '#E5E5EA',
];

export const DEFAULT_ACCENT = '#FF9F0A';
export const DEFAULT_WALLPAPER = 'neon';
