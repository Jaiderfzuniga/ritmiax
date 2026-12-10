import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { useUser } from '../lib/store';
import { WALLPAPERS } from '../lib/themes';
import { MotionBackground } from './MotionBackground';

/** Mezcla un color #rrggbb con blanco (para la versión clara de los fondos). */
function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Fondo de toda la app: imagen o degradado, difuminado y oscurecido (o aclarado en modo claro). */
export function Background({ light }: { light: boolean }) {
  const theme = useUser((s) => s.theme);
  const wp = WALLPAPERS.find((w) => w.id === theme.wallpaper) ?? WALLPAPERS[0];
  const colors = (light ? wp.colors.map((c) => lighten(c, 0.84)) : wp.colors) as [string, string, ...string[]];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {theme.wallpaper === 'custom' && theme.customWallpaper ? (
        <Image
          source={{ uri: theme.customWallpaper }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={theme.blur}
        />
      ) : (
        <LinearGradient
          colors={colors}
          locations={colors.map((_, i) => i / (colors.length - 1)) as [number, number, ...number[]]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: light ? `rgba(250,249,253,${0.25 + theme.dim * 0.6})` : `rgba(4,6,14,${theme.dim})` },
        ]}
      />
      <MotionBackground kind={theme.motion} colors={[theme.accent, '#21d4a8', '#8a5cff']} accent={theme.accent} light={light} />
      <LinearGradient
        colors={light ? ['rgba(255,255,255,0.35)', 'transparent', 'rgba(255,255,255,0.55)'] : ['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.55)']}
        locations={[0, 0.3, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
