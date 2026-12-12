import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { C, themed, useAccent } from '../components/ui';
import { shareErrorLog, useErrorLog, type LogEntry, type LogLevel } from '../lib/errorLog';

const LOOK: Record<LogLevel, { icon: keyof typeof Ionicons.glyphMap; color: string; label: string }> = {
  crash: { icon: 'alert-circle', color: '#ff5a5f', label: 'Cierre' },
  error: { icon: 'bug', color: '#ff9f43', label: 'Error' },
  warn: { icon: 'warning', color: '#f7c948', label: 'Aviso' },
};

function when(ms: number) {
  const d = new Date(ms);
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const h = d.getHours() % 12 || 12;
  return `${d.getDate()} ${months[d.getMonth()]}, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'a. m.' : 'p. m.'}`;
}

export default function ErrorsScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const entries = useErrorLog((s) => s.entries);
  const clear = useErrorLog((s) => s.clear);
  const list = entries.slice().reverse();

  const askClear = () => {
    if (Platform.OS === 'web') return clear();
    Alert.alert('¿Borrar el registro?', 'Se borran los errores anotados en este teléfono.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: clear },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Registro de errores" />
      <FlatList
        data={list}
        keyExtractor={(e, i) => `${e.at}-${i}`}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }}
        ListHeaderComponent={
          <View>
            <Text style={styles.intro}>
              Aquí se anota lo que falla en la app en este teléfono. Nada se envía solo: si algo anda mal, toca «Compartir» y mándalo por
              WhatsApp o correo para que se pueda arreglar.
            </Text>
            <View style={styles.actions}>
              <Pressable onPress={shareErrorLog} style={[styles.btn, { backgroundColor: accent }]} accessibilityRole="button">
                <Ionicons name="share-social" size={18} color="#111" />
                <Text style={[styles.btnTxt, { color: '#111' }]}>Compartir</Text>
              </Pressable>
              {entries.length ? (
                <Pressable onPress={askClear} style={styles.btn} accessibilityRole="button">
                  <Ionicons name="trash-outline" size={18} color={C.text} />
                  <Text style={styles.btnTxt}>Borrar</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ fontSize: 46 }}>✨</Text>
            <Text style={styles.emptyTitle}>Todo en orden</Text>
            <Text style={styles.emptyTxt}>No hay errores anotados.</Text>
          </View>
        }
        renderItem={({ item }) => <Row e={item} />}
      />
    </View>
  );
}

function Row({ e }: { e: LogEntry }) {
  const [open, setOpen] = useState(false);
  const look = LOOK[e.level];
  return (
    <Pressable onPress={() => e.detail && setOpen((o) => !o)} style={styles.row}>
      <Ionicons name={look.icon} size={22} color={look.color} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.meta}>
          {look.label} · {when(e.at)}
          {e.count > 1 ? ` · ${e.count} veces` : ''}
        </Text>
        <Text style={styles.msg} numberOfLines={open ? undefined : 3}>
          {e.msg}
        </Text>
        {e.detail ? (
          open ? (
            <Text style={styles.detail} selectable>
              {e.detail}
            </Text>
          ) : (
            <Text style={styles.more}>Toca para ver el detalle</Text>
          )
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() => ({
  intro: { color: C.sub, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 10 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.cardStrong, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 11 },
  btnTxt: { color: C.text, fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  meta: { color: C.sub, fontSize: 13, fontWeight: '600' },
  msg: { color: C.text, fontSize: 16, marginTop: 3, lineHeight: 21 },
  detail: { color: C.sub, fontSize: 12, marginTop: 8, lineHeight: 17, fontFamily: Platform.OS === 'android' ? 'monospace' : undefined },
  more: { color: C.faint, fontSize: 13, marginTop: 6 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 6 },
  emptyTitle: { color: C.text, fontSize: 20, fontWeight: '800' },
  emptyTxt: { color: C.sub, fontSize: 15 },
}));
