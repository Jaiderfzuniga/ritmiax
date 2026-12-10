/**
 * Lector mínimo de etiquetas ID3v2 (v2.2, v2.3 y v2.4).
 * Recibe los primeros bytes del archivo y devuelve título, artista, álbum,
 * género y la carátula embebida (APIC/PIC) si la encuentra.
 */
export type Id3Tags = {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  picture?: { mime: string; data: Uint8Array };
  /** Tamaño total de la etiqueta (cabecera incluida), para saber cuántos bytes leer. */
  tagSize: number;
};

export function id3TagSize(head: Uint8Array): number {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
  return syncsafe(head, 6) + 10;
}

export function parseId3(bytes: Uint8Array): Id3Tags | null {
  const total = id3TagSize(bytes);
  if (!total) return null;
  const major = bytes[3];
  const flags = bytes[5];
  const end = Math.min(total, bytes.length);
  const tags: Id3Tags = { tagSize: total };

  let pos = 10;
  // Cabecera extendida (v2.3/v2.4)
  if (flags & 0x40 && major >= 3) {
    const extSize = major === 4 ? syncsafe(bytes, pos) : u32(bytes, pos) + 4;
    pos += extSize;
  }

  const idLen = major === 2 ? 3 : 4;
  const headLen = major === 2 ? 6 : 10;

  while (pos + headLen <= end) {
    const id = ascii(bytes, pos, idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break; // relleno
    let size: number;
    if (major === 2) size = (bytes[pos + 3] << 16) | (bytes[pos + 4] << 8) | bytes[pos + 5];
    else if (major === 4) size = syncsafe(bytes, pos + 4);
    else size = u32(bytes, pos + 4);
    const start = pos + headLen;
    if (size <= 0 || start + size > end) break;
    const frame = bytes.subarray(start, start + size);

    switch (id) {
      case 'TIT2':
      case 'TT2':
        tags.title = readText(frame);
        break;
      case 'TPE1':
      case 'TP1':
        tags.artist = readText(frame);
        break;
      case 'TALB':
      case 'TAL':
        tags.album = readText(frame);
        break;
      case 'TCON':
      case 'TCO':
        tags.genre = cleanGenre(readText(frame));
        break;
      case 'APIC':
      case 'PIC':
        if (!tags.picture) tags.picture = readPicture(frame, major === 2);
        break;
    }
    pos = start + size;
  }
  return tags;
}

function readPicture(f: Uint8Array, v22: boolean): Id3Tags['picture'] {
  const enc = f[0];
  let p = 1;
  let mime: string;
  if (v22) {
    const fmt = ascii(f, p, 3).toLowerCase();
    mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
    p += 3;
  } else {
    const z = f.indexOf(0, p);
    mime = ascii(f, p, z - p) || 'image/jpeg';
    p = z + 1;
  }
  p += 1; // tipo de imagen
  p = skipString(f, p, enc); // descripción
  if (p >= f.length) return undefined;
  if (!mime.includes('/')) mime = `image/${mime.toLowerCase()}`;
  return { mime, data: f.subarray(p) };
}

function skipString(f: Uint8Array, p: number, enc: number): number {
  if (enc === 1 || enc === 2) {
    while (p + 1 < f.length && !(f[p] === 0 && f[p + 1] === 0)) p += 2;
    return p + 2;
  }
  while (p < f.length && f[p] !== 0) p++;
  return p + 1;
}

function readText(f: Uint8Array): string {
  const enc = f[0];
  const body = f.subarray(1);
  let s: string;
  if (enc === 1 || enc === 2) s = utf16(body, enc === 2 ? 'be' : undefined);
  else if (enc === 3) s = utf8(body);
  else s = latin1(body);
  return s.replace(/\u0000+$/g, '').split('\u0000')[0].trim();
}

function cleanGenre(g: string): string {
  // "(17)Rock" o "(17)" → texto o número de género
  const m = g.match(/^\((\d+)\)(.*)$/);
  if (m) return m[2].trim() || GENRES[Number(m[1])] || g;
  if (/^\d+$/.test(g)) return GENRES[Number(g)] || g;
  return g;
}

function utf16(b: Uint8Array, forced?: 'be'): string {
  let le = true;
  let i = 0;
  if (forced === 'be') le = false;
  else if (b[0] === 0xfe && b[1] === 0xff) {
    le = false;
    i = 2;
  } else if (b[0] === 0xff && b[1] === 0xfe) i = 2;
  let out = '';
  for (; i + 1 < b.length; i += 2) {
    const c = le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1];
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out;
}

function utf8(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0) break;
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c >= 0xc0 && c < 0xe0) out += String.fromCharCode(((c & 0x1f) << 6) | (b[++i] & 0x3f));
    else if (c >= 0xe0 && c < 0xf0) {
      out += String.fromCharCode(((c & 0x0f) << 12) | ((b[i + 1] & 0x3f) << 6) | (b[i + 2] & 0x3f));
      i += 2;
    } else if (c >= 0xf0) {
      const cp = ((c & 0x07) << 18) | ((b[i + 1] & 0x3f) << 12) | ((b[i + 2] & 0x3f) << 6) | (b[i + 3] & 0x3f);
      out += String.fromCodePoint(cp);
      i += 3;
    }
  }
  return out;
}

function latin1(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length && b[i] !== 0; i++) out += String.fromCharCode(b[i]);
  return out;
}

function ascii(b: Uint8Array, p: number, n: number): string {
  let s = '';
  for (let i = 0; i < n && p + i < b.length; i++) s += String.fromCharCode(b[p + i]);
  return s;
}

function syncsafe(b: Uint8Array, p: number): number {
  return ((b[p] & 0x7f) << 21) | ((b[p + 1] & 0x7f) << 14) | ((b[p + 2] & 0x7f) << 7) | (b[p + 3] & 0x7f);
}

function u32(b: Uint8Array, p: number): number {
  return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
}

const GENRES = [
  'Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop', 'Jazz', 'Metal',
  'New Age', 'Oldies', 'Other', 'Pop', 'R&B', 'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial',
  'Alternative', 'Ska', 'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop',
  'Vocal', 'Jazz+Funk', 'Fusion', 'Trance', 'Classical', 'Instrumental', 'Acid', 'House', 'Game',
  'Sound Clip', 'Gospel', 'Noise', 'AlternRock', 'Bass', 'Soul', 'Punk', 'Space', 'Meditative',
  'Instrumental Pop', 'Instrumental Rock', 'Ethnic', 'Gothic', 'Darkwave', 'Techno-Industrial',
  'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy', 'Cult', 'Gangsta', 'Top 40',
  'Christian Rap', 'Pop/Funk', 'Jungle', 'Native American', 'Cabaret', 'New Wave', 'Psychedelic', 'Rave',
  'Showtunes', 'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical',
  'Rock & Roll', 'Hard Rock',
];
