import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

/* ───────── Aurora: manchas de color suaves que flotan despacio ───────── */

/** Una mancha difusa hecha con círculos concéntricos cada vez más transparentes. */
function Blob({ color, size, x, y, dx, dy, duration, delay, strength }: {
  color: string;
  size: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  duration: number;
  delay: number;
  strength: number;
}) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, duration, delay]);
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [0, dx] });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, dy] });
  const scale = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.25, 0.95] });
  const rings = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ translateX }, { translateY }, { scale }],
      }}
    >
      {rings.map((r) => (
        <View
          key={r}
          style={{
            position: 'absolute',
            width: size * r,
            height: size * r,
            borderRadius: size,
            backgroundColor: color,
            opacity: strength,
          }}
        />
      ))}
    </Animated.View>
  );
}

function Aurora({ colors, light }: { colors: string[]; light: boolean }) {
  const { width: w, height: h } = useWindowDimensions();
  const s = Math.max(w, h);
  const strength = light ? 0.05 : 0.042;
  return (
    <>
      <Blob color={colors[0]} size={s * 0.9} x={w * 0.15} y={h * 0.2} dx={w * 0.35} dy={h * 0.12} duration={9000} delay={0} strength={strength} />
      <Blob color={colors[1]} size={s * 0.8} x={w * 0.9} y={h * 0.45} dx={-w * 0.4} dy={-h * 0.1} duration={11000} delay={800} strength={strength} />
      <Blob color={colors[2]} size={s * 0.85} x={w * 0.4} y={h * 0.9} dx={w * 0.2} dy={-h * 0.25} duration={13000} delay={1600} strength={strength} />
    </>
  );
}

/* ───────── Estrellas: puntitos que titilan y de vez en cuando una fugaz ───────── */

type Star = { x: number; y: number; r: number; dur: number; delay: number; min: number };

function Twinkle({ star, color }: { star: Star; color: string }) {
  const [v] = useState(() => new Animated.Value(star.min));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(star.delay),
        Animated.timing(v, { toValue: 1, duration: star.dur, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: star.min, duration: star.dur, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, star]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: star.x,
        top: star.y,
        width: star.r * 2,
        height: star.r * 2,
        borderRadius: star.r,
        backgroundColor: color,
        opacity: v,
        transform: [{ scale: v }],
      }}
    />
  );
}

function ShootingStar({ color }: { color: string }) {
  const { width: w, height: h } = useWindowDimensions();
  const [v] = useState(() => new Animated.Value(0));
  const [start, setStart] = useState({ x: w * 0.6, y: h * 0.1 });
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const shoot = () => {
      if (!alive) return;
      setStart({ x: w * (0.3 + Math.random() * 0.7), y: h * Math.random() * 0.35 });
      v.setValue(0);
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
        t = setTimeout(shoot, 5000 + Math.random() * 7000);
      });
    };
    t = setTimeout(shoot, 2500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [v, w, h]);
  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [0, -w * 0.45] });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, h * 0.18] });
  const opacity = v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: start.x,
        top: start.y,
        width: 90,
        height: 2,
        borderRadius: 1,
        backgroundColor: color,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate: '-22deg' }],
      }}
    />
  );
}

function Stars({ light, accent }: { light: boolean; accent: string }) {
  const { width: w, height: h } = useWindowDimensions();
  const [stars] = useState<Star[]>(() =>
    Array.from({ length: 46 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 1.6,
      dur: 1200 + Math.random() * 2400,
      delay: Math.random() * 3000,
      min: 0.15 + Math.random() * 0.25,
    })),
  );
  const color = light ? accent : '#ffffff';
  return (
    <>
      {stars.map((s, i) => (
        <Twinkle key={i} star={s} color={color} />
      ))}
      <ShootingStar color={color} />
    </>
  );
}

/** Capa animada del fondo de la app. */
export function MotionBackground({ kind, colors, accent, light }: { kind: 'none' | 'aurora' | 'stars'; colors: string[]; accent: string; light: boolean }) {
  if (kind === 'none') return null;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      {kind === 'aurora' ? <Aurora colors={colors} light={light} /> : <Stars light={light} accent={accent} />}
    </View>
  );
}
