import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMonthTop } from '../lib/collections';
import { openSleepTimer } from './Sheets';
import { C, useAccent, themed } from './ui';

const W = Math.min(340, Dimensions.get('window').width * 0.8);

type Item = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void };

export function Drawer({ open, onClose, onScan, onGoTab }: { open: boolean; onClose: () => void; onScan: () => void; onGoTab: (tab: number) => void }) {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const [x] = useState(() => new Animated.Value(-W));
  const top = useMonthTop(1);

  useEffect(() => {
    Animated.timing(x, { toValue: open ? 0 : -W, duration: 220, useNativeDriver: true }).start();
  }, [open, x]);

  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const groups: Item[][] = [
    [
      { icon: 'library-outline', label: 'Biblioteca', onPress: go(() => onGoTab(1)) },
      { icon: 'albums-outline', label: 'Mis listas', onPress: go(() => onGoTab(2)) },
      { icon: 'search-outline', label: 'Buscar', onPress: go(() => router.push('/search')) },
      { icon: 'gift-outline', label: 'Resumen del año', onPress: go(() => router.push('/year')) },
      { icon: 'car-sport-outline', label: 'Modo carro', onPress: go(() => router.push('/car')) },
      { icon: 'alarm-outline', label: 'Temporizador de apagado', onPress: go(openSleepTimer) },
    ],
    [
      { icon: 'color-palette-outline', label: 'Aspecto de tema', onPress: go(() => router.push('/theme')) },
      { icon: 'scan-circle-outline', label: 'Escanear música', onPress: go(onScan) },
      { icon: 'settings-outline', label: 'Ajustes', onPress: go(() => router.push('/settings')) },
    ],
  ];

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Animated.View style={[styles.panel, { width: W, paddingTop: insets.top + 24, transform: [{ translateX: x }] }]}>
        <View style={styles.brandRow}>
          <Text style={styles.brand}>Ritmiax</Text>
          <View style={[styles.logo, { backgroundColor: accent }]}>
            <Ionicons name="musical-notes" size={26} color="#111" />
          </View>
        </View>

        <Pressable onPress={go(() => onGoTab(0))}>
          <LinearGradient colors={['#efe3ff', '#f6d9f0', '#cfe0ff']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Tu mes en música ✦</Text>
              <Text style={styles.cardSub} numberOfLines={2}>
                {top[0] ? `La más escuchada: ${top[0].title}` : 'Escucha música y aquí verás tu resumen'}
              </Text>
            </View>
            <View style={styles.cardArrow}>
              <Ionicons name="arrow-forward" size={18} color="#3b2a6b" />
            </View>
          </LinearGradient>
        </Pressable>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
        {groups.map((g, gi) => (
          <View key={gi} style={[styles.group, gi > 0 && styles.groupLine]}>
            {g.map((it) => (
              <Pressable key={it.label} onPress={it.onPress} style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
                <Ionicons name={it.icon} size={26} color={C.text} />
                <Text style={styles.itemTxt}>{it.label}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = themed(() => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: C.sheet,
    paddingHorizontal: 20,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  brand: { color: C.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  logo: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 18, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  cardTitle: { color: '#3b2a6b', fontSize: 19, fontWeight: '800' },
  cardSub: { color: '#5d5280', fontSize: 14, marginTop: 6 },
  cardArrow: { borderWidth: 1.5, borderColor: '#3b2a6b55', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  group: { paddingVertical: 8 },
  groupLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  item: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 16, paddingHorizontal: 4 },
  itemTxt: { color: C.text, fontSize: 18 },
}));
