import * as MediaLibrary from 'expo-media-library/legacy';
import { Alert, Platform } from 'react-native';
import { dropFromQueue } from './player';
import { useLibrary, useUser } from './store';
import { showToast } from './toast';
import type { Track } from './types';

function confirmDelete(t: Track): Promise<boolean> {
  const msg = `"${t.title}" se borrará de tu teléfono. No se puede deshacer.`;
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(msg) ?? true);
  return new Promise((resolve) =>
    Alert.alert('¿Eliminar canción?', msg, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Eliminar', style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}

/** Pregunta y borra la canción del teléfono (Android además muestra su propio aviso de confirmación). */
export async function deleteTrack(t: Track) {
  if (!(await confirmDelete(t))) return;
  if (Platform.OS !== 'web') {
    try {
      const ok = await MediaLibrary.deleteAssetsAsync([t.id]);
      if (!ok) return; // el usuario dijo que no en el aviso de Android
    } catch {
      showToast('No se pudo eliminar la canción', 'error');
      return;
    }
  }
  dropFromQueue(t.id);
  useLibrary.setState((s) => ({ tracks: s.tracks.filter((x) => x.id !== t.id) }));
  useUser.getState().forgetTrack(t.id);
  showToast('Canción eliminada');
}
