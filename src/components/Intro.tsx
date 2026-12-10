import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { greetingDuration, IntroGreeting } from "./IntroGreeting";
import { greetingFor } from "../lib/greeting";

// Mantiene la pantalla nativa hasta que la intro esté dibujada (sin parpadeo blanco).
SplashScreen.preventAutoHideAsync().catch(() => {});

/** Tiempo mínimo en pantalla, para que se vea la animación completa. */
const MIN_MS = 2000;
// Mismo tamaño visual que el logo de la pantalla nativa (imageWidth 160 con el disco al 90 %).
const LOGO = 144;
const ACCENT = "#FF9F0A";
const BARS = [0.55, 0.9, 0.7, 1, 0.6];

/** Ondas que salen del logo una y otra vez. */
function Ring({ delay }: { delay: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, delay]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.1] });
  const opacity = v.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [0, 0.55, 0],
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.ring, { opacity, transform: [{ scale }] }]}
    />
  );
}

/** Barras de ecualizador que rebotan bajo el nombre. */
function Bar({ peak, delay }: { peak: number; delay: number }) {
  const [v] = useState(() => new Animated.Value(0.25));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: peak,
          duration: 320,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0.25,
          duration: 320,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, peak, delay]);
  return <Animated.View style={[styles.bar, { transform: [{ scaleY: v }] }]} />;
}

/** Pantalla de inicio animada: el logo aparece con ondas, el nombre sube y las barras bailan. */
export function Intro({ ready, name }: { ready: boolean; name?: string }) {
  const [gone, setGone] = useState(false);
  const [started] = useState(() => Date.now());
  const [fade] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(0));
  const [text] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [skip, setSkip] = useState(false);
  const [hello] = useState(() => greetingFor());

  useEffect(() => {
    Animated.parallel([
      Animated.spring(pop, {
        toValue: 1,
        friction: 5,
        tension: 60,
        useNativeDriver: true,
      }),
      Animated.timing(text, {
        toValue: 1,
        duration: 600,
        delay: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 6000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pop, text, spin]);

  // Con nombre, el logo sube y se achica para dejarle el centro al saludo
  useEffect(() => {
    if (!ready || !name) return;
    Animated.spring(lift, {
      toValue: 1,
      friction: 8,
      tension: 45,
      useNativeDriver: true,
    }).start();
  }, [ready, name, lift]);

  useEffect(() => {
    if (!ready) return;
    // Con saludo se queda un poco más, para que alcances a leerlo
    const wait = skip
      ? 0
      : Math.max(
          name ? greetingDuration(name) : 0,
          MIN_MS - (Date.now() - started),
        );
    const t = setTimeout(() => {
      Animated.timing(fade, {
        toValue: 0,
        duration: 450,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(() => setGone(true));
    }, wait);
    return () => clearTimeout(t);
  }, [ready, fade, started, name, skip]);

  if (gone) return null;

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const textY = text.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  // Al salir, todo se agranda un poco mientras se desvanece
  const exitScale = fade.interpolate({
    inputRange: [0, 1],
    outputRange: [1.12, 1],
  });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity: fade, zIndex: 10 }]}
      pointerEvents={ready && !name ? "none" : "auto"}
      onLayout={() => SplashScreen.hide()}
    >
      <LinearGradient
        colors={["#0b0e22", "#140c30", "#2a0f45"]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[styles.center, { transform: [{ scale: exitScale }] }]}
      >
        <Animated.View
          style={{
            alignItems: "center",
            transform: [
              {
                translateY: lift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -170],
                }),
              },
              {
                scale: lift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.68],
                }),
              },
            ],
          }}
        >
          <View style={styles.logoBox}>
            <Ring delay={0} />
            <Ring delay={600} />
            <Ring delay={1200} />
            <Animated.View
              style={{ opacity: pop, transform: [{ scale }, { rotate }] }}
            >
              <Image
                source={require("../../assets/logo.png")}
                style={{ width: LOGO, height: LOGO }}
                contentFit="contain"
              />
            </Animated.View>
          </View>
          <Animated.Text
            style={[
              styles.name,
              { opacity: text, transform: [{ translateY: textY }] },
            ]}
          >
            Ritmiax
          </Animated.Text>
          <Animated.View style={[styles.bars, { opacity: text }]}>
            {BARS.map((p, i) => (
              <Bar key={i} peak={p} delay={i * 110} />
            ))}
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {ready && name ? (
        <>
          <IntroGreeting name={name} hello={hello} />
          {/* Un toque salta el saludo */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSkip(true)}
            accessibilityLabel="Entrar"
          />
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  logoBox: {
    width: LOGO,
    height: LOGO,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: LOGO,
    height: LOGO,
    borderRadius: LOGO / 2,
    borderWidth: 2,
    borderColor: ACCENT,
  },
  name: {
    marginTop: 26,
    color: "#fff",
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: 1,
  },
  bars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    marginTop: 14,
  },
  bar: { width: 6, height: 34, borderRadius: 3, backgroundColor: ACCENT },
});
