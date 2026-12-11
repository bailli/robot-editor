/**
 * PCXBITMAP resources: the start screen's pictures, buttons, frames and logos (STATUS,
 * "The start screen"). The game's loader (0x4309c0) reads PCX version 5, run-length
 * encoded, one plane of 4 bits (the 16 colours in the header) or 8 bits (256 colours
 * after the pixels, behind a byte 12). All 27 of the exe's are of these two kinds.
 *
 * A picture keeps its header and palette: writing it back (pcxBytes) changes only the
 * pixels, so a picture read and written again is the same bytes (the originals encode
 * runs within a row, at most 63, a lone byte from 0xc0 on as a run of one).
 */
import type { Rgb } from "./palette.ts";

export class PcxFormatError extends Error {
  override name = "PcxFormatError";
}

export interface Picture {
  width: number;
  height: number;
  /** Bits per pixel, in one plane. */
  bits: 4 | 8;
  /** Palette indices, row by row (width × height). */
  pixels: Uint8Array;
  /** 16 colours (4 bits, from the header) or 256 (8 bits, after the pixels). */
  palette: readonly Rgb[];
  /** The 128-byte header as read; pcxBytes writes it back. */
  header: Uint8Array;
}

const HEADER = 128;
const PALETTE_MARK = 12;
const PALETTE_256 = 256 * 3;
const MAX_RUN = 63;

/** A PCX picture of the kinds the game loads; throws a PcxFormatError for any other. */
export function parsePcx(data: Uint8Array): Picture {
  if (data.length < HEADER) throw new PcxFormatError("shorter than a PCX header");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  if (data[0] !== 0x0a || data[2] !== 1) throw new PcxFormatError("not a run-length PCX");
  const bits = data[3];
  const planes = data[65];
  if ((bits !== 4 && bits !== 8) || planes !== 1)
    throw new PcxFormatError(
      `${String(bits)} bits in ${String(planes)} planes (the game reads 4 or 8 in one)`,
    );
  const width = u16(8) - u16(4) + 1;
  const height = u16(10) - u16(6) + 1;
  const bytesPerLine = u16(66);
  if (width < 1 || height < 1) throw new PcxFormatError(`size ${width} × ${height}`);
  if (bytesPerLine < Math.ceil((width * bits) / 8))
    throw new PcxFormatError(`${bytesPerLine} bytes a row hold no ${width} pixels`);
  const rows = new Uint8Array(bytesPerLine * height);
  let at = HEADER;
  for (let n = 0; n < rows.length;) {
    if (at >= data.length) throw new PcxFormatError("the pixels end early");
    const byte = data[at++];
    if (byte >= 0xc0) {
      if (at >= data.length) throw new PcxFormatError("the pixels end early");
      const value = data[at++];
      rows.fill(value, n, Math.min(rows.length, n + (byte & 0x3f)));
      n += byte & 0x3f;
    } else rows[n++] = byte;
  }
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = rows.subarray(y * bytesPerLine);
    for (let x = 0; x < width; x++) {
      pixels[y * width + x] =
        bits === 8 ? (row[x] ?? 0) : ((row[x >> 1] ?? 0) >> (x & 1 ? 0 : 4)) & 0x0f;
    }
  }
  let palette: Rgb[];
  if (bits === 8) {
    const mark = data.length - PALETTE_256 - 1;
    if (mark < at || data[mark] !== PALETTE_MARK)
      throw new PcxFormatError("no 256-colour palette after the pixels");
    palette = colours(data.subarray(mark + 1), 256);
  } else palette = colours(data.subarray(16, 64), 16);
  return { width, height, bits, pixels, palette, header: data.slice(0, HEADER) };
}

function colours(bytes: Uint8Array, count: number): Rgb[] {
  return Array.from({ length: count }, (_, i): Rgb => [
    bytes[3 * i] ?? 0,
    bytes[3 * i + 1] ?? 0,
    bytes[3 * i + 2] ?? 0,
  ]);
}

/** The picture as a PCX file: its header, the pixels run-length encoded, its palette. */
export function pcxBytes(picture: Picture): Uint8Array {
  const { width, height, bits, pixels, header } = picture;
  const bytesPerLine = new DataView(header.buffer, header.byteOffset).getUint16(66, true);
  const out: number[] = [...header];
  const row = new Uint8Array(bytesPerLine);
  const pixelBytes = Math.ceil((width * bits) / 8);
  for (let y = 0; y < height; y++) {
    row.fill(0);
    for (let x = 0; x < width; x++) {
      const value = pixels[y * width + x] ?? 0;
      if (bits === 8) row[x] = value;
      else row[x >> 1] = (row[x >> 1] ?? 0) | ((value & 0x0f) << (x & 1 ? 0 : 4));
    }
    for (let x = 0; x < row.length;) {
      const value = row[x] ?? 0;
      // a run stops at the pixels' end: the row's padding goes by itself
      const end = x < pixelBytes ? pixelBytes : row.length;
      let run = 1;
      while (run < MAX_RUN && x + run < end && row[x + run] === value) run++;
      if (run > 1 || value >= 0xc0) out.push(0xc0 | run, value);
      else out.push(value);
      x += run;
    }
  }
  if (bits === 8) {
    out.push(PALETTE_MARK);
    for (let i = 0; i < 256; i++) out.push(...(picture.palette[i] ?? [0, 0, 0]));
  }
  return Uint8Array.from(out);
}

/** Why `pixels` cannot be the picture's (their count, colours past its palette), if not. */
export function pixelsProblem(picture: Picture, pixels: Uint8Array): string | undefined {
  if (pixels.length !== picture.width * picture.height)
    return `${pixels.length} pixels, the picture has ${picture.width} × ${picture.height}`;
  const most = (1 << picture.bits) - 1;
  const over = pixels.find((p) => p > most);
  return over === undefined ? undefined : `colour ${over} is past the picture's ${most + 1}`;
}

/** The picture with other pixels (palette indices, row by row). */
export function withPixels(picture: Picture, pixels: Uint8Array): Picture {
  const problem = pixelsProblem(picture, pixels);
  if (problem) throw new RangeError(problem);
  return { ...picture, pixels: pixels.slice() };
}

/** Whether two pictures have the same pixels (and size). */
export function samePixels(a: Picture, b: Picture): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.pixels.length === b.pixels.length &&
    a.pixels.every((p, i) => p === b.pixels[i])
  );
}

/** A rectangle of a picture or an image, in pixels. */
export interface PixelArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * `pixels` (of a picture `width` wide) with the area `from` of `source` (an image
 * `sourceWidth` wide, palette indices) put at (x, y); what lies outside either is left
 * out. Indices past `colours` (e.g. a room's 16 on an icon's palette) are refused.
 */
export function withArea(
  pixels: Uint8Array,
  width: number,
  source: Uint8Array,
  sourceWidth: number,
  from: PixelArea,
  at: { x: number; y: number },
): Uint8Array {
  const out = pixels.slice();
  const height = pixels.length / width;
  const sourceHeight = source.length / sourceWidth;
  for (let dy = 0; dy < from.h; dy++) {
    const [sy, ty] = [from.y + dy, at.y + dy];
    if (sy < 0 || sy >= sourceHeight || ty < 0 || ty >= height) continue;
    for (let dx = 0; dx < from.w; dx++) {
      const [sx, tx] = [from.x + dx, at.x + dx];
      if (sx < 0 || sx >= sourceWidth || tx < 0 || tx >= width) continue;
      out[ty * width + tx] = source[sy * sourceWidth + sx] ?? 0;
    }
  }
  return out;
}

/** `pixels` (of a picture `width` wide) with the area filled with colour `colour`. */
export function withFill(
  pixels: Uint8Array,
  width: number,
  area: PixelArea,
  colour: number,
): Uint8Array {
  const out = pixels.slice();
  const height = pixels.length / width;
  for (let y = Math.max(0, area.y); y < Math.min(height, area.y + area.h); y++) {
    out.fill(colour, y * width + Math.max(0, area.x), y * width + Math.min(width, area.x + area.w));
  }
  return out;
}

/**
 * An RGBA image (e.g. a PNG drawn elsewhere) as palette indices: each pixel the nearest
 * of the first `colours` colours of `palette`, a mostly transparent one `transparent`
 * (when given). The image must have the picture's size.
 */
export function indexedPixels(
  rgba: Uint8Array | Uint8ClampedArray,
  palette: readonly Rgb[],
  colours: number,
  transparent?: number,
): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);
  const known = new Map<number, number>();
  for (let i = 0; i < out.length; i++) {
    const [r, g, b, a] = [
      rgba[4 * i] ?? 0,
      rgba[4 * i + 1] ?? 0,
      rgba[4 * i + 2] ?? 0,
      rgba[4 * i + 3] ?? 0,
    ];
    if (a < 128 && transparent !== undefined) {
      out[i] = transparent;
      continue;
    }
    const key = (r << 16) | (g << 8) | b;
    let best = known.get(key);
    if (best === undefined) {
      let distance = Infinity;
      best = 0;
      for (let c = 0; c < colours; c++) {
        if (c === transparent) continue;
        const [pr, pg, pb] = palette[c] ?? [0, 0, 0];
        const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
        if (d < distance) [distance, best] = [d, c];
      }
      known.set(key, best);
    }
    out[i] = best;
  }
  return out;
}
