import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../../components/Artwork';
import { ScreenHeader } from '../../components/ScreenHeader';
import { C, themed, useAccent } from '../../components/ui';
import { formatTime, hueFrom } from '../../lib/format';
import { canShareImage, shareTrackCard } from '../../lib/shareCard';
import { getTrack, useLibrary } from '../../lib/store';
import { showToast } from '../../lib/toast';
import { UNKNOWN, type Track } from '../../lib/types';

/** Siempre apunta al APK del último Release en GitHub (trae lo necesario para compartir imágenes). */
const LATEST_APK = 'https://github.com/Jaiderfzuniga/ritmiax/releases/latest/download/Ritmiax.apk';

type Look = 'cover' | 'vinyl';
type Bg = 'auto' | 'sunset' | 'night' | 'neon';

const BGS: { id: Bg; name: string; colors: [string, string, string] }[] = [
  { id: 'auto', name: 'Portada', colors: ['#000', '#000', '#000'] },
  { id: 'sunset', name: 'Atardecer', colors: ['#ff9a3c', '#ff4d6d', '#6a1b9a'] },
  { id: 'night', name: 'Noche', colors: ['#0b1033', '#2b1660', '#05060f'] },
  { id: 'neon', name: 'Neón', colors: ['#00c9a7', '#3a47d5', '#b100e8'] },
];

/** Números "al azar" pero siempre iguales para la misma canción (la onda no cambia). */
function seeded(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function cardColors(track: Track, bg: Bg): [string, string, string] {
  const h = hueFrom(track.title);
  return bg === 'auto'
    ? [`hsl(${h},70%,45%)`, `hsl(${(h + 40) % 360},65%,28%)`, `hsl(${(h + 80) % 360},60%,12%)`]
    : BGS.find((b) => b.id === bg)!.colors;
}

/**
 * Lo que se envía: un marco sin transparencias (WhatsApp pinta de negro lo transparente)
 * con la tarjeta y su sombra dibujada a mano (la sombra del sistema no sale en las capturas).
 */
function Frame({ track, look, bg, w }: { track: Track; look: Look; bg: Bg; w: number }) {
  const colors = cardColors(track, bg);
  const pad = w * 0.09;
  return (
    <View style={{ padding: pad, paddingBottom: pad * 1.25, backgroundColor: '#0b0a14' }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,5,14,0.62)' }]} />
      {bg === 'auto' && track.artwork ? (
        <Image source={{ uri: track.artwork }} style={[StyleSheet.absoluteFill, { opacity: 0.25 }]} contentFit="cover" blurRadius={60} />
      ) : null}
      {/* Sombra suave en capas, debajo de la tarjeta */}
      {[
        [16, 0.05],
        [12, 0.07],
        [8, 0.1],
        [4, 0.14],
        [1, 0.18],
      ].map(([spread, alpha]) => (
        <View
          key={spread}
          style={{
            position: 'absolute',
            left: pad - spread,
            right: pad - spread,
            top: pad - spread + 10,
            bottom: pad * 1.25 - spread - 10,
            borderRadius: 28 + spread,
            backgroundColor: `rgba(0,0,0,${alpha})`,
          }}
        />
      ))}
      <Card track={track} look={look} bg={bg} w={w} />
    </View>
  );
}

/** La tarjeta en sí. */
function Card({ track, look, bg, w }: { track: Track; look: Look; bg: Bg; w: number }) {
  const h = hueFrom(track.title);
  const gradient = cardColors(track, bg);
  const rnd = seeded(h * 31 + track.title.length * 7 + Math.round(track.duration));
  const bars = Array.from({ length: 34 }, (_, i) => 0.25 + Math.sin((i / 33) * Math.PI) * 0.45 + rnd() * 0.35);
  const played = 0.42;
  const art = w * 0.54;
  const artist = track.artist && track.artist !== UNKNOWN ? track.artist : 'Artista desconocido';

  return (
    <View style={{ width: w, height: w * 1.62, borderRadius: 28, overflow: 'hidden' }}>
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {bg === 'auto' && track.artwork ? (
        <>
          <Image source={{ uri: track.artwork }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
        </>
      ) : null}
      {/* Brillo suave arriba */}
      <LinearGradient colors={['rgba(255,255,255,0.18)', 'transparent']} style={[StyleSheet.absoluteFill, { height: w * 0.5 }]} />

      <View style={cs.inner}>
        <View style={cs.pill}>
          <Text style={cs.pillTxt}>♪ SONANDO AHORA</Text>
        </View>

        <View style={{ height: art + 10, alignItems: 'center', justifyContent: 'center', marginTop: w * 0.05 }}>
          {look === 'vinyl' ? (
            <View style={[cs.vinyl, { width: art, height: art, borderRadius: art }]}>
              {[0.94, 0.82, 0.7].map((r) => (
                <View key={r} style={[cs.groove, { width: art * r, height: art * r, borderRadius: art }]} />
              ))}
              <Artwork uri={track.artwork} size={art * 0.5} radius={art} tinted seed={track.title} />
              <View style={cs.spindle} />
            </View>
          ) : (
            <View style={cs.coverShadow}>
              <Artwork uri={track.artwork} size={art} radius={22} tinted seed={track.title} />
            </View>
          )}
        </View>

        <Text style={[cs.title, { fontSize: Math.max(20, Math.min(30, w * 0.085)) }]} numberOfLines={2}>
          {track.title}
        </Text>
        <Text style={cs.artist} numberOfLines={1}>
          {artist}
        </Text>

        <View style={cs.wave}>
          {bars.map((v, i) => (
            <View
              key={i}
              style={[cs.bar, { height: 34 * v, backgroundColor: i / bars.length < played ? '#fff' : 'rgba(255,255,255,0.35)' }]}
            />
          ))}
        </View>
        <View style={cs.times}>
          <Text style={cs.time}>{formatTime(track.duration * played)}</Text>
          <Text style={cs.time}>{formatTime(track.duration)}</Text>
        </View>

        <View style={{ flex: 1 }} />
        <View style={cs.footer}>
          <Image source={require('../../../assets/logo.png')} style={{ width: 26, height: 26 }} contentFit="contain" />
          <Text style={cs.brand}>Ritmiax</Text>
        </View>
      </View>
    </View>
  );
}

export default function ShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useLibrary((s) => s.tracks);
  const track = getTrack(id);
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { width } = useWindowDimensions();
  const [look, setLook] = useState<Look>('cover');
  const [bg, setBg] = useState<Bg>('auto');
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const [pop] = useState(() => new Animated.Value(0));
  const [image] = useState(() => canShareImage());
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 50, useNativeDriver: true }).start();
  }, [pop]);

  if (!track) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Compartir" />
        <Text style={styles.empty}>Esta canción ya no está en tu biblioteca.</Text>
      </View>
    );
  }

  const w = Math.min(width - 100, 300);
  const share = async () => {
    setBusy(true);
    try {
      const r = await shareTrackCard(cardRef.current, track, size);
      if (r !== 'cancelled') router.back();
    } catch {
      showToast('No se pudo compartir', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Compartir canción" />
      <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: insets.bottom + 120 }}>
        <Animated.View
          style={{
            marginTop: 8,
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '0deg'] }) }],
          }}
        >
          <View
            ref={cardRef}
            collapsable={false}
            style={styles.frame}
            onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          >
            <Frame track={track} look={look} bg={bg} w={w} />
          </View>
        </Animated.View>

        <Text style={styles.h}>Estilo</Text>
        <View style={styles.row}>
          {(
            [
              ['cover', 'Portada', 'image-outline'],
              ['vinyl', 'Vinilo', 'disc-outline'],
            ] as const
          ).map(([id2, label, icon]) => (
            <Pressable key={id2} onPress={() => setLook(id2)} style={[styles.chip, look === id2 && { backgroundColor: accent }]}>
              <Ionicons name={icon} size={18} color={look === id2 ? '#111' : C.text} />
              <Text style={[styles.chipTxt, look === id2 && { color: '#111', fontWeight: '700' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.h}>Fondo</Text>
        <View style={styles.row}>
          {BGS.map((b) => (
            <Pressable key={b.id} onPress={() => setBg(b.id)} style={styles.bgItem} accessibilityLabel={`Fondo ${b.name}`}>
              <LinearGradient
                colors={b.id === 'auto' ? ['#888', '#444', '#222'] : b.colors}
                style={[styles.bgDot, bg === b.id && { borderColor: accent }]}
              >
                {b.id === 'auto' ? <Ionicons name="image" size={18} color="#fff" /> : null}
              </LinearGradient>
              <Text style={[styles.bgTxt, bg === b.id && { color: C.text }]}>{b.name}</Text>
            </Pressable>
          ))}
        </View>
        {!image ? (
          <View style={{ alignItems: 'center', marginTop: 18, paddingHorizontal: 30 }}>
            <Text style={styles.note}>
              Para enviar la tarjeta como imagen instala la versión nueva de Ritmiax (se instala encima, no pierdes nada). Mientras
              tanto se comparte como texto.
            </Text>
            <Pressable onPress={() => Linking.openURL(LATEST_APK)} style={[styles.apkBtn, { borderColor: accent }]}>
              <Ionicons name="download-outline" size={18} color={accent} />
              <Text style={[styles.apkTxt, { color: accent }]}>Descargar versión nueva</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable onPress={share} disabled={busy} style={[styles.shareBtn, { backgroundColor: accent, opacity: busy ? 0.6 : 1 }]}>
          <Ionicons name="share-social" size={22} color="#111" />
          <Text style={styles.shareTxt}>{busy ? 'Preparando…' : image ? 'Compartir imagen' : 'Compartir'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Estilos fijos de la tarjeta (siempre igual, sin importar el modo claro u oscuro)
const cs = StyleSheet.create({
  inner: { flex: 1, alignItems: 'center', padding: 22 },
  pill: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)' },
  pillTxt: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  coverShadow: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, elevation: 14, borderRadius: 22 },
  vinyl: { backgroundColor: '#0b0b0f', alignItems: 'center', justifyContent: 'center', elevation: 14 },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  spindle: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#0b0b0f', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  title: { color: '#fff', fontWeight: '900', textAlign: 'center', marginTop: 16 },
  artist: { color: 'rgba(255,255,255,0.8)', fontSize: 16, fontWeight: '600', marginTop: 4 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 40, marginTop: 18 },
  bar: { width: 4, borderRadius: 2 },
  times: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 4, paddingHorizontal: 6 },
  time: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '600' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
});

const styles = themed(() => ({
  empty: { color: C.sub, fontSize: 16, textAlign: 'center', marginTop: 60 },
  frame: { overflow: 'hidden' },
  h: { color: C.text, fontSize: 17, fontWeight: '700', alignSelf: 'flex-start', paddingHorizontal: 24, marginTop: 24, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'flex-start', paddingHorizontal: 24, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: C.card },
  chipTxt: { color: C.text, fontSize: 15 },
  bgItem: { alignItems: 'center', gap: 6, width: 66 },
  bgDot: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  bgTxt: { color: C.sub, fontSize: 12 },
  note: { color: C.sub, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  apkBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingHorizontal: 18, height: 42, borderRadius: 21, borderWidth: 2 },
  apkTxt: { fontSize: 15, fontWeight: '700' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 12 },
  shareBtn: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  shareTxt: { color: '#111', fontSize: 17, fontWeight: '800' },
}));
