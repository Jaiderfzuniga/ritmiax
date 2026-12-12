import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { deleteTrack } from "../lib/deleteTrack";
import { changeCover } from "../lib/edits";
import { addToQueue, formatRate, playNext, RATES, setRate } from "../lib/player";
import {
  cancelSleep,
  formatRemaining,
  setSleepEndOfTrack,
  setSleepTimer,
  SLEEP_OPTIONS,
  sleepActive,
  useSleep,
} from "../lib/sleep";
import { startRadio } from "../lib/discover";
import { requestSong } from "../lib/dj";
import { getTrack, useLibrary, usePlayer, useUser } from "../lib/store";
import { UNKNOWN } from "../lib/types";
import { Artwork } from "./Artwork";
import { C, useAccent, themed } from "./ui";

/* ───────── estado global de las hojas ───────── */

type SheetState = {
  trackMenu: { trackId: string; playlistId?: string } | null;
  pickFor: string[] | null; // canciones a añadir a una lista
  iconFor: string | null; // canción a la que se le elige icono
  sleep: boolean; // hoja del temporizador abierta
  speed: boolean; // hoja de velocidad abierta
  prompt: {
    id?: number;
    title: string;
    initial?: string;
    confirm: string;
    onSubmit: (v: string) => void;
    placeholder?: string;
    /** Permite guardar el campo vacío (por ejemplo, para quitar un dato). */
    allowEmpty?: boolean;
    cancel?: string;
    hint?: string;
  } | null;
};
const useSheets = create<SheetState>(() => ({
  trackMenu: null,
  pickFor: null,
  prompt: null,
  iconFor: null,
  sleep: false,
  speed: false,
}));

export function openTrackMenu(trackId: string, playlistId?: string) {
  useSheets.setState({ trackMenu: { trackId, playlistId } });
}
export function openPlaylistPicker(trackIds: string[]) {
  useSheets.setState({ pickFor: trackIds });
}
export function openIconPicker(trackId: string) {
  useSheets.setState({ iconFor: trackId });
}
export function openSleepTimer() {
  useSheets.setState({ sleep: true });
}
export function openSpeed() {
  useSheets.setState({ speed: true });
}
let promptSeq = 0;
export function openPrompt(p: NonNullable<SheetState["prompt"]>) {
  useSheets.setState({ prompt: { ...p, id: ++promptSeq } });
}

/* ───────── hoja inferior genérica ───────── */

export function BottomSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />
        {children}
      </View>
    </Modal>
  );
}

function SheetItem({
  icon,
  label,
  onPress,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: C.ripple }}
      style={styles.item}
    >
      <Ionicons name={icon} size={22} color={color ?? C.text} />
      <Text style={[styles.itemTxt, color ? { color } : null]}>{label}</Text>
    </Pressable>
  );
}

/* ───────── menú de canción ───────── */

function TrackMenuSheet() {
  const menu = useSheets((s) => s.trackMenu);
  const favorites = useUser((s) => s.favorites);
  const toggleFavorite = useUser((s) => s.toggleFavorite);
  const removeFromPlaylist = useUser((s) => s.removeFromPlaylist);
  const icon = useUser((s) => (menu ? s.trackIcons[menu.trackId] : undefined));
  const accent = useAccent();
  const close = () => useSheets.setState({ trackMenu: null });
  const track = getTrack(menu?.trackId);
  if (!menu || !track)
    return (
      <BottomSheet visible={false} onClose={close}>
        {null}
      </BottomSheet>
    );
  const fav = favorites.includes(track.id);
  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  return (
    <BottomSheet visible onClose={close}>
      <View style={styles.header}>
        <Artwork uri={track.artwork} size={52} radius={10} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.hTitle}>
            {track.title}
          </Text>
          <Text numberOfLines={1} style={styles.hSub}>
            {track.artist}
          </Text>
        </View>
      </View>
      <ScrollView style={{ maxHeight: 460 }}>
        <SheetItem
          icon="radio-outline"
          label="Radio de esta canción"
          onPress={run(() => startRadio(track.id, useLibrary.getState().tracks))}
        />
        <SheetItem
          icon="share-social-outline"
          label="Compartir como tarjeta"
          onPress={run(() => router.push({ pathname: "/share/[id]", params: { id: track.id } }))}
        />
        <SheetItem
          icon="mic-outline"
          label="Pídesela al DJ"
          onPress={run(() => requestSong(track.id))}
        />
        <SheetItem
          icon="play-forward-outline"
          label="Reproducir a continuación"
          onPress={run(() => playNext(track.id))}
        />
        <SheetItem
          icon="list-outline"
          label="Añadir a la cola"
          onPress={run(() => addToQueue(track.id))}
        />
        <SheetItem
          icon={fav ? "heart" : "heart-outline"}
          color={fav ? accent : undefined}
          label={fav ? "Quitar de favoritos" : "Añadir a favoritos"}
          onPress={run(() => toggleFavorite(track.id))}
        />
        <SheetItem
          icon="add-circle-outline"
          label="Añadir a una lista"
          onPress={run(() => openPlaylistPicker([track.id]))}
        />
        <SheetItem
          icon="create-outline"
          label="Editar etiquetas"
          onPress={run(() =>
            router.push({ pathname: "/edit/[id]", params: { id: track.id } }),
          )}
        />
        <SheetItem
          icon="image-outline"
          label="Cambiar portada"
          onPress={run(() => changeCover([track.id]))}
        />
        <SheetItem
          icon="happy-outline"
          label={icon ? `Cambiar icono  ${icon}` : "Ponerle un icono"}
          onPress={run(() => openIconPicker(track.id))}
        />
        <SheetItem
          icon="alarm-outline"
          label="Temporizador de apagado"
          onPress={run(openSleepTimer)}
        />
        {menu.playlistId ? (
          <SheetItem
            icon="remove-circle-outline"
            label="Quitar de esta lista"
            onPress={run(() => removeFromPlaylist(menu.playlistId!, track.id))}
          />
        ) : null}
        {track.artist !== UNKNOWN ? (
          <SheetItem
            icon="person-outline"
            label="Ir al artista"
            onPress={run(() =>
              router.push({
                pathname: "/collection/[kind]/[id]",
                params: { kind: "artist", id: track.artist },
              }),
            )}
          />
        ) : null}
        <SheetItem
          icon="disc-outline"
          label="Ir al álbum"
          onPress={run(() =>
            router.push({
              pathname: "/collection/[kind]/[id]",
              params: { kind: "album", id: track.album },
            }),
          )}
        />
        <SheetItem
          icon="trash-outline"
          color={C.danger}
          label="Eliminar del teléfono"
          onPress={run(() => deleteTrack(track))}
        />
      </ScrollView>
    </BottomSheet>
  );
}

/* ───────── selector de lista ───────── */

function PlaylistPickerSheet() {
  const pickFor = useSheets((s) => s.pickFor);
  const playlists = useUser((s) => s.playlists);
  const addToPlaylist = useUser((s) => s.addToPlaylist);
  const createPlaylist = useUser((s) => s.createPlaylist);
  const accent = useAccent();
  const close = () => useSheets.setState({ pickFor: null });

  return (
    <BottomSheet visible={!!pickFor} onClose={close}>
      <Text style={styles.sheetTitle}>Añadir a una lista</Text>
      <ScrollView style={{ maxHeight: 360 }}>
        <SheetItem
          icon="add"
          color={accent}
          label="Nueva lista"
          onPress={() => {
            const ids = pickFor ?? [];
            close();
            openPrompt({
              title: "Nueva lista",
              confirm: "Crear",
              onSubmit: (name) => createPlaylist(name, ids),
            });
          }}
        />
        {playlists.map((p) => (
          <SheetItem
            key={p.id}
            icon="musical-notes-outline"
            label={`${p.name}  ·  ${p.trackIds.length}`}
            onPress={() => {
              addToPlaylist(p.id, pickFor ?? []);
              close();
            }}
          />
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

/* ───────── icono de canción ───────── */

const ICONS = [
  "❤️",
  "⭐",
  "🔥",
  "🎉",
  "💃",
  "🕺",
  "😎",
  "😢",
  "🥰",
  "😴",
  "💪",
  "🏃",
  "🚗",
  "🌙",
  "☀️",
  "🌧️",
  "🎸",
  "🎹",
  "🥁",
  "🎤",
  "🎧",
  "🎷",
  "🎺",
  "🎻",
  "💿",
  "🍻",
  "☕",
  "🙏",
  "💔",
  "💎",
  "👑",
  "🌴",
  "🌊",
  "🌸",
  "⚡",
  "🎶",
];

function IconPickerSheet() {
  const trackId = useSheets((s) => s.iconFor);
  const current = useUser((s) => (trackId ? s.trackIcons[trackId] : undefined));
  const setTrackIcon = useUser((s) => s.setTrackIcon);
  const accent = useAccent();
  const close = () => useSheets.setState({ iconFor: null });
  const track = getTrack(trackId ?? undefined);

  return (
    <BottomSheet visible={!!trackId} onClose={close}>
      <Text style={styles.sheetTitle}>Icono para la canción</Text>
      {track ? (
        <Text
          numberOfLines={1}
          style={[styles.hSub, { paddingHorizontal: 22, marginTop: -6 }]}
        >
          {track.title}
        </Text>
      ) : null}
      <View style={styles.iconGrid}>
        {ICONS.map((ic) => (
          <Pressable
            key={ic}
            onPress={() => {
              if (trackId) setTrackIcon(trackId, ic);
              close();
            }}
            style={[
              styles.iconCell,
              current === ic && {
                borderColor: accent,
                backgroundColor: accent + "22",
              },
            ]}
          >
            <Text style={styles.iconTxt}>{ic}</Text>
          </Pressable>
        ))}
      </View>
      {current ? (
        <SheetItem
          icon="close-circle-outline"
          label="Quitar icono"
          onPress={() => {
            if (trackId) setTrackIcon(trackId, null);
            close();
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

/* ───────── temporizador de apagado ───────── */

function SleepTimerSheet() {
  const open = useSheets((s) => s.sleep);
  const sleep = useSleep();
  const accent = useAccent();
  const [now, setNow] = useState(0);
  const close = () => useSheets.setState({ sleep: false });

  useEffect(() => {
    if (!open || !sleep.endsAt) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [open, sleep.endsAt]);

  const status = sleep.endsAt
    ? `La música se pausará en ${formatRemaining(sleep.endsAt - (now || sleep.endsAt))}`
    : sleep.endOfTrack
      ? "La música se pausará al terminar esta canción"
      : "Elige cuándo pausar la música";

  return (
    <BottomSheet visible={open} onClose={close}>
      <Text style={styles.sheetTitle}>Temporizador de apagado</Text>
      <Text
        style={[
          styles.hSub,
          { paddingHorizontal: 22, marginTop: -6, marginBottom: 8 },
          sleepActive(sleep) && { color: accent },
        ]}
      >
        {status}
      </Text>
      <View style={styles.sleepGrid}>
        {SLEEP_OPTIONS.map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setSleepTimer(m);
              close();
            }}
            style={styles.sleepCell}
          >
            <Text style={styles.sleepNum}>
              {m >= 60 ? `${String(m / 60).replace(".", ",")} h` : `${m} min`}
            </Text>
          </Pressable>
        ))}
      </View>
      <SheetItem
        icon="musical-note-outline"
        label="Al terminar la canción"
        color={sleep.endOfTrack ? accent : undefined}
        onPress={() => {
          setSleepEndOfTrack();
          close();
        }}
      />
      {sleepActive(sleep) ? (
        <SheetItem
          icon="close-circle-outline"
          label="Desactivar temporizador"
          onPress={() => {
            cancelSleep();
            close();
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

/* ───────── velocidad de reproducción ───────── */

function SpeedSheet() {
  const open = useSheets((s) => s.speed);
  const rate = usePlayer((s) => s.rate);
  const accent = useAccent();
  const close = () => useSheets.setState({ speed: false });
  return (
    <BottomSheet visible={open} onClose={close}>
      <Text style={styles.sheetTitle}>Velocidad</Text>
      <Text style={[styles.hSub, { paddingHorizontal: 22, marginTop: -6, marginBottom: 8 }]}>
        Más lenta o más rápida sin cambiar el tono. Útil para podcasts y audiolibros.
      </Text>
      <View style={styles.sleepGrid}>
        {RATES.map((r) => {
          const on = Math.abs(r - rate) < 0.01;
          return (
            <Pressable
              key={r}
              onPress={() => {
                setRate(r);
                close();
              }}
              style={[styles.sleepCell, on && { backgroundColor: accent }]}
              accessibilityLabel={`Velocidad ${formatRate(r)}`}
            >
              <Text style={[styles.sleepNum, on && { color: "#111" }]}>{r === 1 ? "Normal" : formatRate(r)}</Text>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/* ───────── diálogo con campo de texto ───────── */

function PromptDialog() {
  const prompt = useSheets((s) => s.prompt);
  // La key reinicia el campo de texto cada vez que se abre un diálogo nuevo
  return <PromptDialogInner key={prompt?.id ?? "closed"} prompt={prompt} />;
}

function PromptDialogInner({ prompt }: { prompt: SheetState["prompt"] }) {
  const accent = useAccent();
  const [value, setValue] = useState(prompt?.initial ?? "");
  const close = () => useSheets.setState({ prompt: null });
  const submit = () => {
    const v = value.trim();
    if (!prompt || (!v && !prompt.allowEmpty)) return;
    prompt.onSubmit(v);
    close();
  };

  return (
    <Modal
      visible={!!prompt}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.center}
      >
        <Pressable style={styles.backdrop} onPress={close} />
        <View style={styles.dialog}>
          <Text style={styles.sheetTitle}>{prompt?.title}</Text>
          {prompt?.hint ? <Text style={styles.dialogHint}>{prompt.hint}</Text> : null}
          <TextInput
            autoFocus
            value={value}
            onChangeText={setValue}
            onSubmitEditing={submit}
            placeholder={prompt?.placeholder ?? "Nombre"}
            placeholderTextColor={C.faint}
            selectionColor={accent}
            style={[styles.input, { borderColor: accent }]}
          />
          <View style={styles.dialogBtns}>
            <Pressable onPress={close} style={styles.dBtn}>
              <Text style={styles.dBtnTxt}>{prompt?.cancel ?? "Cancelar"}</Text>
            </Pressable>
            <Pressable onPress={submit} style={styles.dBtn}>
              <Text
                style={[styles.dBtnTxt, { color: accent, fontWeight: "700" }]}
              >
                {prompt?.confirm}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function GlobalSheets() {
  return (
    <>
      <TrackMenuSheet />
      <PlaylistPickerSheet />
      <IconPickerSheet />
      <SleepTimerSheet />
      <SpeedSheet />
      <PromptDialog />
    </>
  );
}

const styles = themed(() => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.faint,
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
    marginBottom: 6,
  },
  hTitle: { color: C.text, fontSize: 17, fontWeight: "600" },
  hSub: { color: C.sub, fontSize: 14, marginTop: 2 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  itemTxt: { color: C.text, fontSize: 16 },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  iconCell: {
    width: "16.66%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
  },
  iconTxt: { fontSize: 28 },
  sleepGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 6,
  },
  sleepCell: {
    width: "30.5%",
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: C.card,
    alignItems: "center",
  },
  sleepNum: { color: C.text, fontSize: 16, fontWeight: "600" },
  sheetTitle: {
    color: C.text,
    fontSize: 19,
    fontWeight: "700",
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  dialog: {
    width: "86%",
    backgroundColor: C.sheet,
    borderRadius: 20,
    paddingVertical: 12,
  },
  input: {
    marginHorizontal: 22,
    borderBottomWidth: 2,
    color: C.text,
    fontSize: 17,
    paddingVertical: 8,
  },
  dialogBtns: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 12,
    marginTop: 14,
  },
  dBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  dialogHint: { color: C.sub, fontSize: 14, lineHeight: 19, marginTop: -6, marginBottom: 6, paddingHorizontal: 4 },
  dBtnTxt: { color: C.sub, fontSize: 16 },
}));
