import { ReactNode, useEffect, useRef } from 'react';
import { View } from 'react-native';
import PagerView from 'react-native-pager-view';

let active: PagerView | null = null;
let locked = false;

/** Bloquea o libera el deslizamiento entre pestañas (para filas horizontales dentro de ellas). */
export function lockPager(on: boolean) {
  if (on === locked) return;
  locked = on;
  active?.setScrollEnabled(!on);
}

/** Páginas deslizables (Android/iOS). La versión web está en Pager.web.tsx. */
export function Pager({ page, onPageChange, children }: { page: number; onPageChange: (p: number) => void; children: ReactNode[] }) {
  const ref = useRef<PagerView>(null);
  const current = useRef(page);

  useEffect(() => {
    active = ref.current;
    return () => {
      active = null;
      locked = false;
    };
  }, []);

  useEffect(() => {
    if (current.current !== page) {
      current.current = page;
      ref.current?.setPage(page);
    }
  }, [page]);

  return (
    <PagerView
      ref={ref}
      style={{ flex: 1 }}
      initialPage={page}
      offscreenPageLimit={1}
      onPageSelected={(e) => {
        current.current = e.nativeEvent.position;
        onPageChange(e.nativeEvent.position);
      }}
    >
      {children.map((c, i) => (
        <View key={i} style={{ flex: 1 }} collapsable={false}>
          {c}
        </View>
      ))}
    </PagerView>
  );
}
