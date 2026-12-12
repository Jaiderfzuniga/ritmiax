import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, Text, View } from 'react-native';
import { Artwork } from '../../../components/Artwork';
import { MiniPlayer, MINI_HEIGHT } from '../../../components/MiniPlayer';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { openPlaylistPicker } from '../../../components/Sheets';
import { TrackRow } from '../../../components/TrackRow';
import { C, EmptyState, IconButton, PlayBar, themed } from '../../../components/ui';
import { useCollection } from '../../../lib/collections';
import { describeRule, ruleIsEmpty } from '../../../lib/rules';
import { useUser } from '../../../lib/store';
import { changeCover } from '../../../lib/edits';
import { plural } from '../../../lib/format';
import { playTracks, shufflePlay } from '../../../lib/player';
import type { CollectionKind } from '../../../lib/types';

const SUBTITLE: Record<CollectionKind, string> = {
  playlist: 'Lista de reproducción',
  smart: 'Lista automática',
  album: 'Álbum',
  artist: 'Artista',
  folder: 'Carpeta',
  genre: 'Género',
};

export default function CollectionScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: CollectionKind; id: string }>();
  const { title, tracks, editable } = useCollection(kind, id);
  const art = tracks.find((t) => t.artwork)?.artwork;
  const minutes = Math.round(tracks.reduce((a, t) => a + t.duration, 0) / 60);
  const ruleId = kind === 'smart' && id.startsWith('rule:') ? id.slice(5) : undefined;
  const ruleList = useUser((s) => (ruleId ? s.smartLists.find((l) => l.id === ruleId) : undefined));
  const rulesText = ruleList
    ? ruleList.rules
        .filter((r) => !ruleIsEmpty(r))
        .map(describeRule)
        .join(ruleList.match === 'all' ? ' · ' : ' o ')
    : '';

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title=""
        right={
          tracks.length || ruleList ? (
            <View style={{ flexDirection: 'row' }}>
              {ruleList ? (
                <IconButton name="create-outline" onPress={() => router.push({ pathname: '/smart/[id]', params: { id: ruleList.id } })} label="Editar reglas" />
              ) : null}
              {kind === 'album' || kind === 'playlist' ? (
                <IconButton name="image-outline" onPress={() => changeCover(tracks.map((t) => t.id))} label="Cambiar portada" />
              ) : null}
              {tracks.length ? (
                <IconButton name="add-circle-outline" onPress={() => openPlaylistPicker(tracks.map((t) => t.id))} label="Añadir todo a una lista" />
              ) : null}
            </View>
          ) : null
        }
      />
      <FlatList
        data={tracks}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingBottom: MINI_HEIGHT + 40 }}
        ListHeaderComponent={
          <View>
            <View style={styles.hero}>
              <Artwork
                uri={art}
                size={140}
                radius={kind === 'artist' ? 70 : 18}
                seed={title}
                tinted
                letter={kind === 'artist' ? title : undefined}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.kind}>{ruleList ? 'Lista inteligente' : SUBTITLE[kind]}</Text>
                <Text style={styles.title} numberOfLines={3}>{title}</Text>
                <Text style={styles.meta}>
                  {plural(tracks.length, 'canción', 'canciones')}
                  {minutes ? ` · ${minutes} min` : ''}
                </Text>
                {ruleList ? (
                  <Text style={styles.rules} numberOfLines={3}>
                    ✨ Se actualiza sola{rulesText ? ` · ${rulesText}` : ''}
                  </Text>
                ) : null}
              </View>
            </View>
            {tracks.length ? <PlayBar onShuffle={() => shufflePlay(tracks)} onPlay={() => playTracks(tracks, 0, { shuffle: false })} /> : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="musical-notes-outline"
            title="No hay canciones aquí"
            text={
              editable
                ? 'Mantén pulsada una canción y elige "Añadir a una lista".'
                : ruleList
                  ? 'Ninguna canción cumple las reglas todavía. Toca el lápiz para cambiarlas.'
                  : undefined
            }
          />
        }
        renderItem={({ item, index }) => (
          <TrackRow track={item} right="none" playlistId={kind === 'playlist' ? id : undefined} onPress={() => playTracks(tracks, index)} />
        )}
      />
      <MiniPlayer />
    </View>
  );
}

const styles = themed(() => ({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 18, paddingBottom: 14 },
  kind: { color: C.sub, fontSize: 13, textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: '700' },
  title: { color: C.text, fontSize: 26, fontWeight: '800', marginTop: 4 },
  meta: { color: C.sub, fontSize: 14, marginTop: 6 },
  rules: { color: C.sub, fontSize: 13, marginTop: 6, lineHeight: 18 },
}));
