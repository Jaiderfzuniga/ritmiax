import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colorAt, FloatingNote } from '../components/IntroGreeting';
import { importFilesWeb, scanLibrary } from '../lib/library';
import { useUser } from '../lib/store';

const ACCENT = '#FF9F0A';
const PAGES = 3;

/* ───────── Página 1: el logo con ondas y barras que bailan ───────── */

function Pulse({ delay, size }: { delay: number; size: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size,
        borderWidth: 2,
        borderColor: ACCENT,
        opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.2] }) }],
      }}
    />
  );
}

function Eq({ n = 9 }: { n?: number }) {
  return (
    <View style={styles.eq}>
      {Array.from({ length: n }, (_, i) => (
        <EqBar key={i} i={i} n={n} />
      ))}
    </View>
  );
}
function EqBar({ i, n }: { i: number; n: number }) {
  const [v] = useState(() => new Animated.Value(0.3));
  const [speed] = useState(() => 280 + Math.random() * 260);
  useEffect(() => {
    const peak = 0.45 + Math.sin((i / (n - 1)) * Math.PI) * 0.55;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: peak, duration: speed, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.25, duration: speed, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, i, n, speed]);
  return <Animated.View style={[styles.eqBar, { backgroundColor: colorAt(i / (n - 1)), transform: [{ scaleY: v }] }]} />;
}

function HeroPage() {
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <>
      <View style={styles.heroArt}>
        <Pulse delay={0} size={150} />
        <Pulse delay={730} size={150} />
        <Pulse delay={1460} size={150} />
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Image source={require('../../assets/logo.png')} style={{ width: 150, height: 150 }} contentFit="contain" />
        </Animated.View>
      </View>
      <Eq />
      <Text style={styles.kicker}>BIENVENIDO A</Text>
      <Text style={styles.big}>Ritmiax</Text>
      <Text style={styles.body}>Toda la música de tu celular en un solo lugar, bonita, sin internet y sin anuncios.</Text>
    </>
  );
}

/* ───────── Página 2: lo que puedes hacer ───────── */

const FEATURES = [
  { emoji: '💿', title: 'Vinilo, casete o portada', sub: 'Elige cómo se ve tu reproductor' },
  { emoji: '🎨', title: 'Temas a tu gusto', sub: 'Claro, oscuro y fondos animados' },
  { emoji: '🎤', title: 'Letras y karaoke', sub: 'La letra se ilumina mientras suena' },
  { emoji: '📻', title: 'Radio y mixes', sub: 'Aprenden de lo que escuchas' },
];

function FeatureCard({ f, i, active }: { f: (typeof FEATURES)[number]; i: number; active: boolean }) {
  const [inV] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    inV.setValue(0);
    Animated.spring(inV, { toValue: 1, friction: 6, tension: 60, delay: i * 140, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1400 + i * 200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1400 + i * 200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, inV, bob, i]);
  const translateX = inV.interpolate({ inputRange: [0, 1], outputRange: [i % 2 ? 80 : -80, 0] });
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  return (
    <Animated.View style={[styles.feature, { opacity: inV, transform: [{ translateX }, { translateY }] }]}>
      <LinearGradient colors={[colorAt(i / 3), colorAt(Math.min(1, i / 3 + 0.3))]} style={styles.featureIcon}>
        <Text style={{ fontSize: 26 }}>{f.emoji}</Text>
      </LinearGradient>
      <View style={{ flex: 1 }}>
        <Text style={styles.featureTitle}>{f.title}</Text>
        <Text style={styles.featureSub}>{f.sub}</Text>
      </View>
    </Animated.View>
  );
}

function FeaturesPage({ active }: { active: boolean }) {
  return (
    <>
      <Text style={styles.kicker}>HECHA A TU MEDIDA</Text>
      <Text style={styles.title}>Más que un reproductor</Text>
      <View style={{ gap: 12, marginTop: 22, alignSelf: 'stretch' }}>
        {FEATURES.map((f, i) => (
          <FeatureCard key={f.title} f={f} i={i} active={active} />
        ))}
      </View>
    </>
  );
}

/* ───────── Página 3: permiso, escaneo y nombre ───────── */

type ScanState = { s: 'idle' } | { s: 'scanning'; done: number; total: number } | { s: 'done'; count: number } | { s: 'denied' } | { s: 'error' };

function Searching() {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  // La lupa da vueltas alrededor de la carpeta
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counter = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  return (
    <View style={styles.scanArt}>
      <LinearGradient colors={['#ffb300', '#ff4d8d']} style={styles.folder}>
        <Ionicons name="musical-notes" size={54} color="#fff" />
      </LinearGradient>
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate }] }]}>
        <Animated.View style={[styles.lens, { transform: [{ rotate: counter }] }]}>
          <Ionicons name="search" size={30} color="#fff" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Burst() {
  // Notas que salen disparadas al terminar de escanear
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return (
          <Animated.Text
            key={i}
            style={{
              position: 'absolute',
              fontSize: 24,
              color: colorAt(i / 9),
              opacity: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
              transform: [
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * 110] }) },
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * 110] }) },
              ],
            }}
          >
            {i % 2 ? '♪' : '♫'}
          </Animated.Text>
        );
      })}
    </View>
  );
}

function ScanPage({ name, setName }: { name: string; setName: (v: string) => void }) {
  const [st, setSt] = useState<ScanState>({ s: 'idle' });

  const start = async () => {
    if (Platform.OS === 'web') {
      const n = await importFilesWeb();
      setSt(n ? { s: 'done', count: n } : { s: 'idle' });
      return;
    }
    setSt({ s: 'scanning', done: 0, total: 0 });
    const res = await scanLibrary((done, total) => setSt({ s: 'scanning', done, total }));
    if (res.ok) setSt({ s: 'done', count: res.count });
    else setSt(res.reason === 'denied' ? { s: 'denied' } : { s: 'error' });
  };

  return (
    <>
      <View style={{ height: 170, justifyContent: 'center' }}>
        {st.s === 'done' ? (
          <View style={styles.scanArt}>
            <LinearGradient colors={['#2fc85a', '#1fb5a8']} style={styles.folder}>
              <Ionicons name="checkmark" size={64} color="#fff" />
            </LinearGradient>
            <Burst />
          </View>
        ) : (
          <Searching />
        )}
      </View>

      {st.s === 'done' ? (
        <>
          <Text style={styles.title}>¡Encontré {st.count} canciones! 🎉</Text>
          <Text style={styles.body}>Por último, ¿cómo te llamas? Así te saludo cada vez que entres. Es opcional.</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Tu nombre (opcional)"
            placeholderTextColor="rgba(255,255,255,0.4)"
            selectionColor={ACCENT}
            maxLength={30}
            style={styles.input}
          />
        </>
      ) : (
        <>
          <Text style={styles.kicker}>ÚLTIMO PASO</Text>
          <Text style={styles.title}>Encuentra tu música</Text>
          <Text style={styles.body}>
            {st.s === 'denied'
              ? 'Sin permiso no puedo ver tus canciones. Puedes darlo desde los ajustes del celular.'
              : st.s === 'error'
                ? 'Algo falló al buscar. Inténtalo otra vez.'
                : 'Ritmiax busca las canciones guardadas en tu celular. Nada sale de tu teléfono.'}
          </Text>
          {st.s === 'scanning' ? (
            <View style={styles.progressBox}>
              <View style={styles.progress}>
                <View style={[styles.progressFill, { width: `${st.total ? Math.round((st.done / st.total) * 100) : 8}%` }]} />
              </View>
              <Text style={styles.progressTxt}>{st.total ? `Revisando ${st.done} de ${st.total}…` : 'Buscando…'}</Text>
            </View>
          ) : (
            <Pressable onPress={st.s === 'denied' ? () => Linking.openSettings() : start} style={styles.cta}>
              <Ionicons name={st.s === 'denied' ? 'settings-outline' : 'search'} size={20} color="#111" />
              <Text style={styles.ctaTxt}>
                {st.s === 'denied' ? 'Abrir ajustes' : Platform.OS === 'web' ? 'Elegir archivos de música' : 'Buscar mi música'}
              </Text>
            </Pressable>
          )}
          {st.s === 'denied' ? (
            <Pressable onPress={start} style={{ padding: 10 }}>
              <Text style={styles.link}>Ya di el permiso, buscar otra vez</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </>
  );
}

/* ───────── Pantalla ───────── */

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const [scroll, setScroll] = useState<ScrollViewInstance | null>(null);
  const [name, setName] = useState('');

  const go = (p: number) => {
    scroll?.scrollTo({ x: p * width, animated: true });
    setPage(p);
  };
  const finish = () => {
    const s = useUser.getState();
    s.setSettings({ onboarded: true, askedName: true, ...(name.trim() ? { userName: name.trim() } : {}) });
    router.replace('/');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <LinearGradient colors={['#0b0e22', '#170c35', '#2e0f4a']} style={StyleSheet.absoluteFill} />
      {Array.from({ length: 9 }, (_, i) => (
        <FloatingNote key={i} seed={i} />
      ))}

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        {page < PAGES - 1 ? (
          <Pressable onPress={() => go(PAGES - 1)} hitSlop={10}>
            <Text style={styles.skip}>Saltar</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.ScrollView
        ref={setScroll as never}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {[<HeroPage key="0" />, <FeaturesPage key="1" active={page === 1} />, <ScanPage key="2" name={name} setName={setName} />].map(
          (content, i) => {
            // Efecto de profundidad: lo que entra sube y se agranda, lo que sale se aleja
            const input = [(i - 1) * width, i * width, (i + 1) * width];
            const opacity = x.interpolate({ inputRange: input, outputRange: [0, 1, 0], extrapolate: 'clamp' });
            const scale = x.interpolate({ inputRange: input, outputRange: [0.85, 1, 0.85], extrapolate: 'clamp' });
            return (
              <View key={i} style={{ width, flex: 1 }}>
                <Animated.View style={[styles.page, { opacity, transform: [{ scale }] }]}>{content}</Animated.View>
              </View>
            );
          },
        )}
      </Animated.ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.dots}>
          {Array.from({ length: PAGES }, (_, i) => {
            const w = x.interpolate({
              inputRange: [(i - 1) * width, i * width, (i + 1) * width],
              outputRange: [1, 3.2, 1],
              extrapolate: 'clamp',
            });
            return <Animated.View key={i} style={[styles.dot, { transform: [{ scaleX: w }] }, page === i && { backgroundColor: ACCENT }]} />;
          })}
        </View>
        {page < PAGES - 1 ? (
          <Pressable onPress={() => go(page + 1)} style={styles.next} accessibilityLabel="Siguiente">
            <Ionicons name="arrow-forward" size={26} color="#111" />
          </Pressable>
        ) : (
          <Pressable onPress={finish} style={styles.start}>
            <Text style={styles.startTxt}>Empezar</Text>
            <Ionicons name="play" size={18} color="#111" />
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, right: 20, zIndex: 2 },
  skip: { color: 'rgba(255,255,255,0.7)', fontSize: 16, fontWeight: '600', padding: 6 },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  heroArt: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  eq: { flexDirection: 'row', gap: 5, height: 34, alignItems: 'center', marginTop: 4, marginBottom: 22 },
  eqBar: { width: 6, height: 34, borderRadius: 3 },
  kicker: { color: ACCENT, fontSize: 13, fontWeight: '800', letterSpacing: 3 },
  big: { color: '#fff', fontSize: 54, fontWeight: '900', marginTop: 2 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', textAlign: 'center', marginTop: 4 },
  body: { color: 'rgba(255,255,255,0.72)', fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12 },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  featureIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  featureSub: { color: 'rgba(255,255,255,0.65)', fontSize: 14, marginTop: 2 },
  scanArt: { width: 170, height: 170, alignItems: 'center', justifyContent: 'center' },
  folder: { width: 120, height: 120, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  lens: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#6c5ce7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#170c35',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 26,
    paddingHorizontal: 26,
    height: 56,
    borderRadius: 28,
    backgroundColor: ACCENT,
  },
  ctaTxt: { color: '#111', fontSize: 17, fontWeight: '800' },
  link: { color: 'rgba(255,255,255,0.75)', fontSize: 15, textDecorationLine: 'underline' },
  progressBox: { alignSelf: 'stretch', marginTop: 26, alignItems: 'center', gap: 10 },
  progress: { alignSelf: 'stretch', height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: ACCENT },
  progressTxt: { color: 'rgba(255,255,255,0.75)', fontSize: 14 },
  input: {
    alignSelf: 'stretch',
    marginTop: 20,
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderColor: ACCENT,
  },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 28, paddingTop: 10 },
  dots: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  next: { width: 62, height: 62, borderRadius: 31, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' },
  start: {
    height: 62,
    borderRadius: 31,
    backgroundColor: ACCENT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 28,
  },
  startTxt: { color: '#111', fontSize: 17, fontWeight: '800' },
});
