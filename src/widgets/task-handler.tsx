import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { initPlayer, next, playTracks, previous, togglePlay } from '../lib/player';
import { useLibrary, usePlayer, useUser } from '../lib/store';
import { WIDGETS, type WidgetName } from './SonoraWidgets';
import { waitForHydration, widgetData } from './state';
import { refreshWidgets } from './sync';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Se ejecuta cuando Android pide pintar un widget o cuando se toca uno de sus botones. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const W = WIDGETS[props.widgetInfo.widgetName as WidgetName];
  if (!W) return;
  await waitForHydration();
  const render = () => props.renderWidget(<W d={widgetData()} />);

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      render();
      return;
    case 'WIDGET_CLICK':
      break;
    default:
      return;
  }

  await initPlayer(); // por si la app estaba cerrada
  const p = usePlayer.getState();
  switch (props.clickAction) {
    case 'PLAY_PAUSE':
      if (p.index < 0 || !p.queue.length) {
        const s = useUser.getState().settings;
        const all = useLibrary
          .getState()
          .tracks.filter((t) => t.duration >= s.minDuration && !s.hiddenFolders.includes(t.folder));
        if (all.length) playTracks(all, 0, { shuffle: true });
      } else togglePlay();
      break;
    case 'NEXT':
      next();
      break;
    case 'PREV':
      previous();
      break;
    case 'FAV': {
      const id = p.queue[p.index];
      if (id) useUser.getState().toggleFavorite(id);
      break;
    }
  }
  // Damos tiempo al reproductor para que informe el nuevo estado
  render();
  await wait(600);
  refreshWidgets();
}
