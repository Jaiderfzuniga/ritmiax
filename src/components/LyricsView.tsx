import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, type ScrollViewInstance, Text, View } from 'react-native';
import { findLyrics, type Lyrics } from '../lib/lyrics';
import { seek } from '../lib/player';
import { usePlayer } from '../lib/store';
import type { Track } from '../lib/types';
import { C, useAccent, themed } from './ui';

type State = { status: 'loading' } | { status: 'error' } | { status: 'done'; lyrics: Lyrics | null };

/** Letra de la canción: si está sincronizada, la línea que suena se ilumina y la lista se mueve sola. */
export function LyricsView({ track, big }: { track: Track; big?: boolean }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    findLyrics(track, attempt > 0)
      .then((lyrics) => alive && setState({ status: 'done', lyrics }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [track, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((a) => a + 1);
  };

  if (state.status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.sub} />
        <Text style={styles.msg}>Buscando la letra…</Text>
      </View>
    );
  }
  if (state.status === 'error') {
    return <Message text="No se pudo buscar la letra. Revisa tu conexión a internet." onRetry={retry} />;
  }
  const l = state.lyrics;
  if (!l || (!l.synced?.length && !l.plain)) {
    return <Message text={l?.instrumental ? 'Esta canción es instrumental 🎶' : 'No encontré la letra de esta canción.'} onRetry={l?.instrumental ? undefined : retry} hint />;
  }
  if (l.synced?.length) return <Synced lines={l.synced} big={big} />;
  return (
    <ScrollView contentContainerStyle={styles.plainWrap} showsVerticalScrollIndicator={false}>
      <Text style={[styles.plain, big && styles.plainBig]}>{l.plain}</Text>
    </ScrollView>
  );
}

function Message({ text, onRetry, hint }: { text: string; onRetry?: () => void; hint?: boolean }) {
  const accent = useAccent();
  return (
    <View style={styles.center}>
      <Text style={styles.msg}>{text}</Text>
      {hint ? <Text style={styles.hint}>Tip: si el título o el artista están mal escritos, corrígelos en “Editar etiquetas”.</Text> : null}
      {onRetry ? (
        <Pressable onPress={onRetry} style={{ padding: 10 }}>
          <Text style={{ color: accent, fontWeight: '700', fontSize: 15 }}>Buscar otra vez</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Synced({ lines, big }: { lines: { time: number; text: string }[]; big?: boolean }) {
  const themeAccent = useAccent();
  const accent = big ? '#fff' : themeAccent;
  const position = usePlayer((s) => s.position);
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<number[]>([]);
  const [boxH, setBoxH] = useState(0);

  let current = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= position + 0.3) current = i;
    else break;
  }

  useEffect(() => {
    if (current < 0) return;
    const y = ys.current[current];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - boxH * 0.35), animated: true });
  }, [current, boxH]);

  return (
    <ScrollView
      ref={scroll}
      onLayout={(e) => setBoxH(e.nativeEvent.layout.height)}
      contentContainerStyle={{ paddingVertical: boxH * 0.35, paddingHorizontal: 24 }}
      showsVerticalScrollIndicator={false}
    >
      {lines.map((ln, i) => (
        <Pressable
          key={`${i}-${ln.time}`}
          onPress={() => seek(ln.time)}
          onLayout={(e) => {
            ys.current[i] = e.nativeEvent.layout.y;
          }}
        >
          <Text
            style={[
              styles.line,
              big && styles.lineBig,
              i === current
                ? { color: accent, opacity: 1, transform: [{ scale: big ? 1.06 : 1.04 }] }
                : i < current
                  ? styles.past
                  : null,
            ]}
          >
            {ln.text || '♪'}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = themed(() => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, gap: 12 },
  msg: { color: C.sub, fontSize: 16, textAlign: 'center' },
  hint: { color: C.faint, fontSize: 13, textAlign: 'center', lineHeight: 18 },
  plainWrap: { paddingHorizontal: 26, paddingVertical: 20 },
  plain: { color: C.text, fontSize: 19, lineHeight: 30, fontWeight: '600' },
  line: { color: C.text, opacity: 0.45, fontSize: 22, lineHeight: 32, fontWeight: '700', paddingVertical: 6 },
  past: { opacity: 0.3 },
  lineBig: { color: '#fff', fontSize: 34, lineHeight: 46, fontWeight: '800', paddingVertical: 10, opacity: 0.4 },
  plainBig: { color: '#fff', fontSize: 26, lineHeight: 40 },
}));
