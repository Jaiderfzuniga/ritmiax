import type { ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { lockPager } from './Pager';

/**
 * Fila que se desliza de lado dentro de las pestañas.
 * En Android las pestañas (PagerView) se quedan con el deslizamiento lateral y la fila no se mueve,
 * así que mientras el dedo está sobre la fila se bloquean las pestañas.
 */
export function HScroll({ children, contentContainerStyle }: { children: ReactNode; contentContainerStyle?: StyleProp<ViewStyle> }) {
  const release = () => lockPager(false);
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={contentContainerStyle}
      onTouchStart={() => lockPager(true)}
      onTouchEnd={release}
      onTouchCancel={release}
      onScrollEndDrag={release}
      onMomentumScrollEnd={release}
    >
      {children}
    </ScrollView>
  );
}
