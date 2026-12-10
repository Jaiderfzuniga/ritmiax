import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { C, themed } from '../components/ui';
import { useUser } from '../lib/store';
import { ACCENTS, WALLPAPERS } from '../lib/themes';

const CARD_W = (Dimensions.get('window').width - 16 * 2 - 12 * 2) / 3;
const BLURS = [0, 10, 18, 30];
const DIMS = [0.2, 0.45, 0.65];

export default function ThemeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useUser((s) => s.theme);
  const setTheme = useUser((s) => s.setTheme);

  const pickImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!res.canceled && res.assets[0]) setTheme({ wallpaper: 'custom', customWallpaper: res.assets[0].uri });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Aspecto de tema" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <Text style={styles.h}>Modo</Text>
        <View style={styles.options}>
          {MODES.map((m) => (
            <Option key={m.id} icon={m.icon} label={m.label} sub={m.sub} on={theme.mode === m.id} accent={theme.accent} onPress={() => setTheme({ mode: m.id })} />
          ))}
        </View>

        <Text style={styles.h}>Estilo del reproductor</Text>
        <View style={styles.options}>
          {PLAYERS.map((m) => (
            <Option key={m.id} icon={m.icon} label={m.label} sub={m.sub} on={theme.playerStyle === m.id} accent={theme.accent} onPress={() => setTheme({ playerStyle: m.id })} />
          ))}
        </View>

        <Text style={styles.h}>Fondo animado</Text>
        <View style={styles.options}>
          {MOTIONS.map((m) => (
            <Option key={m.id} icon={m.icon} label={m.label} sub={m.sub} on={theme.motion === m.id} accent={theme.accent} onPress={() => setTheme({ motion: m.id })} />
          ))}
        </View>

        <Text style={styles.h}>Color de acento</Text>
        <View style={styles.colors}>
          {ACCENTS.map((c) => {
            const on = theme.accent === c;
            return (
              <Pressable
                key={c}
                onPress={() => setTheme({ accent: c })}
                style={[styles.colorRing, on && { borderColor: c }]}
                accessibilityLabel={`Color ${c}`}
              >
                <View style={[styles.color, { backgroundColor: c }]}>
                  {on ? <Ionicons name="checkmark" size={22} color="#111" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.h}>Fondo</Text>
        <View style={styles.grid}>
          <Pressable onPress={pickImage} style={[styles.card, theme.wallpaper === 'custom' && { borderColor: theme.accent }]}>
            {theme.customWallpaper ? (
              <Image source={{ uri: theme.customWallpaper }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <LinearGradient colors={['#4b2bd1', '#1d1a6e']} style={StyleSheet.absoluteFill} />
            )}
            <View style={styles.customInner}>
              <View style={styles.customIcon}>
                <Ionicons name="image-outline" size={24} color="#fff" />
              </View>
              <Text style={styles.customTxt}>Tu imagen</Text>
            </View>
          </Pressable>
          {WALLPAPERS.map((w) => {
            const on = theme.wallpaper === w.id;
            return (
              <Pressable key={w.id} onPress={() => setTheme({ wallpaper: w.id })} style={[styles.card, on && { borderColor: theme.accent }]}>
                <LinearGradient colors={w.colors} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
                <Text style={styles.wpName}>{w.name}</Text>
                {on ? (
                  <View style={[styles.check, { backgroundColor: theme.accent }]}>
                    <Ionicons name="checkmark" size={16} color="#111" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.h}>Desenfoque de la imagen</Text>
        <Chips values={BLURS} labels={['Nada', 'Suave', 'Medio', 'Fuerte']} value={theme.blur} accent={theme.accent} onChange={(blur) => setTheme({ blur })} />
        <Text style={styles.h}>{theme.mode === 'light' ? 'Aclarar fondo' : 'Oscurecer fondo'}</Text>
        <Chips values={DIMS} labels={['Poco', 'Medio', 'Mucho']} value={theme.dim} accent={theme.accent} onChange={(dim) => setTheme({ dim })} />
      </ScrollView>
    </View>
  );
}

const MODES = [
  { id: 'dark', icon: 'moon', label: 'Oscuro', sub: 'Siempre oscuro' },
  { id: 'light', icon: 'sunny', label: 'Claro', sub: 'Siempre claro' },
  { id: 'auto', icon: 'contrast', label: 'Auto', sub: 'Claro de día, oscuro de noche' },
] as const;
const PLAYERS = [
  { id: 'vinyl', icon: 'disc', label: 'Vinilo', sub: 'Tocadiscos con brazo' },
  { id: 'cassette', icon: 'recording', label: 'Casete', sub: 'Carretes que giran' },
  { id: 'cover', icon: 'image', label: 'Portada', sub: 'Grande y con ritmo' },
] as const;
const MOTIONS = [
  { id: 'none', icon: 'remove-circle-outline', label: 'Ninguno', sub: 'Fondo quieto' },
  { id: 'aurora', icon: 'color-filter', label: 'Aurora', sub: 'Luces que flotan' },
  { id: 'stars', icon: 'sparkles', label: 'Estrellas', sub: 'Cielo que titila' },
] as const;

function Option({ icon, label, sub, on, accent, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; on: boolean; accent: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.option, on && { borderColor: accent, backgroundColor: accent + '22' }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Ionicons name={icon} size={26} color={on ? accent : C.text} />
      <Text style={[styles.optLabel, on && { color: accent }]}>{label}</Text>
      <Text style={styles.optSub} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );
}

function Chips({ values, labels, value, accent, onChange }: { values: number[]; labels: string[]; value: number; accent: string; onChange: (v: number) => void }) {
  return (
    <View style={styles.chips}>
      {values.map((v, i) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} style={[styles.chip, on && { backgroundColor: accent }]}>
            <Text style={[styles.chipTxt, on && { color: '#111', fontWeight: '700' }]}>{labels[i]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  h: { color: C.text, fontSize: 20, fontWeight: '600', paddingHorizontal: 16, marginTop: 20, marginBottom: 12 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 6 },
  colorRing: { padding: 4, borderRadius: 40, borderWidth: 2, borderColor: 'transparent' },
  color: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 12 },
  card: {
    width: CARD_W,
    height: CARD_W * 1.55,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: 'transparent',
    justifyContent: 'flex-end',
  },
  wpName: { color: '#fff', fontSize: 14, fontWeight: '600', padding: 10 },
  check: { position: 'absolute', right: 8, bottom: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  customInner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.25)' },
  customIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  customTxt: { color: '#fff', fontSize: 15, fontWeight: '600' },
  options: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  option: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 18, borderWidth: 2, borderColor: 'transparent', backgroundColor: C.card },
  optLabel: { color: C.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  optSub: { color: C.sub, fontSize: 11, textAlign: 'center', lineHeight: 14 },
  chips: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 18, height: 40, borderRadius: 20, backgroundColor: C.card, justifyContent: 'center' },
  chipTxt: { color: C.text, fontSize: 15 },
}));
