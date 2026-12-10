import { useEffect, useMemo, useState } from 'react';
import { shuffleArray } from './format';
import { playTracks } from './player';
import { daySlot, getTrack, useUser, useVisibleTracks } from './store';
import { showToast } from './toast';
import { UNKNOWN, type Track } from './types';

/* ───────── Radio de una canción ───────── */

/** Puntúa cada canción según lo parecida que es a la semilla. */
function radioPicks(seed: Track, all: Track[], size = 40): Track[] {
  const u = useUser.getState();
  const after = u.transitions[seed.id] ?? {};
  const icon = u.trackIcons[seed.id];
  const favs = new Set(u.favorites);
  const scored = all
    .filter((t) => t.id !== seed.id)
    .map((t) => {
      let s = Math.random() * 1.5; // un poco de sorpresa
      if (seed.artist !== UNKNOWN && t.artist === seed.artist) s += 4;
      if (icon && u.trackIcons[t.id] === icon) s += 4;
      if (seed.album !== UNKNOWN && t.album === seed.album) s += 1.5;
      if (seed.genre !== UNKNOWN && t.genre === seed.genre) s += 1.5;
      if (t.folder === seed.folder) s += 0.5;
      s += Math.min(6, (after[t.id] ?? 0) * 2);
      if (favs.has(t.id)) s += 1;
      s += Math.min(2, (u.playCounts[t.id] ?? 0) / 5);
      return { t, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, size)
    .map((x) => x.t);
  // Mezcla por bloques para que no salgan siempre en el mismo orden
  const out: Track[] = [];
  for (let i = 0; i < scored.length; i += 5) out.push(...shuffleArray(scored.slice(i, i + 5)));
  return out;
}

/** Empieza una radio: la canción elegida y después otras parecidas. */
export function startRadio(seedId: string, library: Track[]) {
  const seed = getTrack(seedId);
  if (!seed) return;
  const picks = radioPicks(seed, library);
  playTracks([seed, ...picks], 0, { shuffle: false });
  showToast(`📻 Radio de "${seed.title}"`);
}

/* ───────── Mixes según la hora ───────── */

export const SLOTS = [
  { name: 'Para la madrugada', emoji: '🌌', colors: ['#141e6b', '#4a1a7a'] as [string, string] },
  { name: 'Para la mañana', emoji: '☀️', colors: ['#ffb300', '#ff6a3d'] as [string, string] },
  { name: 'Para la tarde', emoji: '🌤️', colors: ['#00b4d8', '#3a7bd5'] as [string, string] },
  { name: 'Para la noche', emoji: '🌙', colors: ['#3b1c6e', '#c2185b'] as [string, string] },
];

/** Lo que más escuchas en cada momento del día. Si aún no hay datos, usa tus favoritas y las más escuchadas. */
export function buildSlotMix(slot: number, all: Track[], size = 40): Track[] {
  const u = useUser.getState();
  const ids = new Set(all.map((t) => t.id));
  const learned = Object.entries(u.hours)
    .filter(([id, h]) => ids.has(id) && (h[slot] ?? 0) > 0)
    .map(([id, h]) => ({ id, s: h[slot] * 3 - (h.reduce((a, b) => a + b, 0) - h[slot]) * 0.5 }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id);
  const byId = new Map(all.map((t) => [t.id, t]));
  const out: Track[] = learned.map((id) => byId.get(id)!).slice(0, size);
  if (out.length < 15) {
    // Relleno mientras la app aprende
    const extra = [
      ...u.favorites,
      ...Object.entries(u.playCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id),
    ];
    for (const id of extra) {
      const t = byId.get(id);
      if (t && !out.includes(t)) out.push(t);
      if (out.length >= 20) break;
    }
    if (out.length < 10) out.push(...shuffleArray(all.filter((t) => !out.includes(t))).slice(0, 20 - out.length));
  }
  return out;
}

/** Mix del momento actual (se recalcula cuando cambian los datos o la franja del día). */
export function useSlotMix(): { slot: number; tracks: Track[] } {
  const tracks = useVisibleTracks();
  const hours = useUser((s) => s.hours);
  const [slot, setSlot] = useState(() => daySlot());
  // Cambia solo cuando pasa de mañana a tarde, de tarde a noche…
  useEffect(() => {
    const id = setInterval(() => setSlot(daySlot()), 60_000);
    return () => clearInterval(id);
  }, []);
  const mix = useMemo(() => buildSlotMix(slot, tracks), [slot, tracks, hours]); // eslint-disable-line react-hooks/exhaustive-deps
  return { slot, tracks: mix };
}
