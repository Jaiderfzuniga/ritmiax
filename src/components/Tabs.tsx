import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { buildSlotMix, SLOTS, useSlotMix } from '../lib/discover';
import { Group, SMART, SmartId, useGroups, useMonthTop, useSmartLists } from '../lib/collections';
import { plural } from '../lib/format';
import { playTracks, shufflePlay } from '../lib/player';
import { useLibrary, useUser, useVisibleTracks } from '../lib/store';
import { bigNumber, useYearStats } from '../lib/yearStats';
import { useRuleCounts } from '../lib/rules';
import { CollectionKind, Track, UNKNOWN } from '../lib/types';
import { Artwork } from './Artwork';
import { MINI_HEIGHT } from './MiniPlayer';
import { DjCard } from './Dj';
import { HScroll } from './HScroll';
import { MixCard } from './MixCard';
import { openPrompt } from './Sheets';
import { TrackRow } from './TrackRow';
import { C, EmptyState, IconButton, PillButton, PlayBar, SectionTitle, useAccent, themed } from './ui';

const BOTTOM = { paddingBottom: MINI_HEIGHT + 48 };
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function openCollection(kind: CollectionKind, id: string) {
  router.push({ pathname: '/collection/[kind]/[id]', params: { kind, id } });
}

function CountHeader({ text, right }: { text: string; right?: React.ReactNode }) {
  const scanning = useLibrary((s) => s.scanning);
  return (
    <View style={styles.countRow}>
      <Text style={styles.count}>
        {text}
        {scanning ? <Text style={styles.scanning}> (Escaneando…)</Text> : null}
      </Text>
      <View style={styles.countRight}>{right}</View>
    </View>
  );
}

export function NoMusic({ onScan }: { onScan: () => void }) {
  return (
    <EmptyState
      icon="musical-notes-outline"
      title="Aún no hay música"
      text={
        Platform.OS === 'web'
          ? 'En el navegador elige tus archivos de audio para probar la app.'
          : 'Busca las canciones guardadas en tu teléfono.'
      }
      action={<PillButton icon="scan-circle-outline" label={Platform.OS === 'web' ? 'Elegir archivos' : 'Escanear música'} onPress={onScan} />}
    />
  );
}

/* ───────────── Para ti ───────────── */

export function ForYouTab({ onScan }: { onScan: () => void }) {
  const tracks = useVisibleTracks();
  const smart = useSmartLists();
  const top = useMonthTop(3);
  const artists = useGroups('artist');
  const now = useSlotMix();
  if (!tracks.length) return <NoMusic onScan={onScan} />;
  const slot = SLOTS[now.slot];

  const month = MONTHS[new Date().getMonth()].toUpperCase();
  const SMART_GLYPH: Partial<Record<SmartId, string>> = { top: '🔥', favorites: '❤️', added: '✨' };
  const coverOf = (list: Track[]) => list.find((t) => t.artwork)?.artwork;
  const mixes = [
    ...SLOTS.map((sl, n) => ({ n, sl }))
      .filter(({ n }) => n !== now.slot)
      .map(({ n, sl }) => ({
        key: `slot${n}`,
        kind: 'smart' as const,
        title: sl.name,
        sub: 'Según la hora',
        colors: sl.colors,
        glyph: sl.emoji,
        tag: 'MIX',
        cover: undefined as string | undefined,
        play: () => playTracks(buildSlotMix(n, tracks), 0, { shuffle: false }),
      })),
    ...(['top', 'favorites', 'added'] as SmartId[])
      .filter((id) => smart[id].length)
      .map((id) => ({
        key: id,
        kind: 'smart' as const,
        title: SMART[id].name,
        sub: plural(smart[id].length, 'canción', 'canciones'),
        colors: SMART[id].colors as unknown as [string, string],
        glyph: SMART_GLYPH[id] ?? '🎵',
        tag: 'PARA TI',
        cover: coverOf(smart[id]),
        play: () => playTracks(smart[id], 0, { shuffle: false }),
      })),
    ...artists
      .filter((a) => a.name !== UNKNOWN && a.tracks.length > 1)
      .slice(0, 4)
      .map((a, i) => ({
        key: `a_${a.name}`,
        kind: 'artist' as const,
        title: `Mix de ${a.name}`,
        sub: plural(a.tracks.length, 'canción', 'canciones'),
        colors: (
          [
            ['#ff8a00', '#ff4d00'],
            ['#7b2ff7', '#f107a3'],
            ['#00c9a7', '#1170a8'],
            ['#f7c600', '#e05a00'],
          ] as [string, string][]
        )[i % 4],
        glyph: Array.from(a.name.trim())[0]?.toUpperCase() ?? '♪',
        tag: 'ARTISTA',
        cover: coverOf(a.tracks),
        play: () => playTracks(a.tracks, 0, { shuffle: true }),
      })),
  ];

  return (
    <ScrollView contentContainerStyle={BOTTOM}>
      <PlayBar variant="glass" onShuffle={() => shufflePlay(tracks)} onPlay={() => playTracks(tracks, 0, { shuffle: false })} />

      <DjCard />

      {now.tracks.length ? (
        <Pressable onPress={() => openCollection('smart', `slot${now.slot}`)} style={styles.nowWrap}>
          <LinearGradient colors={slot.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.now}>
            <Text style={styles.nowEmoji}>{slot.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.nowKicker}>AHORA MISMO</Text>
              <Text style={styles.nowTitle}>{slot.name}</Text>
              <Text style={styles.nowSub} numberOfLines={1}>
                Lo que sueles escuchar a esta hora · {plural(now.tracks.length, 'canción', 'canciones')}
              </Text>
            </View>
            <Pressable
              onPress={() => playTracks(now.tracks, 0, { shuffle: false })}
              style={styles.nowPlay}
              accessibilityLabel={`Reproducir ${slot.name}`}
            >
              <Ionicons name="play" size={24} color="#111" style={{ marginLeft: 3 }} />
            </Pressable>
          </LinearGradient>
        </Pressable>
      ) : null}

      <YearBanner />

      <SectionTitle
        right={
          <View style={[styles.badge, { backgroundColor: '#ff2d55' }]}>
            <Text style={styles.badgeTxt}>Este mes</Text>
          </View>
        }
      >
        Resumen de música
      </SectionTitle>
      <View style={styles.summary}>
        <LinearGradient colors={['#6b2bd9', '#8e3fe0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summaryHead}>
          <Text style={styles.summaryYear}>{new Date().getFullYear()}</Text>
          <Text style={styles.summaryMonth}>{month} ✦</Text>
          {top.length ? (
            <Pressable onPress={() => playTracks(top, 0, { shuffle: false })} style={styles.summaryPlay} accessibilityLabel="Reproducir resumen">
              <Ionicons name="play" size={22} color="#fff" style={{ marginLeft: 3 }} />
            </Pressable>
          ) : null}
        </LinearGradient>
        <View style={styles.summaryBody}>
          {top.length ? (
            top.map((t, i) => (
              <TrackRow key={t.id} track={t} rank={i + 1} right="none" onPress={() => playTracks(top, i, { shuffle: false })} />
            ))
          ) : (
            <Text style={styles.summaryEmpty}>Escucha algunas canciones y aquí aparecerá tu top del mes.</Text>
          )}
        </View>
      </View>

      {mixes.length ? (
        <>
          <SectionTitle>Tus mejores recomendaciones</SectionTitle>
          <Text style={styles.sectionSub}>La música a la que siempre vuelves</Text>
          <HScroll contentContainerStyle={styles.hList}>
            {mixes.map((m) => (
              <MixCard
                key={m.key}
                title={m.title}
                sub={m.sub}
                colors={m.colors}
                glyph={m.glyph}
                tag={m.tag}
                cover={m.cover}
                onOpen={() => openCollection(m.kind, m.kind === 'smart' ? m.key : m.key.slice(2))}
                onPlay={m.play}
              />
            ))}
          </HScroll>
        </>
      ) : null}

      {smart.played.length ? (
        <>
          <SectionTitle
            right={<IconButton name="chevron-forward" color={C.sub} onPress={() => openCollection('smart', 'played')} label="Ver todo" />}
          >
            Escuchado recientemente
          </SectionTitle>
          <HScroll contentContainerStyle={styles.hList}>
            {smart.played.slice(0, 12).map((t, i) => (
              <Pressable key={t.id} style={{ width: 120 }} onPress={() => playTracks(smart.played, i, { shuffle: false })}>
                <Artwork uri={t.artwork} size={120} radius={14} tinted seed={t.title} />
                <Text numberOfLines={1} style={styles.cardTitle}>{t.title}</Text>
                <Text numberOfLines={1} style={styles.cardSub}>{t.artist}</Text>
              </Pressable>
            ))}
          </HScroll>
        </>
      ) : null}
    </ScrollView>
  );
}

/** Tarjeta que abre el resumen del año (tipo historias). */
function YearBanner() {
  const y = useYearStats();
  if (y.plays < 3) return null;
  const song = y.topTracks[0]?.track;
  return (
    <Pressable onPress={() => router.push('/year')} style={styles.yearWrap} accessibilityLabel={`Ver tu resumen de ${y.year}`}>
      <LinearGradient colors={['#ff3d77', '#7b2ff7', '#1e5fd6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.year}>
        <Text style={styles.yearBig}>{y.year}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.yearKicker}>TU AÑO EN MÚSICA 🎁</Text>
          <Text style={styles.yearTitle}>Mira tu resumen de {y.year}</Text>
          <Text style={styles.yearSub} numberOfLines={1}>
            {bigNumber(y.minutes)} minutos{song ? ` · ${song.title}` : ''}
          </Text>
        </View>
        <View style={styles.yearGo}>
          <Ionicons name="play" size={20} color="#111" style={{ marginLeft: 2 }} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

/* ───────────── Canciones ───────────── */

const SORTS = [
  { key: 'date', label: 'Fecha', fn: (a: Track, b: Track) => b.addedAt - a.addedAt },
  { key: 'title', label: 'Título', fn: (a: Track, b: Track) => a.title.localeCompare(b.title) },
  { key: 'artist', label: 'Artista', fn: (a: Track, b: Track) => a.artist.localeCompare(b.artist) },
  { key: 'duration', label: 'Duración', fn: (a: Track, b: Track) => b.duration - a.duration },
];

export function SongsTab({ onScan }: { onScan: () => void }) {
  const tracks = useVisibleTracks();
  const [sort, setSort] = useState(0);
  const sorted = useMemo(() => tracks.slice().sort(SORTS[sort].fn), [tracks, sort]);
  if (!tracks.length) return <NoMusic onScan={onScan} />;

  return (
    <FlatList
      data={sorted}
      keyExtractor={(t) => t.id}
      contentContainerStyle={BOTTOM}
      ListHeaderComponent={
        <>
          <CountHeader
            text={plural(tracks.length, 'Canción', 'Canciones')}
            right={
              <Pressable onPress={() => setSort((sort + 1) % SORTS.length)} style={styles.sortBtn} hitSlop={8}>
                <Ionicons name="swap-vertical" size={20} color={C.text} />
                <Text style={styles.sortTxt}>{SORTS[sort].label}</Text>
              </Pressable>
            }
          />
          <PlayBar onShuffle={() => shufflePlay(sorted)} onPlay={() => playTracks(sorted, 0, { shuffle: false })} />
        </>
      }
      renderItem={({ item, index }) => <TrackRow track={item} onPress={() => playTracks(sorted, index)} />}
      initialNumToRender={14}
      windowSize={11}
    />
  );
}

/* ───────────── Listas ───────────── */

export function PlaylistsTab() {
  const smart = useSmartLists();
  const playlists = useUser((s) => s.playlists);
  const createPlaylist = useUser((s) => s.createPlaylist);
  const renamePlaylist = useUser((s) => s.renamePlaylist);
  const deletePlaylist = useUser((s) => s.deletePlaylist);
  const smartLists = useUser((s) => s.smartLists);
  const deleteSmartList = useUser((s) => s.deleteSmartList);
  const ruleCounts = useRuleCounts();

  const editSmart = (id: string) => router.push({ pathname: '/smart/[id]', params: { id } });
  const manageSmart = (id: string, name: string) => {
    if (Platform.OS === 'web') return editSmart(id);
    Alert.alert(name, undefined, [
      { text: 'Editar reglas', onPress: () => editSmart(id) },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          Alert.alert('¿Eliminar la lista?', `"${name}" se borrará. Las canciones seguirán en tu teléfono.`, [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Eliminar', style: 'destructive', onPress: () => deleteSmartList(id) },
          ]),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const newList = () => openPrompt({ title: 'Nueva lista', confirm: 'Crear', onSubmit: (n) => createPlaylist(n) });
  const manage = (id: string, name: string) => {
    const rename = () => openPrompt({ title: 'Renombrar lista', initial: name, confirm: 'Guardar', onSubmit: (n) => renamePlaylist(id, n) });
    const remove = () => deletePlaylist(id);
    if (Platform.OS === 'web') {
      // Alert con botones no existe en web: renombrar es la acción más segura
      rename();
      return;
    }
    Alert.alert(name, undefined, [
      { text: 'Renombrar', onPress: rename },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          Alert.alert('¿Eliminar la lista?', `"${name}" se borrará. Las canciones seguirán en tu teléfono.`, [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Eliminar', style: 'destructive', onPress: remove },
          ]),
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={BOTTOM}>
      <CountHeader
        text={plural(playlists.length + smartLists.length + 4, 'Lista de reproducción', 'Listas de reproducción')}
        right={<IconButton name="add" size={30} onPress={newList} label="Nueva lista" />}
      />
      {(Object.keys(SMART) as SmartId[]).map((id) => (
        <ListRow
          key={id}
          onPress={() => openCollection('smart', id)}
          title={SMART[id].name}
          sub={plural(smart[id].length, 'canción', 'canciones')}
          art={
            <LinearGradient colors={SMART[id].colors as unknown as [string, string]} style={styles.smartIcon}>
              <Ionicons name={SMART[id].icon} size={30} color="#fff" />
            </LinearGradient>
          }
        />
      ))}
      <Text style={styles.subhead}>Listas inteligentes ({smartLists.length})</Text>
      {smartLists.length === 0 ? (
        <Text style={styles.smartHint}>Pon reglas como «favoritas de un artista que no escucho hace un mes» y la lista se arma y se actualiza sola.</Text>
      ) : null}
      {smartLists.map((l) => (
        <ListRow
          key={l.id}
          onPress={() => openCollection('smart', `rule:${l.id}`)}
          onMore={() => manageSmart(l.id, l.name)}
          title={l.name}
          sub={`${plural(ruleCounts[l.id] ?? 0, 'canción', 'canciones')} · se actualiza sola`}
          art={
            <LinearGradient colors={['#7b2ff7', '#ff3d77']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.smartIcon}>
              <Text style={{ fontSize: 30 }}>{l.emoji}</Text>
            </LinearGradient>
          }
        />
      ))}
      <PillButton icon="sparkles-outline" label="Crear lista inteligente" onPress={() => router.push({ pathname: '/smart/[id]', params: { id: 'new' } })} />
      <Text style={styles.subhead}>Mis listas de reproducción ({playlists.length})</Text>
      {playlists.length === 0 ? (
        <PillButton icon="add" label="Crear una lista" onPress={newList} />
      ) : (
        playlists.map((p) => (
          <ListRow
            key={p.id}
            onPress={() => openCollection('playlist', p.id)}
            onMore={() => manage(p.id, p.name)}
            title={p.name}
            sub={plural(p.trackIds.length, 'canción', 'canciones')}
            art={<Artwork size={64} radius={12} seed={p.name} tinted />}
          />
        ))
      )}
    </ScrollView>
  );
}

function ListRow({ title, sub, art, onPress, onMore }: { title: string; sub: string; art: React.ReactNode; onPress: () => void; onMore?: () => void }) {
  return (
    <Pressable onPress={onPress} onLongPress={onMore} android_ripple={{ color: C.ripple }} style={styles.listRow}>
      {art}
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={styles.listTitle}>{title}</Text>
        <Text numberOfLines={1} style={styles.listSub}>{sub}</Text>
      </View>
      {onMore ? <IconButton name="ellipsis-vertical" size={18} color={C.sub} onPress={onMore} label="Opciones" /> : null}
    </Pressable>
  );
}

/* ───────────── Carpetas ───────────── */

export function FoldersTab({ onScan }: { onScan: () => void }) {
  const groups = useGroups('folder');
  const accent = useAccent();
  const hidden = useUser((s) => s.settings.hiddenFolders);
  const setSettings = useUser((s) => s.setSettings);

  const hide = (name: string) => {
    if (Platform.OS === 'web') return setSettings({ hiddenFolders: [...hidden, name] });
    Alert.alert('Ocultar carpeta', `Las canciones de "${name}" no aparecerán en la biblioteca. Puedes volver a mostrarlas en Ajustes.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Ocultar', onPress: () => setSettings({ hiddenFolders: [...hidden, name] }) },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={BOTTOM}>
      <CountHeader text={plural(groups.length, 'Carpeta', 'Carpetas')} />
      {groups.map((g) => (
        <ListRow
          key={g.name}
          onPress={() => openCollection('folder', g.name)}
          onMore={() => hide(g.name)}
          title={g.name}
          sub={plural(g.tracks.length, 'canción', 'canciones')}
          art={<Ionicons name="folder" size={56} color={accent} style={{ width: 64, textAlign: 'center' }} />}
        />
      ))}
      {hidden.length ? (
        <ListRow
          onPress={() => router.push('/settings')}
          title="Música oculta"
          sub={plural(hidden.length, 'carpeta', 'carpetas')}
          art={<Ionicons name="eye-off" size={44} color={accent} style={{ width: 64, textAlign: 'center' }} />}
        />
      ) : null}
      <Text style={styles.hint}>¿No encuentras una carpeta?{'\n'}Vuelve a escanear para actualizar la biblioteca</Text>
      <PillButton icon="scan-circle-outline" label={Platform.OS === 'web' ? 'Elegir archivos' : 'Escanear música'} onPress={onScan} />
    </ScrollView>
  );
}

/* ───────────── Álbumes ───────────── */

export function AlbumsTab() {
  const groups = useGroups('album');
  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.name}
      numColumns={2}
      contentContainerStyle={BOTTOM}
      columnWrapperStyle={{ paddingHorizontal: 16, gap: 18 }}
      ListHeaderComponent={<CountHeader text={plural(groups.length, 'Álbum', 'Álbumes')} />}
      renderItem={({ item }) => <AlbumCard group={item} />}
    />
  );
}

function AlbumCard({ group }: { group: Group }) {
  const art = group.tracks.find((t) => t.artwork)?.artwork;
  const artist = group.tracks[0]?.artist ?? UNKNOWN;
  return (
    <Pressable style={styles.album} onPress={() => openCollection('album', group.name)}>
      <View>
        <View style={styles.vinyl}>
          <View style={styles.vinylHole} />
        </View>
        <Artwork uri={art} size={ALBUM_W - 22} radius={16} seed={group.name} />
        <Text style={styles.albumCount}>{plural(group.tracks.length, 'canción', 'canciones')}</Text>
      </View>
      <Text numberOfLines={1} style={styles.albumTitle}>{group.name}</Text>
      <Text numberOfLines={1} style={styles.listSub}>{artist}</Text>
    </Pressable>
  );
}

/* ───────────── Artistas / Géneros ───────────── */

export function ArtistsTab() {
  return <PeopleList kind="artist" label={['Artista', 'Artistas']} />;
}

export function GenresTab() {
  return <PeopleList kind="genre" label={['Género', 'Géneros']} />;
}

function PeopleList({ kind, label }: { kind: 'artist' | 'genre'; label: [string, string] }) {
  const groups = useGroups(kind);
  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.name}
      contentContainerStyle={BOTTOM}
      ListHeaderComponent={<CountHeader text={plural(groups.length, label[0], label[1])} />}
      renderItem={({ item }) => {
        const albums = new Set(item.tracks.map((t) => t.album)).size;
        return (
          <ListRow
            onPress={() => openCollection(kind, item.name)}
            title={item.name}
            sub={`${plural(albums, 'álbum', 'álbumes')} | ${plural(item.tracks.length, 'canción', 'canciones')}`}
            art={
              item.name === UNKNOWN ? (
                <Artwork size={64} radius={12} icon={kind === 'artist' ? 'person' : 'pricetag'} />
              ) : (
                <Artwork size={64} radius={12} seed={item.name} letter={item.name} />
              )
            }
          />
        );
      }}
    />
  );
}

const ALBUM_W = 170;

const styles = themed(() => ({
  nowWrap: { marginHorizontal: 16, marginTop: 14 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22 },
  nowEmoji: { fontSize: 44 },
  nowKicker: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  nowTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 2 },
  nowSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 3 },
  nowPlay: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  count: { color: C.text, fontSize: 22 },
  scanning: { color: C.sub, fontSize: 16 },
  countRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: C.card },
  sortTxt: { color: C.text, fontSize: 14 },
  badge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginRight: 'auto', marginLeft: 10 },
  badgeTxt: { color: '#fff', fontSize: 12, fontWeight: '700' },
  smartHint: { color: C.sub, fontSize: 14, lineHeight: 20, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 2 },
  yearWrap: { marginHorizontal: 16, marginTop: 18, borderRadius: 22, overflow: 'hidden' },
  year: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, minHeight: 104 },
  yearBig: { position: 'absolute', right: 60, top: -8, fontSize: 84, fontWeight: '900', color: 'rgba(255,255,255,0.12)' },
  yearKicker: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  yearTitle: { color: '#fff', fontSize: 21, fontWeight: '900', marginTop: 4 },
  yearSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 4 },
  yearGo: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  summary: { marginHorizontal: 16, borderRadius: 24, overflow: 'hidden', backgroundColor: C.light ? '#ece4fb' : '#4a2393' },
  summaryHead: { height: 108, paddingHorizontal: 22, justifyContent: 'center' },
  summaryYear: { position: 'absolute', left: 18, top: 6, fontSize: 64, fontWeight: '900', color: 'rgba(255,255,255,0.08)' },
  summaryMonth: { color: '#fff', fontSize: 38, fontWeight: '900', letterSpacing: 0.5 },
  summaryPlay: {
    position: 'absolute',
    right: 22,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBody: { paddingVertical: 10 },
  summaryEmpty: { color: C.sub, fontSize: 15, padding: 20, lineHeight: 21 },
  sectionSub: { color: C.sub, fontSize: 15, paddingHorizontal: 16, marginTop: -6, marginBottom: 12 },
  hList: { paddingHorizontal: 16, gap: 14 },
  cardTitle: { color: C.text, fontSize: 14, marginTop: 8 },
  cardSub: { color: C.sub, fontSize: 12, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 8 },
  listTitle: { color: C.text, fontSize: 18 },
  listSub: { color: C.sub, fontSize: 14 },
  smartIcon: { width: 64, height: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  subhead: { color: C.sub, fontSize: 18, paddingHorizontal: 16, marginTop: 22, marginBottom: 6 },
  hint: { color: C.faint, fontSize: 14, textAlign: 'center', marginTop: 36, lineHeight: 22 },
  album: { flex: 1, marginBottom: 20 },
  vinyl: {
    position: 'absolute',
    right: -2,
    top: 10,
    width: ALBUM_W - 42,
    height: ALBUM_W - 42,
    borderRadius: 999,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: '#26262e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylHole: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#26262e' },
  albumCount: { position: 'absolute', left: 12, bottom: 10, color: '#fff', fontSize: 13, textShadowColor: '#000', textShadowRadius: 6 },
  albumTitle: { color: C.text, fontSize: 18, fontWeight: '700', marginTop: 10 },
}));
