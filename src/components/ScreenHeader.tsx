import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, IconButton, themed } from './ui';

export function ScreenHeader({ title, right, icon = 'chevron-back' }: { title: string; right?: ReactNode; icon?: 'chevron-back' | 'chevron-down' }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.row, { paddingTop: insets.top + 6 }]}>
      <IconButton name={icon} size={28} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} label="Atrás" />
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {right}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  title: { flex: 1, color: C.text, fontSize: 26, fontWeight: '700' },
}));
