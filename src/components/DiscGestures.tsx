import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';
import { next, previous } from '../lib/player';
import { usePlayer, useUser } from '../lib/store';
import { themed } from './ui';

/**
 * Gestos sobre el disco del reproductor:
 * doble toque = ♥ (añadir o quitar de favoritas) y deslizar a los lados = cambiar de canción.
 */
export function DiscGestures({ accent, children }: { accent: string; children: ReactNode }) {
  const [x] = useState(() => new Animated.Value(0));
  const [heart] = useState(() => new Animated.Value(0));
  const [liked, setLiked] = useState(true);

  const [pan] = useState(() => {
    let lastTap = 0;
    const popHeart = () => {
      const u = useUser.getState();
      const p = usePlayer.getState();
      const id = p.queue[p.index];
      if (!id) return;
      const wasFav = u.favorites.includes(id);
      u.toggleFavorite(id);
      setLiked(!wasFav);
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
        Animated.timing(heart, { toValue: 2, duration: 350, delay: 250, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]).start();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(g.dx * 0.8),
      onPanResponderRelease: (_, g) => {
        const moved = Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10;
        if (!moved) {
          const now = Date.now();
          if (now - lastTap < 300) {
            lastTap = 0;
            popHeart();
          } else {
            lastTap = now;
          }
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          return;
        }
        const go = Math.abs(g.dx) > 80 || Math.abs(g.vx) > 0.7;
        if (!go) {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          return;
        }
        const dir = g.dx < 0 ? -1 : 1;
        Animated.timing(x, { toValue: dir * 420, duration: 160, useNativeDriver: true }).start(() => {
          if (dir < 0) next();
          else previous();
          x.setValue(-dir * 420);
          Animated.spring(x, { toValue: 0, friction: 7, useNativeDriver: true }).start();
        });
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    });
  });

  const opacity = x.interpolate({ inputRange: [-420, 0, 420], outputRange: [0.2, 1, 0.2] });
  const heartScale = heart.interpolate({ inputRange: [0, 1, 2], outputRange: [0.3, 1, 1.4] });
  const heartOpacity = heart.interpolate({ inputRange: [0, 0.2, 1, 2], outputRange: [0, 1, 1, 0] });

  return (
    <View>
      <Animated.View style={{ opacity, transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.heart, { opacity: heartOpacity, transform: [{ scale: heartScale }] }]}>
        <Ionicons name={liked ? 'heart' : 'heart-dislike'} size={110} color={liked ? accent : '#fff'} style={styles.shadow} />
      </Animated.View>
    </View>
  );
}

const styles = themed(() => ({
  heart: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 18 },
}));
