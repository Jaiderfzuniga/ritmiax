import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '../../components/Artwork';
import { ScreenHeader } from '../../components/ScreenHeader';
import { C, useAccent, themed } from '../../components/ui';
import { editTracks, pickCover, resetTrack } from '../../lib/edits';
import { getTrack, useLibrary, useUser } from '../../lib/store';
import { showToast } from '../../lib/toast';
import { UNKNOWN } from '../../lib/types';

export default function EditTrackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Se lee la biblioteca para que la pantalla se actualice si cambia la canción
  useLibrary((s) => s.tracks);
  const track = getTrack(id);
  const edited = useUser((s) => !!s.edits[id]);
  if (!track) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Editar etiquetas" />
        <Text style={styles.empty}>Esta canción ya no está en tu biblioteca.</Text>
      </View>
    );
  }
  // La key reinicia el formulario si se restablece la canción
  return <EditForm key={`${track.id}-${edited}`} id={track.id} />;
}

function Field({ label, value, onChange, accent }: { label: string; value: string; onChange: (v: string) => void; accent: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Desconocido"
        placeholderTextColor={C.faint}
        selectionColor={accent}
        style={[styles.input, { borderColor: accent + '88' }]}
      />
    </View>
  );
}

function EditForm({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const track = getTrack(id)!;
  const edited = useUser((s) => !!s.edits[id]);
  const clean = (v: string) => (v === UNKNOWN ? '' : v);
  const [title, setTitle] = useState(track.title);
  const [artist, setArtist] = useState(clean(track.artist));
  const [album, setAlbum] = useState(clean(track.album));
  const [artwork, setArtwork] = useState(track.artwork);

  const save = () => {
    if (!title.trim()) {
      showToast('El título no puede quedar vacío', 'error');
      return;
    }
    editTracks([id], {
      title: title.trim(),
      artist: artist.trim() || UNKNOWN,
      album: album.trim() || UNKNOWN,
      artwork,
    });
    showToast('Cambios guardados');
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title="Editar etiquetas"
        right={
          <Pressable onPress={save} style={[styles.saveBtn, { backgroundColor: accent }]}>
            <Text style={styles.saveTxt}>Guardar</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <View style={styles.coverRow}>
          <Artwork uri={artwork} size={120} radius={18} tinted seed={title} />
          <View style={{ flex: 1, gap: 10 }}>
            <Pressable
              onPress={async () => {
                const uri = await pickCover();
                if (uri) setArtwork(uri);
              }}
              style={styles.coverBtn}
            >
              <Ionicons name="image-outline" size={20} color={C.text} />
              <Text style={styles.coverTxt}>Cambiar portada</Text>
            </Pressable>
            {artwork ? (
              <Pressable onPress={() => setArtwork(undefined)} style={styles.coverBtn}>
                <Ionicons name="trash-outline" size={20} color={C.text} />
                <Text style={styles.coverTxt}>Quitar portada</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <Field label="Título" value={title} onChange={setTitle} accent={accent} />
        <Field label="Artista" value={artist} onChange={setArtist} accent={accent} />
        <Field label="Álbum" value={album} onChange={setAlbum} accent={accent} />

        <Text style={styles.note}>
          Los cambios se guardan en Ritmiax (no modifican el archivo). Archivo: {track.filename}
        </Text>

        {edited ? (
          <Pressable
            onPress={() => {
              resetTrack(id);
              showToast('Datos originales restablecidos');
            }}
            style={styles.reset}
          >
            <Text style={[styles.resetTxt, { color: accent }]}>Restablecer datos originales</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => ({
  empty: { color: C.sub, fontSize: 16, textAlign: 'center', marginTop: 60 },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18 },
  saveTxt: { color: '#111', fontWeight: '700', fontSize: 15 },
  coverRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 22 },
  coverBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.card },
  coverTxt: { color: C.text, fontSize: 15 },
  field: { marginBottom: 18 },
  label: { color: C.sub, fontSize: 14, marginBottom: 6 },
  input: { color: C.text, fontSize: 17, borderBottomWidth: 2, paddingVertical: 8 },
  note: { color: C.faint, fontSize: 13, lineHeight: 18, marginTop: 6 },
  reset: { alignSelf: 'center', marginTop: 26, padding: 10 },
  resetTxt: { fontSize: 16, fontWeight: '600' },
}));
