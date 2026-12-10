import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LyricsView } from '../components/LyricsView';
import { hueFrom } from '../lib/format';
import { next, previous, togglePlay, useCurrentTrack } from '../lib/player';
import { usePlayer } from '../lib/store';

/** Modo karaoke: la letra grande a pantalla completa, con el color de la portada de fondo. */
export default function KaraokeScreen() {
  const insets = useSafeAreaInsets();
  const track = useCurrentTrack();
  const playing = usePlayer((s) => s.playing);

  // La pantalla no se apaga mientras cantas
  useEffect(() => {
    activateKeepAwakeAsync('karaoke').catch(() => {});
    return () => {
      deactivateKeepAwake('karaoke').catch(() => {});
    };
  }, []);

  if (!track) {
    return (
      <View style={[styles.wrap, { backgroundColor: '#000', paddingTop: insets.top + 60 }]}>
        <Text style={styles.empty}>No hay nada sonando</Text>
        <Pressable onPress={() => router.back()} style={{ alignSelf: 'center', padding: 12 }}>
          <Text style={[styles.empty, { fontWeight: '700' }]}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  const h = hueFrom(track.title);

  return (
    <View style={styles.wrap}>
      <StatusBar style="light" />
      {/* Fondo: la portada muy difuminada (o un degradado con el color de la canción) */}
      <LinearGradient
        colors={[`hsl(${h},65%,32%)`, `hsl(${(h + 50) % 360},60%,18%)`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {track.artwork ? (
        <Image source={{ uri: track.artwork }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} transition={300} />
      ) : null}
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.55)']} style={StyleSheet.absoluteFill} />

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Salir del karaoke" style={styles.round}>
          <Ionicons name="contract-outline" size={22} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.kicker}>🎤 KARAOKE</Text>
          <Text style={styles.title} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={{ flex: 1 }}>
        <LyricsView key={`${track.id}-${track.title}-${track.artist}`} track={track} big />
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom + 18 }]}>
        <Pressable onPress={previous} hitSlop={10} accessibilityLabel="Anterior">
          <Ionicons name="play-skip-back" size={30} color="#fff" />
        </Pressable>
        <Pressable onPress={togglePlay} style={styles.play} accessibilityLabel={playing ? 'Pausar' : 'Reproducir'}>
          <Ionicons name={playing ? 'pause' : 'play'} size={30} color="#111" style={playing ? null : { marginLeft: 3 }} />
        </Pressable>
        <Pressable onPress={next} hitSlop={10} accessibilityLabel="Siguiente">
          <Ionicons name="play-skip-forward" size={30} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  empty: { color: '#fff', fontSize: 17, textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 6 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  kicker: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 2 },
  artist: { color: 'rgba(255,255,255,0.75)', fontSize: 14 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44, paddingTop: 10 },
  play: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
