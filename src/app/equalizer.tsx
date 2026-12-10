import { useEffect, useState } from 'react';
import { type GestureResponderEvent, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { C, useAccent, themed } from '../components/ui';
import { BANDS, EQ_NATIVE, MAX_DB, PRESETS, retryEq, useEq, useEqInfo } from '../lib/eq';

const SLIDER_H = 260;

function hzLabel(hz: number) {
  return hz >= 1000 ? `${hz / 1000}kHz` : `${hz}Hz`;
}

/** Barra vertical: arriba +12 dB, abajo −12 dB. */
function VSlider({ value, onChange, color, dim }: { value: number; onChange: (v: number) => void; color: string; dim: boolean }) {
  const toValue = (e: GestureResponderEvent) => {
    const y = Math.max(0, Math.min(SLIDER_H, e.nativeEvent.locationY));
    const v = MAX_DB - (y / SLIDER_H) * MAX_DB * 2;
    onChange(Math.round(v * 2) / 2);
  };
  const pos = ((MAX_DB - value) / (MAX_DB * 2)) * SLIDER_H; // px desde arriba
  const mid = SLIDER_H / 2;
  return (
    <View
      style={[styles.vslider, dim && { opacity: 0.45 }]}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={toValue}
      onResponderMove={toValue}
    >
      <View pointerEvents="none" style={styles.vtrack} />
      <View
        pointerEvents="none"
        style={[styles.vfill, { backgroundColor: color, top: Math.min(pos, mid), height: Math.abs(pos - mid) }]}
      />
      <View pointerEvents="none" style={[styles.vthumb, { backgroundColor: color, top: pos - 12 }]} />
    </View>
  );
}

/** Barra horizontal 0–100. */
function HSlider({ value, onChange, color, dim }: { value: number; onChange: (v: number) => void; color: string; dim: boolean }) {
  const [w, setW] = useState(1);
  const toValue = (e: GestureResponderEvent) => {
    const x = Math.max(0, Math.min(w, e.nativeEvent.locationX));
    onChange(Math.round((x / w) * 100));
  };
  return (
    <View
      style={[styles.hslider, dim && { opacity: 0.45 }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width || 1)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={toValue}
      onResponderMove={toValue}
    >
      <View pointerEvents="none" style={styles.htrack} />
      <View pointerEvents="none" style={[styles.hfill, { backgroundColor: color, width: (value / 100) * w }]} />
      <View pointerEvents="none" style={[styles.hthumb, { backgroundColor: color, left: (value / 100) * w - 11 }]} />
    </View>
  );
}

export default function EqualizerScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const eq = useEq();
  const info = useEqInfo((s) => s.info);
  const unsupported = EQ_NATIVE && info && !info.available;
  // Al abrir la pantalla, si no estaba conectado, se vuelve a intentar
  useEffect(() => retryEq(true), []);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title="Ecualizador"
        icon="chevron-down"
        right={
          <Switch
            value={eq.enabled}
            onValueChange={eq.setEnabled}
            trackColor={{ true: accent + '88', false: 'rgba(255,255,255,0.15)' }}
            thumbColor={eq.enabled ? accent : '#ccc'}
          />
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        {!EQ_NATIVE || unsupported ? (
          <View>
            <Text style={styles.note}>
              {unsupported
                ? 'El ecualizador aún no se conecta. Pon a sonar una canción y toca «Reintentar».'
                : 'El ecualizador funciona en la app de Android. Aquí puedes ver cómo se ve.'}
            </Text>
            {unsupported ? (
              <Pressable onPress={() => retryEq(true)} hitSlop={8} style={styles.retry}>
                <Text style={[styles.retryTxt, { color: accent }]}>Reintentar</Text>
              </Pressable>
            ) : null}
            {unsupported && info?.reason ? <Text style={styles.reason}>{info.reason}</Text> : null}
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
          {[...PRESETS, ...(eq.preset === 'custom' ? [{ id: 'custom', name: 'Personalizado' }] : [])].map((p) => {
            const on = eq.preset === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => p.id !== 'custom' && eq.choosePreset(p.id)}
                style={[styles.pill, on && { backgroundColor: accent }]}
              >
                <Text style={[styles.pillTxt, on && { color: '#111', fontWeight: '700' }]}>{p.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.bands}>
          {BANDS.map((hz, i) => {
            const v = eq.levels[i] ?? 0;
            return (
              <View key={hz} style={styles.band}>
                <Text style={[styles.db, { color: eq.enabled ? accent : C.sub }]}>{v > 0 ? `+${v}` : v}</Text>
                <VSlider value={v} onChange={(x) => eq.setLevel(i, x)} color={accent} dim={!eq.enabled} />
                <Text style={styles.hz}>{hzLabel(hz)}</Text>
              </View>
            );
          })}
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>Refuerzo de graves</Text>
          <Text style={[styles.value, { color: accent }]}>{eq.bass}%</Text>
        </View>
        <View style={{ paddingHorizontal: 24 }}>
          <HSlider value={eq.bass} onChange={eq.setBass} color={accent} dim={!eq.enabled} />
        </View>

        <Pressable onPress={eq.reset} style={styles.reset}>
          <Text style={[styles.resetTxt, { color: accent }]}>Restablecer</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  note: { color: C.sub, fontSize: 14, marginHorizontal: 20, marginBottom: 8, lineHeight: 19 },
  retry: { alignSelf: 'flex-start', marginHorizontal: 20, marginBottom: 6 },
  retryTxt: { fontSize: 15, fontWeight: '800' },
  reason: { color: C.faint, fontSize: 11, marginHorizontal: 20, marginBottom: 8 },
  presets: { gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  pill: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)' },
  pillTxt: { color: C.text, fontSize: 15 },
  bands: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, marginTop: 18 },
  band: { alignItems: 'center', gap: 10 },
  db: { fontSize: 13, fontVariant: ['tabular-nums'] },
  hz: { color: C.sub, fontSize: 12 },
  vslider: { width: 48, height: SLIDER_H, alignItems: 'center' },
  vtrack: { position: 'absolute', top: 0, bottom: 0, width: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  vfill: { position: 'absolute', width: 6, borderRadius: 3 },
  vthumb: { position: 'absolute', width: 24, height: 24, borderRadius: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 24, marginTop: 34, marginBottom: 12 },
  label: { color: C.text, fontSize: 17 },
  value: { fontSize: 15, fontVariant: ['tabular-nums'] },
  hslider: { height: 30, justifyContent: 'center' },
  htrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  hfill: { position: 'absolute', left: 0, height: 6, borderRadius: 3 },
  hthumb: { position: 'absolute', width: 22, height: 22, borderRadius: 11 },
  reset: { alignSelf: 'center', marginTop: 30, paddingHorizontal: 20, paddingVertical: 10 },
  resetTxt: { fontSize: 16, fontWeight: '600' },
}));
