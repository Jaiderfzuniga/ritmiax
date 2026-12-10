import { requireOptionalNativeModule } from 'expo';
import { NativeModules, Platform, Share, TurboModuleRegistry } from 'react-native';
import type { captureRef as CaptureRef } from 'react-native-view-shot';
import { UNKNOWN, type Track } from './types';

/**
 * La tarjeta se convierte en imagen con módulos nativos que solo trae el APK nuevo.
 * En un APK viejo (o en la web) se comparte un texto en su lugar, sin romper nada.
 */
export function canShareImage(): boolean {
  if (Platform.OS === 'web') return false;
  const shot = TurboModuleRegistry.get('RNViewShot') ?? NativeModules.RNViewShot;
  return !!shot && !!requireOptionalNativeModule('ExpoSharing');
}

function shareText(track: Track) {
  const by = track.artist && track.artist !== UNKNOWN ? ` de ${track.artist}` : '';
  return `🎧 Estoy escuchando "${track.title}"${by} en Ritmiax 🎶`;
}

/** Comparte la tarjeta como imagen (o el texto si no se puede). */
export async function shareTrackCard(
  view: Parameters<typeof CaptureRef>[0] | null,
  track: Track,
  size?: { w: number; h: number },
): Promise<'image' | 'text' | 'cancelled'> {
  if (view && canShareImage()) {
    const { captureRef } = await import('react-native-view-shot');
    const Sharing = await import('expo-sharing');
    // Imagen grande (1080 px de ancho, como una foto de historia) y en JPG, sin transparencias
    const out = size && size.w > 0 ? { width: 1080, height: Math.round((1080 * size.h) / size.w) } : {};
    const uri = await captureRef(view, { format: 'jpg', quality: 0.95, result: 'tmpfile', ...out });
    await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: 'Compartir canción' });
    return 'image';
  }
  const res = await Share.share({ message: shareText(track) });
  return res.action === Share.dismissedAction ? 'cancelled' : 'text';
}
