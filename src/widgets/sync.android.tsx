import { requestWidgetUpdate } from 'react-native-android-widget';
import { usePlayer, useUser } from '../lib/store';
import { WIDGETS, type WidgetName } from './SonoraWidgets';
import { widgetData } from './state';

let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let lastKey = '';

/** Vuelve a pintar todos los widgets que el usuario tenga en la pantalla de inicio. */
export function refreshWidgets() {
  const d = widgetData();
  lastKey = JSON.stringify(d);
  for (const name of Object.keys(WIDGETS) as WidgetName[]) {
    const W = WIDGETS[name];
    requestWidgetUpdate({ widgetName: name, renderWidget: () => <W d={d} /> }).catch(() => {});
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (JSON.stringify(widgetData()) !== lastKey) refreshWidgets();
  }, 250);
}

/** Actualiza los widgets cuando cambia la canción, play/pausa, favoritos o el color. */
export function startWidgetSync() {
  if (started) return;
  started = true;
  usePlayer.subscribe((s, prev) => {
    if (s.index !== prev.index || s.playing !== prev.playing || s.queue !== prev.queue) schedule();
  });
  useUser.subscribe((s, prev) => {
    if (s.favorites !== prev.favorites || s.theme.accent !== prev.theme.accent) schedule();
  });
  refreshWidgets();
}
