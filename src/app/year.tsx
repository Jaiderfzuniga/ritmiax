import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../components/Artwork';
import { SLOTS } from '../lib/discover';
import { playTracks } from '../lib/player';
import { canShareImage, shareViewImage } from '../lib/shareCard';
import { getTrack, useUser } from '../lib/store';
import { showToast } from '../lib/toast';
import { UNKNOWN, type Track } from '../lib/types';
import { bigNumber, hourLabel, MONTHS, SLOT_INFO, useYearStats, type YearStats } from '../lib/yearStats';

/** Cuánto dura cada historia antes de pasar sola a la siguiente. */
const SLIDE_MS = 6500;

type Slide = { key: string; colors: [string, string, string]; auto: boolean; body: ReactNode };

const artistOf = (t: Track) => (t.artist && t.artist !== UNKNOWN ? t.artist : 'Artista desconocido');

export default function YearScreen() {
  const s = useYearStats();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const name = useUser((u) => u.settings.userName.trim());
  const [i, setI] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0));

  const slides = useMemo(() => buildSlides(s, name), [s, name]);
  const slide = slides[Math.min(i, slides.length - 1)];

  const go = (n: number) => {
    if (n < 0) return;
    if (n >= slides.length) return;
    setI(n);
  };

  // Cada historia entra con un fundido y su barra se va llenando
  const run = (from: number) => {
    if (!slide.auto) return;
    Animated.timing(progress, {
      toValue: 1,
      duration: SLIDE_MS * (1 - from),
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) setI((x) => Math.min(x + 1, slides.length - 1));
    });
  };
  useEffect(() => {
    progress.setValue(slide.auto ? 0 : 1);
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    run(0);
    return () => progress.stopAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, slides.length]);

  // Mantener el dedo pausa la historia; al soltarlo sigue
  const hold = () => progress.stopAnimation();
  const release = () => progress.stopAnimation((v) => run(v));
  const tap = (e: GestureResponderEvent) => {
    if (e.nativeEvent.pageX < width * 0.3) go(i - 1);
    else go(i + 1);
  };

  return (
    <View style={styles.wrap}>
      <StatusBar style="light" />
      <LinearGradient colors={slide.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* Tocar a la izquierda vuelve, a la derecha avanza; mantener pulsado pausa (sin avanzar al soltar) */}
      <Pressable style={{ flex: 1 }} onPress={tap} onPressIn={hold} onPressOut={release} onLongPress={() => {}} delayLongPress={250}>
        <Animated.View
          style={[
            styles.content,
            { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 28 },
            { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }] },
          ]}
          key={slide.key}
        >
          {slide.body}
        </Animated.View>
      </Pressable>

      <View style={[styles.bars, { top: insets.top + 10 }]} pointerEvents="none">
        {slides.map((x, k) => (
          <View key={x.key} style={styles.bar}>
            {k < i ? (
              <View style={[styles.barFill, { width: '100%' }]} />
            ) : k === i ? (
              <Animated.View
                style={[styles.barFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
              />
            ) : null}
          </View>
        ))}
      </View>
      <View style={[styles.topRow, { top: insets.top + 22 }]}>
        <Text style={styles.brand}>Ritmiax · {s.year}</Text>
        <Pressable onPress={() => router.back()} hitSlop={14} accessibilityLabel="Cerrar resumen" style={styles.close}>
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

/* ───────── Las historias ───────── */

function buildSlides(s: YearStats, name: string): Slide[] {
  if (s.plays < 3) {
    return [
      {
        key: 'empty',
        colors: ['#3a47d5', '#6b2bd9', '#14062e'],
        auto: false,
        body: (
          <View style={styles.center}>
            <Text style={styles.emoji}>🎧</Text>
            <Text style={styles.h1}>Tu {s.year} apenas empieza</Text>
            <Text style={styles.p}>Escucha más música y aquí aparecerán tu canción del año, tu artista favorito y mucho más.</Text>
            <Action icon="arrow-back" label="Volver" onPress={() => router.back()} />
          </View>
        ),
      },
    ];
  }
  const out: Slide[] = [];
  const song = s.topTracks[0];
  const artist = s.topArtists[0];

  out.push({
    key: 'intro',
    colors: ['#ff3d77', '#7b2ff7', '#1a0b3d'],
    auto: true,
    body: (
      <View style={styles.center}>
        <Text style={styles.kicker}>TU RESUMEN DEL AÑO</Text>
        <Text style={styles.year}>{s.year}</Text>
        <Text style={styles.h1}>Tu año en música 🎁</Text>
        <Text style={styles.p}>
          {name ? `${name}, esto` : 'Esto'} fue lo que más sonó en tu teléfono. Toca la derecha para seguir y la izquierda para volver.
        </Text>
      </View>
    ),
  });

  const hours = s.minutes / 60;
  out.push({
    key: 'time',
    colors: ['#00c9a7', '#1e5fd6', '#0b1640'],
    auto: true,
    body: (
      <View style={styles.center}>
        <Text style={styles.lead}>Este año escuchaste</Text>
        <CountUp value={s.minutes} style={styles.huge} />
        <Text style={styles.h2}>minutos de música</Text>
        <Text style={styles.p}>
          {hours >= 48
            ? `Eso son más de ${Math.floor(hours / 24)} días enteros con música.`
            : Math.round(hours) <= 1
              ? 'Eso es como una hora de música.'
              : `Eso son unas ${Math.round(hours)} horas de música.`}
        </Text>
        <View style={styles.pills}>
          <Pill text={`${bigNumber(s.songs)} canciones distintas`} />
          <Pill text={`${bigNumber(s.plays)} reproducciones`} />
          {s.artistsCount ? <Pill text={`${bigNumber(s.artistsCount)} artistas`} /> : null}
          {s.topGenre ? <Pill text={`Género: ${s.topGenre}`} /> : null}
        </View>
      </View>
    ),
  });

  if (song) {
    out.push({
      key: 'song',
      colors: ['#f7971e', '#ff3d77', '#3b0a3d'],
      auto: true,
      body: (
        <View style={styles.center}>
          <Text style={styles.lead}>Tu canción del año</Text>
          <View style={styles.coverShadow}>
            <Artwork uri={song.track.artwork} size={220} radius={24} tinted seed={song.track.title} />
          </View>
          <Text style={styles.h1} numberOfLines={2}>
            {song.track.title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {artistOf(song.track)}
          </Text>
          <Text style={styles.p}>La pusiste {song.plays} {song.plays === 1 ? 'vez' : 'veces'} 🔁</Text>
          <Action icon="play" label="Escucharla" onPress={() => playTracks([song.track], 0, { shuffle: false })} />
        </View>
      ),
    });
  }

  if (s.topTracks.length > 1) {
    out.push({
      key: 'top',
      colors: ['#3a47d5', '#b100e8', '#14062e'],
      auto: true,
      body: (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text style={[styles.h1, { textAlign: 'left', marginBottom: 18 }]}>Tus canciones del año</Text>
          {s.topTracks.map((x, k) => (
            <View key={x.track.id} style={styles.rankRow}>
              <Text style={styles.rank}>{k + 1}</Text>
              <Artwork uri={x.track.artwork} size={56} radius={10} tinted seed={x.track.title} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {x.track.title}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {artistOf(x.track)} · {x.plays}×
                </Text>
              </View>
            </View>
          ))}
        </View>
      ),
    });
  }

  if (artist) {
    out.push({
      key: 'artist',
      colors: ['#11998e', '#0b5d4b', '#04201b'],
      auto: true,
      body: (
        <View style={styles.center}>
          <Text style={styles.lead}>Tu artista del año</Text>
          <View style={styles.coverShadow}>
            <Artwork uri={artist.cover} size={190} radius={95} tinted seed={artist.seed} letter={artist.name} />
          </View>
          <Text style={styles.h1} numberOfLines={2}>
            {artist.name}
          </Text>
          <Text style={styles.p}>
            {bigNumber(artist.plays)} reproducciones · {artist.songs} {artist.songs === 1 ? 'canción suya' : 'canciones suyas'}
          </Text>
          {s.topArtists.length > 1 ? (
            <View style={styles.others}>
              <Text style={styles.othersTitle}>También sonaron mucho</Text>
              {s.topArtists.slice(1, 5).map((a, k) => (
                <Text key={a.name} style={styles.othersRow} numberOfLines={1}>
                  {k + 2}. {a.name} <Text style={styles.faint}>· {a.plays}×</Text>
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ),
    });
  }

  const slotTotal = s.slots.reduce((a, n) => a + n, 0);
  if (slotTotal > 0) {
    const info = SLOT_INFO[s.bestSlot];
    out.push({
      key: 'moment',
      colors: [SLOTS[s.bestSlot].colors[0], SLOTS[s.bestSlot].colors[1], '#0b0a14'],
      auto: true,
      body: (
        <View style={styles.center}>
          <Text style={styles.emoji}>{info.emoji}</Text>
          <Text style={styles.h1}>{info.title}</Text>
          <Text style={styles.p}>
            {s.bestHour !== undefined
              ? `Tu hora favorita para escuchar: las ${hourLabel(s.bestHour)}.`
              : `La mayor parte de tu música sonó en ${info.name}.`}
          </Text>
          <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 18 }}>
            {SLOT_INFO.map((x, k) => {
              const pct = Math.round((s.slots[k] / slotTotal) * 100);
              return (
                <View key={x.name} style={styles.slotRow}>
                  <Text style={styles.slotLabel}>
                    {x.emoji} {x.name.replace('la ', '').replace(/^./, (c) => c.toUpperCase())}
                  </Text>
                  <View style={styles.slotTrack}>
                    <View style={[styles.slotFill, { width: `${Math.max(2, pct)}%`, opacity: k === s.bestSlot ? 1 : 0.55 }]} />
                  </View>
                  <Text style={styles.slotPct}>{pct}%</Text>
                </View>
              );
            })}
          </View>
        </View>
      ),
    });
  }

  const maxMonth = Math.max(...s.months);
  if (maxMonth > 0) {
    out.push({
      key: 'months',
      colors: ['#ff9a3c', '#ff4d6d', '#4a0e3b'],
      auto: true,
      body: (
        <View style={styles.center}>
          <Text style={styles.lead}>Tu mes más musical fue</Text>
          <Text style={styles.huge2}>{MONTHS[s.bestMonth]}</Text>
          <Text style={styles.p}>
            {bigNumber(s.months[s.bestMonth])} reproducciones en {MONTHS[s.bestMonth].toLowerCase()}.
          </Text>
          <View style={styles.chart}>
            {s.months.map((n, k) => (
              <View key={k} style={styles.chartCol}>
                <View
                  style={[
                    styles.chartBar,
                    { height: `${Math.max(3, (n / maxMonth) * 100)}%`, opacity: k === s.bestMonth ? 1 : n ? 0.45 : 0.15 },
                  ]}
                />
                <Text style={[styles.chartLbl, k === s.bestMonth && { color: '#fff', fontWeight: '800' }]}>{MONTHS[k][0]}</Text>
              </View>
            ))}
          </View>
        </View>
      ),
    });
  }

  out.push({ key: 'final', colors: ['#2a1260', '#140a33', '#07060d'], auto: false, body: <FinalSlide s={s} /> });
  return out;
}

/* ───────── Última historia: la tarjeta para compartir ───────── */

function FinalSlide({ s }: { s: YearStats }) {
  const { width, height } = useWindowDimensions();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const createPlaylist = useUser((u) => u.createPlaylist);
  // La tarjeta es 4:5 (como un post); se achica en pantallas bajas para que quepan los botones
  const w = Math.min(width - 56, (height - 330) * 0.8, 380);
  const h = w * 1.25;
  const tracks = s.topIds.map((id) => getTrack(id)).filter(Boolean) as Track[];

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const song = s.topTracks[0]?.track;
      const text = [
        `🎧 Mi ${s.year} en Ritmiax`,
        song ? `Canción del año: "${song.title}"${song.artist !== UNKNOWN ? ` de ${song.artist}` : ''}` : '',
        s.topArtists[0] ? `Artista del año: ${s.topArtists[0].name}` : '',
        `${bigNumber(s.minutes)} minutos de música`,
      ]
        .filter(Boolean)
        .join('\n');
      await shareViewImage(card.current, text, { w, h }, 'Compartir mi año');
    } catch {
      showToast('No se pudo compartir', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.center, { gap: 14 }]}>
      <View ref={card} collapsable={false}>
        <YearCard s={s} w={w} />
      </View>
      <Action icon="share-social" label={canShareImage() ? 'Compartir mi año' : 'Compartir mi año (texto)'} onPress={share} primary />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Action icon="play" label="Escuchar mi top" onPress={() => tracks.length && playTracks(tracks, 0, { shuffle: false })} />
        <Action
          icon="add"
          label="Guardar lista"
          onPress={() => {
            if (!tracks.length) return;
            const name = `Lo mejor de mi ${s.year}`;
            const ids = tracks.map((t) => t.id);
            const same = useUser.getState().playlists.find((p) => p.name === name);
            if (same) {
              // Ya existía: se pone al día en vez de crear otra igual
              useUser.setState((u) => ({ playlists: u.playlists.map((p) => (p.id === same.id ? { ...p, trackIds: ids } : p)) }));
              showToast(`Lista "${name}" actualizada`);
            } else {
              createPlaylist(name, ids);
              showToast(`Lista "${name}" guardada`);
            }
          }}
        />
      </View>
    </View>
  );
}

function YearCard({ s, w }: { s: YearStats; w: number }) {
  const k = w / 340;
  const song = s.topTracks[0]?.track;
  const slot = SLOT_INFO[s.bestSlot];
  return (
    <View style={{ width: w, height: w * 1.25, borderRadius: 26 * k, overflow: 'hidden', backgroundColor: '#140a33' }}>
      <LinearGradient colors={['#ff3d77', '#7b2ff7', '#1e5fd6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,6,20,0.35)' }]} />
      <View style={{ flex: 1, padding: 20 * k }}>
        <Text style={[cs.tag, { fontSize: 11 * k }]}>MI {s.year} EN RITMIAX</Text>

        <View style={{ flexDirection: 'row', gap: 14 * k, alignItems: 'center', marginTop: 14 * k }}>
          <Artwork uri={song?.artwork} size={96 * k} radius={14 * k} tinted seed={song?.title ?? 'ritmiax'} />
          <View style={{ flex: 1 }}>
            <Text style={[cs.label, { fontSize: 11 * k }]}>Canción del año</Text>
            <Text style={[cs.big, { fontSize: 20 * k }]} numberOfLines={2}>
              {song?.title ?? '—'}
            </Text>
            <Text style={[cs.small, { fontSize: 13 * k }]} numberOfLines={1}>
              {song ? artistOf(song) : ''}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 14 * k, marginTop: 18 * k, flex: 1 }}>
          <View style={{ flex: 1 }}>
            <Text style={[cs.label, { fontSize: 11 * k }]}>Top canciones</Text>
            {s.topTracks.map((x, n) => (
              <Text key={x.track.id} style={[cs.item, { fontSize: 13 * k }]} numberOfLines={1}>
                {n + 1}. {x.track.title}
              </Text>
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[cs.label, { fontSize: 11 * k }]}>Top artistas</Text>
            {s.topArtists.map((a, n) => (
              <Text key={a.name} style={[cs.item, { fontSize: 13 * k }]} numberOfLines={1}>
                {n + 1}. {a.name}
              </Text>
            ))}
          </View>
        </View>

        <View style={[cs.stats, { borderRadius: 16 * k, padding: 12 * k }]}>
          <View style={{ flex: 1.2 }}>
            <Text style={[cs.label, { fontSize: 10 * k }]}>Minutos</Text>
            <Text style={[cs.big, { fontSize: 22 * k }]}>{bigNumber(s.minutes)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[cs.label, { fontSize: 10 * k }]}>Momento</Text>
            <Text style={[cs.big, { fontSize: 15 * k }]} numberOfLines={1}>
              {slot.emoji} {slot.name.replace('la ', '')}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[cs.label, { fontSize: 10 * k }]}>Mejor mes</Text>
            <Text style={[cs.big, { fontSize: 15 * k }]} numberOfLines={1}>
              {MONTHS[s.bestMonth]}
            </Text>
          </View>
        </View>
        <Text style={[cs.footer, { fontSize: 12 * k, marginTop: 10 * k }]}>🎧 Ritmiax</Text>
      </View>
    </View>
  );
}

/* ───────── Piezas ───────── */

function CountUp({ value, style }: { value: number; style: object }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const a = new Animated.Value(0);
    a.addListener(({ value: v }) => setShown(v));
    Animated.timing(a, { toValue: value, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => {
      a.stopAnimation();
      a.removeAllListeners();
    };
  }, [value]);
  return <Text style={style}>{bigNumber(shown)}</Text>;
}

function Pill({ text }: { text: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillTxt}>{text}</Text>
    </View>
  );
}

function Action({ icon, label, onPress, primary }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] }]}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={18} color={primary ? '#111' : '#fff'} />
      <Text style={[styles.actionTxt, primary && { color: '#111' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0b0a14' },
  content: { flex: 1, paddingHorizontal: 26 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bars: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#fff' },
  topRow: { position: 'absolute', left: 18, right: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '700', letterSpacing: 0.5 },
  close: { padding: 6 },
  kicker: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '800', letterSpacing: 3 },
  year: { color: '#fff', fontSize: 108, fontWeight: '900', letterSpacing: -4, marginVertical: 4 },
  emoji: { fontSize: 84, marginBottom: 10 },
  lead: { color: 'rgba(255,255,255,0.85)', fontSize: 20, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  h1: { color: '#fff', fontSize: 32, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  h2: { color: '#fff', fontSize: 24, fontWeight: '800', textAlign: 'center' },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 18, marginTop: 6, textAlign: 'center' },
  p: { color: 'rgba(255,255,255,0.85)', fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 14, maxWidth: 340 },
  huge: { color: '#fff', fontSize: 76, fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  huge2: { color: '#fff', fontSize: 58, fontWeight: '900', letterSpacing: -1 },
  faint: { color: 'rgba(255,255,255,0.6)', fontWeight: '500' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 26 },
  pill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  pillTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  coverShadow: {
    borderRadius: 24,
    marginBottom: 18,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 18,
  },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9 },
  rank: { color: 'rgba(255,255,255,0.9)', fontSize: 34, fontWeight: '900', width: 34, textAlign: 'center' },
  rowTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  rowSub: { color: 'rgba(255,255,255,0.7)', fontSize: 14, marginTop: 3 },
  others: { marginTop: 22, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 18, padding: 16, gap: 6 },
  othersTitle: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  othersRow: { color: '#fff', fontSize: 17, fontWeight: '700' },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slotLabel: { color: '#fff', fontSize: 15, fontWeight: '700', width: 122 },
  slotTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  slotFill: { height: 12, borderRadius: 6, backgroundColor: '#fff' },
  slotPct: { color: '#fff', fontSize: 14, fontWeight: '800', width: 40, textAlign: 'right' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 170, alignSelf: 'stretch', gap: 6, marginTop: 30 },
  chartCol: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  chartBar: { width: '100%', borderRadius: 6, backgroundColor: '#fff' },
  chartLbl: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginTop: 18,
  },
  actionPrimary: { backgroundColor: '#fff', marginTop: 4 },
  actionTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

const cs = StyleSheet.create({
  tag: { color: '#fff', fontWeight: '900', letterSpacing: 2.5 },
  label: { color: 'rgba(255,255,255,0.7)', fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 },
  big: { color: '#fff', fontWeight: '900' },
  small: { color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  item: { color: '#fff', fontWeight: '600', marginTop: 4 },
  stats: { flexDirection: 'row', gap: 8, backgroundColor: 'rgba(0,0,0,0.28)' },
  footer: { color: 'rgba(255,255,255,0.85)', fontWeight: '800', textAlign: 'right' },
});
