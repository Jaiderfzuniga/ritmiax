import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { C, themed } from './ui';

const SLEEVE = 150;
const DISC = 134;
const PEEK = 40; // cuánto asoma el disco por la derecha de la funda

type Props = {
  title: string;
  sub: string;
  colors: readonly [string, string];
  /** Emoji o letra grande que decora la funda. */
  glyph: string;
  tag: string;
  /** Portada para la etiqueta del disco (si alguna canción del mix tiene). */
  cover?: string;
  onOpen: () => void;
  onPlay: () => void;
};

/** Mix con forma de disco: una funda de color y el vinilo asomando, que se sale un poco al tocarla. */
export function MixCard({ title, sub, colors, glyph, tag, cover, onOpen, onPlay }: Props) {
  const [press] = useState(() => new Animated.Value(0));
  const to = (v: number) =>
    Animated.timing(press, { toValue: v, duration: v ? 160 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();

  const discX = press.interpolate({ inputRange: [0, 1], outputRange: [0, 22] });
  const discR = press.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '40deg'] });
  const sleeveS = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] });
  const isLetter = /^[\p{L}\p{N}]$/u.test(glyph);

  return (
    <Pressable onPress={onOpen} onPressIn={() => to(1)} onPressOut={() => to(0)} style={styles.card} accessibilityLabel={title}>
      <View style={styles.stage}>
        {/* Vinilo detrás de la funda */}
        <Animated.View style={[styles.disc, { borderColor: colors[0] + '99', transform: [{ translateX: discX }, { rotate: discR }] }]}>
          <View style={[styles.groove, { width: DISC - 10, height: DISC - 10, borderRadius: (DISC - 10) / 2, borderColor: colors[0] + '44' }]} />
          <View style={[styles.groove, { width: DISC - 18, height: DISC - 18, borderRadius: (DISC - 18) / 2 }]} />
          <View style={[styles.groove, { width: DISC - 42, height: DISC - 42, borderRadius: (DISC - 42) / 2 }]} />
          <View style={[styles.groove, { width: DISC - 66, height: DISC - 66, borderRadius: (DISC - 66) / 2 }]} />
          <LinearGradient
            colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.08)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.fill, { borderRadius: DISC / 2 }]}
          />
          <View style={styles.label}>
            {cover ? (
              <Image source={{ uri: cover }} style={styles.labelImg} contentFit="cover" />
            ) : (
              <LinearGradient colors={colors} style={styles.labelImg} />
            )}
            <View style={styles.hole} />
          </View>
        </Animated.View>

        {/* Funda */}
        <Animated.View style={[styles.sleeve, { backgroundColor: colors[1], transform: [{ scale: sleeveS }] }]}>
          <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill} />
          {/* Ondas de sonido */}
          <View style={[styles.wave, { width: 90, height: 90, borderRadius: 45, top: -30, right: -30 }]} />
          <View style={[styles.wave, { width: 140, height: 140, borderRadius: 70, top: -55, right: -55 }]} />
          <View style={[styles.wave, { width: 190, height: 190, borderRadius: 95, top: -80, right: -80 }]} />
          <Text
            style={[styles.glyph, isLetter ? styles.glyphLetter : null]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            {glyph}
          </Text>
          {/* Brillo de plástico */}
          <LinearGradient
            colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.6, y: 0.6 }}
            style={styles.fill}
          />
          <View style={styles.tag}>
            <Text style={styles.tagTxt}>{tag}</Text>
          </View>
          <Pressable onPress={onPlay} hitSlop={8} style={styles.play} accessibilityLabel={`Reproducir ${title}`}>
            <Ionicons name="play" size={18} color="#111" style={{ marginLeft: 2 }} />
          </Pressable>
        </Animated.View>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.sub} numberOfLines={1}>
        {sub}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  card: { width: SLEEVE + PEEK },
  stage: { width: SLEEVE + PEEK, height: SLEEVE },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  disc: {
    position: 'absolute',
    top: (SLEEVE - DISC) / 2,
    left: SLEEVE + PEEK - DISC,
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    backgroundColor: '#18181c',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 14px rgba(0,0,0,0.35)',
  },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  label: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  labelImg: { position: 'absolute', width: 46, height: 46 },
  hole: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#121214' },
  sleeve: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SLEEVE,
    height: SLEEVE,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    boxShadow: '0px 10px 22px rgba(0,0,0,0.4)',
  },
  wave: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)' },
  glyph: {
    position: 'absolute',
    right: -10,
    bottom: -14,
    fontSize: 92,
    opacity: 0.9,
    transform: [{ rotate: '-12deg' }],
  },
  glyphLetter: { color: 'rgba(255,255,255,0.28)', fontWeight: '900', fontSize: 120, right: 6, bottom: -34, opacity: 1 },
  tag: {
    position: 'absolute',
    top: 12,
    left: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  tagTxt: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  play: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 10px rgba(0,0,0,0.3)',
  },
  title: { color: C.text, fontSize: 15, fontWeight: '800', marginTop: 10 },
  sub: { color: C.sub, fontSize: 12, marginTop: 2 },
}));
