import { trackSubtitle } from '../lib/format';
import { getTrack, useLibrary, usePlayer, useUser } from '../lib/store';
import type { WidgetData } from './SonoraWidgets';

/** Datos que pintan los widgets, sacados del estado actual de la app. */
export function widgetData(): WidgetData {
  const p = usePlayer.getState();
  const u = useUser.getState();
  const t = getTrack(p.queue[p.index]);
  const accent = (/^#[0-9a-fA-F]{6}$/.test(u.theme.accent) ? u.theme.accent : '#FF9F0A') as `#${string}`;
  if (!t) {
    return {
      title: 'Ritmiax',
      subtitle: 'Toca ▶ para escuchar tu música',
      playing: false,
      favorite: false,
      hasTrack: false,
      accent,
    };
  }
  return {
    title: t.title,
    subtitle: trackSubtitle(t),
    artwork: t.artwork?.startsWith('file://') ? t.artwork : undefined,
    playing: p.playing,
    favorite: u.favorites.includes(t.id),
    hasTrack: true,
    accent,
  };
}

/** Espera a que los datos guardados estén cargados (la app pudo arrancar desde el widget). */
export function waitForHydration(): Promise<void> {
  const stores = [useLibrary, useUser, usePlayer];
  const done = () => stores.every((s) => s.persist.hasHydrated());
  if (done()) return Promise.resolve();
  return new Promise((resolve) => {
    const subs = stores.map((s) =>
      s.persist.onFinishHydration(() => {
        if (done()) {
          subs.forEach((u) => u());
          resolve();
        }
      }),
    );
    if (done()) resolve();
  });
}
