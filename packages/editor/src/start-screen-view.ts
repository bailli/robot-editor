import {
  BUTTON_BACKGROUND,
  BUTTON_LINE,
  DESCRIPTION_LINES,
  type EpisodeNames,
  PANEL_LINE,
  type Picture,
  type PixelArea,
  type Rgb,
  type StartScreenLanguage,
  type StartScreenText,
  descriptionLines,
  toRgba,
} from "@robot/formats";

import { button, element } from "./dom.ts";
import { patchChildren } from "./patch.ts";

/** An RGBA image of a file the player picked (decoded by the view). */
export interface PictureImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface StartScreenViewEvents {
  /** Writes the episode's texts in a language (Editor.setStartScreenText); false if refused. */
  text(language: StartScreenLanguage, text: StartScreenText): boolean;
  /** The texts in a language back to the exe's (Editor.resetStartScreenText). */
  resetText(language: StartScreenLanguage): void;
  /** Gives the episode other file names (Editor.setNames); false if refused. */
  names(names: EpisodeNames): boolean;
  /** The file names back to the exe's (Editor.resetNames). */
  resetNames(): void;
  /** Picture `id` with an area of the shown room put in (Editor.pictureFromRoom). */
  fromRoom(id: number, from: PixelArea, at: { x: number; y: number }): void;
  /** Picture `id` with an area filled (Editor.fillPicture). */
  fill(id: number, area: PixelArea, colour: number): void;
  /** Picture `id` from an image (Editor.importPicture). */
  import(id: number, image: PictureImage): void;
  /** Picture `id` back to the exe's (Editor.resetPicture). */
  resetPicture(id: number): void;
  /** Says why something cannot be done (the status line). */
  refuse(text: string): void;
}

/** A picture of the start screen as edited. */
export interface StartScreenPicture {
  id: number;
  picture: Picture;
  edited: boolean;
  /** The colours its pixels may have (Editor.pictureColours). */
  colours: number;
}

/** What the view shows: the shown episode's button and panel. */
export interface StartScreenContext {
  episode: number;
  /** The texts as edited by language, undefined where not laid out as the originals'. */
  texts: Readonly<Record<StartScreenLanguage, StartScreenText | undefined>>;
  edited: Readonly<Record<StartScreenLanguage, boolean>>;
  /** Why the texts cannot be written so, undefined if they can. */
  problem: (language: StartScreenLanguage, text: StartScreenText) => string | undefined;
  panel: StartScreenPicture;
  button: StartScreenPicture;
  /** The menu's palette (the panel picture's 16 colours). */
  palette: readonly Rgb[];
  /** The episode's folder, high scores' file and saves' prefix as edited. */
  names: EpisodeNames;
  namesEdited: boolean;
  /** Why the episode cannot have these names, undefined if it can. */
  namesProblem: (names: EpisodeNames) => string | undefined;
  /** The characters each name's slot holds. */
  namesMost: Readonly<Record<keyof EpisodeNames, number>>;
  /** The cell picked in the shown room (else the episode's start cell). */
  cell: { x: number; y: number };
}

/** The menu palette's colours by name; 16 is the buttons' background, which is left out. */
const COLOUR_NAMES = [
  "black",
  "olive",
  "purple",
  "light blue",
  "blue",
  "teal",
  "pale green",
  "green",
  "orange",
  "red",
  "dark red",
  "crimson",
  "grey",
  "sea green",
  "yellow",
  "white",
  "background (left out)",
] as const;

const LANGUAGES: readonly [StartScreenLanguage, string][] = [
  ["de", "Deutsch (9900)"],
  ["en", "English (9901)"],
];

/** A cell's size as the room is drawn. */
const CELL_W = 16;
const CELL_H = 12;

/** The texts as typed: the description in one field. */
interface Draft {
  title: string;
  subtitle: string;
  button: string;
  description: string;
  bar: number;
  background: number;
  letters: number;
}

const draftOf = (text: StartScreenText): Draft => ({
  ...text,
  description: text.description.join("\n"),
});

const textOf = (draft: Draft): StartScreenText => ({
  ...draft,
  description: descriptionLines(draft.description),
});

const sameDraft = (a: Draft, b: Draft) =>
  (Object.keys(a) as (keyof Draft)[]).every((k) => a[k] === b[k]);

/** The picture tools' fields: the area in the picture, the room cell, the colour. */
interface Tools {
  x: number;
  y: number;
  w: number;
  h: number;
  cellX: number;
  cellY: number;
  colour: number;
}

type Which = "panel" | "button";

/**
 * The Episode tab's start screen: the episode's button and panel on the game's first
 * window (texts 9900/9901 entry 1000 + episode, pictures 9005–9009 and 9014–9018), its
 * title, lines, description and colours by language with a preview, and the two
 * pictures: an area of the shown room put in, an area filled, an image imported, saved
 * as PNG. Patched in place (patchChildren): drafts stay while typing.
 */
export class StartScreenView {
  readonly element = element("section", "start-view record-view start-screen-view");
  private readonly events: StartScreenViewEvents;
  private context: StartScreenContext | undefined;
  private language: StartScreenLanguage = "de";
  /** The draft by language and the texts it started from (follows undo while untouched). */
  private readonly drafts = new Map<StartScreenLanguage, { draft: Draft; basis: Draft }>();
  private readonly tools = new Map<Which, Tools>();
  /** The file names typed and the names they started from. */
  private namesDraft: { draft: EpisodeNames; basis: EpisodeNames } | undefined;
  private lastCell: string | undefined;

  constructor(events: StartScreenViewEvents) {
    this.events = events;
    this.element.setAttribute("aria-label", "Start screen");
  }

  /** Forgets drafts and fields (another episode, exe or mod). */
  reset(): void {
    this.drafts.clear();
    this.tools.clear();
    this.namesDraft = undefined;
    this.lastCell = undefined;
  }

  show(context: StartScreenContext): void {
    if (this.context?.episode !== context.episode) this.reset();
    this.context = context;
    for (const [language, text] of Object.entries(context.texts) as [
      StartScreenLanguage,
      StartScreenText | undefined,
    ][]) {
      const known = this.drafts.get(language);
      if (!text) this.drafts.delete(language);
      else if (
        !known ||
        (sameDraft(known.draft, known.basis) && !sameDraft(known.basis, draftOf(text)))
      ) {
        this.drafts.set(language, { draft: draftOf(text), basis: draftOf(text) });
      }
    }
    const names = this.namesDraft;
    if (!names || (sameNames(names.draft, names.basis) && !sameNames(names.basis, context.names))) {
      this.namesDraft = { draft: { ...context.names }, basis: { ...context.names } };
    }
    const cell = `${context.cell.x} ${context.cell.y}`;
    if (cell !== this.lastCell) {
      for (const tools of this.tools.values()) {
        tools.cellX = context.cell.x;
        tools.cellY = context.cell.y;
      }
      this.lastCell = cell;
    }
    patchChildren(this.element, this.render(context));
  }

  private refresh(): void {
    if (this.context) this.show(this.context);
  }

  private render(context: StartScreenContext): Node[] {
    const nodes: Node[] = [element("h3", undefined, "Start screen")];
    const which = element("select", "record-field tile-type-field");
    which.setAttribute("aria-label", "Language");
    for (const [value, label] of LANGUAGES) which.append(new Option(label, value));
    which.value = this.language;
    which.addEventListener("change", () => {
      this.language = which.value as StartScreenLanguage;
      this.refresh();
    });
    nodes.push(labelled("language", "Language", which));
    const known = this.drafts.get(this.language);
    if (!known) {
      nodes.push(
        note(
          "unknown",
          "This entry is not laid out as the originals’ are; the Texts tab cannot write it either.",
        ),
      );
    } else nodes.push(...this.form(context, known.draft));
    nodes.push(...this.preview(context, known?.draft));
    nodes.push(...this.files(context));
    nodes.push(...this.pictureTools(context, "panel"), ...this.pictureTools(context, "button"));
    nodes.push(
      note(
        "hint",
        "The game’s first window: a button for each episode (its picture, with the lettering in it, and the button’s line below) and the panel of the button picked (the bars, the title lines, the picture and the description). The preview is drawn here, the game’s font is its own. Pictures keep their size and the menu’s colours; a button’s background colour is left out.",
      ),
    );
    return nodes;
  }

  private form(context: StartScreenContext, draft: Draft): Node[] {
    const language = this.language;
    const edit = (change: (d: Draft) => void) => () => {
      const now = this.drafts.get(this.language);
      if (!now) return;
      change(now.draft);
      this.refresh();
    };
    const line = (
      key: "title" | "subtitle" | "button",
      label: string,
      most: number,
      title: string,
    ) => {
      const field = element("input", "record-field start-screen-line");
      field.maxLength = most;
      field.value = draft[key];
      field.setAttribute("aria-label", label);
      field.addEventListener(
        "input",
        edit((d) => {
          d[key] = field.value;
        }),
      );
      const row = labelled(key, label, field);
      row.title = title;
      return row;
    };
    const description = element("textarea", "record-field start-screen-description-field");
    description.rows = DESCRIPTION_LINES;
    description.spellcheck = false;
    description.wrap = "off";
    description.value = draft.description;
    description.setAttribute("aria-label", "Description");
    description.addEventListener(
      "input",
      edit((d) => {
        d.description = description.value;
      }),
    );
    description.dataset["key"] = "description";
    const colour = (key: "bar" | "background" | "letters", label: string) => {
      const field = colourSelect(label, context.palette, 16, draft[key]);
      field.addEventListener(
        "change",
        edit((d) => {
          d[key] = Number(field.value);
        }),
      );
      return labelled(key, label, field);
    };
    const text = textOf(draft);
    const stored = context.texts[language];
    const dirty = stored === undefined || !sameDraft(draft, draftOf(stored));
    const changed = stored !== undefined && !sameDraft(draftOf(text), draftOf(stored));
    const problem = changed ? context.problem(language, text) : undefined;
    const nodes: Node[] = [
      line("title", "Title", PANEL_LINE, `The panel’s first line, bold (${PANEL_LINE} characters)`),
      line(
        "subtitle",
        "Second line",
        PANEL_LINE,
        `The panel’s second title line, empty for none (${PANEL_LINE} characters)`,
      ),
      line(
        "button",
        "Button’s line",
        BUTTON_LINE,
        `The line below the button’s picture, empty for none (${BUTTON_LINE} characters)`,
      ),
      element("span", "record-label start-screen-label", "Description"),
      description,
      colour("bar", "Bars"),
      colour("background", "Title colour"),
      colour("letters", "Title letters"),
    ];
    const lines = text.description.length;
    nodes.push(
      note(
        "lines",
        `${lines} of ${DESCRIPTION_LINES} description lines; lines longer than ${PANEL_LINE} characters are broken at spaces.`,
      ),
    );
    if (problem) {
      const shown = note("problem", `Cannot write it: ${problem}.`);
      shown.classList.add("error");
      nodes.push(shown);
    }
    const bar = element("div", "start-bar");
    bar.dataset["key"] = "text actions";
    const cancel = button("Cancel", "Drop the changes typed", () => {
      const now = this.drafts.get(this.language);
      const text = this.context?.texts[this.language];
      if (now && text) now.draft = draftOf(text);
      this.refresh();
    });
    cancel.disabled = !dirty;
    const original = button("Original", "The texts as the exe has them", () => {
      this.drafts.delete(this.language);
      this.events.resetText(this.language);
    });
    original.disabled = !context.edited[language];
    const apply = button("Apply", "Write the texts", () => {
      const now = this.drafts.get(this.language);
      if (!now || !this.events.text(this.language, textOf(now.draft))) return;
      // the draft starts again from the texts as written (trimmed, broken into lines)
      this.drafts.delete(this.language);
      this.refresh();
    });
    apply.classList.add("primary");
    apply.disabled = !changed || problem !== undefined;
    for (const b of [cancel, original, apply]) b.dataset["key"] = b.textContent;
    bar.append(cancel, original, apply);
    nodes.push(bar);
    return nodes;
  }

  /** The episode's names for its files: the folder, the high scores, the saves' prefix. */
  private files(context: StartScreenContext): Node[] {
    const draft = this.namesDraft?.draft ?? context.names;
    const head = element(
      "h4",
      "start-screen-picture-head",
      `Files${context.namesEdited ? " (edited)" : ""}`,
    );
    head.dataset["key"] = "files head";
    const field = (key: keyof EpisodeNames, label: string, title: string) => {
      const input = element("input", "record-field start-screen-line");
      input.maxLength = context.namesMost[key];
      input.value = draft[key];
      input.spellcheck = false;
      input.setAttribute("aria-label", label);
      input.addEventListener("input", () => {
        if (this.namesDraft) this.namesDraft.draft[key] = input.value;
        this.refresh();
      });
      const row = labelled(`names ${key}`, label, input);
      row.title = `${title} (${context.namesMost[key]} characters)`;
      return row;
    };
    const changed = !sameNames(draft, context.names);
    const problem = changed ? context.namesProblem(draft) : undefined;
    const nodes: Node[] = [
      head,
      field(
        "folder",
        "Folder",
        "The episode’s folder next to the game, holding Saves\\ with its high scores and saved games",
      ),
      field(
        "highScores",
        "High scores",
        "The high scores’ file in the folder’s Saves\\ (a DOS name, 8.3)",
      ),
      field("saves", "Saves’ prefix", "The start of the saved games’ names, letters and digits"),
    ];
    if (problem) {
      const shown = note("names problem", `Cannot write them: ${problem}.`);
      shown.classList.add("error");
      nodes.push(shown);
    }
    const cancel = button("Cancel", "Drop the names typed", () => {
      const now = this.context?.names;
      if (this.namesDraft && now) this.namesDraft.draft = { ...now };
      this.refresh();
    });
    cancel.disabled = !changed;
    const original = button("Original", "The names as the exe has them", () => {
      this.namesDraft = undefined;
      this.events.resetNames();
    });
    original.disabled = !context.namesEdited;
    const apply = button("Apply", "Write the names", () => {
      const now = this.namesDraft;
      if (!now || !this.events.names({ ...now.draft })) return;
      this.namesDraft = undefined;
      this.refresh();
    });
    apply.classList.add("primary");
    apply.disabled = !changed || problem !== undefined;
    const bar = element("div", "start-bar");
    bar.dataset["key"] = "names actions";
    for (const b of [cancel, original, apply]) b.dataset["key"] = b.textContent;
    bar.append(cancel, original, apply);
    nodes.push(
      bar,
      note(
        "names hint",
        "Another folder keeps the episode’s high scores and saved games apart from the original’s.",
      ),
    );
    return nodes;
  }

  /** The panel and the button as the draft and the pictures make them, roughly. */
  private preview(context: StartScreenContext, draft: Draft | undefined): Node[] {
    const { palette } = context;
    const css = (colour: number) => {
      const [r, g, b] = palette[colour] ?? [0, 0, 0];
      return `rgb(${r}, ${g}, ${b})`;
    };
    const text = draft && textOf(draft);
    const panel = element("div", "start-screen-panel");
    panel.dataset["key"] = "panel preview";
    if (text) {
      const bar = () => {
        const b = element("div", "start-screen-bar");
        b.style.background = css(text.bar);
        return b;
      };
      const title = (line: string, bold: boolean) => {
        const t = element("div", bold ? "start-screen-title bold" : "start-screen-title", line);
        t.style.background = css(text.background);
        t.style.color = css(text.letters);
        return t;
      };
      panel.append(bar(), title(text.title, true));
      if (text.subtitle) panel.append(title(text.subtitle, false));
      panel.append(bar());
    }
    panel.append(previewCanvas(context.panel.picture));
    if (text) {
      panel.append(element("div", "start-screen-description", text.description.join("\n")));
    }
    const face = element("div", "start-screen-button");
    face.dataset["key"] = "button preview";
    face.style.background = css(8);
    face.append(previewCanvas(context.button.picture, BUTTON_BACKGROUND));
    if (text?.button) face.append(element("div", "start-screen-button-line", text.button));
    return [face, panel];
  }

  /** A picture's tools: the area, the room cell, the colour, and what to do. */
  private pictureTools(context: StartScreenContext, which: Which): Node[] {
    const shown = context[which];
    const { picture, id } = shown;
    let tools = this.tools.get(which);
    if (!tools) {
      const icon = which === "button";
      tools = {
        x: 0,
        y: 0,
        w: icon ? 32 : picture.width,
        h: icon ? 32 : picture.height,
        cellX: context.cell.x,
        cellY: context.cell.y,
        colour: icon ? BUTTON_BACKGROUND : 15,
      };
      this.tools.set(which, tools);
    }
    const name = which === "panel" ? "Panel picture" : "Button picture";
    const head = element(
      "h4",
      "start-screen-picture-head",
      `${name} ${id} (${picture.width} × ${picture.height})${shown.edited ? " (edited)" : ""}`,
    );
    head.dataset["key"] = `${which} head`;
    const number = (key: keyof Tools, label: string, min: number, max: number) => {
      const field = element("input", "record-field start-screen-number");
      field.type = "number";
      field.min = String(min);
      field.max = String(max);
      field.value = String(tools[key]);
      field.setAttribute("aria-label", `${name}: ${label}`);
      field.title = label;
      field.dataset["key"] = `${which} ${key}`;
      field.addEventListener("change", () => {
        const now = this.tools.get(which);
        const value = Number(field.value);
        if (now && Number.isInteger(value)) now[key] = Math.max(min, Math.min(max, value));
        this.refresh();
      });
      return field;
    };
    const area = element("div", "record-row");
    area.dataset["key"] = `${which} area`;
    area.append(
      element("span", "record-label", "Area"),
      number("x", "x in the picture", 0, picture.width - 1),
      number("y", "y in the picture", 0, picture.height - 1),
      number("w", "width", 1, picture.width),
      number("h", "height", 1, picture.height),
    );
    const cell = element("div", "record-row");
    cell.dataset["key"] = `${which} cell`;
    cell.append(
      element("span", "record-label", "Room cell"),
      number("cellX", "the room cell at the area's top left: x", 0, 39),
      number("cellY", "the room cell at the area's top left: y", 0, 28),
    );
    cell.title =
      "The shown room’s cell drawn at the area’s top left (picked with Select or Inspect)";
    const colour = colourSelect(`${name}: colour`, context.palette, shown.colours, tools.colour);
    colour.addEventListener("change", () => {
      const now = this.tools.get(which);
      if (now) now.colour = Number(colour.value);
    });
    const current = () => {
      const now = this.tools.get(which) ?? tools;
      return { area: { x: now.x, y: now.y, w: now.w, h: now.h }, now };
    };
    const fromRoom = button(
      "From room",
      "Put the shown room, as drawn from the cell on, into the area",
      () => {
        const { area, now } = current();
        const from = { x: now.cellX * CELL_W, y: now.cellY * CELL_H, w: area.w, h: area.h };
        this.events.fromRoom(id, from, { x: area.x, y: area.y });
      },
    );
    const fill = button("Fill", "Fill the area with the colour", () => {
      const { area, now } = current();
      this.events.fill(id, area, now.colour);
    });
    const file = element("input");
    file.type = "file";
    file.accept = "image/*";
    file.hidden = true;
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      file.value = "";
      if (picked) void this.importFile(id, picked);
    });
    const load = button(
      "Import…",
      `An image of ${picture.width} × ${picture.height} pixels (PNG, …): each pixel the nearest colour${which === "button" ? ", transparent ones the background" : ""}`,
      () => {
        file.click();
      },
    );
    const save = button("Save PNG", "The picture as a PNG, to draw on elsewhere", () => {
      const now = this.context?.[which].picture;
      if (now)
        savePng(now, `picture-${id}.png`, which === "button" ? BUTTON_BACKGROUND : undefined);
    });
    const original = button("Original", "The picture as the exe has it", () => {
      this.events.resetPicture(id);
    });
    original.disabled = !shown.edited;
    const actions = element("div", "start-bar start-screen-actions");
    actions.dataset["key"] = `${which} actions`;
    for (const b of [fromRoom, fill, load, save, original]) b.dataset["key"] = b.textContent;
    actions.append(fromRoom, fill, load, save, original, file);
    return [head, area, cell, labelled(`${which} colour`, "Colour", colour), actions];
  }

  private async importFile(id: number, file: File): Promise<void> {
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [bitmap.width, bitmap.height];
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.drawImage(bitmap, 0, 0);
      const { width, height, data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      this.events.import(id, { width, height, data });
    } catch (error) {
      this.events.refuse(
        `Cannot read ${file.name}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

/** The previews' canvases by picture: drawn again only for a picture changed. */
const drawn = new WeakMap<Picture, HTMLCanvasElement>();

/** A picture drawn 1:1 (CSS scales it), `transparent` left out; the same canvas while it is the same. */
function previewCanvas(picture: Picture, transparent?: number): HTMLCanvasElement {
  let canvas = drawn.get(picture);
  if (!canvas) {
    canvas = pictureCanvas(picture, transparent);
    drawn.set(picture, canvas);
  }
  return canvas;
}

/** A picture drawn 1:1 (CSS scales it), `transparent` left out. */
function pictureCanvas(picture: Picture, transparent?: number): HTMLCanvasElement {
  const canvas = element("canvas", "start-screen-picture");
  [canvas.width, canvas.height] = [picture.width, picture.height];
  const rgba = toRgba(picture.pixels, picture.palette);
  if (transparent !== undefined) {
    picture.pixels.forEach((p, i) => {
      if (p === transparent) rgba[4 * i + 3] = 0;
    });
  }
  canvas.getContext("2d")?.putImageData(new ImageData(rgba, picture.width), 0, 0);
  return canvas;
}

/** Offers the picture as a PNG download. */
function savePng(picture: Picture, name: string, transparent?: number): void {
  pictureCanvas(picture, transparent).toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
    }, 0);
  });
}

/** A select of the menu palette's first `count` colours, each on its colour. */
function colourSelect(
  label: string,
  palette: readonly Rgb[],
  count: number,
  value: number,
): HTMLSelectElement {
  const field = element("select", "record-field tile-type-field");
  field.setAttribute("aria-label", label);
  for (let c = 0; c < count; c++) {
    const option = new Option(`${c} ${COLOUR_NAMES[c] ?? ""}`, String(c));
    const [r, g, b] = c === BUTTON_BACKGROUND ? [255, 187, 252] : (palette[c] ?? [0, 0, 0]);
    option.style.background = `rgb(${r}, ${g}, ${b})`;
    option.style.color = r * 0.3 + g * 0.6 + b * 0.1 > 128 ? "#000" : "#fff";
    field.append(option);
  }
  field.value = String(value);
  return field;
}

const sameNames = (a: EpisodeNames, b: EpisodeNames) =>
  a.folder === b.folder && a.highScores === b.highScores && a.saves === b.saves;

function labelled(key: string, text: string, control: HTMLElement): HTMLElement {
  const row = element("label", "record-row");
  row.dataset["key"] = key;
  row.append(element("span", "record-label", text), control);
  return row;
}

function note(key: string, text: string): HTMLElement {
  const p = element("p", "hint", text);
  p.dataset["key"] = key;
  return p;
}
