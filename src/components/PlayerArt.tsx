import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Dimensions, Easing, Text, View } from 'react-native';
import { hueFrom } from '../lib/format';
import { usePlayer } from '../lib/store';
import type { Track } from '../lib/types';
import { Artwork } from './Artwork';
import { C, themed } from './ui';

export const ART = Math.min(Dimensions.get('window').width - 64, 340);

type Props = { track: Track; playing: boolean; accent: string };

/** Valor que da vueltas sin parar mientras suena. */
function useSpin(playing: boolean, duration: number) {
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!playing) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [playing, spin, duration]);
  return spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
}

/* ───────── Vinilo con brazo de tocadiscos ───────── */

const ARM = ART * 0.66;

function Vinyl({ track, playing }: Props) {
  const rotate = useSpin(playing, 16000);
  const [arm] = useState(() => new Animated.Value(playing ? 1 : 0));
  useEffect(() => {
    // El brazo baja sobre el disco al sonar y vuelve a su sitio al pausar
    Animated.spring(arm, { toValue: playing ? 1 : 0, friction: 7, tension: 40, useNativeDriver: true }).start();
  }, [playing, arm]);
  const armRotate = arm.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '24deg'] });

  return (
    <View style={styles.vinylBox}>
      <Animated.View style={[styles.disc, { transform: [{ rotate }] }]}>
        <View style={[styles.groove, { width: ART * 0.94, height: ART * 0.94 }]} />
        <View style={[styles.groove, { width: ART * 0.82, height: ART * 0.82 }]} />
        <View style={[styles.groove, { width: ART * 0.72, height: ART * 0.72 }]} />
        <Artwork uri={track.artwork} size={ART * 0.56} radius={ART} tinted seed={track.title} />
        <View style={styles.spindle} />
      </Animated.View>

      {/* Brazo: gira desde su base, arriba a la derecha */}
      <View style={styles.armBase} />
      <Animated.View
        style={[
          styles.arm,
          { transform: [{ translateY: -ARM / 2 }, { rotate: armRotate }, { translateY: ARM / 2 }] },
        ]}
      >
        <View style={styles.armRod} />
        <View style={styles.armHead} />
      </Animated.View>
      <View style={styles.armPivot} />
    </View>
  );
}

/* ───────── Casete ───────── */

const CW = ART;
const CH = ART * 0.66;
const REEL = CH * 0.32;

function Reel({ rotate, tape }: { rotate: Animated.AnimatedInterpolation<string>; tape: number }) {
  const size = REEL * (0.55 + tape * 0.85);
  return (
    <View style={styles.reelSlot}>
      <View style={[styles.tape, { width: size, height: size, borderRadius: size / 2 }]} />
      <Animated.View style={[styles.hub, { transform: [{ rotate }] }]}>
        {[0, 60, 120].map((deg) => (
          <View key={deg} style={[styles.tooth, { transform: [{ rotate: `${deg}deg` }] }]} />
        ))}
        <View style={styles.hubHole} />
      </Animated.View>
    </View>
  );
}

function Cassette({ track, playing, accent }: Props) {
  const rotate = useSpin(playing, 2600);
  const progress = usePlayer((s) => (s.duration > 0 ? Math.min(1, s.position / s.duration) : 0));
  const h = hueFrom(track.title);
  const [shake] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Pequeño vaivén, como un casete en el reproductor
    if (!playing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [playing, shake]);
  const tilt = shake.interpolate({ inputRange: [0, 1], outputRange: ['-1.2deg', '1.2deg'] });

  return (
    <Animated.View style={[styles.cassetteShadow, { transform: [{ rotate: tilt }] }]}>
      <LinearGradient
        colors={[`hsl(${h},55%,42%)`, `hsl(${(h + 40) % 360},60%,26%)`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cassette}
      >
        {[styles.screwTL, styles.screwTR, styles.screwBL, styles.screwBR].map((s, i) => (
          <View key={i} style={[styles.screw, s]} />
        ))}
        <View style={styles.label}>
          <View style={[styles.labelStripe, { backgroundColor: accent }]} />
          <Text style={styles.labelTitle} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.labelArtist} numberOfLines={1}>
            {track.artist}
          </Text>
          <View style={styles.window}>
            <Reel rotate={rotate} tape={1 - progress} />
            <View style={styles.windowGlass} />
            <Reel rotate={rotate} tape={progress} />
          </View>
        </View>
        <View style={styles.cassetteBottom}>
          <View style={styles.hole} />
          <View style={styles.hole} />
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

/* ───────── Portada grande que "respira" con la música ───────── */

function Cover({ track, playing }: Props) {
  const [beat] = useState(() => new Animated.Value(0));
  const [size] = useState(() => new Animated.Value(playing ? 1 : 0));
  useEffect(() => {
    Animated.spring(size, { toValue: playing ? 1 : 0, friction: 6, useNativeDriver: true }).start();
    if (!playing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [playing, beat, size]);
  const h = hueFrom(track.title);
  const scale = Animated.add(
    size.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }),
    beat.interpolate({ inputRange: [0, 1], outputRange: [0, 0.025] }),
  );
  const glowScale = beat.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.12] });
  const glowOpacity = Animated.multiply(size, beat.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.6] }));
  const big = ART * 1.02;

  return (
    <View style={{ width: big, height: big, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: big,
          height: big,
          borderRadius: 34,
          backgroundColor: `hsl(${h},80%,55%)`,
          opacity: glowOpacity,
          transform: [{ scale: glowScale }],
        }}
      />
      <Animated.View style={[styles.coverShadow, { transform: [{ scale }] }]}>
        <Artwork uri={track.artwork} size={big} radius={28} tinted seed={track.title} />
      </Animated.View>
    </View>
  );
}

/** Dibujo central del reproductor según el estilo elegido. */
export function PlayerArt({ kind, ...p }: Props & { kind: 'vinyl' | 'cassette' | 'cover' }) {
  if (kind === 'cassette') return <Cassette {...p} />;
  if (kind === 'cover') return <Cover {...p} />;
  return <Vinyl {...p} />;
}

const styles = themed(() => ({
  vinylBox: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: ART * 0.96,
    height: ART * 0.96,
    borderRadius: ART,
    backgroundColor: '#0b0b0f',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOpacity: C.light ? 0.3 : 0.6,
    shadowRadius: 30,
    elevation: 16,
  },
  groove: { position: 'absolute', borderRadius: ART, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  spindle: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#0b0b0f',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  armBase: {
    position: 'absolute',
    right: -6,
    top: -10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.light ? '#d9d6e0' : '#2a2b33',
    borderWidth: 2,
    borderColor: C.light ? '#bfbcc8' : '#3d3e48',
  },
  armPivot: {
    position: 'absolute',
    right: 8,
    top: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.light ? '#9b98a6' : '#8b8c96',
  },
  arm: { position: 'absolute', right: 13, top: 12, width: 6, height: ARM, alignItems: 'center' },
  armRod: { width: 5, flex: 1, borderRadius: 3, backgroundColor: C.light ? '#a8a5b2' : '#b9bac4' },
  armHead: { width: 16, height: 26, borderRadius: 4, backgroundColor: C.light ? '#6f6c7a' : '#d9dae2', marginTop: -4 },

  cassetteShadow: { shadowColor: '#000', shadowOpacity: C.light ? 0.25 : 0.5, shadowRadius: 24, elevation: 14, borderRadius: 18 },
  cassette: { width: CW, height: CH, borderRadius: 18, padding: CH * 0.07, alignItems: 'center' },
  screw: { position: 'absolute', width: 9, height: 9, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.35)' },
  screwTL: { left: 7, top: 7 },
  screwTR: { right: 7, top: 7 },
  screwBL: { left: 7, bottom: 7 },
  screwBR: { right: 7, bottom: 7 },
  label: {
    width: '100%',
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#f4efe4',
    paddingHorizontal: 14,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  labelStripe: { position: 'absolute', left: 0, right: 0, top: 0, height: 7, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  labelTitle: { color: '#2b2433', fontSize: 16, fontWeight: '800', fontStyle: 'italic', maxWidth: '100%' },
  labelArtist: { color: '#6a6072', fontSize: 12, marginBottom: 6 },
  window: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '86%',
    height: REEL * 1.25,
    borderRadius: REEL,
    backgroundColor: '#1b1820',
    paddingHorizontal: REEL * 0.12,
  },
  windowGlass: { width: REEL * 0.9, height: REEL * 0.5, borderRadius: 4, backgroundColor: 'rgba(120,90,60,0.55)' },
  reelSlot: { width: REEL * 1.2, height: REEL * 1.2, alignItems: 'center', justifyContent: 'center' },
  tape: { position: 'absolute', backgroundColor: '#4a3426' },
  hub: {
    width: REEL * 0.52,
    height: REEL * 0.52,
    borderRadius: REEL,
    backgroundColor: '#f2f2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooth: { position: 'absolute', width: REEL * 0.5, height: 4, backgroundColor: '#9a9aa2', borderRadius: 2 },
  hubHole: { width: REEL * 0.2, height: REEL * 0.2, borderRadius: REEL, backgroundColor: '#1b1820' },
  cassetteBottom: {
    flexDirection: 'row',
    gap: CW * 0.3,
    marginTop: CH * 0.05,
    paddingHorizontal: 30,
    paddingVertical: 6,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  hole: { width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.55)' },

  coverShadow: { shadowColor: '#000', shadowOpacity: C.light ? 0.25 : 0.55, shadowRadius: 28, elevation: 18, borderRadius: 28 },
}));
