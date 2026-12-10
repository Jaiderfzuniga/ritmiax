import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { showToast } from './toast';

let busy = false;

/** Texto corto para saber qué versión del código está corriendo. */
export function versionLabel(): string {
  if (Platform.OS === 'web' || !Updates.isEnabled) return 'web';
  if (Updates.isEmbeddedLaunch || !Updates.updateId) return 'de instalación';
  const d = Updates.createdAt;
  const when = d ? ` del ${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return `actualización${when}`;
}

/**
 * Busca una actualización. Si hay, la descarga y reinicia la app para aplicarla.
 * `manual`: el usuario tocó el botón, así que se le informa de todo.
 */
export async function checkForUpdates(manual = false) {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
    if (manual) showToast('Las actualizaciones sólo funcionan en la app instalada');
    return;
  }
  if (busy) return;
  busy = true;
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) {
      if (manual) showToast('Ya tienes la última versión');
      return;
    }
    showToast('Descargando actualización…');
    const f = await Updates.fetchUpdateAsync();
    if (!f.isNew) {
      if (manual) showToast('Ya tienes la última versión');
      return;
    }
    showToast('Actualización lista. Reiniciando…');
    setTimeout(() => Updates.reloadAsync().catch(() => {}), 1500);
  } catch {
    if (manual) showToast('No se pudo buscar actualizaciones. Revisa tu conexión.', 'error');
  } finally {
    busy = false;
  }
}
