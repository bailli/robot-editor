/**
 * The start screen: the game's first window, where the player picks an episode (STATUS,
 * "The start screen"). Each episode has a button (a picture with "ROBOT …" in it and a
 * line of text below) and a panel shown for the button selected: a head of coloured
 * bars and title lines, a 300 × 120 picture, a description.
 *
 * The texts are entry 1000 + episode of the CRUNCHED resources 9900 (German) and 9901
 * (English), loaded at 0x43d043 and picked by the language index 0x4c5d84. Variant 0 is
 * the panel, a line each ending in "\":
 *
 *   I5:\                              a bar of colour I, 5 pixels high
 *   +^=Jo:ROBOT I\                    the title: bold, centred, on colour J, letters o
 *   =Jo:Die Verließe des Schulzasar\  a second title line (all but Junior's)
 *   I5:\                              the bar again
 *   @\                                the picture
 *   Dein Ziel ist es, …               the description, one line each (no "\" after the last)
 *
 * Colours are letters, A–P for the menu palette's 0–15 (upper case the background, lower
 * case the letters). Variant 1 is the button's line (0x43e71f); Junior has none, its
 * picture holds two lines of lettering. The panel is 300 pixels wide, 37 of the menu
 * font's characters, the button's line has room for 27.
 *
 * The pictures are PCXBITMAP resources (pictures.ts): the panels' 9005–9009 from the
 * table at 0x482aa8 (8 bytes an episode: the id, then the handle the loader fills), the
 * buttons' from the table each button slot points to (0x43d310 lays out the slots, seven
 * of 0x1c bytes at menu +0x6d0; slot n's picture at +0x6e8 + 0x1c × n): Junior 9018, I to
 * IV 9014–9017. The game draws them as they are: palette indices of the menu's palette
 * (the panels' header holds its 16 colours; the buttons' 256 add colour 16, the pink of
 * their background, which is left out).
 */
import { type PeImage, readVa } from "./pe.ts";

export type StartScreenLanguage = "de" | "en";

/** The texts of the start screen, by language. */
export const START_SCREEN_TEXTS: Readonly<Record<StartScreenLanguage, number>> = {
  de: 9900,
  en: 9901,
};

/** The entry of an episode's button and panel in START_SCREEN_TEXTS. */
export const startScreenEntry = (episode: number) => 1000 + episode;

/** Characters a panel line holds (300 pixels of the 8-pixel menu font). */
export const PANEL_LINE = 37;
/** Characters the button's line holds. */
export const BUTTON_LINE = 27;
/** Description lines that fit below the picture. */
export const DESCRIPTION_LINES = 8;
/** The colours a text may use: the menu palette's first 16 (letters A–P). */
export const MENU_COLOURS = 16;
/** The colour of the buttons' background in their pictures, which the game leaves out. */
export const BUTTON_BACKGROUND = 16;

/** The bars' height in the originals' heads ("I5:"). */
const BAR_HEIGHT = 5;

/** An episode's texts on the start screen (variant 0 and 1 of its entry). */
export interface StartScreenText {
  /** The panel's title line ("ROBOT I"). */
  title: string;
  /** The panel's second title line, "" for none. */
  subtitle: string;
  /** The description's lines, below the picture. */
  description: readonly string[];
  /** The line below the button's picture, "" for none. */
  button: string;
  /** Colours 0–15 of the menu palette: the bars, the title lines' background and letters. */
  bar: number;
  background: number;
  letters: number;
}

const upper = (colour: number) => String.fromCharCode(65 + colour);
const lower = (colour: number) => String.fromCharCode(97 + colour);

/**
 * An entry's variants as a StartScreenText, undefined if variant 0 is not laid out as
 * the originals' (see above).
 */
export function parseStartScreen(variants: readonly string[]): StartScreenText | undefined {
  if (variants.length < 1 || variants.length > 2) return undefined;
  const [panel, button = ""] = variants;
  const lines = panel.split("\\\n");
  if (lines.length < 4) return undefined;
  const bar = /^([A-P])(\d+):$/.exec(lines[0]);
  const title = /^\+\^=([A-P])([a-p]):(.*)$/.exec(lines[1]);
  if (!bar || !title) return undefined;
  const [, background, letters, name] = title;
  let at = 2;
  let subtitle = "";
  const second = /^=([A-P])([a-p]):(.*)$/.exec(lines[at]);
  if (second) {
    if (second[1] !== background || second[2] !== letters) return undefined;
    subtitle = second[3];
    at++;
  }
  if (lines[at] !== lines[0] || lines[at + 1] !== "@") return undefined;
  const description = lines.slice(at + 2);
  if (Number(bar[2]) !== BAR_HEIGHT || description.some((l) => l.includes("\\"))) return undefined;
  return {
    title: name,
    subtitle,
    description: description.length === 1 && description[0] === "" ? [] : description,
    button,
    bar: bar[1].charCodeAt(0) - 65,
    background: background.charCodeAt(0) - 65,
    letters: letters.charCodeAt(0) - 97,
  };
}

/** The entry's variants for `text` (parseStartScreen reads them back). */
export function startScreenVariants(text: StartScreenText): string[] {
  const bar = `${upper(text.bar)}${BAR_HEIGHT}:`;
  const colours = `${upper(text.background)}${lower(text.letters)}`;
  const lines = [
    bar,
    `+^=${colours}:${text.title}`,
    ...(text.subtitle ? [`=${colours}:${text.subtitle}`] : []),
    bar,
    "@",
    ...text.description,
  ];
  const panel = lines.join("\\\n");
  return text.button ? [panel, text.button] : [panel];
}

/**
 * Why the start screen cannot show `text` so, undefined if it can: lines too long for
 * the panel or the button, too many description lines, colours outside the 16, and
 * characters the layout reads itself ("\" ends a line; "|" and ";" end the variants).
 * Line breaks in a line are refused.
 */
export function startScreenProblem(text: StartScreenText): string | undefined {
  const lines: [string, string, number][] = [
    ["the title", text.title, PANEL_LINE],
    ["the second title line", text.subtitle, PANEL_LINE],
    ["the button's line", text.button, BUTTON_LINE],
    ...text.description.map((l, i): [string, string, number] => [
      `description line ${i + 1}`,
      l,
      PANEL_LINE,
    ]),
  ];
  if (text.title.trim() === "") return "the title is empty";
  for (const [what, line, most] of lines) {
    if (/[\\|;\n\r]/.test(line)) return `${what} holds “\\”, “|”, “;” or a line break`;
    if (line.length > most) return `${what} has ${line.length} characters, ${most} fit`;
  }
  if (text.description.length > DESCRIPTION_LINES)
    return `${text.description.length} description lines, ${DESCRIPTION_LINES} fit`;
  for (const colour of [text.bar, text.background, text.letters]) {
    if (!Number.isInteger(colour) || colour < 0 || colour >= MENU_COLOURS)
      return `colour ${colour} is not one of the menu's ${MENU_COLOURS}`;
  }
  return undefined;
}

/**
 * Text broken into description lines: its own line breaks kept, lines longer than
 * `width` broken at spaces (a word longer than a line stays whole).
 */
export function descriptionLines(text: string, width = PANEL_LINE): string[] {
  const out: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/ +/)) {
      if (line && line.length + 1 + word.length > width) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  while (out.at(-1) === "") out.pop();
  return out;
}

/** The panels' pictures (PCXBITMAP ids) by episode: the table 0x482aa8. */
const PANEL_TABLE = 0x482aa8;
/** Where the button slots get their picture's table entry (0x43d310), slot = episode. */
const BUTTON_SLOTS = [0x43d3c4, 0x43d3de, 0x43d3f4, 0x43d40a, 0x43d420] as const;
const BUTTON_FIELD = 0x6e8;
const SLOT_SIZE = 0x1c;

/** The PCXBITMAP ids of the episode's panel and button pictures, as the exe has them. */
export function startScreenPictures(
  image: PeImage,
  episode: number,
): { panel: number; button: number } {
  if (!Number.isInteger(episode) || episode < 0 || episode >= BUTTON_SLOTS.length)
    throw new RangeError(`no episode ${episode}`);
  const slot = BUTTON_SLOTS[episode];
  const u32 = (bytes: Uint8Array, at: number) =>
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at, true);
  // mov dword [edx + field], table entry
  const code = readVa(image, slot, 10);
  if (code[0] !== 0xc7 || code[1] !== 0x82 || u32(code, 2) !== BUTTON_FIELD + SLOT_SIZE * episode)
    throw new Error(`unexpected code at the start screen's button slot (0x${slot.toString(16)})`);
  return {
    panel: u32(readVa(image, PANEL_TABLE + 8 * episode, 4), 0),
    button: u32(readVa(image, u32(code, 6), 4), 0),
  };
}
