import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '../lib/toast';
import { useAccent, themed } from './ui';

export function Toast() {
  const { message, kind } = useToast();
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  if (!message) return null;
  const error = kind === 'error';
  return (
    <View
      pointerEvents="none"
      style={[styles.toast, { top: insets.top + 10, backgroundColor: error ? '#d6344f' : accent }]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={error ? 'alert-circle' : 'checkmark-circle'} size={22} color="#fff" />
      <Text style={styles.txt} numberOfLines={2}>
        {message}
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
    zIndex: 20,
    elevation: 20,
  },
  txt: { color: '#fff', fontSize: 15, fontWeight: '600', flexShrink: 1 },
}));
