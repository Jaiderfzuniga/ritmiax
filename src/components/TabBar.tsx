import { useEffect, useRef } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, type ScrollViewInstance, Text, View } from 'react-native';
import { C, themed } from './ui';

export function TabBar({ tabs, active, onChange }: { tabs: string[]; active: number; onChange: (i: number) => void }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const layouts = useRef<{ x: number; w: number }[]>([]);

  useEffect(() => {
    const l = layouts.current[active];
    if (l) scroll.current?.scrollTo({ x: Math.max(0, l.x - 40), animated: true });
  }, [active]);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.bar}
      contentContainerStyle={styles.row}
    >
      {tabs.map((t, i) => {
        const on = i === active;
        return (
          <Pressable
            key={t}
            onPress={() => onChange(i)}
            onLayout={(e: LayoutChangeEvent) => {
              layouts.current[i] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
            }}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.label, on && styles.labelOn]}>{t}</Text>
            <View style={[styles.underline, on && styles.underlineOn]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themed(() => ({
  // Un ScrollView crece por defecto (flexGrow: 1): sin esto se come media pantalla.
  bar: { flexGrow: 0, flexShrink: 0 },
  row: { paddingHorizontal: 8, alignItems: 'flex-end', height: 64 },
  tab: { paddingHorizontal: 12, alignItems: 'center', justifyContent: 'flex-end', height: 64 },
  label: { color: C.faint, fontSize: 21, fontWeight: '500', paddingBottom: 10 },
  labelOn: { color: C.text, fontSize: 28, fontWeight: '800' },
  underline: { height: 3, width: 0, borderRadius: 2, backgroundColor: C.text, marginBottom: 2 },
  underlineOn: { width: '55%' },
}));
