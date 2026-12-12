export type Track = {
  id: string;
  uri: string;
  filename: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  /** Carpeta donde vive el archivo (bucket de Android). */
  folder: string;
  /** Duración en segundos. */
  duration: number;
  /** Fecha de creación/modificación en ms. */
  addedAt: number;
  /** Ruta local a la carátula extraída de las etiquetas, si existe. */
  artwork?: string;
};

export type Playlist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

export type RepeatMode = 'off' | 'all' | 'one';

export type CollectionKind = 'playlist' | 'smart' | 'album' | 'artist' | 'folder' | 'genre';

export const UNKNOWN = '<desconocido>';

/** Datos editados a mano. `orig` guarda lo que había antes para poder restablecer. */
export type TrackEdit = {
  title?: string;
  artist?: string;
  album?: string;
  artwork?: string;
  orig: { title: string; artist: string; album: string; artwork?: string };
};

/* ───────── Listas inteligentes con reglas ───────── */

export type RuleField =
  | 'artist'
  | 'album'
  | 'genre'
  | 'folder'
  | 'title'
  | 'favorite'
  | 'plays'
  | 'lastPlayed'
  | 'added'
  | 'duration'
  | 'icon';

export type RuleOp = 'is' | 'not' | 'contains' | 'notContains' | 'yes' | 'no' | 'gte' | 'lte' | 'within' | 'olderThan';

export type Rule = { field: RuleField; op: RuleOp; value: string };

export type SmartSort = 'plays' | 'recent' | 'added' | 'title' | 'artist' | 'random';

export type SmartList = {
  id: string;
  name: string;
  emoji: string;
  /** 'all': cumple todas las reglas; 'any': cumple al menos una. */
  match: 'all' | 'any';
  rules: Rule[];
  sort: SmartSort;
  /** Máximo de canciones (0 = sin límite). */
  limit: number;
  createdAt: number;
};
