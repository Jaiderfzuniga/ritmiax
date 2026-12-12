import { Ionicons } from "@expo/vector-icons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SeekBar } from "../components/SeekBar";
import {
  openPlaylistPicker,
  openSleepTimer,
  openSpeed,
  openTrackMenu,
} from "../components/Sheets";
import { DiscGestures } from "../components/DiscGestures";
import { DjBubble } from "../components/Dj";
import { PlayerArt } from "../components/PlayerArt";
import { LyricsView } from "../components/LyricsView";
import { C, IconButton, useAccent, themed } from "../components/ui";
import { EQ_NATIVE, useEq } from "../lib/eq";
import { useSleep } from "../lib/sleep";
import {
  cycleRepeat,
  formatRate,
  next,
  previous,
  seek,
  togglePlay,
  toggleShuffle,
  useCurrentTrack,
} from "../lib/player";
import { usePlayer, useUser } from "../lib/store";

export default function PlayerScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const track = useCurrentTrack();
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const rate = usePlayer((s) => s.rate);
  const queueLen = usePlayer((s) => s.queue.length);
  const index = usePlayer((s) => s.index);
  const isFav = useUser((s) =>
    track ? s.favorites.includes(track.id) : false,
  );
  const toggleFavorite = useUser((s) => s.toggleFavorite);
  const keepScreenOn = useUser((s) => s.settings.keepScreenOn);
  const eqOn = useEq((s) => s.enabled);
  const playerStyle = useUser((s) => s.theme.playerStyle);
  const [view, setView] = useState<"song" | "lyrics">("song");
  const sleepOn = useSleep((s) => s.endsAt !== null || s.endOfTrack);
  const trackIcon = useUser((s) =>
    track ? s.trackIcons[track.id] : undefined,
  );

  useEffect(() => {
    if (!keepScreenOn) return;
    activateKeepAwakeAsync("player").catch(() => {});
    return () => {
      deactivateKeepAwake("player").catch(() => {});
    };
  }, [keepScreenOn]);

  if (!track) {
    return (
      <View style={[styles.wrap, { paddingTop: insets.top }]}>
        <IconButton
          name="chevron-down"
          size={30}
          onPress={() => router.back()}
          label="Cerrar"
        />
        <Text style={[styles.title, { textAlign: "center", marginTop: 80 }]}>
          No hay nada sonando
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrap,
        { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <View style={styles.top}>
        <IconButton
          name="chevron-down"
          size={30}
          onPress={() => router.back()}
          label="Cerrar"
        />
        {/* Mismo ancho que el botón del carro, para que las pestañas queden centradas */}
        <View style={{ width: 36 }} />
        <View style={{ alignItems: "center", flex: 1 }}>
          <View style={styles.tabs}>
            <Pressable onPress={() => setView("song")} hitSlop={8}>
              <Text style={[styles.tab, view === "song" && styles.tabOn]}>
                Canción
              </Text>
            </Pressable>
            <Text style={styles.tabSep}>|</Text>
            <Pressable onPress={() => setView("lyrics")} hitSlop={8}>
              <Text style={[styles.tab, view === "lyrics" && styles.tabOn]}>
                Letras
              </Text>
            </Pressable>
          </View>
          <Text style={styles.topSub} numberOfLines={1}>
            {index + 1} de {queueLen}
          </Text>
        </View>
        <IconButton
          name="car-sport-outline"
          size={24}
          color={C.sub}
          onPress={() => router.push("/car")}
          label="Modo carro"
        />
        <IconButton
          name="ellipsis-vertical"
          size={22}
          onPress={() => openTrackMenu(track.id)}
          label="Más opciones"
        />
      </View>

      {view === "lyrics" ? (
        <View style={{ flex: 1 }}>
          <LyricsView
            key={`${track.id}-${track.title}-${track.artist}`}
            track={track}
          />
          <Pressable
            onPress={() => router.push("/karaoke")}
            style={[styles.karaokeBtn, { backgroundColor: accent }]}
            accessibilityLabel="Modo karaoke"
          >
            <Ionicons name="expand" size={16} color="#111" />
            <Text style={styles.karaokeTxt}>Karaoke</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.center}>
          <DiscGestures accent={accent}>
            <PlayerArt
              kind={playerStyle}
              track={track}
              playing={playing}
              accent={accent}
            />
          </DiscGestures>
          <Text style={styles.hintTxt}>
            Doble toque ♥ · Desliza para cambiar
          </Text>
        </View>
      )}

      <View style={styles.info}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>
            {trackIcon ? `${trackIcon} ` : ""}
            {track.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
        <IconButton
          name={isFav ? "heart" : "heart-outline"}
          size={30}
          color={isFav ? accent : C.text}
          onPress={() => toggleFavorite(track.id)}
          label={isFav ? "Quitar de favoritos" : "Añadir a favoritos"}
        />
      </View>

      <View style={{ paddingHorizontal: 24 }}>
        <SeekBar
          position={position}
          duration={duration || track.duration}
          color={accent}
          onSeek={seek}
        />
      </View>

      <View style={styles.controls}>
        <IconButton
          name="shuffle"
          size={26}
          color={shuffle ? accent : C.sub}
          onPress={toggleShuffle}
          label="Aleatorio"
        />
        <IconButton
          name="play-skip-back"
          size={34}
          onPress={previous}
          label="Anterior"
        />
        <Pressable
          onPress={togglePlay}
          style={[styles.play, { backgroundColor: accent }]}
          accessibilityLabel={playing ? "Pausar" : "Reproducir"}
        >
          <Ionicons
            name={playing ? "pause" : "play"}
            size={38}
            color="#111"
            style={!playing && { marginLeft: 5 }}
          />
        </Pressable>
        <IconButton
          name="play-skip-forward"
          size={34}
          onPress={next}
          label="Siguiente"
        />
        <Pressable
          onPress={cycleRepeat}
          hitSlop={10}
          style={{ padding: 6 }}
          accessibilityLabel="Repetir"
        >
          <Ionicons
            name="repeat"
            size={26}
            color={repeat === "off" ? C.sub : accent}
          />
          {repeat === "one" ? (
            <Text style={[styles.one, { color: accent }]}>1</Text>
          ) : null}
        </Pressable>
      </View>

      <View style={styles.bottom}>
        <IconButton
          name="add-circle-outline"
          size={26}
          color={C.sub}
          onPress={() => openPlaylistPicker([track.id])}
          label="Añadir a lista"
        />
        {EQ_NATIVE ? (
          <IconButton
            name="options-outline"
            size={27}
            color={eqOn ? accent : C.sub}
            onPress={() => router.push("/equalizer")}
            label="Ecualizador"
          />
        ) : null}
        <IconButton
          name={sleepOn ? "alarm" : "alarm-outline"}
          size={26}
          color={sleepOn ? accent : C.sub}
          onPress={openSleepTimer}
          label="Temporizador de apagado"
        />
        <Pressable
          onPress={openSpeed}
          hitSlop={8}
          style={[styles.rateBtn, { borderColor: rate !== 1 ? accent : C.sub }]}
          accessibilityLabel="Velocidad de reproducción"
        >
          <Text style={[styles.rateTxt, { color: rate !== 1 ? accent : C.sub }]}>
            {formatRate(rate)}
          </Text>
        </Pressable>
        <IconButton
          name="share-social-outline"
          size={25}
          color={C.sub}
          onPress={() =>
            router.push({ pathname: "/share/[id]", params: { id: track.id } })
          }
          label="Compartir canción"
        />
        <IconButton
          name="list"
          size={28}
          color={C.sub}
          onPress={() => router.push("/queue")}
          label="Cola"
        />
      </View>
      <DjBubble top={insets.top + 62} />
    </View>
  );
}

const styles = themed(() => ({
  karaokeBtn: {
    position: "absolute",
    right: 16,
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  karaokeTxt: { color: "#111", fontWeight: "800", fontSize: 14 },
  rateBtn: {
    minWidth: 40,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: "center",
  },
  rateTxt: { fontSize: 13, fontWeight: "800" },
  hintTxt: { color: C.faint, fontSize: 12, marginTop: 14 },
  wrap: { flex: 1, backgroundColor: C.scrim },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  tabs: { flexDirection: "row", alignItems: "center", gap: 10 },
  tab: { color: C.sub, fontSize: 17, fontWeight: "700" },
  tabOn: { color: C.text },
  tabSep: { color: C.faint, fontSize: 16 },
  topLabel: { color: C.sub, fontSize: 12, letterSpacing: 2, fontWeight: "700" },
  topSub: { color: C.text, fontSize: 14, marginTop: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  info: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    gap: 12,
    marginBottom: 10,
  },
  title: { color: C.text, fontSize: 24, fontWeight: "800" },
  artist: { color: C.sub, fontSize: 17, marginTop: 4 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 28,
    marginTop: 14,
  },
  play: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
  },
  one: {
    position: "absolute",
    right: 2,
    top: 0,
    fontSize: 11,
    fontWeight: "900",
  },
  bottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 30,
    marginTop: 22,
  },
}));
