/**
 * The episode's names for its files (STATUS, "The start screen"): four methods of the
 * episode vtable each return a string of .data (`mov eax, imm32; ret`):
 *
 *   +0x78  the folder ("ROBOT Junior"): the game dir + "\" + it (0x43aa27), holding
 *          Saves\ with the high scores and the saved games
 *   +0x7c  the name the MUSIC resources carry too ("ROBJUN"; not traced, left alone)
 *   +0x80  the high scores' file ("WINNERJ.ROB")
 *   +0x84  the saved games' prefix ("SVJ", 0x43aa5f)
 *
 * They lie one after another, each in a slot padded to 4 bytes (Junior at 0x47a7f8:
 * 16, 8, 12, 4 bytes). withEpisodeNames writes new ones in place, so each keeps to its
 * slot: the folder up to the next string (+0x7c's), the file 11 characters (8.3), the
 * prefix 3. Two episodes with the same folder would share high scores and saves.
 */
import { EPISODE_VTABLES, forEpisode, patchAt } from "./episode.ts";
import { type PeImage, readVa } from "./pe.ts";

export interface EpisodeNames {
  /** The episode's folder, next to the game. */
  folder: string;
  /** The high scores' file in its Saves folder. */
  highScores: string;
  /** The saved games' prefix. */
  saves: string;
}

/** The vtable slots of the folder, the MUSIC name, the high scores, the prefix. */
const FOLDER = 0x78;
const MUSIC_NAME = 0x7c;
const HIGH_SCORES = 0x80;
const SAVES = 0x84;

/** The high scores' slot (8.3 and its 0) and the prefix's. */
const HIGH_SCORES_SLOT = 12;
const SAVES_SLOT = 4;

const u32 = (bytes: Uint8Array, at = 0) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at, true);

/** Where the string a vtable slot's method returns lies (the method is mov eax, imm32; ret). */
function stringAt(image: PeImage, episode: number, slot: number): number {
  const method = u32(readVa(image, forEpisode(EPISODE_VTABLES, episode) + slot, 4));
  const code = readVa(image, method, 6);
  if (code[0] !== 0xb8 || code[5] !== 0xc3)
    throw new Error(`episode ${episode}: unexpected method at 0x${method.toString(16)}`);
  return u32(code, 1);
}

function readString(image: PeImage, va: number, most: number): string {
  const bytes = readVa(image, va, most);
  const end = bytes.indexOf(0);
  return String.fromCharCode(...bytes.subarray(0, end < 0 ? most : end));
}

/** Where each name lies and how many characters its slot holds. */
export function episodeNameSlots(
  image: PeImage,
  episode: number,
): Record<keyof EpisodeNames, { va: number; most: number }> {
  const folder = stringAt(image, episode, FOLDER);
  return {
    folder: { va: folder, most: stringAt(image, episode, MUSIC_NAME) - folder - 1 },
    highScores: { va: stringAt(image, episode, HIGH_SCORES), most: HIGH_SCORES_SLOT - 1 },
    saves: { va: stringAt(image, episode, SAVES), most: SAVES_SLOT - 1 },
  };
}

/** The episode's names as the exe has them. */
export function readEpisodeNames(image: PeImage, episode: number): EpisodeNames {
  const slots = episodeNameSlots(image, episode);
  const read = (key: keyof EpisodeNames) => readString(image, slots[key].va, slots[key].most + 1);
  return { folder: read("folder"), highScores: read("highScores"), saves: read("saves") };
}

/** Characters Windows refuses in a file name, and the non-ASCII the exe's ANSI calls would garble. */
const BAD = /[^\x20-\x7e]|[\\/:*?"<>|]/;

/** Why the episode cannot have these names, undefined if it can. */
export function episodeNamesProblem(
  image: PeImage,
  episode: number,
  names: EpisodeNames,
): string | undefined {
  const slots = episodeNameSlots(image, episode);
  const what: Record<keyof EpisodeNames, string> = {
    folder: "the folder",
    highScores: "the high scores' file",
    saves: "the saves' prefix",
  };
  for (const key of ["folder", "highScores", "saves"] as const) {
    const name = names[key];
    if (name.trim() === "") return `${what[key]} is empty`;
    if (BAD.test(name))
      return `${what[key]} holds a character a file name cannot (\\ / : * ? " < > | or non-ASCII)`;
    if (/[ .]$/.test(name) || name.startsWith(" "))
      return `${what[key]} starts with a space or ends with a space or dot`;
    if (name.length > slots[key].most)
      return `${what[key]} has ${name.length} characters, ${slots[key].most} fit`;
  }
  if (!/^[^.]{1,8}(\.[^.]{1,3})?$/.test(names.highScores))
    return "the high scores' file is not a DOS name (8 characters, a dot, 3)";
  if (!/^[A-Za-z0-9_]+$/.test(names.saves))
    return "the saves' prefix holds other than letters and digits";
  return undefined;
}

/** A copy of the exe whose episode has these names (each written into its slot, 0-padded). */
export function withEpisodeNames(image: PeImage, episode: number, names: EpisodeNames): Uint8Array {
  const problem = episodeNamesProblem(image, episode, names);
  if (problem) throw new RangeError(problem);
  const slots = episodeNameSlots(image, episode);
  let data: Uint8Array = image.data;
  for (const key of ["folder", "highScores", "saves"] as const) {
    const { va, most } = slots[key];
    const name = names[key];
    data = patchAt({ ...image, data }, va, most + 1, (view, at) => {
      for (let i = 0; i <= most; i++)
        view.setUint8(at + i, i < name.length ? name.charCodeAt(i) : 0);
    });
  }
  return data;
}
