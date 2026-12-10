import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Drawer } from '../components/Drawer';
import { MiniPlayer } from '../components/MiniPlayer';
import { Pager } from '../components/Pager';
import { TabBar } from '../components/TabBar';
import { AlbumsTab, ArtistsTab, FoldersTab, ForYouTab, GenresTab, PlaylistsTab, SongsTab } from '../components/Tabs';
import { IconButton, themed } from '../components/ui';
import { getPermissionStatus, importFilesWeb, scanLibrary } from '../lib/library';
import { useLibrary, useUser } from '../lib/store';
import { showToast } from '../lib/toast';

const TABS = ['Para ti', 'Canciones', 'Listas', 'Carpetas', 'Álbumes', 'Artistas', 'Géneros'];

export default function Home() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const onboarded = useUser((s) => s.settings.onboarded);

  const scan = useCallback(async (silent = false) => {
    if (Platform.OS === 'web') {
      const n = await importFilesWeb();
      if (n) showToast(`${n} canciones añadidas`);
      return;
    }
    const res = await scanLibrary();
    if (res.ok) {
      if (!silent) showToast(`${res.count} canciones detectadas`);
    } else if (res.reason === 'denied') {
      Alert.alert(
        'Permiso necesario',
        'Para mostrar tu música, la app necesita acceso a los archivos de audio del teléfono.',
        [
          { text: 'Ahora no', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
        ],
      );
    } else if (!silent) {
      showToast('No se pudo escanear la música', 'error');
    }
  }, []);

  // Al abrir: si ya hay permiso, actualiza en silencio; si es la primera vez, pide permiso.
  useEffect(() => {
    if (Platform.OS === 'web' || !useUser.getState().settings.onboarded) return;
    (async () => {
      const empty = useLibrary.getState().tracks.length === 0;
      if (empty || (await getPermissionStatus())) scan(!empty);
    })();
  }, [scan]);

  const onScan = () => scan(false);

  // La primera vez se muestra la bienvenida
  if (!onboarded) return <Redirect href="/welcome" />;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.header}>
        <IconButton name="menu" size={30} onPress={() => setDrawer(true)} label="Menú" />
        <Pressable onPress={() => setTab(0)} style={styles.summaryPill}>
          <Text style={styles.summaryTxt}>Tu resumen</Text>
          <Ionicons name="sparkles" size={14} color="#7c6cf0" />
        </Pressable>
        <View style={{ flex: 1 }} />
        <IconButton name="color-palette-outline" size={26} onPress={() => router.push('/theme')} label="Tema" />
        <IconButton name="search" size={26} onPress={() => router.push('/search')} label="Buscar" />
        <IconButton name="settings-outline" size={26} onPress={() => router.push('/settings')} label="Ajustes" />
      </View>

      <TabBar tabs={TABS} active={tab} onChange={setTab} />

      <Pager page={tab} onPageChange={setTab}>
        {[
          <ForYouTab key="0" onScan={onScan} />,
          <SongsTab key="1" onScan={onScan} />,
          <PlaylistsTab key="2" />,
          <FoldersTab key="3" onScan={onScan} />,
          <AlbumsTab key="4" />,
          <ArtistsTab key="5" />,
          <GenresTab key="6" />,
        ]}
      </Pager>

      <MiniPlayer />

      <Drawer open={drawer} onClose={() => setDrawer(false)} onScan={onScan} onGoTab={setTab} />
    </View>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6, height: 56 },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f1ecff',
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 19,
    marginLeft: 6,
  },
  summaryTxt: { color: '#3b2a8f', fontSize: 15, fontWeight: '700' },
}));
