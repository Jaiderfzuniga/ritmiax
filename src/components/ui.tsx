import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useUser } from '../lib/store';

type Palette = {
  text: string;
  sub: string;
  faint: string;
  card: string;
  cardStrong: string;
  line: string;
  sheet: string;
  danger: string;
  /** Fondo base de la app. */
  bg: string;
  /** Velo detrás del reproductor. */
  scrim: string;
  /** Barra del mini reproductor. */
  bar: string;
  /** Botón sólido (blanco en oscuro, casi negro en claro) y su texto. */
  solid: string;
  onSolid: string;
  ripple: string;
  /** Vidrio semitransparente (mini reproductor). */
  glass: string;
  light: boolean;
};

export const PALETTES: Record<'dark' | 'light', Palette> = {
  dark: {
    text: '#FFFFFF',
    sub: 'rgba(255,255,255,0.58)',
    faint: 'rgba(255,255,255,0.35)',
    card: 'rgba(255,255,255,0.08)',
    cardStrong: 'rgba(255,255,255,0.14)',
    line: 'rgba(255,255,255,0.10)',
    sheet: '#15161d',
    danger: '#FF5A5F',
    bg: '#05060c',
    scrim: 'rgba(0,0,0,0.35)',
    bar: '#0a0a0f',
    solid: '#FFFFFF',
    onSolid: '#111111',
    ripple: 'rgba(255,255,255,0.08)',
    glass: 'rgba(10,12,20,0.95)',
    light: false,
  },
  light: {
    text: '#15151d',
    sub: 'rgba(21,21,29,0.62)',
    faint: 'rgba(21,21,29,0.40)',
    card: 'rgba(30,20,60,0.06)',
    cardStrong: 'rgba(30,20,60,0.11)',
    line: 'rgba(30,20,60,0.10)',
    sheet: '#f7f6fb',
    danger: '#E5484D',
    bg: '#f4f2f8',
    scrim: 'rgba(255,255,255,0.35)',
    bar: '#ffffff',
    solid: '#15151d',
    onSolid: '#FFFFFF',
    ripple: 'rgba(0,0,0,0.06)',
    glass: 'rgba(255,255,255,0.97)',
    light: true,
  },
};

/** Colores actuales. Cambian de valor al pasar de modo oscuro a claro. */
export const C: Palette = { ...PALETTES.dark };
let paletteVersion = 0;
let currentMode: 'dark' | 'light' = 'dark';

export function applyPalette(mode: 'dark' | 'light') {
  if (mode === currentMode) return;
  currentMode = mode;
  Object.assign(C, PALETTES[mode]);
  paletteVersion++;
}

/**
 * Como StyleSheet.create, pero los estilos se vuelven a calcular cuando cambia el modo de color.
 * Uso: const styles = themed(() => ({ ... }));
 */
type StyleArg = Parameters<typeof StyleSheet.create>[0];
export function themed<T extends StyleArg>(make: () => T & StyleArg): Readonly<T> {
  let cache: Readonly<T> | undefined;
  let at = -1;
  return new Proxy({} as object, {
    get(_t, key) {
      if (at !== paletteVersion || !cache) {
        cache = StyleSheet.create(make());
        at = paletteVersion;
      }
      return (cache as Record<string | symbol, unknown>)[key];
    },
  }) as Readonly<T>;
}

/** Modo de color efectivo ('auto' = claro de 7:00 a 18:59). */
export function useEffectiveMode(): 'dark' | 'light' {
  const mode = useUser((s) => s.theme.mode);
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    if (mode !== 'auto') return;
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, [mode]);
  if (mode === 'auto') return hour >= 7 && hour < 19 ? 'light' : 'dark';
  return mode === 'light' ? 'light' : 'dark';
}

export function useAccent() {
  return useUser((s) => s.theme.accent);
}

export function IconButton({
  name,
  onPress,
  size = 24,
  color = C.text,
  style,
  label,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.5 }, style]}
    >
      <Ionicons name={name} size={size} color={color} />
    </Pressable>
  );
}

/** Par de botones "Aleatorio / Reproducir" de las listas. */
export function PlayBar({
  onShuffle,
  onPlay,
  variant = 'solid',
}: {
  onShuffle: () => void;
  onPlay: () => void;
  variant?: 'solid' | 'glass';
}) {
  const accent = useAccent();
  const solid = variant === 'solid';
  return (
    <View style={[styles.playBar, !solid && styles.playBarGlass]}>
      <Pressable
        onPress={onShuffle}
        style={({ pressed }) => [styles.playBtn, solid && styles.playBtnSolid, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="shuffle" size={22} color={solid ? C.onSolid : accent} />
        <Text style={[styles.playTxt, solid && { color: C.onSolid }]}>Aleatorio</Text>
      </Pressable>
      <Pressable
        onPress={onPlay}
        style={({ pressed }) => [styles.playBtn, solid && styles.playBtnSolid, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="play" size={20} color={solid ? C.onSolid : accent} />
        <Text style={[styles.playTxt, solid && { color: C.onSolid }]}>Reproducir</Text>
      </Pressable>
    </View>
  );
}

export function SectionTitle({
  children,
  right,
  style,
}: {
  children: ReactNode;
  right?: ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, style]}>{children}</Text>
      {right}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={46} color={C.faint} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
      {action}
    </View>
  );
}

export function PillButton({ label, icon, onPress }: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  const accent = useAccent();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}>
      {icon ? <Ionicons name={icon} size={20} color={accent} /> : null}
      <Text style={styles.pillTxt}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  iconBtn: { padding: 6, alignItems: 'center', justifyContent: 'center' },
  playBar: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginVertical: 8 },
  playBarGlass: { backgroundColor: C.card, borderRadius: 40, marginHorizontal: 16, paddingHorizontal: 0 },
  playBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  playBtnSolid: { backgroundColor: C.solid },
  playTxt: { color: C.text, fontSize: 17, fontWeight: '500' },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 18,
    marginBottom: 10,
  },
  section: { color: C.text, fontSize: 24, fontWeight: '700' },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 48, gap: 10 },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: '600', textAlign: 'center' },
  emptyText: { color: C.sub, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'center',
    paddingHorizontal: 24,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.card,
    marginTop: 8,
  },
  pillTxt: { color: C.text, fontSize: 16, fontWeight: '500' },
}));
