import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

/** Colores del saludo: del naranja de Ritmiax al rosa y al morado. */
const STOPS = [
  [255, 179, 0],
  [255, 106, 61],
  [255, 77, 141],
  [176, 79, 224],
];
export function colorAt(t: number): string {
  const x = Math.min(0.999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const [a, b] = [STOPS[i], STOPS[i + 1]];
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Frase según el momento del día. */
function phrase(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Música para los que no duermen 🌙';
  if (h < 12) return 'Arranca el día con buena música ☀️';
  if (h < 19) return 'Ponle ritmo a tu tarde 🎶';
  return 'Relájate, tu música te espera 🌌';
}

/** Una letra que cae como un golpe de batería y luego se mece como una onda de sonido. */
function Letter({ ch, i, total, size }: { ch: string; i: number; total: number; size: number }) {
  const [drop] = useState(() => new Animated.Value(0));
  const [wave] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const land = Animated.spring(drop, { toValue: 1, friction: 5, tension: 90, delay: 250 + i * 85, useNativeDriver: true });
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wave, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(wave, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(Math.max(200, total * 70)),
      ]),
    );
    land.start();
    const t = setTimeout(() => loop.start(), 250 + total * 85 + 500 + i * 70);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [drop, wave, i, total]);

  const translateY = Animated.add(
    drop.interpolate({ inputRange: [0, 1], outputRange: [-size * 1.6, 0] }),
    wave.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.18] }),
  );
  const rotate = drop.interpolate({ inputRange: [0, 1], outputRange: [i % 2 ? '28deg' : '-28deg', '0deg'] });
  const scale = wave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  return (
    <Animated.Text
      style={[
        styles.letter,
        { fontSize: size, lineHeight: size * 1.15, color: colorAt(total > 1 ? i / (total - 1) : 0), opacity: drop },
        { transform: [{ translateY }, { rotate }, { scale }] },
      ]}
    >
      {ch === ' ' ? ' ' : ch}
    </Animated.Text>
  );
}

/** Mano que saluda. */
function Wave({ delay, size }: { delay: number; size: number }) {
  const [v] = useState(() => new Animated.Value(0));
  const [show] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(show, { toValue: 1, friction: 4, delay, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 160, useNativeDriver: true }),
        Animated.timing(v, { toValue: -1, duration: 220, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    const t = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [v, show, delay]);
  const rotate = v.interpolate({ inputRange: [-1, 1], outputRange: ['-22deg', '22deg'] });
  return (
    <Animated.Text style={{ fontSize: size * 0.8, marginLeft: 6, opacity: show, transform: [{ scale: show }, { rotate }] }}>
      👋
    </Animated.Text>
  );
}

/** Onda de sonido debajo del nombre: barras que crecen de izquierda a derecha y bailan. */
function SoundBar({ i, n, delay }: { i: number; n: number; delay: number }) {
  const [v] = useState(() => new Animated.Value(0));
  const [peak] = useState(() => 0.35 + Math.sin((i / (n - 1)) * Math.PI) * 0.55 + Math.random() * 0.15);
  const [speed] = useState(() => 260 + Math.random() * 260);
  useEffect(() => {
    const anim = Animated.sequence([
      Animated.delay(delay + i * 22),
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: peak, duration: speed, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(v, { toValue: peak * 0.3, duration: speed, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]),
      ),
    ]);
    anim.start();
    return () => anim.stop();
  }, [v, peak, speed, delay, i]);
  return <Animated.View style={[styles.soundBar, { backgroundColor: colorAt(i / (n - 1)), transform: [{ scaleY: v }] }]} />;
}

const NOTES = ['♪', '♫', '♬', '♩'];

/** Notas musicales que suben flotando por la pantalla. */
export function FloatingNote({ seed }: { seed: number }) {
  const { width, height } = useWindowDimensions();
  const [p] = useState(() => ({
    x: Math.random() * (width - 40),
    size: 22 + Math.random() * 26,
    dur: 2600 + Math.random() * 2200,
    delay: Math.random() * 1400,
    drift: (Math.random() - 0.5) * 80,
    note: NOTES[seed % NOTES.length],
    color: colorAt(Math.random()),
  }));
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(p.delay),
        Animated.timing(v, { toValue: 1, duration: p.dur, easing: Easing.out(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, p]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [height + 20, height * 0.25] });
  const translateX = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift, p.drift * 0.3] });
  const opacity = v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 0.85, 0.5, 0] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['-15deg', '20deg'] });
  return (
    <Animated.Text
      style={{
        position: 'absolute',
        left: p.x,
        top: 0,
        fontSize: p.size,
        color: p.color,
        opacity,
        transform: [{ translateY }, { translateX }, { rotate }],
      }}
    >
      {p.note}
    </Animated.Text>
  );
}

/** Saludo de la intro: tu nombre entra letra por letra al ritmo, con onda de sonido y notas flotando. */
export function IntroGreeting({ name, hello }: { name: string; hello: string }) {
  const { width } = useWindowDimensions();
  const chars = Array.from(name);
  // Lo más grande posible sin salirse de la pantalla
  const size = Math.round(Math.min(64, Math.max(30, (width - 90) / (chars.length * 0.62))));
  const lettersDone = 250 + chars.length * 85 + 300;
  const [kicker] = useState(() => new Animated.Value(0));
  const [sub] = useState(() => new Animated.Value(0));
  const [line] = useState(() => phrase());
  useEffect(() => {
    Animated.spring(kicker, { toValue: 1, friction: 6, useNativeDriver: true }).start();
    Animated.timing(sub, { toValue: 1, duration: 500, delay: lettersDone + 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [kicker, sub, lettersDone]);

  const BARS_N = 30;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: 12 }, (_, i) => (
        <FloatingNote key={i} seed={i} />
      ))}
      <View style={styles.box}>
        <Animated.View
          style={[
            styles.kicker,
            { opacity: kicker, transform: [{ translateY: kicker.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
          ]}
        >
          <Text style={styles.kickerTxt}>🎧 {hello}</Text>
        </Animated.View>
        <View style={styles.nameRow}>
          {chars.map((ch, i) => (
            <Letter key={`${i}-${ch}`} ch={ch} i={i} total={chars.length} size={size} />
          ))}
          <Wave delay={lettersDone} size={size} />
        </View>
        <View style={styles.wave}>
          {Array.from({ length: BARS_N }, (_, i) => (
            <SoundBar key={i} i={i} n={BARS_N} delay={lettersDone - 200} />
          ))}
        </View>
        <Animated.Text
          style={[styles.sub, { opacity: sub, transform: [{ translateY: sub.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
        >
          {line}
        </Animated.Text>
      </View>
    </View>
  );
}

/** Tiempo que necesita el saludo para verse completo. */
export function greetingDuration(name: string) {
  return 250 + Array.from(name).length * 85 + 2300;
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, top: '50%', alignItems: 'center', paddingHorizontal: 20 },
  kicker: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  kickerTxt: { color: 'rgba(255,255,255,0.9)', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginTop: 14, flexWrap: 'nowrap' },
  letter: {
    fontWeight: '900',
    textShadowColor: 'rgba(255,100,150,0.45)',
    textShadowRadius: 18,
  },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 38, marginTop: 14 },
  soundBar: { width: 4, height: 38, borderRadius: 2 },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 16, fontWeight: '600', marginTop: 16, textAlign: 'center' },
});
