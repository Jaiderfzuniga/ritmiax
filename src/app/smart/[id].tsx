import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { BottomSheet } from '../../components/Sheets';
import { TrackRow } from '../../components/TrackRow';
import { C, themed, useAccent } from '../../components/ui';
import { plural } from '../../lib/format';
import { playTracks } from '../../lib/player';
import { describeRule, EMOJIS, fieldOf, FIELDS, LIMITS, ruleIsEmpty, SORTS, suggestionsFor, templates, useRuleTracks } from '../../lib/rules';
import { useUser, useVisibleTracks } from '../../lib/store';
import { showToast } from '../../lib/toast';
import type { Rule, SmartList } from '../../lib/types';
import { splitArtists } from '../../lib/yearStats';

const QUICK_DAYS = [7, 30, 90, 365];

function blank(): SmartList {
  return {
    id: `sl_${Date.now().toString(36)}`,
    name: '',
    emoji: '✨',
    match: 'all',
    rules: [{ field: 'artist', op: 'is', value: '' }],
    sort: 'plays',
    limit: 0,
    createdAt: Date.now(),
  };
}

export default function SmartListEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const existing = useUser((s) => s.smartLists.find((l) => l.id === id));
  const saveSmartList = useUser((s) => s.saveSmartList);
  const deleteSmartList = useUser((s) => s.deleteSmartList);
  const counts = useUser((s) => s.playCounts);
  const tracks = useVisibleTracks();
  const [draft, setDraft] = useState<SmartList>(() => existing ?? blank());
  const [picking, setPicking] = useState<number | null>(null);
  const preview = useRuleTracks(draft);
  const isNew = !existing;

  // Tu artista más escuchado, para la primera idea
  const topArtist = useMemo(() => {
    const byArtist = new Map<string, number>();
    for (const t of tracks) for (const a of splitArtists(t.artist)) byArtist.set(a, (byArtist.get(a) ?? 0) + (counts[t.id] ?? 0));
    const best = [...byArtist.entries()].sort((a, b) => b[1] - a[1])[0];
    return best && best[1] > 0 ? best[0] : undefined;
  }, [tracks, counts]);
  const ideas = useMemo(() => templates(topArtist), [topArtist]);

  const set = (p: Partial<SmartList>) => setDraft((d) => ({ ...d, ...p }));
  const setRule = (i: number, p: Partial<Rule>) => setDraft((d) => ({ ...d, rules: d.rules.map((r, k) => (k === i ? { ...r, ...p } : r)) }));
  const removeRule = (i: number) => setDraft((d) => ({ ...d, rules: d.rules.filter((_, k) => k !== i) }));
  const addRule = () => setDraft((d) => ({ ...d, rules: [...d.rules, { field: 'favorite', op: 'yes', value: '' }] }));

  const save = () => {
    const rules = draft.rules.filter((r) => !ruleIsEmpty(r));
    const name = draft.name.trim() || (rules[0] ? describeRule(rules[0]) : 'Mi lista inteligente');
    const list = { ...draft, name, rules };
    saveSmartList(list);
    showToast(isNew ? `Lista "${name}" creada ✨` : 'Cambios guardados');
    if (isNew) router.replace({ pathname: '/collection/[kind]/[id]', params: { kind: 'smart', id: `rule:${list.id}` } });
    else router.back();
  };

  const remove = () => {
    const go = () => {
      deleteSmartList(draft.id);
      showToast('Lista eliminada');
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('¿Eliminar la lista?', `"${draft.name}" se borrará. Las canciones no se tocan.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title={isNew ? 'Lista inteligente' : 'Editar lista'}
        right={
          <Pressable onPress={save} style={[styles.saveTop, { backgroundColor: accent }]} accessibilityLabel="Guardar lista">
            <Text style={styles.saveTopTxt}>Guardar</Text>
          </Pressable>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}>
        <Text style={styles.intro}>Pon reglas y la lista se arma sola. Cuando escuches, marques favoritas o agregues música, se actualiza.</Text>

        {isNew ? (
          <>
            <Text style={styles.label}>Ideas para empezar</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {ideas.map((t) => (
                <Pressable
                  key={t.name}
                  onPress={() => setDraft((d) => ({ ...d, ...t, rules: t.rules.map((r) => ({ ...r })) }))}
                  style={styles.idea}
                >
                  <Text style={styles.ideaTxt}>
                    {t.emoji} {t.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Text style={styles.label}>Nombre</Text>
        <View style={styles.nameRow}>
          <Text style={styles.nameEmoji}>{draft.emoji}</Text>
          <TextInput
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder="Por ejemplo: Bad Bunny olvidado"
            placeholderTextColor={C.faint}
            style={styles.nameInput}
            maxLength={40}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 8 }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => set({ emoji: e })} style={[styles.emojiChip, draft.emoji === e && { borderColor: accent, backgroundColor: accent + '22' }]}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Text style={styles.label}>Canciones que cumplan</Text>
        <View style={styles.segment}>
          {(['all', 'any'] as const).map((m) => (
            <Pressable key={m} onPress={() => set({ match: m })} style={[styles.segBtn, draft.match === m && { backgroundColor: accent }]}>
              <Text style={[styles.segTxt, draft.match === m && { color: '#111' }]}>{m === 'all' ? 'Todas las reglas' : 'Al menos una'}</Text>
            </Pressable>
          ))}
        </View>

        {draft.rules.map((r, i) => (
          <RuleCard key={i} rule={r} onChange={(p) => setRule(i, p)} onRemove={() => removeRule(i)} onPickField={() => setPicking(i)} />
        ))}
        <Pressable onPress={addRule} style={styles.addRule} accessibilityRole="button">
          <Ionicons name="add-circle" size={22} color={accent} />
          <Text style={[styles.addRuleTxt, { color: accent }]}>Añadir otra regla</Text>
        </Pressable>

        <Text style={styles.label}>Ordenar por</Text>
        <View style={styles.wrapRow}>
          {SORTS.map((o) => (
            <Chip key={o.id} label={o.label} on={draft.sort === o.id} onPress={() => set({ sort: o.id })} />
          ))}
        </View>

        <Text style={styles.label}>Máximo de canciones</Text>
        <View style={styles.wrapRow}>
          {LIMITS.map((n) => (
            <Chip key={n} label={n ? String(n) : 'Sin límite'} on={draft.limit === n} onPress={() => set({ limit: n })} />
          ))}
        </View>

        <View style={styles.previewHead}>
          <Text style={styles.previewTitle}>Ahora mismo: {plural(preview.length, 'canción', 'canciones')}</Text>
          {preview.length ? (
            <Pressable onPress={() => playTracks(preview, 0, { shuffle: false })} hitSlop={8} accessibilityLabel="Escuchar la lista">
              <Ionicons name="play-circle" size={34} color={accent} />
            </Pressable>
          ) : null}
        </View>
        {preview.length ? (
          preview.slice(0, 6).map((t, i) => <TrackRow key={t.id} track={t} right="none" onPress={() => playTracks(preview, i, { shuffle: false })} />)
        ) : (
          <Text style={styles.none}>Ninguna canción cumple estas reglas. Prueba con menos reglas o cambia «Todas las reglas» por «Al menos una».</Text>
        )}
        {preview.length > 6 ? <Text style={styles.more}>…y {plural(preview.length - 6, 'otra', 'otras')}</Text> : null}

        <Pressable onPress={save} style={[styles.saveBig, { backgroundColor: accent }]} accessibilityRole="button">
          <Text style={styles.saveBigTxt}>{isNew ? 'Crear lista' : 'Guardar cambios'}</Text>
        </Pressable>
        {!isNew ? (
          <Pressable onPress={remove} style={styles.delete} accessibilityRole="button">
            <Ionicons name="trash-outline" size={20} color={C.danger} />
            <Text style={styles.deleteTxt}>Eliminar esta lista</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <BottomSheet visible={picking !== null} onClose={() => setPicking(null)}>
        <Text style={styles.sheetTitle}>¿Qué quieres revisar?</Text>
        <ScrollView style={{ maxHeight: 440 }}>
          {FIELDS.map((f) => (
            <Pressable
              key={f.id}
              android_ripple={{ color: C.ripple }}
              style={styles.sheetItem}
              onPress={() => {
                if (picking !== null) setRule(picking, { field: f.id, ...f.initial });
                setPicking(null);
              }}
            >
              <Ionicons name={f.icon} size={22} color={C.text} />
              <Text style={styles.sheetItemTxt}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

function RuleCard({ rule, onChange, onRemove, onPickField }: { rule: Rule; onChange: (p: Partial<Rule>) => void; onRemove: () => void; onPickField: () => void }) {
  const f = fieldOf(rule.field);
  const accent = useAccent();
  const tracks = useVisibleTracks();
  const icons = useUser((s) => s.trackIcons);
  const suggestions = useMemo(
    () => (f.kind === 'text' ? suggestionsFor(rule.field, tracks, icons, rule.field === 'icon' ? '' : rule.value) : []),
    [f.kind, rule.field, rule.value, tracks, icons],
  );
  const n = Number(rule.value) || 0;
  const unit = f.unit ? (n === 1 ? f.unit.one : f.unit.many) : '';
  const days = rule.field === 'lastPlayed' || rule.field === 'added';

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Pressable onPress={onPickField} style={styles.fieldBtn} accessibilityLabel={`Cambiar qué revisa: ${f.label}`}>
          <Ionicons name={f.icon} size={18} color={accent} />
          <Text style={styles.fieldTxt}>{f.label}</Text>
          <Ionicons name="chevron-down" size={16} color={C.sub} />
        </Pressable>
        <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel="Quitar regla">
          <Ionicons name="close-circle" size={24} color={C.faint} />
        </Pressable>
      </View>

      <View style={styles.wrapRow}>
        {f.ops.map((o) => (
          <Chip key={o.id} small label={o.label} on={rule.op === o.id} onPress={() => onChange({ op: o.id })} />
        ))}
      </View>

      {f.kind === 'text' && rule.field !== 'icon' ? (
        <>
          <TextInput
            value={rule.value}
            onChangeText={(value) => onChange({ value })}
            placeholder={`Escribe ${rule.field === 'artist' ? 'un artista' : rule.field === 'album' ? 'un álbum' : rule.field === 'genre' ? 'un género' : rule.field === 'folder' ? 'una carpeta' : 'una palabra'}`}
            placeholderTextColor={C.faint}
            style={styles.valueInput}
          />
          {suggestions.length && !suggestions.includes(rule.value) ? (
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
              {suggestions.map((v) => (
                <Chip key={v} small label={v} on={false} onPress={() => onChange({ value: v })} />
              ))}
            </ScrollView>
          ) : null}
        </>
      ) : null}

      {rule.field === 'icon' ? (
        suggestions.length ? (
          <View style={[styles.wrapRow, { marginTop: 8 }]}>
            {suggestions.map((v) => (
              <Chip key={v} label={v} on={rule.value === v} onPress={() => onChange({ value: v })} />
            ))}
          </View>
        ) : (
          <Text style={styles.none}>Aún no le has puesto iconos a tus canciones (menú de la canción → Ponerle un icono).</Text>
        )
      ) : null}

      {f.kind === 'number' ? (
        <>
          <View style={styles.stepper}>
            <Pressable onPress={() => onChange({ value: String(Math.max(0, n - 1)) })} style={styles.stepBtn} accessibilityLabel="Menos">
              <Ionicons name="remove" size={22} color={C.text} />
            </Pressable>
            <TextInput
              value={rule.value}
              onChangeText={(v) => onChange({ value: v.replace(/[^0-9]/g, '') })}
              keyboardType="number-pad"
              style={styles.stepInput}
              maxLength={4}
            />
            <Pressable onPress={() => onChange({ value: String(n + 1) })} style={styles.stepBtn} accessibilityLabel="Más">
              <Ionicons name="add" size={22} color={C.text} />
            </Pressable>
            <Text style={styles.unit}>{unit}</Text>
          </View>
          {days ? (
            <View style={[styles.wrapRow, { marginTop: 8 }]}>
              {QUICK_DAYS.map((d) => (
                <Chip
                  key={d}
                  small
                  label={d === 7 ? '1 semana' : d === 30 ? '1 mes' : d === 90 ? '3 meses' : '1 año'}
                  on={n === d}
                  onPress={() => onChange({ value: String(d) })}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function Chip({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  const accent = useAccent();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, small && styles.chipSmall, on && { backgroundColor: accent, borderColor: accent }]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.chipTxt, small && { fontSize: 14 }, on && { color: '#111', fontWeight: '800' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  intro: { color: C.sub, fontSize: 15, lineHeight: 21, marginBottom: 4 },
  label: { color: C.text, fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 8 },
  idea: { backgroundColor: C.cardStrong, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  ideaTxt: { color: C.text, fontSize: 15, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 12 },
  nameEmoji: { fontSize: 26 },
  nameInput: { flex: 1, color: C.text, fontSize: 18, paddingVertical: 12 },
  emojiChip: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', backgroundColor: C.card },
  segment: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, borderRadius: 11, paddingVertical: 10, alignItems: 'center' },
  segTxt: { color: C.text, fontSize: 15, fontWeight: '700' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, marginTop: 12, gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.cardStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  fieldTxt: { color: C.text, fontSize: 16, fontWeight: '800' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, maxWidth: 240 },
  chipSmall: { paddingHorizontal: 12, paddingVertical: 7 },
  chipTxt: { color: C.text, fontSize: 15, fontWeight: '600' },
  valueInput: { color: C.text, fontSize: 17, backgroundColor: C.cardStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.cardStrong, alignItems: 'center', justifyContent: 'center' },
  stepInput: { color: C.text, fontSize: 20, fontWeight: '800', minWidth: 64, textAlign: 'center', backgroundColor: C.cardStrong, borderRadius: 12, paddingVertical: 8 },
  unit: { color: C.sub, fontSize: 16, marginLeft: 4 },
  addRule: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 4 },
  addRuleTxt: { fontSize: 16, fontWeight: '800' },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 4 },
  previewTitle: { color: C.text, fontSize: 18, fontWeight: '800' },
  none: { color: C.sub, fontSize: 14, lineHeight: 20, paddingVertical: 8 },
  more: { color: C.sub, fontSize: 14, paddingHorizontal: 16, paddingTop: 4 },
  saveTop: { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 },
  saveTopTxt: { color: '#111', fontSize: 15, fontWeight: '800' },
  saveBig: { borderRadius: 26, paddingVertical: 15, alignItems: 'center', marginTop: 26 },
  saveBigTxt: { color: '#111', fontSize: 17, fontWeight: '900' },
  delete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 8 },
  deleteTxt: { color: C.danger, fontSize: 16, fontWeight: '700' },
  sheetTitle: { color: C.text, fontSize: 19, fontWeight: '800', paddingHorizontal: 20, paddingBottom: 8 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 22, paddingVertical: 14 },
  sheetItemTxt: { color: C.text, fontSize: 17 },
}));
