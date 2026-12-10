import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { hueFrom, initial } from '../lib/format';
import { C, themed } from './ui';

type Props = {
  uri?: string;
  size: number;
  radius?: number;
  /** Texto para generar color estable cuando no hay imagen. */
  seed?: string;
  /** Muestra la inicial en lugar de la nota musical. */
  letter?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tinted?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Artwork({ uri, size, radius = 12, seed, letter, icon = 'musical-note', tinted, style }: Props) {
  const box = { width: size, height: size, borderRadius: radius };
  if (uri) {
    return <Image source={{ uri }} style={[box, style as object]} contentFit="cover" transition={150} />;
  }
  const h = seed ? hueFrom(seed) : 0;
  const colored = tinted && seed;
  return (
    <View style={[box, styles.placeholder, style]}>
      {colored ? (
        <LinearGradient
          colors={[`hsla(${h},70%,45%,0.55)`, `hsla(${(h + 40) % 360},70%,30%,0.55)`]}
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      ) : null}
      {letter !== undefined ? (
        <Text style={[styles.letter, { fontSize: size * 0.38, color: colored ? '#fff' : `hsl(${h},75%,65%)` }]}>
          {initial(letter)}
        </Text>
      ) : (
        <Ionicons name={icon} size={size * 0.42} color={C.faint} />
      )}
    </View>
  );
}

const styles = themed(() => ({
  placeholder: {
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  letter: { fontWeight: '700' },
}));
