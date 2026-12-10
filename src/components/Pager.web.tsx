import { ReactNode } from 'react';
import { View } from 'react-native';

/** En web no existe react-native-pager-view: sólo se muestra la página activa. */
export function Pager({ page, children }: { page: number; onPageChange: (p: number) => void; children: ReactNode[] }) {
  return <View style={{ flex: 1 }}>{children[page]}</View>;
}

/** En web no hay deslizamiento entre pestañas. */
export function lockPager(_on: boolean) {}
