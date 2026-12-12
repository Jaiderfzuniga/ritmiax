import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  usePathname,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Background } from "../components/Background";
import { Intro } from "../components/Intro";
import { GlobalSheets } from "../components/Sheets";
import { Toast } from "../components/Toast";
import { applyPalette, C, PALETTES, useEffectiveMode } from "../components/ui";
import { initErrorLog, logError, shareErrorLog } from "../lib/errorLog";
import { initPlayer } from "../lib/player";
import { checkForUpdates } from "../lib/updates";
import { askName } from "../lib/greeting";
import { useLibrary, usePlayer, useUser } from "../lib/store";

// Lo primero: empezar a anotar errores (antes de que algo pueda fallar)
initErrorLog();

/** Si una pantalla falla al dibujarse, en vez de cerrarse la app muestra esto. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    logError("crash", `Una pantalla falló: ${error?.message ?? error}`, error?.stack);
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: "#05060c", alignItems: "center", justifyContent: "center", padding: 28, gap: 12 }}>
      <Text style={{ fontSize: 54 }}>😵‍💫</Text>
      <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800", textAlign: "center" }}>Algo falló en esta pantalla</Text>
      <Text style={{ color: "rgba(255,255,255,0.65)", fontSize: 16, textAlign: "center", lineHeight: 22 }}>
        Ya quedó anotado en el registro de errores. Intenta de nuevo; si se repite, comparte el registro.
      </Text>
      <Pressable onPress={retry} style={{ backgroundColor: "#fff", borderRadius: 24, paddingHorizontal: 26, paddingVertical: 13, marginTop: 10 }}>
        <Text style={{ color: "#111", fontSize: 17, fontWeight: "800" }}>Reintentar</Text>
      </Pressable>
      <Pressable onPress={shareErrorLog} style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
        <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>Compartir el registro</Text>
      </Pressable>
    </View>
  );
}

function useHydrated() {
  const [ok, setOk] = useState(
    () =>
      useLibrary.persist.hasHydrated() &&
      useUser.persist.hasHydrated() &&
      usePlayer.persist.hasHydrated(),
  );
  useEffect(() => {
    if (ok) return;
    const check = () => {
      if (
        useLibrary.persist.hasHydrated() &&
        useUser.persist.hasHydrated() &&
        usePlayer.persist.hasHydrated()
      )
        setOk(true);
    };
    const subs = [useLibrary, useUser, usePlayer].map((s) =>
      s.persist.onFinishHydration(check),
    );
    check();
    return () => subs.forEach((u) => u());
  }, [ok]);
  return ok;
}

/**
 * Cambio de modo claro/oscuro con un fundido: un velo cubre la pantalla, se cambian los colores,
 * la app se vuelve a dibujar en la misma pantalla y el velo se desvanece.
 */
let switching = false;

/** Tema de la navegación con fondo transparente, para que siempre se vea el fondo propio de la app. */
function navTheme(light: boolean) {
  const base = light ? DefaultTheme : DarkTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: "transparent",
      card: "transparent",
      text: C.text,
      border: C.line,
    },
  };
}

function useThemeSwitch(ready: boolean) {
  const target = useEffectiveMode();
  const [shown, setShown] = useState(target);
  const [veil] = useState(() => new Animated.Value(0));
  const pathname = usePathname();
  // Mientras carga no hace falta animación: se usa directamente el modo guardado
  if (!ready && target !== shown) setShown(target);

  useEffect(() => {
    if (!ready || target === shown || switching) return;
    switching = true;
    const back = pathname;
    Animated.timing(veil, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setShown(target);
      setTimeout(() => {
        // La app se volvió a montar en la pantalla de inicio: vuelve a donde estabas
        if (back && back !== "/") router.push(back as never);
        setTimeout(() => {
          Animated.timing(veil, {
            toValue: 0,
            duration: 520,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }).start(() => {
            switching = false;
          });
        }, 140);
      }, 40);
    });
  }, [ready, target, shown, pathname, veil]);

  // Los colores se cambian antes de dibujar para que todo salga ya con el modo nuevo
  applyPalette(shown);
  return { mode: shown, veil, veilColor: PALETTES[target].bg };
}

export default function RootLayout() {
  const hydrated = useHydrated();
  const { mode, veil, veilColor } = useThemeSwitch(hydrated);
  const light = mode === "light";
  const userName = useUser((s) => s.settings.userName);

  useEffect(() => {
    if (!hydrated) return;
    initPlayer();
    // Busca actualizaciones al abrir (sin molestar si no hay)
    const t = setTimeout(() => checkForUpdates(false), 2500);
    // La primera vez pregunta (opcionalmente) el nombre para saludarte al entrar
    const n = setTimeout(() => {
      const st = useUser.getState().settings;
      if (st.onboarded && !st.askedName) askName(true);
    }, 3200);
    return () => {
      clearTimeout(t);
      clearTimeout(n);
    };
  }, [hydrated]);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Background light={light} />
        {hydrated ? (
          <ThemeProvider value={navTheme(light)}>
            <Stack
              key={mode}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: "transparent" },
                animation: "slide_from_right",
              }}
            >
              <Stack.Screen
                name="player"
                options={{
                  animation: "slide_from_bottom",
                  gestureDirection: "vertical",
                }}
              />
              <Stack.Screen
                name="queue"
                options={{ animation: "slide_from_bottom" }}
              />
              <Stack.Screen
                name="equalizer"
                options={{ animation: "slide_from_bottom" }}
              />
              <Stack.Screen name="welcome" options={{ animation: "fade" }} />
            <Stack.Screen name="share/[id]" options={{ animation: "slide_from_bottom" }} />
            <Stack.Screen name="karaoke" options={{ animation: "fade" }} />
            <Stack.Screen name="year" options={{ animation: "fade" }} />
            <Stack.Screen name="car" options={{ animation: "fade" }} />
            </Stack>
          </ThemeProvider>
        ) : null}
        <GlobalSheets key={`s-${mode}`} />
        <Toast />
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: veilColor,
            opacity: veil,
          }}
        />
        <Intro ready={hydrated} name={hydrated ? userName.trim() : undefined} />
        <StatusBar style={light ? "dark" : "light"} />
      </View>
    </SafeAreaProvider>
  );
}
