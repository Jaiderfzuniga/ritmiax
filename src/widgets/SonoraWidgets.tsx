import { FlexWidget, IconWidget, ImageWidget, TextWidget, type ImageWidgetSource } from 'react-native-android-widget';

/** Lo que muestra cualquier widget. Se calcula en `state.ts`. */
export type WidgetData = {
  title: string;
  subtitle: string;
  artwork?: string;
  playing: boolean;
  favorite: boolean;
  hasTrack: boolean;
  accent: `#${string}`;
};

const FONT = 'Ionicons';
// Códigos de Ionicons (los mismos iconos que usa la app)
const ICON = {
  play: String.fromCodePoint(62662),
  pause: String.fromCodePoint(62611),
  prev: String.fromCodePoint(62680),
  next: String.fromCodePoint(62686),
  heart: String.fromCodePoint(62314),
  heartOutline: String.fromCodePoint(62327),
  list: String.fromCodePoint(62395),
  notes: String.fromCodePoint(62569),
};

const BG = 'rgba(16, 19, 38, 0.9)' as const;
const TEXT = '#FFFFFF' as const;
const SUB = '#B3B6C8' as const;

function Btn({
  icon,
  action,
  data,
  size = 26,
  color = TEXT,
  label,
}: {
  icon: string;
  action: string;
  data?: Record<string, unknown>;
  size?: number;
  color?: `#${string}`;
  label: string;
}) {
  return (
    <FlexWidget
      clickAction={action}
      clickActionData={data}
      accessibilityLabel={label}
      style={{ height: 'match_parent', paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center' }}
    >
      <IconWidget icon={icon} font={FONT} size={size} style={{ color }} />
    </FlexWidget>
  );
}

function PlayBtn({ d, size = 44 }: { d: WidgetData; size?: number }) {
  return (
    <FlexWidget
      clickAction="PLAY_PAUSE"
      accessibilityLabel={d.playing ? 'Pausar' : 'Reproducir'}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: d.accent, justifyContent: 'center', alignItems: 'center', marginHorizontal: 4 }}
    >
      <IconWidget icon={d.playing ? ICON.pause : ICON.play} font={FONT} size={Math.round(size * 0.5)} style={{ color: '#111111' }} />
    </FlexWidget>
  );
}

function Cover({ d, size, radius }: { d: WidgetData; size: number; radius: number }) {
  if (d.artwork) {
    return (
      <ImageWidget
        clickAction="OPEN_APP"
        image={d.artwork as ImageWidgetSource}
        imageWidth={size}
        imageHeight={size}
        radius={radius}
        resizeMode="cover"
      />
    );
  }
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundGradient: { from: d.accent, to: '#3A1C6E', orientation: 'TL_BR' },
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <IconWidget icon={ICON.notes} font={FONT} size={Math.round(size * 0.45)} style={{ color: '#FFFFFF' }} />
    </FlexWidget>
  );
}

function Titles({ d, size = 15 }: { d: WidgetData; size?: number }) {
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ flex: 1, height: 'match_parent', justifyContent: 'center', paddingHorizontal: 10 }}>
      <TextWidget text={d.title} maxLines={1} truncate="END" style={{ color: TEXT, fontSize: size, fontWeight: 'bold' }} />
      {d.subtitle ? (
        <TextWidget text={d.subtitle} maxLines={1} truncate="END" style={{ color: SUB, fontSize: size - 3, marginTop: 2 }} />
      ) : null}
    </FlexWidget>
  );
}

/** 2×1: título y controles. */
export function SimpleWidget({ d }: { d: WidgetData }) {
  return (
    <FlexWidget
      style={{ width: 'match_parent', height: 'match_parent', backgroundColor: BG, borderRadius: 22, paddingHorizontal: 10, justifyContent: 'center' }}
    >
      <TextWidget
        clickAction="OPEN_APP"
        text={d.title}
        maxLines={1}
        truncate="END"
        style={{ color: TEXT, fontSize: 13, fontWeight: 'bold', textAlign: 'center', width: 'match_parent' }}
      />
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', width: 'match_parent', marginTop: 2 }}>
        <Btn icon={ICON.prev} action="PREV" size={22} label="Anterior" />
        <PlayBtn d={d} size={34} />
        <Btn icon={ICON.next} action="NEXT" size={22} label="Siguiente" />
      </FlexWidget>
    </FlexWidget>
  );
}

/** 4×1: carátula, título, favorito y controles. */
export function ClassicWidget({ d }: { d: WidgetData }) {
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: BG,
        borderRadius: 24,
        padding: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Cover d={d} size={52} radius={14} />
      <Titles d={d} />
      <Btn icon={d.favorite ? ICON.heart : ICON.heartOutline} action="FAV" size={22} color={d.favorite ? d.accent : TEXT} label="Favorito" />
      <Btn icon={ICON.prev} action="PREV" size={24} label="Anterior" />
      <PlayBtn d={d} size={42} />
      <Btn icon={ICON.next} action="NEXT" size={24} label="Siguiente" />
    </FlexWidget>
  );
}

/** 4×2: carátula grande arriba a la izquierda y controles completos abajo. */
export function LargeWidget({ d }: { d: WidgetData }) {
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        borderRadius: 26,
        padding: 12,
        backgroundGradient: { from: 'rgba(24, 27, 51, 0.95)', to: 'rgba(42, 15, 69, 0.95)', orientation: 'TL_BR' },
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', flex: 1 }}>
        <Cover d={d} size={64} radius={16} />
        <Titles d={d} size={17} />
        <Btn icon={d.favorite ? ICON.heart : ICON.heartOutline} action="FAV" size={24} color={d.favorite ? d.accent : TEXT} label="Favorito" />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent', marginTop: 6 }}>
        <Btn icon={ICON.list} action="OPEN_URI" data={{ uri: 'sonora://queue' }} size={22} color={SUB} label="Cola" />
        <Btn icon={ICON.prev} action="PREV" size={28} label="Anterior" />
        <PlayBtn d={d} size={50} />
        <Btn icon={ICON.next} action="NEXT" size={28} label="Siguiente" />
        <Btn icon={ICON.notes} action="OPEN_APP" size={22} color={SUB} label="Abrir Ritmiax" />
      </FlexWidget>
    </FlexWidget>
  );
}

export const WIDGETS = {
  SonoraSimple: SimpleWidget,
  SonoraClasico: ClassicWidget,
  SonoraGrande: LargeWidget,
} as const;
export type WidgetName = keyof typeof WIDGETS;
