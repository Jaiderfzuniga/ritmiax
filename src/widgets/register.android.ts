import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './task-handler';

export function registerWidgets() {
  registerWidgetTaskHandler(widgetTaskHandler);
}
