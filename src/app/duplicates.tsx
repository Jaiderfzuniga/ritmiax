import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../components/Artwork';
import { ScreenHeader } from '../components/ScreenHeader';
import { C, EmptyState, useAccent, themed } from '../components/ui';
import { deleteTracks } from '../lib/deleteTrack';
import { findDuplicates } from '../lib/duplicates';
import { formatTime, plural } from '../lib/format';
import { playTracks } from '../lib/player';
import { useUser, useVisibleTracks } from '../lib/store';
import { UNKNOWN, type Track } from '../lib/types';

/** Canciones repetidas: Ritmiax sugiere cuál conservar y deja borrar las copias. */
export default function DuplicatesScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const tracks = useVisibleTracks();
  const favorites = useUser((s) => s.favorites);
  const counts = useUser((s) => s.playCounts);
  // Copia elegida por el usuario para conservar en cada grupo (si cambió la sugerida)
  const [keepOverride, setKeepOverride] = useState<Record<string, string>>({});

  const groups = useMemo(() => {
    const fav = new Set(favorites);
    // Preferir la copia favorita, con portada, con artista y la más escuchada
    const score = (t: Track) =>
      (fav.has(t.id) ? 100 : 0) + (t.artwork ? 20 : 0) + (t.artist !== UNKNOWN ? 10 : 0) + Math.min(9, counts[t.id] ?? 0);
    return findDuplicates(tracks, score);
  }, [tracks, favorites, counts]);

  const keepOf = (g: { key: string; tracks: Track[] }) =>
    g.tracks.find((t) => t.id === keepOverride[g.key]) ?? g.tracks[0];
  const copiesOf = (g: { key: string; tracks: Track[] }) => {
    const keep = keepOf(g);
    return g.tracks.filter((t) => t !== keep);
  };
  const allCopies = groups.flatMap(copiesOf);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Canciones duplicadas" />
      {groups.length === 0 ? (
        <EmptyState
          icon="checkmark-circle-outline"
          title="¡Todo limpio!"
          text="No encontramos canciones repetidas en tu biblioteca."
        />
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.key}
          contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
          ListHeaderComponent={
            <View style={styles.head}>
              <Text style={styles.intro}>
                Encontramos {plural(allCopies.length, 'copia de más', 'copias de más')} en{' '}
                {plural(groups.length, 'canción', 'canciones')}. Ritmiax marca cuál conservar: la favorita, la que tiene
                portada o la que más escuchas. Toca una canción para escucharla y comparar.
              </Text>
              <Pressable
                onPress={() => deleteTracks(allCopies)}
                style={[styles.bulk, { backgroundColor: accent }]}
                accessibilityLabel="Borrar todas las copias"
              >
                <Ionicons name="trash-outline" size={18} color="#111" />
                <Text style={styles.bulkTxt}>Borrar {plural(allCopies.length, 'copia', 'copias')}</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item: g }) => {
            const keep = keepOf(g);
            return (
              <View style={styles.group}>
                <Text style={styles.groupTitle} numberOfLines={1}>
                  {keep.title}
                </Text>
                {g.tracks.map((t) => {
                  const isKeep = t === keep;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => playTracks([t], 0, { shuffle: false })}
                      style={styles.row}
                      accessibilityLabel={`Escuchar ${t.filename}`}
                    >
                      <Artwork uri={t.artwork} size={44} radius={8} tinted seed={t.title} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.file} numberOfLines={1}>
                          {t.filename}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {[t.artist !== UNKNOWN ? t.artist : null, t.folder, t.duration ? formatTime(t.duration) : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      {isKeep ? (
                        <View style={[styles.keep, { borderColor: accent }]}>
                          <Text style={[styles.keepTxt, { color: accent }]}>Conservar</Text>
                        </View>
                      ) : (
                        <View style={styles.actions}>
                          <Pressable
                            onPress={() => setKeepOverride((o) => ({ ...o, [g.key]: t.id }))}
                            hitSlop={6}
                            style={styles.iconBtn}
                            accessibilityLabel="Conservar esta en su lugar"
                          >
                            <Ionicons name="checkmark-circle-outline" size={22} color={C.sub} />
                          </Pressable>
                          <Pressable
                            onPress={() => deleteTracks([t])}
                            hitSlop={6}
                            style={styles.iconBtn}
                            accessibilityLabel="Borrar esta copia"
                          >
                            <Ionicons name="trash-outline" size={21} color={C.danger} />
                          </Pressable>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = themed(() => ({
  head: { paddingHorizontal: 16, paddingBottom: 8 },
  intro: { color: C.sub, fontSize: 14, lineHeight: 20 },
  bulk: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
  },
  bulkTxt: { color: '#111', fontSize: 15, fontWeight: '800' },
  group: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: C.card,
  },
  groupTitle: { color: C.text, fontSize: 16, fontWeight: '800', paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  file: { color: C.text, fontSize: 14 },
  meta: { color: C.sub, fontSize: 12, marginTop: 2 },
  keep: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1.5 },
  keepTxt: { fontSize: 12, fontWeight: '800' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { padding: 6 },
}));
