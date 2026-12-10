import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../components/Artwork';
import { MiniPlayer, MINI_HEIGHT } from '../components/MiniPlayer';
import { TrackRow } from '../components/TrackRow';
import { C, EmptyState, IconButton, useAccent, themed } from '../components/ui';
import { groupBy } from '../lib/collections';
import { playTracks } from '../lib/player';
import { useVisibleTracks } from '../lib/store';
import { Track, UNKNOWN } from '../lib/types';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

type Row = { type: 'header'; label: string } | { type: 'artist'; name: string; count: number } | { type: 'track'; track: Track; i: number };

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const tracks = useVisibleTracks();
  const [q, setQ] = useState('');

  const { songs, rows } = useMemo(() => {
    const query = norm(q.trim());
    if (!query) return { songs: [] as Track[], rows: [] as Row[] };
    const songs = tracks.filter((t) => norm(`${t.title} ${t.artist} ${t.album} ${t.filename}`).includes(query));
    const artists = groupBy(
      tracks.filter((t) => t.artist !== UNKNOWN && norm(t.artist).includes(query)),
      'artist',
    ).slice(0, 5);
    const rows: Row[] = [];
    if (artists.length) {
      rows.push({ type: 'header', label: 'Artistas' });
      artists.forEach((a) => rows.push({ type: 'artist', name: a.name, count: a.tracks.length }));
    }
    if (songs.length) {
      rows.push({ type: 'header', label: `Canciones (${songs.length})` });
      songs.slice(0, 200).forEach((track, i) => rows.push({ type: 'track', track, i }));
    }
    return { songs, rows };
  }, [q, tracks]);

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 6 }}>
      <View style={styles.bar}>
        <IconButton name="chevron-back" size={28} onPress={() => router.back()} label="Atrás" />
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={20} color={C.sub} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="Canciones, artistas, álbumes"
            placeholderTextColor={C.faint}
            selectionColor={accent}
            style={styles.input}
            returnKeyType="search"
          />
          {q ? <IconButton name="close-circle" size={20} color={C.sub} onPress={() => setQ('')} label="Borrar" /> : null}
        </View>
      </View>

      {q.trim() && rows.length === 0 ? (
        <EmptyState icon="search-outline" title="Sin resultados" text={`No encontramos nada para "${q.trim()}"`} />
      ) : (
        <FlatList
          data={rows}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: MINI_HEIGHT + 40 }}
          keyExtractor={(r, i) => (r.type === 'track' ? r.track.id : `${r.type}_${i}`)}
          renderItem={({ item }) => {
            if (item.type === 'header') return <Text style={styles.header}>{item.label}</Text>;
            if (item.type === 'artist')
              return (
                <Pressable
                  style={styles.artist}
                  onPress={() => router.push({ pathname: '/collection/[kind]/[id]', params: { kind: 'artist', id: item.name } })}
                >
                  <Artwork size={52} radius={26} seed={item.name} letter={item.name} />
                  <View>
                    <Text style={styles.artistName}>{item.name}</Text>
                    <Text style={styles.artistSub}>{item.count} canciones</Text>
                  </View>
                </Pressable>
              );
            return <TrackRow track={item.track} right="none" onPress={() => playTracks(songs, item.i, { shuffle: false })} />;
          }}
        />
      )}
      <MiniPlayer />
    </View>
  );
}

const styles = themed(() => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, marginBottom: 6 },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.card,
    borderRadius: 22,
    paddingLeft: 14,
    paddingRight: 4,
    height: 44,
  },
  input: { flex: 1, color: C.text, fontSize: 16, paddingVertical: 0 },
  header: { color: C.sub, fontSize: 15, fontWeight: '700', paddingHorizontal: 16, marginTop: 16, marginBottom: 6 },
  artist: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 7 },
  artistName: { color: C.text, fontSize: 17 },
  artistSub: { color: C.sub, fontSize: 13, marginTop: 2 },
}));
