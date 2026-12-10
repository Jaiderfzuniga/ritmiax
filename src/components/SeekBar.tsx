import { useRef, useState } from 'react';
import { GestureResponderEvent, Text, View } from 'react-native';
import { formatTime } from '../lib/format';
import { C, themed } from './ui';

/** Barra de progreso arrastrable. */
export function SeekBar({ position, duration, color, onSeek }: { position: number; duration: number; color: string; onSeek: (s: number) => void }) {
  const width = useRef(1);
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? (duration > 0 ? Math.min(1, position / duration) : 0);

  const at = (e: GestureResponderEvent) => Math.max(0, Math.min(1, e.nativeEvent.locationX / width.current));

  return (
    <View>
      <View
        style={styles.hit}
        onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)}
        onStartShouldSetResponder={() => duration > 0}
        onMoveShouldSetResponder={() => duration > 0}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setDrag(at(e))}
        onResponderMove={(e) => setDrag(at(e))}
        onResponderRelease={(e) => {
          const v = at(e);
          setDrag(null);
          onSeek(v * duration);
        }}
        onResponderTerminate={() => setDrag(null)}
      >
        <View style={styles.track} pointerEvents="none">
          <View style={[styles.fill, { width: `${value * 100}%`, backgroundColor: color }]} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.thumb, { left: `${value * 100}%`, backgroundColor: color, transform: [{ scale: drag !== null ? 1.4 : 1 }] }]}
        />
      </View>
      <View style={styles.times}>
        <Text style={styles.time}>{formatTime(value * duration)}</Text>
        <Text style={styles.time}>{formatTime(duration)}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  hit: { height: 32, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: C.cardStrong, overflow: 'hidden' },
  fill: { height: 4 },
  thumb: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, top: 9 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: C.sub, fontSize: 13, fontVariant: ['tabular-nums'] },
}));
