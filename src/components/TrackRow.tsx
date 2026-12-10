import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDay, trackSubtitle } from '../lib/format';
import { usePlayer, useUser } from '../lib/store';
import type { Track } from '../lib/types';
import { Artwork } from './Artwork';
import { openTrackMenu } from './TrackMenu';
import { C, useAccent, themed } from './ui';

type Props = {
  track: Track;
  onPress: () => void;
  /** Número a la izquierda (ranking). */
  rank?: number;
  right?: 'date' | 'duration' | 'none';
  playlistId?: string;
};

export const TrackRow = memo(function TrackRow({ track, onPress, rank, right = 'date', playlistId }: Props) {
  const accent = useAccent();
  const isCurrent = usePlayer((s) => s.queue[s.index] === track.id);
  const playing = usePlayer((s) => s.playing);
  const icon = useUser((s) => s.trackIcons[track.id]);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => openTrackMenu(track.id, playlistId)}
      android_ripple={{ color: C.ripple }}
      style={styles.row}
    >
      {rank !== undefined ? (
        <Text style={[styles.rank, { color: rank <= 3 ? accent : C.sub }]}>{rank}</Text>
      ) : null}
      <View>
        <Artwork uri={track.artwork} size={56} radius={10} />
        {isCurrent ? (
          <View style={styles.nowOverlay}>
            <Ionicons name={playing ? 'stats-chart' : 'pause'} size={22} color={accent} />
          </View>
        ) : null}
        {icon ? (
          <View style={styles.badge}>
            <Text style={styles.badgeTxt}>{icon}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.texts}>
        <Text numberOfLines={1} style={[styles.title, isCurrent && { color: accent }]}>
          {track.title}
        </Text>
        <Text numberOfLines={1} style={styles.sub}>
          {trackSubtitle(track)}
        </Text>
      </View>
      {right === 'date' ? <Text style={styles.meta}>{formatDay(track.addedAt)}</Text> : null}
      <Pressable hitSlop={12} onPress={() => openTrackMenu(track.id, playlistId)} style={styles.more}>
        <Ionicons name="ellipsis-vertical" size={18} color={C.sub} />
      </Pressable>
    </Pressable>
  );
});

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 7, gap: 14 },
  rank: { width: 22, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  nowOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.cardStrong,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTxt: { fontSize: 14 },
  texts: { flex: 1, gap: 4 },
  title: { color: C.text, fontSize: 17 },
  sub: { color: C.sub, fontSize: 14 },
  meta: { color: C.faint, fontSize: 13 },
  more: { paddingLeft: 4, paddingVertical: 6 },
}));
