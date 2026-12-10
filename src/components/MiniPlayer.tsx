import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { trackSubtitle } from '../lib/format';
import { next, previous, togglePlay, useCurrentTrack } from '../lib/player';
import { usePlayer } from '../lib/store';
import { Artwork } from './Artwork';
import { C, useAccent, themed } from './ui';

export const MINI_HEIGHT = 76;

export function MiniPlayer() {
  const track = useCurrentTrack();
  const playing = usePlayer((s) => s.playing);
  const progress = usePlayer((s) => (s.duration > 0 ? s.position / s.duration : 0));
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const [x] = useState(() => new Animated.Value(0));
  // Deslizar a la izquierda = siguiente, a la derecha = anterior
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        const go = Math.abs(g.dx) > 70 || Math.abs(g.vx) > 0.6;
        if (!go) {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          return;
        }
        const dir = g.dx < 0 ? -1 : 1;
        Animated.timing(x, { toValue: dir * 420, duration: 160, useNativeDriver: true }).start(() => {
          if (dir < 0) next();
          else previous();
          x.setValue(-dir * 200);
          Animated.spring(x, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
        });
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  );
  if (!track) return null;
  const opacity = x.interpolate({ inputRange: [-200, 0, 200], outputRange: [0.2, 1, 0.2], extrapolate: 'clamp' });

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + 8 }]}>
      <Pressable style={styles.row} onPress={() => router.push('/player')}>
        <Animated.View style={[styles.swipe, { opacity, transform: [{ translateX: x }] }]} {...pan.panHandlers}>
          <View style={styles.disc}>
            <Artwork uri={track.artwork} size={56} radius={28} tinted seed={track.title} />
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.title}>{track.title}</Text>
            <Text numberOfLines={1} style={styles.sub}>{trackSubtitle(track)}</Text>
          </View>
        </Animated.View>
        <Pressable onPress={togglePlay} hitSlop={8} style={styles.ring} accessibilityLabel={playing ? 'Pausar' : 'Reproducir'}>
          <Ionicons name={playing ? 'pause' : 'play'} size={24} color={C.text} style={!playing && { marginLeft: 3 }} />
        </Pressable>
        <Pressable onPress={() => router.push('/queue')} hitSlop={8} style={{ padding: 6 }} accessibilityLabel="Cola">
          <Ionicons name="list" size={28} color={C.text} />
        </Pressable>
      </Pressable>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${progress * 100}%`, backgroundColor: accent }]} />
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.glass,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 10 },
  swipe: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  disc: {
    borderRadius: 34,
    padding: 4,
    backgroundColor: C.bar,
    borderWidth: 1,
    borderColor: C.line,
  },
  title: { color: C.text, fontSize: 17, fontWeight: '600' },
  sub: { color: C.sub, fontSize: 14, marginTop: 3 },
  ring: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: C.sub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 2, backgroundColor: C.card, position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { height: 2 },
}));
