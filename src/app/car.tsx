import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../components/Artwork';
import { useAccent } from '../components/ui';
import { startDj, stopDj, useDj } from '../lib/dj';
import { formatTime } from '../lib/format';
import { next, previous, shufflePlay, togglePlay, toggleShuffle, useCurrentTrack } from '../lib/player';
import { useLibrary, usePlayer, useUser } from '../lib/store';
import { UNKNOWN } from '../lib/types';

/**
 * Modo carro: botones gigantes y texto grande para manejar sin mirar.
 * La pantalla no se apaga y se puede cambiar de canción deslizando a los lados.
 */
export default function CarMode() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const track = useCurrentTrack();
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const shuffle = usePlayer((s) => s.shuffle);
  const djOn = useDj((s) => s.active);
  const isFav = useUser((s) => (track ? s.favorites.includes(track.id) : false));
  const toggleFavorite = useUser((s) => s.toggleFavorite);
  const clock = useClock();

  useEffect(() => {
    activateKeepAwakeAsync('car').catch(() => {});
    return () => {
      deactivateKeepAwake('car').catch(() => {});
    };
  }, []);

  // Deslizar a la izquierda = siguiente, a la derecha = anterior
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -70) next();
        else if (g.dx > 70) previous();
      },
    }),
  );

  const pct = duration > 0 ? Math.min(1, position / duration) : 0;

  return (
    <View style={styles.wrap}>
      <StatusBar style="light" />
      <LinearGradient colors={[accent + '40', '#000000', '#000000']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.inner, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          <Pressable onPress={() => router.back()} style={styles.exit} accessibilityLabel="Salir del modo carro" hitSlop={10}>
            <Ionicons name="close" size={28} color="#fff" />
            <Text style={styles.exitTxt}>Salir</Text>
          </Pressable>
          <Text style={styles.clock}>{clock}</Text>
          <View style={styles.carTag}>
            <Ionicons name="car-sport" size={20} color={accent} />
          </View>
        </View>

        {track ? (
          <>
            <View style={styles.info} {...swipe.panHandlers}>
              <Artwork uri={track.artwork} size={132} radius={20} tinted seed={track.title} />
              <Text style={styles.title} numberOfLines={2}>
                {track.title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {track.artist && track.artist !== UNKNOWN ? track.artist : 'Artista desconocido'}
              </Text>
              <View style={styles.progress}>
                <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: accent }]} />
              </View>
              <View style={styles.times}>
                <Text style={styles.time}>{formatTime(position)}</Text>
                <Text style={styles.hint}>Desliza para cambiar de canción</Text>
                <Text style={styles.time}>{formatTime(duration)}</Text>
              </View>
            </View>

            <View style={styles.controls}>
              <Big icon="play-skip-back" label="Anterior" onPress={previous} />
              <Big
                icon={playing ? 'pause' : 'play'}
                label={playing ? 'Pausar' : 'Reproducir'}
                onPress={togglePlay}
                color={accent}
                dark
                grow={1.35}
              />
              <Big icon="play-skip-forward" label="Siguiente" onPress={next} />
            </View>
            <View style={styles.row2}>
              <Small
                icon={isFav ? 'heart' : 'heart-outline'}
                label={isFav ? 'Te gusta' : 'Me gusta'}
                on={isFav}
                accent={accent}
                onPress={() => toggleFavorite(track.id)}
              />
              <Small icon="shuffle" label="Aleatorio" on={shuffle} accent={accent} onPress={toggleShuffle} />
              <Small icon="mic" label={djOn ? 'DJ encendido' : 'DJ'} on={djOn} accent={accent} onPress={() => (djOn ? stopDj() : startDj())} />
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>¿Qué escuchamos en el camino?</Text>
            <Big
              icon="shuffle"
              label="Todo en aleatorio"
              onPress={() => {
                const all = useLibrary.getState().tracks;
                if (all.length) shufflePlay(all);
              }}
              color={accent}
              dark
              wide
            />
            <Big icon="mic" label="Encender el DJ" onPress={() => startDj()} wide />
          </View>
        )}
      </View>
    </View>
  );
}

function useClock() {
  const fmt = () => {
    const d = new Date();
    const h = d.getHours() % 12 || 12;
    return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'a. m.' : 'p. m.'}`;
  };
  const [t, setT] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setT(fmt()), 10_000);
    return () => clearInterval(id);
  }, []);
  return t;
}

function Big({
  icon,
  label,
  onPress,
  color,
  dark,
  grow = 1,
  wide,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
  dark?: boolean;
  grow?: number;
  wide?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.big,
        wide ? styles.bigWide : { flex: grow },
        color ? { backgroundColor: color } : null,
        pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] },
      ]}
    >
      <Ionicons name={icon} size={wide ? 40 : 58} color={dark ? '#111' : '#fff'} />
      {wide ? <Text style={[styles.bigTxt, dark && { color: '#111' }]}>{label}</Text> : null}
    </Pressable>
  );
}

function Small({ icon, label, on, accent, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; on: boolean; accent: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.small, on && { borderColor: accent, backgroundColor: accent + '26' }, pressed && { opacity: 0.75 }]}
    >
      <Ionicons name={icon} size={30} color={on ? accent : '#fff'} />
      <Text style={[styles.smallTxt, on && { color: accent }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  inner: { flex: 1, paddingHorizontal: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  exit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  exitTxt: { color: '#fff', fontSize: 18, fontWeight: '800' },
  clock: { color: '#fff', fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  carTag: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  title: { color: '#fff', fontSize: 32, fontWeight: '900', textAlign: 'center', marginTop: 18 },
  artist: { color: 'rgba(255,255,255,0.75)', fontSize: 22, fontWeight: '600', marginTop: 6, textAlign: 'center' },
  progress: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', marginTop: 26, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  times: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  time: { color: 'rgba(255,255,255,0.8)', fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hint: { color: 'rgba(255,255,255,0.4)', fontSize: 13 },
  controls: { flexDirection: 'row', gap: 12, height: 150 },
  big: { borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.13)', alignItems: 'center', justifyContent: 'center' },
  bigWide: { alignSelf: 'stretch', height: 120, flexDirection: 'row', gap: 14 },
  bigTxt: { color: '#fff', fontSize: 22, fontWeight: '900' },
  row2: { flexDirection: 'row', gap: 12, marginTop: 12, height: 92 },
  small: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  smallTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
  empty: { flex: 1, justifyContent: 'center', gap: 16 },
  emptyTitle: { color: '#fff', fontSize: 28, fontWeight: '900', textAlign: 'center', marginBottom: 12 },
});
