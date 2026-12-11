import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { DJ_VOICE, nextVibe, setDjStyle, setDjVoice, startDj, stopDj, STYLES, useDj, VIBES } from '../lib/dj';
import { useMix } from '../lib/player';
import { themed } from './ui';

const CANDY = ['#ff4fa3', '#a63cf0', '#3b1c7a'] as const;

/** Vinilo de caramelo que gira mientras el DJ está en cabina. */
function CandyDisc({ spinning, size = 74 }: { spinning: boolean; size?: number }) {
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!spinning) return;
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spinning, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const r = size / 2;
  return (
    <Animated.View style={[styles.disc, { width: size, height: size, borderRadius: r, transform: [{ rotate }] }]}>
      {[0.86, 0.7, 0.54].map((k) => (
        <View
          key={k}
          style={[styles.groove, { width: size * k, height: size * k, borderRadius: (size * k) / 2 }]}
        />
      ))}
      {/* Rayas de caramelo en la etiqueta */}
      <LinearGradient colors={['#ff7ab8', '#ffd1e6', '#ff4fa3', '#ffd1e6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.label, { width: size * 0.42, height: size * 0.42, borderRadius: size * 0.21 }]}>
        <Text style={{ fontSize: size * 0.2 }}>🍬</Text>
      </LinearGradient>
    </Animated.View>
  );
}

/** Tarjeta del modo DJ en "Para ti". */
export function DjCard() {
  const active = useDj((s) => s.active);
  const vibe = useDj((s) => s.vibe);
  const voice = useDj((s) => s.voice);
  const style = useDj((s) => s.style);
  const current = VIBES.find((v) => v.id === vibe)!;
  const mixStyle = STYLES.find((v) => v.id === style)!;

  return (
    <View style={styles.card}>
      <LinearGradient colors={CANDY} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill} />
      <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.5, y: 0.6 }} style={styles.fill} />
      <View style={styles.row}>
        <CandyDisc spinning={active} />
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{active ? 'EN CABINA 🎧' : 'MODO DJ'}</Text>
          <Text style={styles.title}>DJ Melo Caramelo</Text>
          <Text style={styles.sub} numberOfLines={2}>
            {active
              ? `Vibra ${current.emoji} ${current.name} · Mezcla ${mixStyle.emoji} ${mixStyle.name}`
              : 'Tu DJ personal: mezcla tus canciones como en una fiesta y te habla entre una y otra.'}
          </Text>
        </View>
        <Pressable
          onPress={() => (active ? stopDj() : startDj())}
          style={styles.play}
          accessibilityLabel={active ? 'Apagar el DJ' : 'Arrancar el DJ'}
        >
          <Ionicons name={active ? 'stop' : 'play'} size={24} color="#3b1c7a" style={active ? null : { marginLeft: 3 }} />
        </Pressable>
      </View>
      <View style={styles.chips}>
        {VIBES.map((v) => {
          const on = active && v.id === vibe;
          return (
            <Pressable
              key={v.id}
              onPress={() => startDj(v.id)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityLabel={`Vibra ${v.name}`}
            >
              <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>
                {v.emoji} {v.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.rowLabel}>MEZCLA</Text>
      <View style={styles.chipsTight}>
        {STYLES.map((v) => {
          const on = v.id === style;
          return (
            <Pressable
              key={v.id}
              onPress={() => setDjStyle(v.id)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityLabel={`Mezcla ${v.name}: ${v.hint}`}
            >
              <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>
                {v.emoji} {v.name}
              </Text>
            </Pressable>
          );
        })}
        {DJ_VOICE ? (
          <Pressable
            onPress={() => setDjVoice(!voice)}
            style={styles.chip}
            accessibilityLabel={voice ? 'Silenciar la voz del DJ' : 'Activar la voz del DJ'}
          >
            <Text style={styles.chipTxt}>{voice ? '🔊 Voz' : '🔇 Sin voz'}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.hint}>{mixStyle.hint}</Text>
    </View>
  );
}

/** Burbuja del DJ en el reproductor: lo que dice entre canciones y la vibra (tócala para cambiarla). */
export function DjBubble({ top }: { top: number }) {
  const active = useDj((s) => s.active);
  const line = useDj((s) => s.line);
  const lineId = useDj((s) => s.lineId);
  const vibe = useDj((s) => s.vibe);
  const speaking = useDj((s) => s.speaking);
  const mixing = useMix((s) => s.mixing);
  const [show] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!line) return;
    show.setValue(0);
    const anim = Animated.sequence([
      Animated.spring(show, { toValue: 1, friction: 7, tension: 70, useNativeDriver: true }),
      Animated.delay(Math.min(12000, 3500 + line.length * 55)),
      Animated.timing(show, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [lineId, line, show]);

  if (!active) return null;
  const current = VIBES.find((v) => v.id === vibe)!;
  return (
    <View pointerEvents="box-none" style={[styles.bubbleWrap, { top }]}>
      <View style={styles.badgeRow}>
        <Pressable onPress={nextVibe} style={styles.badge} accessibilityLabel="Cambiar la vibra del DJ">
          <Text style={styles.badgeTxt}>
            {speaking ? '🔊' : mixing ? '🎚️' : '🎧'} DJ Melo Caramelo · {mixing ? 'mezclando…' : `${current.emoji} ${current.name}`}
          </Text>
          <Ionicons name="swap-horizontal" size={14} color="#fff" />
        </Pressable>
        <Pressable onPress={stopDj} style={styles.badgeOff} hitSlop={10} accessibilityRole="button" accessibilityLabel="Apagar el DJ">
          <Ionicons name="power" size={15} color="#fff" />
        </Pressable>
      </View>
      {line ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bubble,
            {
              opacity: show,
              transform: [
                { translateY: show.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
                { scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
              ],
            },
          ]}
        >
          <LinearGradient colors={CANDY} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill} />
          <Text style={styles.bubbleTxt}>{line}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  card: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 22,
    overflow: 'hidden',
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    boxShadow: '0px 10px 24px rgba(120,30,140,0.35)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  kicker: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: '#fff', fontSize: 21, fontWeight: '900', marginTop: 2 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 3, lineHeight: 18 },
  play: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 12px rgba(0,0,0,0.3)',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chipsTight: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  rowLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginTop: 12 },
  hint: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  chipOn: { backgroundColor: '#fff' },
  chipTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  chipTxtOn: { color: '#3b1c7a' },
  disc: {
    backgroundColor: '#1a1020',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,122,184,0.7)',
    boxShadow: '0px 6px 14px rgba(0,0,0,0.35)',
  },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,122,184,0.22)' },
  label: { alignItems: 'center', justifyContent: 'center' },
  bubbleWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 8, zIndex: 5 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(166,60,240,0.85)',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeOff: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  badgeTxt: { color: '#fff', fontSize: 12, fontWeight: '800' },
  bubble: {
    borderRadius: 18,
    borderTopLeftRadius: 6,
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: 420,
    boxShadow: '0px 8px 20px rgba(0,0,0,0.35)',
  },
  bubbleTxt: { color: '#fff', fontSize: 15, fontWeight: '700', lineHeight: 21 },
}));
