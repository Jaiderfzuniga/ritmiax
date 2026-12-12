import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Alert, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { openSleepTimer } from '../components/Sheets';
import { C, useAccent, themed } from '../components/ui';
import { exportBackup, importBackup } from '../lib/backup';
import { useErrorLog } from '../lib/errorLog';
import { askName } from '../lib/greeting';
import { importFilesWeb, scanLibrary } from '../lib/library';
import { refreshLockScreen } from '../lib/player';
import { useLibrary, useUser } from '../lib/store';
import { checkForUpdates, versionLabel } from '../lib/updates';

const MIN_OPTIONS = [0, 20, 60];
const FADE_OPTIONS = [2, 4, 6, 8, 10];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const settings = useUser((s) => s.settings);
  const setSettings = useUser((s) => s.setSettings);
  const scanning = useLibrary((s) => s.scanning);
  const count = useLibrary((s) => s.tracks.length);
  const errors = useErrorLog((s) => s.entries.length);

  const toggle = (value: boolean, onChange: (v: boolean) => void) => (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ true: accent + '88', false: C.cardStrong }}
      thumbColor={value ? accent : '#ccc'}
    />
  );

  const minLabel = settings.minDuration ? `Menos de ${settings.minDuration} segundos` : 'Mostrar todos los audios';

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Ajustes" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <Section accent={accent} title="Reproducción" />
        <Row
          icon="phone-portrait-outline"
          title="Controles en la pantalla de bloqueo"
          sub="Muestra la canción y los botones en la notificación y con la pantalla bloqueada"
          right={toggle(settings.lockScreenControls, (v) => {
            setSettings({ lockScreenControls: v });
            refreshLockScreen();
          })}
        />

        <Row
          icon="swap-horizontal-outline"
          title="Transición suave entre canciones"
          sub="La canción que termina se desvanece y la siguiente entra poco a poco"
          right={toggle(settings.crossfade, (v) => setSettings({ crossfade: v }))}
        />
        {settings.crossfade ? (
          <Row
            icon="time-outline"
            title="Duración de la transición"
            sub={`${settings.crossfadeSecs} segundos · toca para cambiar`}
            onPress={() => {
              const i = FADE_OPTIONS.indexOf(settings.crossfadeSecs);
              setSettings({ crossfadeSecs: FADE_OPTIONS[(i + 1) % FADE_OPTIONS.length] });
            }}
          />
        ) : null}
        <Row icon="alarm-outline" title="Temporizador de apagado" sub="Pausa la música después de un tiempo" onPress={openSleepTimer} />

        <Section accent={accent} title="Preferencias" />
        <Row
          icon="person-circle-outline"
          title="Tu nombre"
          sub={settings.userName ? `Te saludo como “${settings.userName}” al abrir la app` : 'Ponlo para que la app te salude al entrar'}
          onPress={() => askName()}
        />
        <Row
          icon="sunny-outline"
          title="Mantener pantalla encendida"
          sub="La pantalla no se apaga mientras estás en el reproductor"
          right={toggle(settings.keepScreenOn, (v) => setSettings({ keepScreenOn: v }))}
        />
        <Row
          icon="timer-outline"
          title="Ocultar audios cortos"
          sub={`${minLabel}. Útil para esconder notas de voz y tonos.`}
          onPress={() => {
            const i = MIN_OPTIONS.indexOf(settings.minDuration);
            setSettings({ minDuration: MIN_OPTIONS[(i + 1) % MIN_OPTIONS.length] });
          }}
        />

        <Section accent={accent} title="Biblioteca" />
        <Row
          icon="scan-circle-outline"
          title={Platform.OS === 'web' ? 'Elegir archivos de audio' : 'Escanear música'}
          sub={scanning ? 'Escaneando…' : `${count} canciones en la biblioteca`}
          onPress={() => (Platform.OS === 'web' ? importFilesWeb() : scanLibrary())}
        />
        <Row
          icon="copy-outline"
          title="Buscar canciones duplicadas"
          sub="Encuentra la misma canción repetida y borra las copias"
          onPress={() => router.push('/duplicates')}
        />
        {settings.hiddenFolders.length ? (
          <>
            <Text style={styles.subhead}>Carpetas ocultas</Text>
            {settings.hiddenFolders.map((f) => (
              <Row
                key={f}
                icon="eye-off-outline"
                title={f}
                sub="Toca para volver a mostrarla"
                onPress={() => setSettings({ hiddenFolders: settings.hiddenFolders.filter((x) => x !== f) })}
              />
            ))}
          </>
        ) : null}
        <Row
          icon="stats-chart-outline"
          title="Borrar historial y estadísticas"
          sub="Reinicia lo reproducido recientemente, tus mejores pistas y los resúmenes del mes y del año"
          onPress={() => {
            const clear = () => useUser.setState({ recent: [], playCounts: {}, monthly: {}, lastPlayed: {}, clock: {} });
            if (Platform.OS === 'web') return clear();
            Alert.alert('¿Borrar estadísticas?', 'Tus listas y favoritos no se tocan.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Borrar', style: 'destructive', onPress: clear },
            ]);
          }}
        />

        <Section accent={accent} title="Copia de seguridad" />
        <Row
          icon="save-outline"
          title="Guardar copia"
          sub="Tus listas, favoritos, iconos, nombres editados y portadas en un archivo. Guárdalo en Descargas o Google Drive."
          onPress={exportBackup}
        />
        <Row
          icon="refresh-circle-outline"
          title="Restaurar copia"
          sub="Elige un archivo de copia de Ritmiax (por ejemplo, en tu celular nuevo)"
          onPress={importBackup}
        />

        <Section accent={accent} title="Acerca de" />
        <Row
          icon="musical-notes-outline"
          title="Ritmiax"
          sub={`Versión ${Constants.expoConfig?.version ?? '1.0.0'} · ${versionLabel()}`}
        />
        <Row
          icon="cloud-download-outline"
          title="Buscar actualizaciones"
          sub="Descarga las mejoras nuevas y reinicia la app"
          onPress={() => checkForUpdates(true)}
        />
        <Row
          icon="bug-outline"
          title="Registro de errores"
          sub={`${errors ? `${errors} ${errors === 1 ? 'anotado' : 'anotados'}` : 'Sin errores'} · si algo falla, compártelo desde aquí. Nada se envía solo.`}
          onPress={() => router.push('/errors')}
        />
      </ScrollView>
    </View>
  );
}

function Section({ title, accent }: { title: string; accent: string }) {
  return <Text style={[styles.section, { color: accent }]}>{title}</Text>;
}

function Row({
  icon,
  title,
  sub,
  right,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} android_ripple={{ color: C.ripple }} style={styles.row}>
      <Ionicons name={icon} size={26} color={C.text} style={{ width: 30 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = themed(() => ({
  section: { fontSize: 20, fontWeight: '700', paddingHorizontal: 18, marginTop: 22, marginBottom: 6 },
  subhead: { color: C.sub, fontSize: 14, paddingHorizontal: 18, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 14 },
  title: { color: C.text, fontSize: 18 },
  sub: { color: C.sub, fontSize: 14, marginTop: 4, lineHeight: 19 },
}));
