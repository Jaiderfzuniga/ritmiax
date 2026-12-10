import { Ionicons } from '@expo/vector-icons';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../components/Artwork';
import { ScreenHeader } from '../components/ScreenHeader';
import { C, EmptyState, IconButton, useAccent, themed } from '../components/ui';
import { useQueueTracks } from '../lib/collections';
import { removeFromQueue, skipTo, toggleShuffle } from '../lib/player';
import { usePlayer } from '../lib/store';

export default function QueueScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const tracks = useQueueTracks();
  const index = usePlayer((s) => s.index);
  const shuffle = usePlayer((s) => s.shuffle);

  return (
    <View style={styles.wrap}>
      <ScreenHeader
        title="Cola de reproducción"
        icon="chevron-down"
        right={<IconButton name="shuffle" color={shuffle ? accent : C.sub} onPress={toggleShuffle} label="Aleatorio" />}
      />
      {tracks.length === 0 ? (
        <EmptyState icon="list-outline" title="La cola está vacía" text="Reproduce una canción o una lista para empezar." />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(t, i) => `${t.id}_${i}`}
          initialScrollIndex={Math.max(0, index - 2)}
          getItemLayout={(_, i) => ({ length: 68, offset: 68 * i, index: i })}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          renderItem={({ item, index: i }) => {
            const current = i === index;
            return (
              <Pressable onPress={() => skipTo(i)} style={[styles.row, current && { backgroundColor: C.card }]}>
                <Artwork uri={item.artwork} size={48} radius={8} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.title, current && { color: accent }, i < index && { color: C.faint }]}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.sub}>{item.artist}</Text>
                </View>
                {current ? (
                  <Ionicons name="volume-high" size={20} color={accent} />
                ) : (
                  <IconButton name="close" size={20} color={C.sub} onPress={() => removeFromQueue(i)} label="Quitar de la cola" />
                )}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = themed(() => ({
  wrap: { flex: 1, backgroundColor: C.scrim },
  row: { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  title: { color: C.text, fontSize: 16 },
  sub: { color: C.sub, fontSize: 13, marginTop: 3 },
}));
