import {
  BACKDROP_CLASS,
  BUTTON_BACKGROUND,
  type BackdropRule,
  CLASS_NEEDS,
  CODE_LOOKUP_CLASSES,
  type CodeChange,
  type CopyTextsChange,
  DIRECTIONS,
  DOOR_IN_CLASS,
  DOOR_OUT_CLASS,
  type Dealer,
  type Direction,
  ENGINE_CLASSES,
  EPISODES,
  EVENT_TEXT,
  EXIT_CELL,
  type EpisodeClasses,
  type EpisodeNames,
  type EpisodeStart,
  type EventChange,
  type ExitMode,
  FIRST_EVENT_ENTRY,
  FIRST_NOTE_MESSAGE,
  GRID_STEP,
  Game,
  type Kit,
  type KitPlan,
  LAST_NOTE_MESSAGE,
  LOGIC_CELL,
  type LogicRecord,
  MAX_MUSIC_PIECES,
  MAX_ROOMS,
  MAX_RUCKSACK,
  type Mod,
  ModError,
  type MusicChange,
  NAMED_ROOMS,
  NO_CHANGES,
  OPPOSITE,
  type Picture,
  type PixelArea,
  ROOM_CELLS,
  ROOM_HEIGHT,
  ROOM_NAME_ENTRY,
  ROOM_TEXT_SIZE,
  ROOM_WIDTH,
  type Room,
  type RoomCell,
  type RoomName,
  type RoomSettings,
  type RoomTag,
  SCREEN_WIDTH,
  STAIRS_CLASS,
  START_SCREEN_TEXTS,
  type StartScreenLanguage,
  type StartScreenText,
  type TextChange,
  type Texts,
  type TileTypesChange,
  applyMod,
  backdropRoom,
  cellData,
  checkMod,
  classTexts,
  dealerCapacity,
  encodeCp437,
  endsAtRoom255,
  episodeNameSlots,
  episodeNamesProblem,
  eventTableLength,
  eventTextsId,
  exitMode,
  freeEventEntries,
  freeTileTypes,
  hasLastingFires,
  indexedPixels,
  kitChanges,
  kitExample,
  movedRecord,
  nameRoom,
  packageTypes,
  parsePcx,
  parsePe,
  parseStartScreen,
  parseTexts,
  pcxBytes,
  pixelsProblem,
  planKit,
  readBackdropRule,
  readDealer,
  readDiagonalMoves,
  readEpisodeFlags,
  readEpisodeNames,
  readEpisodeStart,
  readEventTable,
  readRucksack,
  readVa,
  recordCell,
  recordCellOffsets,
  renderCell,
  renderRoom,
  replaceResource,
  roomCells,
  roomChanges,
  roomCircuitStairs,
  roomDescriptionText,
  roomName,
  roomNameText,
  roomNamesId,
  roomScript,
  roomSettings,
  roomTextLength,
  roomTileTypes,
  sameDealer,
  samePixels,
  scanScript,
  scriptPlacedObjects,
  sha256,
  startScreenEntry,
  startScreenPictures,
  startScreenProblem,
  startScreenVariants,
  textChanges,
  textEntryProblem,
  textsId,
  withArea,
  withBackdropRule,
  withConsole,
  withDealer,
  withDiagonalMoves,
  withEpisodeFlags,
  withEpisodeNames,
  withEpisodeStart,
  withExitMode,
  withFill,
  withLastingFires,
  withPixels,
  withRoom255Ending,
  withRoomChanges,
  withRoomScript,
  withRoomSettings,
  withRucksack,
  withTextChanges,
  withTextEntry,
  wrapLongLines,
} from "@robot/formats";

export type Layer = "base" | "overlay";

export interface CellChange {
  index: number;
  before: number;
  after: number;
  /** The layer of this cell, if not the edit's (area edits change both). */
  layer?: Layer;
}

/** A rectangle of cells: column, row, width and height. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Cells copied from a room (both layers, row by row), with the records of its logic
 * cells, which keep their slots in the room they come from.
 */
export interface Clip {
  episode: number;
  w: number;
  h: number;
  base: Uint16Array;
  overlay: Uint16Array;
  records: LogicRecord[];
  /**
   * The room and top left cell it was copied from: positions in its records that lie in
   * the clip (a node's stairs, a target in the room) move with it when pasted (movedRecord).
   */
  origin?: RoomCell;
  /** What is left to do once pasted with its top left at (x, y) (a kit's example). */
  placed?: (x: number, y: number) => string;
}

/** One step to undo: a stroke's cells in one layer of one room, and record changes. */
export interface Edit {
  episode: number;
  room: number;
  layer: Layer;
  changes: CellChange[];
  /** The room's logic records before and after (record edits only). */
  records?: { before: readonly LogicRecord[]; after: readonly LogicRecord[] };
  /** The room's tags before and after (script, exits and settings edits). */
  tags?: { before: readonly RoomTag[]; after: readonly RoomTag[] };
  /** The room was added (undo removes it). */
  added?: Room;
  /** The room was removed (undo puts it back). */
  removed?: Room;
  /** A text resource before and after (room names). */
  text?: { id: number; before: string; after: string };
  /** The episode's dealer before and after (its goods). */
  dealer?: { before: Dealer; after: Dealer };
  /** Where the episode starts, before and after. */
  start?: { before: EpisodeStart; after: EpisodeStart };
  /** The rucksack's capacity before and after. */
  rucksack?: { before: number; after: number };
  /** The episode's flags before and after. */
  flags?: { before: number; after: number };
  /** The episode's backdrop rule before and after. */
  backdrop?: { before: BackdropRule; after: BackdropRule };
  /** Whether the hero walks diagonally, before and after. */
  diagonal?: { before: boolean; after: boolean };
  /** Whether room 255 ends the episode, before and after. */
  ending?: { before: boolean; after: boolean };
  /** Whether the episode's fires burn until put out, before and after. */
  fires?: { before: boolean; after: boolean };
  /** The episode's folder, high scores' file and saves' prefix, before and after. */
  names?: { before: EpisodeNames; after: EpisodeNames };
  /** A picture (PCXBITMAP id) before and after (the start screen's). */
  picture?: { id: number; before: Picture; after: Picture };
  /** What the base adds to the exe as loaded, and the edited texts, before and after. */
  base?: {
    before: BaseChanges;
    after: BaseChanges;
    texts: { before: ReadonlyMap<number, string>; after: ReadonlyMap<number, string> };
  };
  /** Steps done and undone together, in this order (the edit's own fields: the first's). */
  parts?: Edit[];
}

/** A tile type of an episode made a type of another (mod kind tileTypes, withTileTypes). */
export interface TileTypeCopy {
  episode: number;
  /** The target type, free in the episode. */
  to: number;
  /** The episode and type it comes from. */
  from: number;
  of: number;
}

/**
 * One of an episode's own tile types (a class of the exe as loaded) and what holds on to
 * it: whether a copy of another episode's type may replace it (Editor.ownTypes).
 */
export interface OwnType {
  type: number;
  classId: number;
  /** Rooms whose cells or records hold the type. */
  rooms: number[];
  /** How many cells of the rooms (both layers) hold it, and in which rooms. */
  cells: number;
  cellRooms: number[];
  /** Rooms whose records show it (a record's cells). */
  records: number[];
  /** Rooms whose packages (map cells or records) hold it inside. */
  packages: number[];
  /** Rooms whose script names the type (O_…) or places it (SetObj). */
  scripts: number[];
  /** Whether the episode's dealer (as edited) sells its class. */
  dealer: boolean;
  /** Copies in other episodes made from it. */
  copiedTo: { episode: number; to: number }[];
  /**
   * Why the game's code needs the class where no other type of the episode has it: a
   * fixed lookup of its type (CODE_LOOKUP_CLASSES, with the addresses) or ENGINE_CLASSES.
   */
  code: string | undefined;
  /** The episode's other types whose class needs this one (CLASS_NEEDS), used by rooms or not. */
  neededBy: { type: number; how: string; used: boolean }[];
  /** Whether another type of the episode has the same class (it stays then). */
  shared: boolean;
}

/**
 * Why a copy cannot replace the own type, undefined if it can: rooms, records, scripts,
 * the dealer, copies made from it and the code's lookups hold on to it.
 */
export function ownTypeProblem(own: OwnType): string | undefined {
  const rooms = (ids: readonly number[]) =>
    `room${ids.length > 1 ? "s" : ""} ${ids.slice(0, 6).join(", ")}${ids.length > 6 ? ", …" : ""}`;
  const problems = [
    own.rooms.length > 0 ? `${rooms(own.rooms)} use${own.rooms.length > 1 ? "" : "s"} it` : "",
    own.scripts.length > 0 ? `the script of ${rooms(own.scripts)} names it` : "",
    own.dealer ? "the dealer sells it" : "",
    own.copiedTo.length > 0
      ? `copied to ${own.copiedTo.map((c) => `0x${c.to.toString(16)} of episode ${c.episode}`).join(", ")}`
      : "",
    own.code ?? "",
  ].filter((p) => p !== "");
  return problems.length > 0 ? problems.join("; ") : undefined;
}

/**
 * Whether only rooms hold on to the own type (cells or records): clearing it out of them
 * (Editor.clearType, records by hand) lets a copy replace it.
 */
export function roomsOnly(own: OwnType): boolean {
  return (
    own.rooms.length > 0 &&
    own.scripts.length === 0 &&
    !own.dealer &&
    own.copiedTo.length === 0 &&
    own.code === undefined
  );
}

/**
 * What the base adds to the exe as loaded (Editor): MUSIC pieces copied from other
 * episodes (mod kind music, for the sounds of the copies or by themselves), tile types
 * copied from other episodes, event table entries (mod kind events), the mod's code and
 * text entries copied (copyTexts).
 */
export interface BaseChanges {
  music: readonly MusicChange[];
  /** The copied pieces that stay while nothing plays them: copied by themselves (copyMusic). */
  kept: readonly KeptPiece[];
  copies: readonly TileTypeCopy[];
  events: readonly EventChange[];
  code: readonly CodeChange[];
  copyTexts: readonly CopyTextsChange[];
}

/** The most bytes a code change written in the editor has (addCode). */
export const MAX_CODE_BYTES = 4096;

/** A code change of the mod (kind code) as the view lists it. */
export interface CodePatch extends CodeChange {
  /** The section it lies in, e.g. ".text". */
  section: string;
  /** How many of its bytes edits made here (start, flags, …) write over. */
  overwritten: number;
}

/** An event table entry the mod sets (kind events), and where its text comes from. */
export interface EventEntry extends EventChange {
  /** The entry whose text 1800 + n it copies (kind copyTexts), if one. */
  text?: { from: number; of: number };
}

/** A MUSIC piece of another episode copied into an episode's (mod kind music). */
export interface MusicCopy {
  piece: string;
  /** The episode it comes from. */
  from: number;
  /** Whether it was copied by itself (copyMusic): it stays while nothing plays it. */
  kept: boolean;
  /** What plays it: "entry 197" (an event's sound), "type 0x59" (a copied type's), "room 53". */
  uses: string[];
}

/** A copied piece of an episode's music that stays while nothing plays it. */
export interface KeptPiece {
  episode: number;
  piece: string;
}

/** An entry of another episode's event table (from 128 on) to copy into an episode's. */
export interface EventSource {
  from: number;
  of: number;
}

/** A text entry of an episode copied from another episode's texts (mod kind copyTexts). */
export interface TextCopy {
  /** The entry of the episode's texts (textsId). */
  to: number;
  /** The episode and entry of its texts it copies. */
  from: number;
  of: number;
}

/**
 * An entry of a text resource: as edited, as the base has it (the exe with the mod's
 * copies), and where the base's comes from.
 */
export interface TextEntryState {
  entry: number;
  /** The variants as edited; undefined: removed here. */
  variants: readonly string[] | undefined;
  /** The base's variants; undefined: the base has no such entry. */
  base: readonly string[] | undefined;
  /** The other episode's entry the base's is a copy of (mod kind copyTexts). */
  copy?: TextSource;
  /** Whether it was written here: differs from the base. */
  written: boolean;
}

/** An entry of another episode's texts to copy. */
export interface TextSource {
  from: number;
  of: number;
}

/**
 * The copies into the episode's texts (textsId) below the event texts, by entry, that
 * come from another episode's texts.
 */
function textCopiesOf(copyTexts: readonly CopyTextsChange[], episode: number): TextCopy[] {
  const resource = textsId(episode);
  return copyTexts
    .filter((c) => c.resource === resource)
    .flatMap((c) => {
      const from = EPISODES.find((e) => textsId(e) === c.from);
      if (from === undefined) return [];
      return c.entries.filter(([to]) => to < EVENT_TEXT).map(([to, of]) => ({ to, from, of }));
    })
    .sort((a, b) => a.to - b.to);
}

/**
 * copyTexts with entry `to` of `resource` a copy of entry `of` of resource `from`, or
 * with `source` undefined a copy of nothing (whichever resource it came from).
 */
function withTextCopy(
  copyTexts: readonly CopyTextsChange[],
  resource: number,
  to: number,
  source: { from: number; of: number } | undefined,
): CopyTextsChange[] {
  const out = copyTexts
    .map((c) =>
      c.resource === resource ? { ...c, entries: c.entries.filter(([t]) => t !== to) } : c,
    )
    .filter((c) => c.entries.length > 0);
  if (!source) return out;
  const pair: [number, number] = [to, source.of];
  const group = out.findIndex((c) => c.resource === resource && c.from === source.from);
  if (group < 0) out.push({ resource, from: source.from, entries: [pair] });
  else out[group] = { ...out[group], entries: [...out[group].entries, pair] };
  return out;
}

/** The highest text number: the game's text table keeps them as 16-bit words (0x438850). */
const MAX_TEXT_ENTRY = 0xffff;

/** Variants as setText writes them: trimmed, lines too long to store wrapped. */
function textToWrite(variants: readonly string[]): string[] {
  return variants.map((v) => wrapLongLines(v.trim()));
}

/** The tile types a copy can never go to or come from: empty floor and logic cells. */
const FIXED_TYPES: readonly number[] = [0, LOGIC_CELL];

/** `music` with the pieces of episode `from` added to `episode`'s, those it has not yet. */
function withMusicCopy(
  music: readonly MusicChange[],
  episode: number,
  from: number,
  pieces: readonly string[],
): MusicChange[] {
  const has = new Set(music.filter((c) => c.episode === episode).flatMap((c) => c.pieces));
  const added = pieces.filter((p) => !has.has(p));
  if (added.length === 0) return [...music];
  const out = [...music];
  const group = out.findIndex((c) => c.episode === episode && c.from === from);
  if (group < 0) out.push({ episode, from, pieces: added });
  else out[group] = { ...out[group], pieces: [...out[group].pieces, ...added] };
  return out;
}

/** The mod's tileTypes changes for a list of copies: one per episode and source episode. */
function tileTypeChanges(copies: readonly TileTypeCopy[]): TileTypesChange[] {
  const groups = new Map<string, TileTypesChange & { types: [number, number][] }>();
  for (const c of copies) {
    const key = `${c.episode} ${c.from}`;
    let group = groups.get(key);
    if (!group) {
      group = { episode: c.episode, from: c.from, types: [] };
      groups.set(key, group);
    }
    group.types.push([c.to, c.of]);
  }
  return [...groups.values()];
}

/** A room next to a room id on the grid, and how its exit towards that id stands. */
export interface GridNeighbour {
  direction: Direction;
  room: number;
  /** The neighbour's exits byte towards the id ("neighbour": it leads there). */
  mode: ExitMode;
}

/** Logic record slots the game can address (0x432fd0 looks up slots below 200). */
export const MAX_RECORD_SLOTS = 200;

/** What a new room holds (Editor.addRoom). */
export type NewRoomContent =
  | "empty"
  | "interior"
  | { interior: { stairs: number } }
  | { walls: number; exits: number }
  | { copy: number };

/** What Editor.interiorOf finds for a new room's interior. */
export interface Interior {
  /** The room 100 below, whose doors and stairs lead in. */
  above: number;
  /** The room the game draws around it (backdropRoom), if any. */
  backdrop: number | undefined;
  doors: number;
  stairs: number;
}

/** The class of barriers (tile 0x55: "Eine Barriere für unvorsichtige Abenteurer"). */
export const BARRIER_CLASS = 100;

/**
 * Classes of walls, by the episodes' descriptions: walls (6: "Diese Mauer kann keiner
 * überwinden", 199: "ein Stück Mauer"), rock (93: "Gestein, Fels, Gemäuer"), episode IV's
 * walls (215, 216: "Mauern aus einer Art Kunststoff").
 */
export const WALL_CLASSES: readonly number[] = [6, 93, 199, 215, 216];

/**
 * The cells of a room's walls: the top two rows (row 0 lies under the status line), the
 * bottom row and the outer columns.
 */
const RING: readonly number[] = Array.from({ length: ROOM_CELLS }, (_, i) => i).filter((i) => {
  const [x, y] = [i % ROOM_WIDTH, Math.floor(i / ROOM_WIDTH)];
  return y <= 1 || y === ROOM_HEIGHT - 1 || x === 0 || x === ROOM_WIDTH - 1;
});

/** The exits of a walled room, as most Junior and I rooms have them: five cells per edge. */
const EXIT_GAPS: readonly number[] = [
  ...[17, 18, 19, 20, 21].flatMap((x) => [ROOM_WIDTH + x, (ROOM_HEIGHT - 1) * ROOM_WIDTH + x]),
  ...[12, 13, 14, 15, 16].flatMap((y) => [y * ROOM_WIDTH, y * ROOM_WIDTH + ROOM_WIDTH - 1]),
];

/** The cells whose class 99 gives a room its backdrop: (0, 1) and (39, 1). */
const BACKDROP_MARKS: readonly number[] = [ROOM_WIDTH, 2 * ROOM_WIDTH - 1];

/** A room filled with the class 99 tile (state 0). */
function interiorFiller(classes: EpisodeClasses): Uint16Array {
  return new Uint16Array(ROOM_CELLS).fill(classes.typeOfClass.get(BACKDROP_CLASS) ?? 0);
}

/** Stairs down (class 71, state 0). */
function stairsDown(classes: EpisodeClasses): number {
  return classes.typeOfClass.get(STAIRS_CLASS) ?? 0;
}

/** A way into an interior: a building's door or stairs down, at a cell of room id - 100. */
interface InteriorPassage {
  kind: "door" | "stairs";
  cell: number;
  layer: Layer;
  value: number;
  /** Rows the hero walks on through a door: -1 north (state 6), 1 south (state 7). */
  dy: number;
}

/** The doors into buildings (class 98, states 6 and 7) and stairs down of a room. */
function interiorPassages(room: Room, classes: EpisodeClasses): InteriorPassage[] {
  const found: InteriorPassage[] = [];
  for (const layer of ["base", "overlay"] as const) {
    room[layer].forEach((value, cell) => {
      const id = classes.classes.get(value & 0xff)?.id;
      const state = (value >> 8) & 0xf;
      if (id === DOOR_IN_CLASS && (state === 6 || state === 7)) {
        found.push({ kind: "door", cell, layer, value, dy: state === 6 ? -1 : 1 });
      } else if (id === STAIRS_CLASS && !((value >> 8) & 1)) {
        found.push({ kind: "stairs", cell, layer, value, dy: 0 });
      }
    });
  }
  return found;
}

/** The title screen; its script is the episode's global one. */
const TITLE_ROOM = 1;

/** The highest room id records can lead to (their targets have 10 bits). */
export const MAX_ROOM_ID = 1023;

/** Record type whose shown cell is at offset 4 (the others: offset 2). */
const CELL_AT_4 = 1;

const isLogicCell = (cell: number) => (cell & 0xff) === LOGIC_CELL;
const inRoom = (index: number) => Number.isInteger(index) && index >= 0 && index < ROOM_CELLS;

/**
 * The editing model: the rooms of a loaded exe with the user's changes (rooms are
 * copied when first painted, the exe's own stay untouched), undo/redo by stroke, and
 * saving back into a copy of the exe.
 *
 * Logic cells (type 0x7f) point to the room's logic records: painting skips them; records
 * are added, changed and removed with the record operations, each one undo step.
 *
 * With a mod (mod.ts), the editor works on its base: the pristine exe with the tile
 * types, event entries, code and text copies applied; copying tile types or events, or
 * removing code, makes a new base. The mod's rooms, texts,
 * dealers, starts, rucksacks and flags are where editing starts; saveMod gives them
 * back with the edits, as the differences to the base.
 */
export class Editor {
  private readonly edited = new Map<number, Room[]>();
  /**
   * Rooms the editor made and may change in place: copies and added rooms. Any other
   * room belongs to a base (the pristine exe's or one a rebase made) and is copied first.
   */
  private readonly owned = new WeakSet<Room>();
  /** Edited text resources by id, and the last one parsed. */
  private readonly texts = new Map<number, string>();
  private readonly parsed = new Map<number, { source: string; texts: Texts }>();
  /** Edited dealers by episode. */
  private readonly dealers = new Map<number, Dealer>();
  /** Edited starts, rucksacks' capacities and flags by episode. */
  private readonly starts = new Map<number, EpisodeStart>();
  private readonly rucksacks = new Map<number, number>();
  private readonly flagWords = new Map<number, number>();
  private readonly backdropRules = new Map<number, BackdropRule>();
  private readonly diagonals = new Map<number, boolean>();
  private readonly endings = new Map<number, boolean>();
  private readonly lastingFires = new Map<number, boolean>();
  private readonly episodeNames = new Map<number, EpisodeNames>();
  /** Edited pictures by PCXBITMAP id, and the exe's as read. */
  private readonly pictures = new Map<number, Picture>();
  private readonly basePictures = new Map<number, Picture>();
  private readonly undoStack: Edit[] = [];
  private readonly redoStack: Edit[] = [];
  private stroke: Edit | undefined;
  /**
   * The last stroke applied when saved as an exe and as a mod (state identity: strokes
   * are unique; null: none, the changes were restored unsaved). Once there is a mod
   * (opened or saved), saving means saving the mod.
   */
  private savedExe: Edit | null | undefined;
  private savedMod: Edit | null | undefined;
  private modded = false;

  /** The exe as edited: the loaded one, or with a mod its base (see above). */
  private base: Game;
  /** The exe as loaded, which mods apply to. */
  readonly pristine: Game;
  /** The loaded mod's name, author and description (the changes are the editor's own). */
  private readonly mod: Omit<Mod, "base" | "changes">;
  /** Tile types, event entries, code and text copies: what the base adds to the pristine exe. */
  private changes: BaseChanges = {
    music: [],
    kept: [],
    copies: [],
    events: [],
    code: [],
    copyTexts: [],
  };

  constructor(game: Game, mod?: Mod) {
    this.pristine = game;
    if (!mod) {
      this.base = game;
      this.mod = { name: "", author: "", description: "" };
      return;
    }
    const { music, tileTypes, events, code, copyTexts, start, rooms, texts, dealer } = mod.changes;
    const { rucksack, flags, backdrop, moves, ending, fires, pictures, names } = mod.changes;
    if (mod.base !== this.pristineHash) throw new ModError("base: the mod is for another exe");
    this.mod = { name: mod.name, author: mod.author, description: mod.description };
    this.modded = true;
    const copies = tileTypes.flatMap(({ episode, from, types }) =>
      types.map(([to, of]) => ({ episode, from, to, of })),
    );
    this.changes = { music, kept: [], copies, events, code, copyTexts };
    this.base = this.baseWith(this.changes);
    for (const episode of new Set(rooms.map((c) => c.episode))) {
      const set = rooms.filter((c) => c.episode === episode);
      this.edited.set(episode, withRoomChanges(this.game.episode(episode).rooms, set));
    }
    for (const resource of new Set(texts.map((c) => c.resource))) {
      const source = this.game.textSource(resource);
      if (source === undefined) throw new RangeError(`the exe has no text resource ${resource}`);
      const set = texts.filter((c) => c.resource === resource);
      this.texts.set(resource, withTextChanges(source, set));
    }
    for (const { episode, goods, most } of dealer) {
      const problem = this.dealerProblem(episode, { goods, most });
      if (problem) throw new RangeError(`episode ${episode}'s dealer: ${problem}`);
      this.dealers.set(episode, { goods, most });
    }
    for (const { episode, ...at } of start) {
      const problem = this.startProblem(episode, at);
      if (problem) throw new RangeError(`episode ${episode}'s start: ${problem}`);
      this.starts.set(episode, at);
    }
    for (const { episode, capacity } of rucksack) this.rucksacks.set(episode, capacity);
    for (const c of flags) this.flagWords.set(c.episode, c.flags);
    for (const c of backdrop) this.backdropRules.set(c.episode, c.rule);
    for (const c of moves) this.diagonals.set(c.episode, c.diagonal);
    for (const c of ending) this.endings.set(c.episode, c.room255);
    for (const c of fires) this.lastingFires.set(c.episode, c.lasting);
    for (const { episode, ...given } of names) {
      const problem = episodeNamesProblem(this.game.image, episode, given);
      if (problem) throw new RangeError(`episode ${episode}'s names: ${problem}`);
      this.episodeNames.set(episode, given);
    }
    for (const { id, pcx } of pictures) {
      const picture = parsePcx(pcx);
      const base = this.basePicture(id);
      if (
        picture.width !== base.width ||
        picture.height !== base.height ||
        picture.bits !== base.bits
      )
        throw new RangeError(`picture ${id}: not of the size and colours of the exe's`);
      this.pictures.set(id, picture);
    }
    // pieces nothing plays were copied by themselves: they stay (copyMusic)
    const kept = music.flatMap(({ episode, pieces }) => {
      const named = new Set(this.musicUses(episode, this.changes).map(([piece]) => piece));
      return pieces.filter((piece) => !named.has(piece)).map((piece) => ({ episode, piece }));
    });
    this.changes = { ...this.changes, kept };
  }

  /** The exe the edits apply to: the loaded one, or with a mod its base (see above). */
  get game(): Game {
    return this.base;
  }

  /** The base with these changes (the pristine exe if there is nothing to apply). */
  private baseWith({ music, copies, events, code, copyTexts }: BaseChanges): Game {
    const tileTypes = tileTypeChanges(copies);
    const changes = { ...NO_CHANGES, music, tileTypes, events, code, copyTexts };
    if ([music, tileTypes, events, code, copyTexts].every((list) => list.length === 0))
      return this.pristine;
    return new Game(
      applyMod(this.pristine.image, { ...this.mod, base: this.pristineHash, changes }),
    );
  }

  private get pristineHash(): string {
    this.hash ??= sha256(this.pristine.image.data);
    return this.hash;
  }

  private hash: string | undefined;

  /** The episode's tile types copied from other episodes, by target type. */
  tileTypeCopies(episode: number): TileTypeCopy[] {
    return this.changes.copies.filter((c) => c.episode === episode).sort((a, b) => a.to - b.to);
  }

  /**
   * The types a copy can go to: those without a class in the exe as loaded that no room
   * of the episode uses, and those that are copies already (a copy there replaces it),
   * also where they replace one of the episode's own types (ownTypes).
   */
  freeTileTypes(episode: number): number[] {
    const copied = new Set(this.tileTypeCopies(episode).map((c) => c.to));
    const { classes } = this.game.episode(episode);
    const used = new Set(this.rooms(episode).flatMap((room) => [...roomTileTypes(room, classes)]));
    const free = freeTileTypes(this.pristine.image, episode).filter(
      (type) => copied.has(type) || (!used.has(type) && !FIXED_TYPES.includes(type)),
    );
    // the episode's own types a copy replaces
    return [...new Set([...free, ...copied])].sort((a, b) => a - b);
  }

  /**
   * The episode's own types (a class in the exe as loaded, not a copy) and what holds on
   * to each, as edited: where none holds on, a copy may replace it (ownTypeProblem; the
   * class is then gone from the episode while the copy stays, unless another type has it).
   */
  ownTypes(episode: number): OwnType[] {
    const { classes, typeOfClass } = this.pristine.episode(episode).classes;
    const copied = new Set(this.tileTypeCopies(episode).map((c) => c.to));
    const roomsOf = new Map<number, number[]>();
    const recordsOf = new Map<number, number[]>();
    const packagesOf = new Map<number, number[]>();
    const edited = this.game.episode(episode).classes;
    const packages = packageTypes(edited);
    const cellsOf = new Map<number, number>();
    const cellRoomsOf = new Map<number, number[]>();
    const scriptsOf = new Map<number, number[]>();
    const add = (map: Map<number, number[]>, type: number, room: number) => {
      const list = map.get(type) ?? [];
      if (list.at(-1) !== room) list.push(room);
      map.set(type, list);
    };
    const constants = this.game.scriptConstants(episode);
    for (const room of this.rooms(episode)) {
      for (const type of roomTileTypes(room, edited)) add(roomsOf, type, room.id);
      for (const cell of roomCells(room)) {
        if (packages.has(cell & 0xff) && cell >> 8) add(packagesOf, cell >> 8, room.id);
      }
      for (const layer of [room.base, room.overlay]) {
        for (const cell of layer) {
          cellsOf.set(cell & 0xff, (cellsOf.get(cell & 0xff) ?? 0) + 1);
          add(cellRoomsOf, cell & 0xff, room.id);
        }
      }
      for (const { data } of room.records) {
        for (const at of recordCellOffsets(data[0])) add(recordsOf, data[at] ?? 0, room.id);
      }
      const source = roomScript(room);
      if (!source) continue;
      const named = new Set<number>();
      for (const piece of scanScript(source)) {
        if (piece.kind !== "name") continue;
        const value = constants.get(piece.text) ?? constants.get(piece.text.toUpperCase());
        if (value !== undefined) named.add(value & 0xff);
      }
      for (const cell of scriptPlacedObjects(source, constants)) {
        named.add(cell & 0xff);
        if (packages.has(cell & 0xff) && cell >> 8) named.add(cell >> 8);
      }
      for (const type of named) add(scriptsOf, type, room.id);
    }
    const sold = new Set(this.dealer(episode)?.goods.map((g) => g.classId) ?? []);
    const typesOf = (id: number) =>
      [...classes].filter(([, c]) => c.id === id).map(([type]) => type);
    return [...classes]
      .filter(([type, c]) => c.id && !FIXED_TYPES.includes(type) && !copied.has(type))
      .map(([type, c]) => {
        const classId = c.id ?? 0;
        const shared = typesOf(classId).some((t) => t !== type && !copied.has(t));
        const lookups = CODE_LOOKUP_CLASSES.get(classId);
        const engine = ENGINE_CLASSES.get(classId);
        const code = shared
          ? undefined
          : lookups
            ? `the game's code looks its type up (${lookups.map((a) => `0x${a.toString(16)}`).join(", ")})`
            : engine
              ? `the game's code needs it (${engine})`
              : this.roomClasses().has(classId)
                ? undefined
                : "no room of any episode has it: the game shows or places it by itself";
        const neededBy = CLASS_NEEDS.filter((n) => n.needs === classId && n.by !== classId)
          .flatMap((n) => {
            const by = typeOfClass.get(n.by);
            if (by === undefined || copied.has(by)) return [];
            return [{ type: by, how: n.how, used: roomsOf.has(by) || scriptsOf.has(by) }];
          })
          .filter((n, k, all) => all.findIndex((m) => m.type === n.type) === k);
        return {
          type,
          classId,
          rooms: roomsOf.get(type) ?? [],
          cells: cellsOf.get(type) ?? 0,
          cellRooms: cellRoomsOf.get(type) ?? [],
          records: recordsOf.get(type) ?? [],
          packages: packagesOf.get(type) ?? [],
          scripts: scriptsOf.get(type) ?? [],
          dealer: sold.has(classId) && !shared,
          copiedTo: this.changes.copies
            .filter((k) => k.from === episode && k.of === type)
            .map((k) => ({ episode: k.episode, to: k.to })),
          code,
          neededBy: shared ? [] : neededBy,
          shared,
        };
      })
      .sort((a, b) => a.type - b.type);
  }

  /**
   * The classes the rooms of the five episodes as loaded hold (cells, records' cells):
   * the others the game shows or places by itself (the hero's doubles, the fireman, the
   * dealer's pointing hand, a box's border, key caps).
   */
  private roomClasses(): ReadonlySet<number> {
    if (!this.roomClassCache) {
      const ids = new Set<number>();
      for (const e of EPISODES) {
        const { rooms, classes } = this.pristine.episode(e);
        for (const room of rooms) {
          for (const type of roomTileTypes(room, classes))
            ids.add(classes.classes.get(type)?.id ?? 0);
        }
      }
      this.roomClassCache = ids;
    }
    return this.roomClassCache;
  }

  private roomClassCache: ReadonlySet<number> | undefined;

  /** The episode's copies that replace one of its own types (a class in the exe as loaded). */
  replacingCopies(episode: number): number[] {
    const own = this.pristine.episode(episode).classes.classes;
    return this.tileTypeCopies(episode)
      .filter((c) => (own.get(c.to)?.id ?? 0) !== 0)
      .map((c) => c.to);
  }

  /**
   * The types of episode `from` a copy can come from: those with a class in the exe as
   * loaded, not copies themselves.
   */
  sourceTileTypes(from: number): number[] {
    const copied = new Set(this.tileTypeCopies(from).map((c) => c.to));
    return [...this.pristine.episode(from).classes.classes]
      .filter(([type, c]) => c.id !== 0 && !FIXED_TYPES.includes(type) && !copied.has(type))
      .map(([type]) => type)
      .sort((a, b) => a - b);
  }

  /**
   * The tiles to paint with in a layer: those of the layer's rooms (tilesOf), in both
   * layers those the rooms place while the game runs (placedTiles: the game stacks them
   * on what lies there) and the tile types copied from other episodes, in every state
   * their shape has a frame for and every state their type has in the rooms of the
   * episode they come from. Of the classes that keep data in their state (cellData:
   * packages, notes, …), one tile per look: the data is set with the tile.
   */
  tiles(episode: number, layer: Layer): number[] {
    const { rooms, objects, classes } = this.game.episode(episode);
    const placed = placedTiles(rooms, this.game.scriptConstants(episode), classes);
    const copied = this.tileTypeCopies(episode).flatMap(({ to, from, of }) => [
      ...Array.from(
        { length: Math.max(1, objects[to]?.frames.length ?? 0) },
        (_, k) => to | (k << 8),
      ),
      // states that are no frame, e.g. a letter's character (0x30 "0", 0x31 "1")
      ...this.sourceTiles(from, layer)
        .filter((cell) => (cell & 0xff) === of)
        .map((cell) => to | (cell & 0xff00)),
    ]);
    const looks = new Set<string>();
    return [...new Set([...tilesOf(rooms, layer), ...placed, ...copied])]
      .sort(byTile)
      .filter((value) => {
        if (!cellData(value, classes)) return true;
        const look = `${value & 0xff} ${renderCell(value, 0, objects, classes).join()}`;
        if (looks.has(look)) return false;
        looks.add(look);
        return true;
      });
  }

  /** The tiles of an episode's rooms as loaded (tilesOf), where copied types come from. */
  private sourceTiles(episode: number, layer: Layer): readonly number[] {
    const key = `${episode} ${layer}`;
    let tiles = this.sourceTileCache.get(key);
    if (!tiles) {
      tiles = tilesOf(this.pristine.episode(episode).rooms, layer);
      this.sourceTileCache.set(key, tiles);
    }
    return tiles;
  }

  private readonly sourceTileCache = new Map<string, readonly number[]>();

  /**
   * The episode's tile type, other than `to`, that has the class of episode `from`'s type
   * `of` already (the episode as edited, copies included), with that class; undefined if
   * none. A copy of such a class is that other type in the game: its map holds classes,
   * and drawing and behaviour go by class (class → type, 0x4c70e0). Seen in the game: II's
   * forest (class 91) copied into Junior after the axe kit drew as III's woods; IV's path
   * (class 39) acted as Junior's sand.
   */
  classTakenBy(
    episode: number,
    from: number,
    of: number,
    to?: number,
  ): { type: number; classId: number } | undefined {
    const classId = this.pristine.episode(from).classes.classes.get(of)?.id;
    if (!classId) return undefined;
    for (const [type, c] of this.game.episode(episode).classes.classes) {
      if (type !== to && c.id === classId) return { type, classId };
    }
    return undefined;
  }

  /** Why `copy` cannot be made, undefined if it can. */
  tileTypeProblem(copy: TileTypeCopy): string | undefined {
    const { episode, to, from, of } = copy;
    if (from === episode) return "a copy comes from another episode";
    if (!this.freeTileTypes(episode).includes(to)) {
      // one of the episode's own types, given up where nothing holds on to it
      const own = this.ownTypes(episode).find((t) => t.type === to);
      const problem = own ? ownTypeProblem(own) : "rooms use it";
      if (problem) return `type 0x${to.toString(16)} cannot be replaced: ${problem}`;
    }
    if (this.changes.copies.some((c) => c.episode === from && c.to === of))
      return `type 0x${of.toString(16)} of episode ${from} is a copy itself`;
    const source = this.pristine.episode(from).classes.classes.get(of);
    if (FIXED_TYPES.includes(of) || !source?.id)
      return `episode ${from} has no class at 0x${of.toString(16)}`;
    // a hero state without its icon crashes IV; without the hero's frames he is not drawn
    const lacking = this.game.heroStatesLacking(episode, from, [source.id]);
    if (lacking.length > 0) return lacking.join("; ");
    return undefined;
  }

  /**
   * Makes tile type `to` of the episode a copy of type `source.of` of episode
   * `source.from` (withTileTypes: class, shape, description, sound, first take, the
   * hero states' icons and frames), or with `source` undefined removes the copy; one
   * undo step (shown in room `room`), which makes a new base: text entries edited here
   * stay as they are. Throws a RangeError where the copy cannot be made
   * (tileTypeProblem), where a removed copy's type lies in rooms, or where an edited
   * dealer would sell a class the episode then lacks.
   */
  setTileType(
    episode: number,
    room: number,
    to: number,
    source: { from: number; of: number } | undefined,
  ): Edit | undefined {
    this.endStroke();
    const others = this.changes.copies.filter((c) => c.episode !== episode || c.to !== to);
    const old = this.changes.copies.find((c) => c.episode === episode && c.to === to);
    if (source === undefined) {
      if (!old) return undefined;
      const rooms = this.rooms(episode)
        .filter((r) => roomTileTypes(r, this.game.episode(episode).classes).has(to))
        .map((r) => r.id);
      if (rooms.length > 0)
        throw new RangeError(`rooms ${rooms.join(", ")} use type 0x${to.toString(16)}`);
    } else {
      if (old?.from === source.from && old.of === source.of) return undefined;
      const problem = this.tileTypeProblem({ episode, to, ...source });
      if (problem) throw new RangeError(problem);
    }
    const copies = source === undefined ? others : [...others, { episode, to, ...source }];
    const pieces = source
      ? this.pristine.lackedPieces(episode, [this.pristine.sound(source.from, source.of)])
      : [];
    const music = source
      ? withMusicCopy(this.changes.music, episode, source.from, pieces)
      : this.changes.music;
    return this.rebase(episode, room, { ...this.changes, music, copies }, (base) => {
      for (const [e, dealer] of this.dealers) {
        if (e !== episode) continue;
        try {
          withDealer(base.image, e, dealer, base.episode(e).classes);
        } catch (error) {
          if (error instanceof RangeError)
            throw new RangeError(`the dealer: ${error.message}`, { cause: error });
          throw error;
        }
      }
    });
  }

  /**
   * One undo step (shown in room `room`) that makes a new base with these changes: text
   * entries edited here stay as they are. `check` may refuse the new base by throwing.
   * `more`: edits done and undone with it, after it (a kit's flags).
   */
  private rebase(
    episode: number,
    room: number,
    changes: BaseChanges,
    check?: (base: Game) => void,
    edits: readonly TextChange[] = [],
    more: readonly Edit[] = [],
  ): Edit {
    changes = { ...changes, music: this.neededMusic(changes) };
    const base = this.baseWith(changes);
    check?.(base);
    const texts = new Map(
      [...this.texts].map(([id, text]) => {
        const edits = textChanges(id, this.base.textSource(id) ?? "", text);
        return [id, withTextChanges(base.textSource(id) ?? "", edits)];
      }),
    );
    // text edits that come with the new base (a kit's), on the texts as edited
    for (const id of new Set(edits.map((e) => e.resource))) {
      const text = texts.get(id) ?? base.textSource(id) ?? "";
      texts.set(
        id,
        withTextChanges(
          text,
          edits.filter((e) => e.resource === id),
        ),
      );
    }
    const step: Edit = {
      episode,
      room,
      layer: "base",
      changes: [],
      base: {
        before: this.changes,
        after: changes,
        texts: { before: new Map(this.texts), after: texts },
      },
    };
    this.apply(step, after);
    for (const edit of more) this.apply(edit, after);
    const edit = more.length > 0 ? { ...step, parts: [step, ...more] } : step;
    this.push(edit);
    return edit;
  }

  /**
   * The pieces of music things of the episode name, each with what names it: an event's
   * sound, the sound line a copied tile type comes with, a room's music as edited.
   */
  private musicUses(episode: number, { copies, events }: BaseChanges): [string, string][] {
    return [
      ...events
        .filter((e) => e.episode === episode)
        .map((e): [string, string] => [e.sound ?? "", `entry ${e.entry}`]),
      ...copies
        .filter((t) => t.episode === episode)
        .map((t): [string, string] => [
          this.pristine.sound(t.from, t.of),
          `type 0x${t.to.toString(16)}`,
        ]),
      ...this.rooms(episode).map((r): [string, string] => [roomSettings(r).music, `room ${r.id}`]),
    ]
      .map(([sound, use]): [string, string] => [sound.replace(/^!/, ""), use])
      .filter(([piece]) => piece !== "");
  }

  /** The music copies of `changes` that something still names (musicUses) or that are kept. */
  private neededMusic(changes: BaseChanges): MusicChange[] {
    return changes.music
      .map((c) => {
        const named = new Set(this.musicUses(c.episode, changes).map(([piece]) => piece));
        for (const k of changes.kept) if (k.episode === c.episode) named.add(k.piece);
        return { ...c, pieces: c.pieces.filter((p) => named.has(p)) };
      })
      .filter((c) => c.pieces.length > 0);
  }

  /**
   * The episode's MUSIC pieces copied from other episodes (mod kind music), in the order
   * they are added after its own, with what plays each.
   */
  musicCopies(episode: number): MusicCopy[] {
    const uses = this.musicUses(episode, this.changes);
    return this.changes.music
      .filter((c) => c.episode === episode)
      .flatMap(({ from, pieces }) =>
        pieces.map((piece) => ({
          piece,
          from,
          kept: this.changes.kept.some((k) => k.episode === episode && k.piece === piece),
          uses: uses.filter(([p]) => p === piece).map(([, use]) => use),
        })),
      );
  }

  /**
   * The pieces of episode `from`'s music (as loaded) that `episode` lacks, in their order:
   * those copyMusic can copy.
   */
  sourceMusic(from: number, episode: number): string[] {
    if (from === episode) return [];
    const has = new Set(this.game.musicPieces(episode));
    return this.pristine.musicPieces(from).filter((piece) => !has.has(piece));
  }

  /** Why piece `piece` of episode `from` cannot be copied into `episode`, undefined if it can. */
  musicProblem(episode: number, from: number, piece: string): string | undefined {
    if (from === episode) return "a copy comes from another episode";
    if (!this.pristine.musicPieces(from).includes(piece))
      return `episode ${from} has no piece ${piece}`;
    const pieces = this.game.musicPieces(episode);
    if (pieces.includes(piece)) return `the episode has ${piece} already`;
    if (pieces.length >= MAX_MUSIC_PIECES)
      return `the episode has ${pieces.length} pieces, at most ${MAX_MUSIC_PIECES}`;
    return undefined;
  }

  /**
   * Copies piece `piece` of episode `from`'s music (as loaded, with its instruments) into
   * the episode's (mod kind music), where it stays while nothing plays it until
   * removeMusic takes it out: for a room's music. One undo step that makes a new base
   * (rebase). Throws a RangeError where it cannot be copied (musicProblem).
   */
  copyMusic(episode: number, room: number, from: number, piece: string): Edit {
    this.endStroke();
    const problem = this.musicProblem(episode, from, piece);
    if (problem) throw new RangeError(problem);
    return this.rebase(episode, room, {
      ...this.changes,
      music: withMusicCopy(this.changes.music, episode, from, [piece]),
      kept: [...this.changes.kept, { episode, piece }],
    });
  }

  /**
   * Takes the copied piece `piece` out of the episode's music (copied along or by itself):
   * the events whose sound it is lose their sound (their line stays as the exe has it), copied tile types keep the
   * episode's own line; one undo step that makes a new base (rebase). Throws a RangeError
   * while a room plays it.
   */
  removeMusic(episode: number, room: number, piece: string): Edit | undefined {
    this.endStroke();
    const copied = this.changes.music.some(
      (c) => c.episode === episode && c.pieces.includes(piece),
    );
    if (!copied) return undefined;
    const rooms = this.rooms(episode)
      .filter((r) => roomSettings(r).music === piece)
      .map((r) => r.id);
    if (rooms.length > 0) throw new RangeError(`rooms ${rooms.join(", ")} play ${piece}`);
    const music = this.changes.music
      .map((c) =>
        c.episode === episode ? { ...c, pieces: c.pieces.filter((p) => p !== piece) } : c,
      )
      .filter((c) => c.pieces.length > 0);
    const events = this.changes.events.map((e) =>
      e.episode === episode && e.sound?.replace(/^!/, "") === piece
        ? { episode: e.episode, entry: e.entry, id: e.id, points: e.points }
        : e,
    );
    const kept = this.changes.kept.filter((k) => k.episode !== episode || k.piece !== piece);
    return this.rebase(episode, room, { ...this.changes, music, kept, events });
  }

  /**
   * The episode's event table entries the mod sets, by entry, with the entry whose text
   * each one copies (an episode's texts 1800 + n, eventTextsId).
   */
  eventEntries(episode: number): EventEntry[] {
    const resource = eventTextsId(episode);
    return this.changes.events
      .filter((c) => c.episode === episode)
      .map((c) => {
        const copy = this.textCopy(resource, EVENT_TEXT + c.entry);
        const from = copy && EPISODES.find((e) => eventTextsId(e) === copy.from);
        return from === undefined || !copy
          ? { ...c }
          : { ...c, text: { from, of: copy.of - EVENT_TEXT } };
      })
      .sort((a, b) => a.entry - b.entry);
  }

  /** The entry of another resource that entry `to` of `resource` copies, if one. */
  private textCopy(resource: number, to: number): { from: number; of: number } | undefined {
    for (const c of this.changes.copyTexts) {
      const pair = c.resource === resource ? c.entries.find(([t]) => t === to) : undefined;
      if (pair) return { from: c.from, of: pair[1] };
    }
    return undefined;
  }

  /**
   * The entries an event can be copied to: those whose original event nothing in the
   * episode as edited uses (its classes, copies included, and rooms; freeEventEntries),
   * those without a text or sound of their own first.
   */
  eventTargets(episode: number): readonly number[] {
    const texts = this.pristine.texts(eventTextsId(episode))?.entries;
    const free = freeEventEntries(
      this.game.image,
      episode,
      this.rooms(episode),
      this.pristine.image,
    );
    const residue = new Map(
      free.map((n) => [
        n,
        (texts?.has(EVENT_TEXT + n) === true ? 2 : 0) + (this.pristine.sound(episode, n) ? 1 : 0),
      ]),
    );
    return free.sort((a, b) => (residue.get(a) ?? 0) - (residue.get(b) ?? 0));
  }

  /** The entries of episode `from` as loaded that hold no event it uses. */
  private unusedEvents(from: number): readonly number[] {
    return freeEventEntries(this.pristine.image, from, this.pristine.episode(from).rooms);
  }

  /**
   * The events of episode `from` (as loaded, from entry 128 on, not its unused entries)
   * that can be copied into `episode`: those whose id its table lacks.
   */
  sourceEvents(from: number, episode: number): number[] {
    const held = new Set(readEventTable(this.game.image, episode).map((e) => e.id));
    const spare = this.unusedEvents(from);
    return readEventTable(this.pristine.image, from)
      .map((e, n) => ({ ...e, n }))
      .filter((e) => e.n >= FIRST_EVENT_ENTRY && e.id !== 0 && !spare.includes(e.n))
      .filter((e) => !held.has(e.id))
      .map((e) => e.n);
  }

  /** Why entry `entry` of the episode cannot be a copy of `source`, undefined if it can. */
  eventProblem(episode: number, entry: number, source: EventSource): string | undefined {
    const { from, of } = source;
    if (from === episode) return "a copy comes from another episode";
    if (!this.eventTargets(episode).includes(entry))
      return `entry ${entry} holds an event the episode uses`;
    const event =
      of >= FIRST_EVENT_ENTRY &&
      of < eventTableLength(from) &&
      !this.unusedEvents(from).includes(of)
        ? readEventTable(this.pristine.image, from)[of]
        : undefined;
    if (!event?.id) return `episode ${from} has no event at entry ${of}`;
    const held = readEventTable(this.game.image, episode).findIndex(
      (e, n) => n !== entry && e.id === event.id,
    );
    if (held >= 0) return `the episode has event ${event.id} already (entry ${held})`;
    // what the entry has of its own and the event does not replace would stay
    const own = this.pristine.texts(eventTextsId(episode))?.entries.has(EVENT_TEXT + entry);
    if (own && this.pristine.texts(eventTextsId(from))?.entries.has(EVENT_TEXT + of) !== true)
      return `entry ${entry} has a text of its own, which event ${event.id} (without one) would show`;
    if (this.pristine.sound(episode, entry) && !this.pristine.sound(from, of))
      return `entry ${entry} has a sound of its own, which event ${event.id} (without one) would play`;
    return undefined;
  }

  /**
   * Makes entry `entry` of the episode's event table entry `source.of` of episode
   * `source.from` (its id, points and sound, mod kind events, the sound's piece where the
   * episode lacks it, music, and its text, copyTexts), or with `source` undefined takes
   * the mod's change of the entry back, and its text copy; one undo step that makes a
   * new base (rebase).
   * Throws a RangeError where the copy cannot be made (eventProblem).
   */
  copyEvent(
    episode: number,
    room: number,
    entry: number,
    source: EventSource | undefined,
  ): Edit | undefined {
    this.endStroke();
    const old = this.eventEntries(episode).find((e) => e.entry === entry);
    const others = this.changes.events.filter((c) => c.episode !== episode || c.entry !== entry);
    const resource = eventTextsId(episode);
    const text = EVENT_TEXT + entry;
    // the entry's text copy goes, whichever resource it came from
    const copyTexts = withTextCopy(this.changes.copyTexts, resource, text, undefined);
    if (source === undefined) {
      if (!old) return undefined;
      return this.rebase(episode, room, { ...this.changes, events: others, copyTexts });
    }
    const problem = this.eventProblem(episode, entry, source);
    if (problem) throw new RangeError(problem);
    const { id, points } = readEventTable(this.pristine.image, source.from)[source.of];
    const sound = this.pristine.sound(source.from, source.of) || undefined;
    const pieces = sound ? this.pristine.lackedPieces(episode, [sound]) : [];
    const from = eventTextsId(source.from);
    const of = EVENT_TEXT + source.of;
    const hasText = this.pristine.texts(from)?.entries.has(of) === true;
    const sameText = hasText
      ? old?.text?.from === source.from && old.text.of === source.of
      : old?.text === undefined;
    if (old?.id === id && old.points === points && old.sound === sound && sameText)
      return undefined;
    const events = [...others, { episode, entry, id, points, ...(sound ? { sound } : {}) }];
    return this.rebase(episode, room, {
      ...this.changes,
      music: withMusicCopy(this.changes.music, episode, source.from, pieces),
      events,
      copyTexts: hasText ? withTextCopy(copyTexts, resource, text, { from, of }) : copyTexts,
    });
  }

  /**
   * The episode's text entries copied from other episodes' texts (copyTexts into its
   * textsId, below the event texts), by entry. Copies into other resources (an event's
   * text: eventEntries) are kept but not listed.
   */
  textCopies(episode: number): TextCopy[] {
    return textCopiesOf(this.changes.copyTexts, episode);
  }

  /** Why entry `to` of the episode's texts cannot be a copy of `source`, undefined if it can. */
  textProblem(episode: number, to: number, source: TextSource): string | undefined {
    const { from, of } = source;
    if (from === episode) return "a copy comes from another episode";
    if (!Number.isInteger(to) || to < 0 || to >= EVENT_TEXT)
      return `entry ${to} is not one below ${EVENT_TEXT} (event texts come with their events)`;
    if (this.pristine.texts(textsId(from))?.entries.has(of) !== true)
      return `episode ${from} has no text ${of}`;
    if (this.textState(textsId(episode), to)?.written === true)
      return `text ${to} is written here: take it back to the exe's first`;
    return undefined;
  }

  /**
   * Makes entries of the episode's texts copies of other episodes' (`source`), or with
   * `source` undefined takes an entry's copy back; one undo step that makes a new base
   * (rebase), undefined if nothing changes. Throws a RangeError where a copy cannot be
   * made (textProblem). A text entry written in the editor stays and wins (saveMod).
   */
  setTextCopies(
    episode: number,
    room: number,
    copies: readonly { to: number; source: TextSource | undefined }[],
  ): Edit | undefined {
    this.endStroke();
    const resource = textsId(episode);
    let copyTexts: readonly CopyTextsChange[] = this.changes.copyTexts;
    for (const { to, source } of copies) {
      if (source) {
        const problem = this.textProblem(episode, to, source);
        if (problem) throw new RangeError(problem);
      }
      copyTexts = withTextCopy(
        copyTexts,
        resource,
        to,
        source && { from: textsId(source.from), of: source.of },
      );
    }
    const key = (list: readonly TextCopy[]) => list.map((c) => `${c.to} ${c.from} ${c.of}`).join();
    if (key(textCopiesOf(copyTexts, episode)) === key(this.textCopies(episode))) return undefined;
    return this.rebase(episode, room, { ...this.changes, copyTexts });
  }

  /**
   * The text resources whose entries the editor writes for the episode: its texts
   * (textsId), and episode III's own resource of room names, diary pages and event texts.
   */
  textResources(episode: number): number[] {
    return [...new Set([textsId(episode), roomNamesId(episode), eventTextsId(episode)])].filter(
      (id) => this.game.texts(id) !== undefined,
    );
  }

  /** The entries of a text resource as edited, and those removed here, by number. */
  textStates(resource: number): TextEntryState[] {
    const edited = this.textEntries(resource)?.entries;
    const base = this.game.texts(resource)?.entries;
    const entries = [...new Set([...(base?.keys() ?? []), ...(edited?.keys() ?? [])])];
    return entries.sort((a, b) => a - b).flatMap((e) => this.textState(resource, e) ?? []);
  }

  /** An entry of a text resource (see textStates), undefined if neither base nor edits have it. */
  textState(resource: number, entry: number): TextEntryState | undefined {
    const variants = this.textEntries(resource)?.entries.get(entry);
    const base = this.game.texts(resource)?.entries.get(entry);
    if (!variants && !base) return undefined;
    const same =
      variants?.length === base?.length && (variants ?? []).every((v, i) => v === base?.[i]);
    const copy = this.textCopy(resource, entry);
    const source = copy?.from;
    const from = EPISODES.find((e) => textsId(e) === source || eventTextsId(e) === source);
    return {
      entry,
      variants,
      base,
      ...(copy && from !== undefined ? { copy: { from, of: copy.of } } : {}),
      written: !same,
    };
  }

  /**
   * Why entry `entry` of text resource `resource` of the episode cannot hold `variants`
   * (undefined: be removed) as setText writes them, undefined if it can: a resource the
   * editor does not write (textResources), an entry number the game's table cannot
   * hold, empty variants, what the text format cannot store (textEntryProblem) or code
   * page 437 lacks, and room names longer than the game reads.
   */
  textWriteProblem(
    episode: number,
    resource: number,
    entry: number,
    variants: readonly string[] | undefined,
  ): string | undefined {
    const startScreen =
      Object.values(START_SCREEN_TEXTS).includes(resource) && entry === startScreenEntry(episode);
    if (!this.textResources(episode).includes(resource) && !startScreen)
      return `the episode has no text resource ${resource}`;
    if (!Number.isInteger(entry) || entry < 0 || entry > MAX_TEXT_ENTRY)
      return `text numbers go from 0 to ${MAX_TEXT_ENTRY}`;
    if (!variants) return undefined;
    if (variants.length === 0) return "a text needs at least one variant";
    for (const variant of textToWrite(variants)) {
      if (variant.trim() === "") return "a variant cannot be empty";
      const problem = textEntryProblem(variant);
      if (problem) return problem;
      try {
        encodeCp437(variant);
      } catch (error) {
        if (error instanceof RangeError) return error.message;
        throw error;
      }
      const room = entry - ROOM_NAME_ENTRY;
      if (
        resource === roomNamesId(episode) &&
        room >= 0 &&
        room < Math.min(NAMED_ROOMS[episode] ?? Infinity, EVENT_TEXT - ROOM_NAME_ENTRY) &&
        roomTextLength(variant) >= ROOM_TEXT_SIZE
      )
        return `the game reads at most ${ROOM_TEXT_SIZE - 1} characters of a room's text`;
    }
    return undefined;
  }

  /**
   * Writes entry `entry` of text resource `resource` (one of the episode's, see
   * textResources): `variants` (trimmed, as the game reads them; lines too long to
   * store wrapped, wrapLongLines), or undefined to remove it. One undo step shown in room `room`, undefined if the entry stays as it is.
   * Writing the base's variants takes the entry back to the base (no change in the mod).
   * Throws a RangeError for texts the game cannot store (textWriteProblem).
   */
  setText(
    episode: number,
    room: number,
    resource: number,
    entry: number,
    variants: readonly string[] | undefined,
  ): Edit | undefined {
    this.endStroke();
    const problem = this.textWriteProblem(episode, resource, entry, variants);
    if (problem) throw new RangeError(problem);
    const before = this.textSource(resource);
    if (before === undefined) throw new RangeError(`the exe has no text resource ${resource}`);
    const text = withTextEntry(before, entry, variants && textToWrite(variants));
    return this.writeText(episode, room, resource, text);
  }

  /** One undo step that sets text resource `resource` to `after`; undefined if it is so. */
  private writeText(episode: number, room: number, resource: number, text: string) {
    const before = this.textSource(resource);
    if (before === undefined || text === before) return undefined;
    const step: Edit = {
      episode,
      room,
      layer: "base",
      changes: [],
      text: { id: resource, before, after: text },
    };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /**
   * The texts the class of a copied tile type shows (classTexts) that its episode has
   * and the copy's episode lacks (as edited): what to copy along.
   */
  classTextsToCopy(copy: TileTypeCopy): number[] {
    const id = this.pristine.episode(copy.from).classes.classes.get(copy.of)?.id ?? 0;
    const source = this.pristine.texts(textsId(copy.from))?.entries;
    const here = this.textEntries(textsId(copy.episode))?.entries;
    return classTexts(id).filter((n) => source?.has(n) === true && here?.has(n) !== true);
  }

  /**
   * What adding `kit` to the episode does as it is now (planKit): free types are those
   * no copy has yet, spare event entries those the mod does not set, texts as edited.
   * `events`: the lacking events to give entries (default as many as fit); `replace`: own
   * types to use after the free ones, those nothing holds on to (ownTypeProblem).
   */
  kitPlan(
    episode: number,
    kit: Kit,
    events?: readonly number[],
    replace: readonly number[] = [],
  ): KitPlan {
    const copied = new Set(this.tileTypeCopies(episode).map((c) => c.to));
    const own = new Map(replace.length > 0 ? this.ownTypes(episode).map((t) => [t.type, t]) : []);
    // own types given up for it, where nothing holds on to them
    const given = replace.filter((t) => {
      const type = own.get(t);
      return type !== undefined && ownTypeProblem(type) === undefined;
    });
    const set = new Set(this.eventEntries(episode).map((e) => e.entry));
    const texts = this.textEntries(textsId(episode))?.entries;
    const eventTexts = this.textEntries(eventTextsId(episode))?.entries;
    return planKit(this.game, episode, kit, {
      source: this.pristine,
      free: [...this.freeTileTypes(episode).filter((t) => !copied.has(t)), ...given],
      rooms: this.rooms(episode),
      taken: [...set],
      hasText: (n) => texts?.has(n) === true,
      hasEntry: (resource, n) => this.textEntries(resource)?.entries.has(n) === true,
      hasEventText: (n) => eventTexts?.has(n) === true,
      flags: this.episodeFlags(episode),
      ...(events ? { events } : {}),
    });
  }

  /**
   * The kit's example (formats' kitExample) as a clip to paste, for room `room`: undefined
   * where the episode lacks one of its types. Its positions (a node's stairs, an oracle's
   * target) move with it where it is put (Clip.origin).
   */
  kitExample(episode: number, room: number, kit: Kit): Clip | undefined {
    const texts = this.textEntries(textsId(episode))?.entries;
    const example = kitExample(this.game, episode, kit, room, (n) => texts?.has(n) === true);
    if (!example) return undefined;
    const { w, h } = example;
    const base = Uint16Array.from(example.base);
    const records = example.records.map(({ x, y, data }, slot) => {
      base[x + y * w] = LOGIC_CELL | (slot << 8);
      return { slot, data };
    });
    const overlay = Uint16Array.from(example.overlay);
    const clip: Clip = { episode, w, h, base, overlay, records, origin: { room, x: 0, y: 0 } };
    if (example.placed) clip.placed = example.placed;
    return clip;
  }

  /**
   * Adds `kit` to the episode (kitPlan: tile types, texts, events and their texts; quiet
   * events moved, or their texts removed as edits; the flags it needs) as one undo step
   * that makes a new base (rebase); undefined if it has nothing to add. `replace`: own
   * types the kit's copies may replace where the free ones do not suffice (ownTypes).
   * Throws a RangeError where the plan has a problem.
   */
  addKit(
    episode: number,
    room: number,
    kit: Kit,
    events?: readonly number[],
    replace: readonly number[] = [],
  ): Edit | undefined {
    this.endStroke();
    const plan = this.kitPlan(episode, kit, events, replace);
    if (plan.problem) throw new RangeError(plan.problem);
    const { types, texts, events: given, code, textCopies, moved, silenced } = plan;
    const parts: readonly (readonly unknown[])[] = [types, texts, given, code, textCopies];
    const flags =
      plan.flags === undefined
        ? undefined
        : { before: this.episodeFlags(episode), after: plan.flags };
    if ([...parts, moved, silenced].every((p) => p.length === 0) && !flags) return undefined;
    const changes = kitChanges(this.pristine, episode, kit, plan);
    let copyTexts: readonly CopyTextsChange[] = this.changes.copyTexts;
    for (const c of changes.copyTexts) {
      for (const [to, of] of c.entries)
        copyTexts = withTextCopy(copyTexts, c.resource, to, { from: c.from, of });
    }
    const copies = changes.tileTypes.flatMap((c) =>
      c.types.map(([to, of]) => ({ episode, to, from: c.from, of })),
    );
    const music = changes.music.reduce(
      (list, c) => withMusicCopy(list, c.episode, c.from, c.pieces),
      this.changes.music,
    );
    // a moved event's entries replace what the mod set there
    const set = new Set(changes.events.map((e) => `${e.episode} ${e.entry}`));
    return this.rebase(
      episode,
      room,
      {
        ...this.changes,
        music,
        copies: [...this.changes.copies, ...copies],
        code: [...this.changes.code, ...changes.code],
        events: [
          ...this.changes.events.filter((e) => !set.has(`${e.episode} ${e.entry}`)),
          ...changes.events,
        ],
        copyTexts,
      },
      undefined,
      changes.texts,
      flags ? [{ episode, room, layer: "base", changes: [], flags }] : [],
    );
  }

  /**
   * The mod's code changes (kind code, all episodes), by address, with the section each
   * lies in and how many of its bytes the edits made here write over (they come later).
   */
  codePatches(): CodePatch[] {
    const { code } = this.changes;
    if (code.length === 0) return [];
    const { image } = this.game;
    const edited = parsePe(this.withSettings(image.data));
    return code
      .map((c) => {
        const rva = c.va - image.imageBase;
        const section = image.sections.find(
          (s) => rva >= s.virtualAddress && rva < s.virtualAddress + s.rawSize,
        );
        const now = readVa(edited, c.va, c.bytes.length);
        const overwritten = c.bytes.filter((b, k) => now[k] !== b).length;
        return { ...c, section: section?.name ?? "", overwritten };
      })
      .sort((a, b) => a.va - b.va);
  }

  /**
   * Takes the mod's code change at `va` out (the exe's own bytes there again); one undo
   * step (shown in room `room` of `episode`) that makes a new base (rebase), undefined if
   * the mod has none there.
   */
  removeCode(episode: number, room: number, va: number): Edit | undefined {
    this.endStroke();
    const code = this.changes.code.filter((c) => c.va !== va);
    if (code.length === this.changes.code.length) return undefined;
    return this.rebase(episode, room, { ...this.changes, code });
  }

  /**
   * The bytes the base holds at `va` (what a new code change there expects: kinds 1-3
   * applied, no code over it), undefined outside initialised code and data.
   */
  codeBytes(va: number, length: number): Uint8Array | undefined {
    const { image } = this.game;
    const rva = va - image.imageBase;
    const section = image.sections.find(
      (s) => rva >= s.virtualAddress && rva + length <= s.virtualAddress + s.rawSize,
    );
    if (!section || section.name === ".rsrc" || length < 1) return undefined;
    return readVa(image, va, length);
  }

  /** Why `bytes` cannot be written at `va` (addCode), undefined if they can. */
  codeProblem(va: number, bytes: Uint8Array): string | undefined {
    if (bytes.length === 0) return "no bytes";
    if (bytes.length > MAX_CODE_BYTES) return `more than ${MAX_CODE_BYTES} bytes`;
    if (!Number.isInteger(va) || va < 0 || va > 0xffffffff) return "no address";
    const at = `0x${va.toString(16)}`;
    const now = this.codeBytes(va, bytes.length);
    if (!now)
      return `no code or data of the exe at ${at}–0x${(va + bytes.length - 1).toString(16)}`;
    const other = this.changes.code.find(
      (c) => c.va < va + bytes.length && va < c.va + c.bytes.length,
    );
    if (other) return `the patch at 0x${other.va.toString(16)} covers some of these bytes`;
    if (now.every((b, k) => b === bytes[k])) return `the exe holds these bytes at ${at} already`;
    return undefined;
  }

  /**
   * Writes `bytes` at `va` as a code change of the mod (kind code), expecting what the
   * base holds there; one undo step (shown in room `room` of `episode`) that makes a new
   * base (rebase). Throws a RangeError where it cannot (codeProblem).
   */
  addCode(episode: number, room: number, va: number, bytes: Uint8Array): Edit {
    this.endStroke();
    const problem = this.codeProblem(va, bytes);
    if (problem) throw new RangeError(problem);
    const expect = this.codeBytes(va, bytes.length) ?? new Uint8Array();
    const code = [...this.changes.code, { va, expect, bytes: bytes.slice() }];
    return this.rebase(episode, room, { ...this.changes, code });
  }

  rooms(episode: number): readonly Room[] {
    return this.edited.get(episode) ?? this.game.episode(episode).rooms;
  }

  hasRoom(episode: number, id: number): boolean {
    return this.rooms(episode).some((r) => r.id === id);
  }

  room(episode: number, id: number): Room {
    const room = this.rooms(episode).find((r) => r.id === id);
    if (!room) throw new Error(`episode ${episode} has no room ${id}`);
    return room;
  }

  /** Whether a room or its name differs from the one in the loaded exe (or is new). */
  isEdited(episode: number, id: number): boolean {
    const room = this.room(episode, id);
    const original = this.original(episode, id);
    if (!original) return true;
    const changed =
      room !== original &&
      (!sameCells(room.base, original.base) ||
        !sameCells(room.overlay, original.overlay) ||
        !sameRecords(room.records, original.records) ||
        !sameTags(room.tags, original.tags));
    const resource = roomNamesId(episode);
    const entry = (texts: Texts | undefined) => texts?.entries.get(ROOM_NAME_ENTRY + id)?.join("|");
    const renamed =
      this.texts.has(resource) &&
      entry(this.textEntries(resource)) !== entry(this.game.texts(resource));
    return changed || renamed;
  }

  /** A text resource as edited (see texts.ts), undefined if the exe has none. */
  textSource(id: number): string | undefined {
    return this.texts.get(id) ?? this.game.textSource(id);
  }

  /** The episode's dealer as edited, undefined if the episode has none (episode III). */
  dealer(episode: number): Dealer | undefined {
    return this.dealers.get(episode) ?? readDealer(this.game.image, episode);
  }

  /** How many goods the episode's dealer can sell (dealerCapacity; 0: no dealer). */
  dealerCapacity(episode: number): number {
    return dealerCapacity(this.game.image, episode);
  }

  /** Why the episode's dealer cannot sell `dealer` (dealerProblem), undefined if it can. */
  dealerProblem(episode: number, dealer: Dealer): string | undefined {
    try {
      withDealer(this.game.image, episode, dealer, this.game.episode(episode).classes);
    } catch (error) {
      return error instanceof RangeError ? error.message : String(error);
    }
    return undefined;
  }

  /**
   * Gives the episode's dealer other goods or another number shown at once; one undo
   * step (shown in room `room`). Throws a RangeError for what the game's table cannot
   * hold (dealerProblem).
   */
  setDealer(episode: number, room: number, dealer: Dealer): Edit | undefined {
    this.endStroke();
    const old = this.dealer(episode);
    const problem = this.dealerProblem(episode, dealer);
    if (!old || problem) throw new RangeError(problem ?? "the episode has no dealer");
    if (sameDealer(old, dealer)) return undefined;
    const step: Edit = {
      episode,
      room,
      layer: "base",
      changes: [],
      dealer: {
        before: old,
        after: { goods: dealer.goods.map((g) => ({ ...g })), most: dealer.most },
      },
    };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /** Whether the episode's dealer differs from the base's. */
  isDealerEdited(episode: number): boolean {
    const dealer = this.dealers.get(episode);
    return dealer !== undefined && !sameDealer(dealer, readDealer(this.game.image, episode));
  }

  /** Where the episode starts as edited: the room and the hero's cell. */
  start(episode: number): EpisodeStart {
    return this.starts.get(episode) ?? readEpisodeStart(this.game.image, episode);
  }

  /** Why the episode cannot start at `start`, undefined if it can. */
  startProblem(episode: number, start: EpisodeStart): string | undefined {
    const { room, x, y } = start;
    if (!this.hasRoom(episode, room)) return `there is no room ${room}`;
    if (room === TITLE_ROOM) return "room 1 is the title screen";
    if (![x, y].every(Number.isInteger) || x < 0 || y < 1 || x >= ROOM_WIDTH || y >= ROOM_HEIGHT)
      return `the cell (${x}, ${y}) lies outside the room or under the status line`;
    return undefined;
  }

  /**
   * Lets the episode start in room `start.room` with the hero at (x, y); one undo step
   * (shown in that room). Throws a RangeError where it cannot start (startProblem).
   */
  setStart(episode: number, start: EpisodeStart): Edit | undefined {
    this.endStroke();
    const problem = this.startProblem(episode, start);
    if (problem) throw new RangeError(problem);
    const old = this.start(episode);
    if (sameStart(old, start)) return undefined;
    const { room, x, y } = start;
    const step: Edit = {
      episode,
      room,
      layer: "base",
      changes: [],
      start: { before: old, after: { room, x, y } },
    };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /** Whether the episode's start differs from the base's. */
  isStartEdited(episode: number): boolean {
    const start = this.starts.get(episode);
    return start !== undefined && !sameStart(start, readEpisodeStart(this.game.image, episode));
  }

  /** The rucksack's capacity as edited (its slots; the weight it holds stays below). */
  rucksack(episode: number): number {
    return this.rucksacks.get(episode) ?? readRucksack(this.game.image, episode);
  }

  /**
   * Gives the episode's rucksack another capacity; one undo step (shown in room `room`).
   * Throws a RangeError outside 1 to MAX_RUCKSACK.
   */
  setRucksack(episode: number, room: number, capacity: number): Edit | undefined {
    this.endStroke();
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_RUCKSACK)
      throw new RangeError(`a rucksack holds 1 to ${MAX_RUCKSACK}`);
    const before = this.rucksack(episode);
    if (before === capacity) return undefined;
    return this.commitEpisode({ episode, room, rucksack: { before, after: capacity } });
  }

  isRucksackEdited(episode: number): boolean {
    const capacity = this.rucksacks.get(episode);
    return capacity !== undefined && capacity !== readRucksack(this.game.image, episode);
  }

  /** The flags the episode's constructor sets, as edited (episode-flags.ts). */
  episodeFlags(episode: number): number {
    return this.flagWords.get(episode) ?? readEpisodeFlags(this.game.image, episode);
  }

  /** Sets the episode's flags (32 bits); one undo step (shown in room `room`). */
  setEpisodeFlags(episode: number, room: number, flags: number): Edit | undefined {
    this.endStroke();
    if (!Number.isInteger(flags) || flags < 0 || flags > 0xffffffff)
      throw new RangeError(`flags ${flags}`);
    const before = this.episodeFlags(episode);
    if (before === flags) return undefined;
    return this.commitEpisode({ episode, room, flags: { before, after: flags } });
  }

  isFlagsEdited(episode: number): boolean {
    const flags = this.flagWords.get(episode);
    return flags !== undefined && flags !== readEpisodeFlags(this.game.image, episode);
  }

  /** Which room the episode draws behind a room with a backdrop, as edited (backdrop.ts). */
  backdropRule(episode: number): BackdropRule | undefined {
    return this.backdropRules.get(episode) ?? readBackdropRule(this.game.image, episode);
  }

  /** Sets the episode's backdrop rule; one undo step (shown in room `room`). */
  setBackdropRule(episode: number, room: number, rule: BackdropRule): Edit | undefined {
    this.endStroke();
    const before = this.backdropRule(episode);
    if (before === undefined || before === rule) return undefined;
    return this.commitEpisode({ episode, room, backdrop: { before, after: rule } });
  }

  isBackdropEdited(episode: number): boolean {
    const rule = this.backdropRules.get(episode);
    return rule !== undefined && rule !== readBackdropRule(this.game.image, episode);
  }

  /** Whether the hero walks diagonally in the episode, as edited (episode-methods.ts). */
  diagonalMoves(episode: number): boolean {
    return this.diagonals.get(episode) ?? readDiagonalMoves(this.game.image, episode);
  }

  /** Lets the hero walk diagonally or not; one undo step (shown in room `room`). */
  setDiagonalMoves(episode: number, room: number, diagonal: boolean): Edit | undefined {
    this.endStroke();
    const before = this.diagonalMoves(episode);
    if (before === diagonal) return undefined;
    return this.commitEpisode({ episode, room, diagonal: { before, after: diagonal } });
  }

  isDiagonalEdited(episode: number): boolean {
    const diagonal = this.diagonals.get(episode);
    return diagonal !== undefined && diagonal !== readDiagonalMoves(this.game.image, episode);
  }

  /** Whether a room change to room 255 ends the episode, as edited (endings.ts). */
  endsAtRoom255(episode: number): boolean {
    return this.endings.get(episode) ?? endsAtRoom255(this.game.image, episode);
  }

  /** Lets room 255 end the episode or not; one undo step (shown in room `room`). */
  setRoom255Ending(episode: number, room: number, ends: boolean): Edit | undefined {
    this.endStroke();
    const before = this.endsAtRoom255(episode);
    if (before === ends) return undefined;
    return this.commitEpisode({ episode, room, ending: { before, after: ends } });
  }

  isEndingEdited(episode: number): boolean {
    const ends = this.endings.get(episode);
    return ends !== undefined && ends !== endsAtRoom255(this.game.image, episode);
  }

  /** Whether the episode's fires burn until put out, as edited (fires.ts; IV's always do). */
  firesLast(episode: number): boolean {
    return this.lastingFires.get(episode) ?? hasLastingFires(this.game.image, episode);
  }

  /**
   * Lets the episode's fires (Junior to III) burn until put out, by III's path, or burn out
   * and spread, by Junior's; one undo step (shown in room `room`).
   */
  setLastingFires(episode: number, room: number, lasting: boolean): Edit | undefined {
    this.endStroke();
    if (episode === 4) throw new RangeError("episode IV's fires have a path of their own");
    const before = this.firesLast(episode);
    if (before === lasting) return undefined;
    return this.commitEpisode({ episode, room, fires: { before, after: lasting } });
  }

  isFiresEdited(episode: number): boolean {
    const lasting = this.lastingFires.get(episode);
    return lasting !== undefined && lasting !== hasLastingFires(this.game.image, episode);
  }

  /** The episode's folder, high scores' file and saves' prefix, as edited (episode-names.ts). */
  names(episode: number): EpisodeNames {
    return this.episodeNames.get(episode) ?? readEpisodeNames(this.game.image, episode);
  }

  /** Why the episode cannot have these names, undefined if it can. */
  namesProblem(episode: number, names: EpisodeNames): string | undefined {
    return episodeNamesProblem(this.game.image, episode, names);
  }

  /**
   * Gives the episode other names for its folder, high scores and saves; one undo step
   * (shown in room `room`). Throws a RangeError for names the exe cannot hold.
   */
  setNames(episode: number, room: number, names: EpisodeNames): Edit | undefined {
    this.endStroke();
    const problem = this.namesProblem(episode, names);
    if (problem) throw new RangeError(problem);
    const before = this.names(episode);
    if (sameNames(before, names)) return undefined;
    return this.commitEpisode({ episode, room, names: { before, after: { ...names } } });
  }

  /** The episode's names back to the exe's; one undo step. */
  resetNames(episode: number, room: number): Edit | undefined {
    return this.setNames(episode, room, readEpisodeNames(this.game.image, episode));
  }

  /** The characters each name's slot holds. */
  namesMost(episode: number): Record<keyof EpisodeNames, number> {
    const slots = episodeNameSlots(this.game.image, episode);
    return {
      folder: slots.folder.most,
      highScores: slots.highScores.most,
      saves: slots.saves.most,
    };
  }

  isNamesEdited(episode: number): boolean {
    const names = this.episodeNames.get(episode);
    return names !== undefined && !sameNames(names, readEpisodeNames(this.game.image, episode));
  }

  /** The PCXBITMAP ids of the episode's panel and button pictures on the start screen. */
  startScreenPictures(episode: number): { panel: number; button: number } {
    return startScreenPictures(this.game.image, episode);
  }

  /** The episode's texts on the start screen as edited, undefined if not as the originals' are laid out. */
  startScreenText(episode: number, language: StartScreenLanguage): StartScreenText | undefined {
    const variants = this.textEntry(START_SCREEN_TEXTS[language], startScreenEntry(episode));
    return variants && parseStartScreen(variants);
  }

  /** Whether the episode's texts on the start screen differ from the base's. */
  isStartScreenTextEdited(episode: number, language: StartScreenLanguage): boolean {
    return (
      this.textState(START_SCREEN_TEXTS[language], startScreenEntry(episode))?.written === true
    );
  }

  /**
   * Writes the episode's button and panel texts on the start screen (entry 1000 +
   * episode of 9900 or 9901): one undo step (shown in room `room`), undefined if they stay
   * as they are. Lines are trimmed, empty description lines at the end left out. Throws a
   * RangeError for texts the start screen cannot show (startScreenProblem) or store.
   */
  setStartScreenText(
    episode: number,
    room: number,
    language: StartScreenLanguage,
    text: StartScreenText,
  ): Edit | undefined {
    const description = text.description.map((l) => l.trim());
    while (description.at(-1) === "") description.pop();
    const clean: StartScreenText = {
      ...text,
      title: text.title.trim(),
      subtitle: text.subtitle.trim(),
      button: text.button.trim(),
      description,
    };
    const problem = startScreenProblem(clean);
    if (problem) throw new RangeError(problem);
    const [resource, entry] = [START_SCREEN_TEXTS[language], startScreenEntry(episode)];
    return this.setText(episode, room, resource, entry, startScreenVariants(clean));
  }

  /** The episode's start screen texts back to the base's: one undo step, undefined if they are. */
  resetStartScreenText(
    episode: number,
    room: number,
    language: StartScreenLanguage,
  ): Edit | undefined {
    const [resource, entry] = [START_SCREEN_TEXTS[language], startScreenEntry(episode)];
    const base = this.textState(resource, entry)?.base;
    return base && this.setText(episode, room, resource, entry, base);
  }

  /** A picture back to the exe's: one undo step, undefined if it is. */
  resetPicture(episode: number, room: number, id: number): Edit | undefined {
    return this.setPicture(episode, room, id, this.basePicture(id).pixels);
  }

  /** A picture (PCXBITMAP id) as the exe has it; throws if it has none. */
  basePicture(id: number): Picture {
    let picture = this.basePictures.get(id);
    if (!picture) {
      // the mods' base kinds change no pictures: the pristine exe's are the base's
      picture = parsePcx(this.pristine.resource("PCXBITMAP", id).data);
      this.basePictures.set(id, picture);
    }
    return picture;
  }

  /** A picture as edited. */
  picture(id: number): Picture {
    return this.pictures.get(id) ?? this.basePicture(id);
  }

  isPictureEdited(id: number): boolean {
    const picture = this.pictures.get(id);
    return picture !== undefined && !samePixels(picture, this.basePicture(id));
  }

  /**
   * The colours a picture's pixels may have: its 16, an 8-bit one's (the start screen's
   * buttons) also BUTTON_BACKGROUND, the pink the game leaves out.
   */
  pictureColours(id: number): number {
    return this.picture(id).bits === 8 ? BUTTON_BACKGROUND + 1 : 16;
  }

  /**
   * Gives picture `id` other pixels (palette indices, row by row): one undo step (shown
   * in room `room` of the episode), undefined if they are the same. Throws a RangeError
   * for the wrong number of pixels or colours past pictureColours.
   */
  setPicture(episode: number, room: number, id: number, pixels: Uint8Array): Edit | undefined {
    this.endStroke();
    const old = this.picture(id);
    const problem = pixelsProblem(old, pixels);
    if (problem) throw new RangeError(problem);
    const most = this.pictureColours(id);
    if (pixels.some((p) => p >= most))
      throw new RangeError(`a picture's colours go from 0 to ${most - 1}`);
    const now = withPixels(old, pixels);
    if (samePixels(old, now)) return undefined;
    const step: Edit = {
      episode,
      room,
      layer: "base",
      changes: [],
      picture: { id, before: old, after: now },
    };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /** Picture `id` with the area `from` of room `room` (as drawn: 16 × 12 pixels a cell) put at `at`. */
  pictureFromRoom(
    episode: number,
    room: number,
    id: number,
    from: PixelArea,
    at: { x: number; y: number } = { x: 0, y: 0 },
  ): Edit | undefined {
    const picture = this.picture(id);
    const pixels = withArea(
      picture.pixels,
      picture.width,
      this.roomPixels(episode, room),
      SCREEN_WIDTH,
      from,
      at,
    );
    return this.setPicture(episode, room, id, pixels);
  }

  /** Picture `id` with the area filled with colour `colour` (see pictureColours). */
  fillPicture(
    episode: number,
    room: number,
    id: number,
    area: PixelArea,
    colour: number,
  ): Edit | undefined {
    const picture = this.picture(id);
    return this.setPicture(
      episode,
      room,
      id,
      withFill(picture.pixels, picture.width, area, colour),
    );
  }

  /**
   * Picture `id` from an RGBA image of its size (a PNG drawn elsewhere): each pixel the
   * nearest of its colours, a transparent one the buttons' background.
   */
  importPicture(
    episode: number,
    room: number,
    id: number,
    image: { width: number; height: number; data: Uint8Array | Uint8ClampedArray },
  ): Edit | undefined {
    const picture = this.picture(id);
    if (image.width !== picture.width || image.height !== picture.height)
      throw new RangeError(
        `the image is ${image.width} × ${image.height}, the picture ${picture.width} × ${picture.height}`,
      );
    const colours = this.pictureColours(id);
    const transparent = picture.bits === 8 ? BUTTON_BACKGROUND : undefined;
    const pixels = indexedPixels(image.data, picture.palette, colours, transparent);
    return this.setPicture(episode, room, id, pixels);
  }

  /** A room as drawn (palette indices, SCREEN_WIDTH × SCREEN_HEIGHT), its backdrop behind. */
  roomPixels(episode: number, id: number): Uint8Array {
    const room = this.room(episode, id);
    const { objects, classes } = this.game.episode(episode);
    return renderRoom(room, objects, classes, this.backdropOf(episode, room));
  }

  /** The room drawn behind a room of the episode (backdropRoom, by the edited rule). */
  backdropOf(episode: number, room: Room): Room | undefined {
    const classes = this.game.episode(episode).classes;
    const rule = this.backdropRule(episode);
    return backdropRoom(room, this.rooms(episode), { ...classes, backdropRule: rule });
  }

  /** Applies a change of the episode's settings as one undo step. */
  private commitEpisode(
    edit: Pick<
      Edit,
      | "episode"
      | "room"
      | "rucksack"
      | "flags"
      | "backdrop"
      | "diagonal"
      | "ending"
      | "fires"
      | "names"
    >,
  ): Edit {
    const step: Edit = { ...edit, layer: "base", changes: [] };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /** The name the game shows for a room, with the edited names. */
  roomName(episode: number, id: number): RoomName | undefined {
    const rooms = this.rooms(episode);
    const resource = roomNamesId(episode);
    if (!this.texts.has(resource)) return this.game.roomName(episode, id, rooms);
    const classes = this.game.episode(episode).classes;
    return roomName(this.textEntries(resource), episode, id, rooms, classes);
  }

  /** The room whose name entry names room `id`, undefined if the game shows no name. */
  nameRoom(episode: number, id: number): number | undefined {
    const room = nameRoom(id, this.rooms(episode), this.game.episode(episode).classes);
    return room < (NAMED_ROOMS[episode] ?? Infinity) ? room : undefined;
  }

  /**
   * Gives room `id` the name `name` (empty: none, the game shows "Szene <id>") in the
   * episode's style (roomNameText); rooms that show the name of a room below change
   * that room's name. One undo step. Throws a RangeError for names the game cannot
   * store or rooms without names.
   */
  setRoomName(episode: number, id: number, name: string): Edit | undefined {
    return this.setRoomText(episode, id, (old) =>
      name.trim() === "" ? undefined : roomNameText(name, episode, old),
    );
  }

  /**
   * Gives the name of room `id` the description `description` (lines joined by "\n",
   * empty: none), which the banner shows below the name (roomDescriptionText). One undo
   * step. Throws a RangeError for rooms without a name and texts the game cannot store.
   */
  setRoomDescription(episode: number, id: number, description: string): Edit | undefined {
    return this.setRoomText(episode, id, (old) => {
      if (old === undefined) throw new RangeError("the room has no name to describe");
      return roomDescriptionText(description, episode, old);
    });
  }

  /** Sets the name entry room `id` shows to what `text` makes of the old one. */
  private setRoomText(
    episode: number,
    id: number,
    text: (old: string | undefined) => string | undefined,
  ): Edit | undefined {
    this.endStroke();
    const named = this.nameRoom(episode, id);
    if (named === undefined)
      throw new RangeError(`rooms from ${NAMED_ROOMS[episode]} on have no name`);
    const resource = roomNamesId(episode);
    const before = this.textSource(resource);
    if (before === undefined) throw new RangeError("the exe has no room names");
    const entry = ROOM_NAME_ENTRY + named;
    const set = text(this.textEntries(resource)?.entries.get(entry)?.[0]);
    if (set !== undefined) {
      encodeCp437(set);
      if (roomTextLength(set) >= ROOM_TEXT_SIZE)
        throw new RangeError(`the game reads at most ${ROOM_TEXT_SIZE - 1} characters`);
    }
    const changed = withTextEntry(before, entry, set === undefined ? undefined : [set]);
    return this.writeText(episode, id, resource, changed);
  }

  /**
   * The rooms next to room id `id` on the grid (where walking off an edge leads, also
   * across floors and rows: id ± 1, ± 10) and their exits towards it.
   */
  gridNeighbours(episode: number, id: number): GridNeighbour[] {
    const rooms = this.rooms(episode);
    return DIRECTIONS.flatMap((direction) => {
      const room = rooms.find((r) => r.id === id + GRID_STEP[direction]);
      return room ? [{ direction, room: room.id, mode: exitMode(room, OPPOSITE[direction]) }] : [];
    });
  }

  /** Why room `id` cannot be added (RangeError messages of addRoom), undefined if it can. */
  roomIdProblem(episode: number, id: number): string | undefined {
    const rooms = this.rooms(episode);
    if (!Number.isInteger(id) || id < 1 || id > MAX_ROOM_ID)
      return `room ids go from 1 to ${MAX_ROOM_ID}`;
    if (this.hasRoom(episode, id)) return `room ${id} exists`;
    if (rooms.length >= MAX_ROOMS) return `an episode has at most ${MAX_ROOMS} rooms`;
    return undefined;
  }

  /**
   * The episode's walls for new rooms, most used first: the wall cells (WALL_CLASSES) on
   * the original rooms' outer ring, e.g. 0x0006 in Junior and I, 0x0026 in II, rock 0x0a4e
   * in IV; at most `count`.
   */
  wallCells(episode: number, count = 6): number[] {
    const { rooms, classes } = this.game.episode(episode);
    const counts = new Map<number, number>();
    for (const room of rooms) {
      for (const i of RING) {
        const cell = room.base[i] ?? 0;
        const id = classes.classes.get(cell & 0xff)?.id;
        if (id !== undefined && WALL_CLASSES.includes(id))
          counts.set(cell, (counts.get(cell) ?? 0) + 1);
      }
    }
    return [...counts]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, count)
      .map(([cell]) => cell);
  }

  /**
   * The cells for a new room's exits, the default first: the exit tile (closed until the
   * room's robots are gone) and the barriers (BARRIER_CLASS) the original rooms have on
   * their edges, most used first; barriers come first where the originals use no exit
   * tiles (episode III: the open barrier 0x0055, as at room 141's exit).
   */
  exitCells(episode: number): number[] {
    const { rooms, classes } = this.game.episode(episode);
    let exitTiles = 0;
    const barriers = new Map<number, number>();
    for (const room of rooms) {
      for (const i of RING) {
        const cell = room.base[i] ?? 0;
        if (cell === EXIT_CELL) exitTiles++;
        else if (classes.classes.get(cell & 0xff)?.id === BARRIER_CLASS)
          barriers.set(cell, (barriers.get(cell) ?? 0) + 1);
      }
    }
    const found = [...barriers].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c]) => c);
    return exitTiles > 0 || found.length === 0 ? [EXIT_CELL, ...found] : [...found, EXIT_CELL];
  }

  /**
   * What an interior with id `id` would be (see interiorCells); throws a RangeError if the
   * episode has no class 99 tile (Junior and I) or no room id - 100.
   */
  interiorOf(episode: number, id: number): Interior {
    const { classes } = this.game.episode(episode);
    if (!classes.typeOfClass.has(BACKDROP_CLASS)) {
      throw new RangeError("the episode has no tile that shows the room behind (class 99)");
    }
    const rooms = this.rooms(episode);
    const above = rooms.find((r) => r.id === id - 100);
    if (!above) throw new RangeError(`there is no room ${id - 100} to lead in from`);
    const passages = interiorPassages(above, classes);
    const room = {
      ...above,
      id,
      base: interiorFiller(classes),
      overlay: new Uint16Array(ROOM_CELLS),
      records: [],
    };
    return {
      above: above.id,
      backdrop: this.backdropOf(episode, room)?.id,
      doors: passages.filter((p) => p.kind === "door").length,
      stairs: passages.filter((p) => p.kind === "stairs").length,
    };
  }

  /**
   * Why new stairs down cannot go at `cell` of room id - 100 to lead into interior `id`
   * (interiorCells), undefined if they can.
   */
  interiorStairsProblem(episode: number, id: number, cell: number): string | undefined {
    const below = this.rooms(episode).find((r) => r.id === id - 100);
    if (!below) return `there is no room ${id - 100}`;
    if (!inRoom(cell) || cell < ROOM_WIDTH) return "stairs cannot go under the status line";
    if (BACKDROP_MARKS.includes(cell))
      return "(0, 1) and (39, 1) must stay class 99 in the interior";
    if (isLogicCell(below.base[cell]) || isLogicCell(below.overlay[cell]))
      return "the cell belongs to a logic record";
    if (!this.game.episode(episode).classes.typeOfClass.has(STAIRS_CLASS))
      return "the episode has no stairs";
    return undefined;
  }

  /**
   * The cells of a new interior `id`: class 99 everywhere, so the room the game draws
   * behind it shows (backdropRoom) and the hero cannot walk there; at each door into a
   * building in room id - 100 a door out at the same cell, walls beside it and two cells
   * of floor in the direction the hero walks on (doors move him two cells further, as in
   * the originals of episodes II and III); at each of its stairs down, stairs up with
   * floor around them, also at `stairs`, a cell where new stairs down go (addRoom).
   */
  interiorCells(
    episode: number,
    id: number,
    stairs?: number,
  ): { base: Uint16Array; overlay: Uint16Array } {
    this.interiorOf(episode, id);
    const { classes } = this.game.episode(episode);
    const above = this.room(episode, id - 100);
    const base = interiorFiller(classes);
    const overlay = new Uint16Array(ROOM_CELLS);
    const filler = base[0];
    const doorOut = classes.typeOfClass.get(DOOR_OUT_CLASS) ?? 0;
    const wall = this.wallCells(episode, 1).at(0) ?? filler;
    const added: InteriorPassage[] =
      stairs === undefined
        ? []
        : [{ kind: "stairs", cell: stairs, layer: "base", value: stairsDown(classes), dy: 0 }];
    const passages = [...interiorPassages(above, classes), ...added].filter(
      (p) => !BACKDROP_MARKS.includes(p.cell),
    );
    // the passages first: doors side by side keep each other
    for (const p of passages) {
      if (p.kind === "door") base[p.cell] = doorOut;
      else if (p.layer === "base") base[p.cell] = p.value | 0x100;
      else {
        base[p.cell] = 0;
        overlay[p.cell] = p.value | 0x100;
      }
    }
    const set = (x: number, y: number, value: number) => {
      const i = y * ROOM_WIDTH + x;
      if (x < 0 || x >= ROOM_WIDTH || y < 1 || y >= ROOM_HEIGHT) return;
      if (base[i] === filler && !BACKDROP_MARKS.includes(i)) base[i] = value;
    };
    for (const p of passages) {
      const [x, y] = [p.cell % ROOM_WIDTH, Math.floor(p.cell / ROOM_WIDTH)];
      if (p.kind === "door") {
        set(x - 1, y, wall);
        set(x + 1, y, wall);
        set(x, y + p.dy, 0);
        set(x, y + 2 * p.dy, 0);
      } else {
        for (const [dx, dy] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ] as const)
          set(x + dx, y + dy, 0);
      }
    }
    return { base, overlay };
  }

  /**
   * Adds room `id` to the episode: empty, walled (the cell `content.walls` all around with
   * five cells `content.exits` in the middle of each edge, like most rooms of Junior and I:
   * there exit tiles, see exitCells), an interior of room id - 100 (interiorCells; with
   * `interior.stairs` new stairs down at that cell of room id - 100, in the same step)
   * or a copy of room `content.copy` (cells, records and tags, the script too); with `openNeighbours`
   * the grid neighbours whose exits towards it are closed ("none") open them. One undo
   * step. Throws a RangeError if the id is taken or out of range, or the episode is full.
   */
  addRoom(
    episode: number,
    id: number,
    content: NewRoomContent = "empty",
    openNeighbours = false,
  ): Edit {
    this.endStroke();
    const problem = this.roomIdProblem(episode, id);
    if (problem) throw new RangeError(problem);
    const source =
      typeof content === "object" && "copy" in content
        ? this.room(episode, content.copy)
        : undefined;
    const stairs =
      typeof content === "object" && "interior" in content ? content.interior.stairs : undefined;
    if (stairs !== undefined) {
      const stairsProblem = this.interiorStairsProblem(episode, id, stairs);
      if (stairsProblem) throw new RangeError(stairsProblem);
    }
    const interior =
      content === "interior" || stairs !== undefined
        ? this.interiorCells(episode, id, stairs)
        : undefined;
    const base = interior?.base ?? new Uint16Array(ROOM_CELLS);
    if (typeof content === "object" && "walls" in content) {
      if (isLogicCell(content.walls)) throw new RangeError("walls cannot be logic cells");
      for (const i of RING) base[i] = content.walls;
      if (isLogicCell(content.exits)) throw new RangeError("exits cannot be logic cells");
      for (const i of EXIT_GAPS) base[i] = content.exits;
    }
    const room: Room = source
      ? {
          id,
          tags: source.tags.map((t) => ({ ...t, ...(t.data ? { data: t.data.slice() } : {}) })),
          base: source.base.slice(),
          overlay: source.overlay.slice(),
          records: source.records.map((r) => ({ ...r, data: r.data.slice() })),
          trailing: source.trailing.slice(),
        }
      : {
          id,
          tags: [],
          base,
          overlay: interior?.overlay ?? new Uint16Array(ROOM_CELLS),
          records: [],
          trailing: new Uint8Array(),
        };
    const step: Edit = { episode, room: id, layer: "base", changes: [], added: room };
    this.apply(step, after);
    const parts = [step];
    if (stairs !== undefined) {
      const below = this.room(episode, id - 100);
      const down: Edit = {
        episode,
        room: below.id,
        layer: "base",
        changes: [
          {
            index: stairs,
            before: below.base[stairs],
            after: stairsDown(this.game.episode(episode).classes),
          },
        ],
      };
      this.apply(down, after);
      parts.push(down);
    }
    for (const n of openNeighbours ? this.gridNeighbours(episode, id) : []) {
      if (n.mode !== "none") continue;
      const neighbour = this.room(episode, n.room);
      const tags = withExitMode(neighbour, OPPOSITE[n.direction], "neighbour").tags;
      const open: Edit = {
        episode,
        room: n.room,
        layer: "base",
        changes: [],
        tags: { before: neighbour.tags, after: tags },
      };
      this.apply(open, after);
      parts.push(open);
    }
    const edit = parts.length > 1 ? { ...step, parts } : step;
    this.push(edit);
    return edit;
  }

  /**
   * Removes room `id` from the episode; one undo step. Its name and whatever leads to it
   * stay. Throws a RangeError for room 1 (the title screen, its script runs throughout
   * the episode) and the room the episode starts in.
   */
  removeRoom(episode: number, id: number): Edit {
    this.endStroke();
    const room = this.room(episode, id);
    if (id === TITLE_ROOM) throw new RangeError("room 1 is the title screen");
    if (id === this.start(episode).room) {
      throw new RangeError(`the episode starts in room ${id}`);
    }
    const step: Edit = { episode, room: id, layer: "base", changes: [], removed: room };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /**
   * A free room id: the first after `near`, else the first one. Ids ending in 0 are left
   * out, like in the originals (see wrapsRow).
   */
  freeRoomId(episode: number, near = 0): number | undefined {
    const used = new Set(this.rooms(episode).map((r) => r.id));
    const ids = Array.from({ length: MAX_ROOM_ID }, (_, k) => k + 1).filter((k) => !wrapsRow(k));
    return ids.find((k) => k > near && !used.has(k)) ?? ids.find((k) => !used.has(k));
  }

  /** Changes since loading or the last save: of the mod, once there is one. */
  get dirty(): boolean {
    return this.undoStack.at(-1) !== (this.modded ? this.savedMod : this.savedExe);
  }

  canPaint(room: Room, layer: Layer, index: number, value: number): boolean {
    if (!inRoom(index)) return false;
    return !isLogicCell(room[layer][index] ?? 0) && !isLogicCell(value);
  }

  /** Whether a stroke is open (undo, saving and other edits end it). */
  get stroking(): boolean {
    return this.stroke !== undefined;
  }

  beginStroke(episode: number, room: number, layer: Layer): void {
    this.endStroke();
    this.stroke = { episode, room, layer, changes: [] };
  }

  /** Paints one cell in the current stroke; returns whether it changed. */
  paint(index: number, value: number): boolean {
    const stroke = this.stroke;
    if (!stroke) throw new Error("paint outside a stroke");
    const room = this.room(stroke.episode, stroke.room);
    if (!this.canPaint(room, stroke.layer, index, value)) return false;
    const before = room[stroke.layer][index] ?? 0;
    if (before === value) return false;
    this.writable(stroke.episode, stroke.room)[stroke.layer][index] = value;
    const earlier = stroke.changes.find((c) => c.index === index);
    if (earlier) earlier.after = value;
    else stroke.changes.push({ index, before, after: value });
    return true;
  }

  /**
   * Replaces every cell of `type` (any state) in the episode's rooms, both layers, with
   * `replacement` (0: empty), in one undo step that starts in room `shown` where it has
   * some: an own type only rooms hold is then free to give up (ownTypes), unless records
   * show it, which stay. Packages holding it (map cells and records) get the replacement
   * inside; with none they keep it. Undefined if nothing changes.
   */
  clearType(episode: number, shown: number, type: number, replacement = 0): Edit | undefined {
    this.endStroke();
    if (isLogicCell(type) || isLogicCell(replacement)) throw new RangeError("not a logic cell");
    if ((replacement & 0xff) === type) throw new RangeError("the same type");
    const packages = packageTypes(this.game.episode(episode).classes);
    const into = replacement & 0xff;
    // a package holding the type: the replacement inside
    const repacked = (cell: number) =>
      into && packages.has(cell & 0xff) && cell >> 8 === type ? (cell & 0xff) | (into << 8) : cell;
    const parts: Edit[] = [];
    for (const room of this.rooms(episode)) {
      for (const layer of ["base", "overlay"] as const) {
        const changes: CellChange[] = [];
        room[layer].forEach((cell, index) => {
          const now = (cell & 0xff) === type ? replacement : repacked(cell);
          if (now !== cell) changes.push({ index, before: cell, after: now });
        });
        if (changes.length > 0) parts.push({ episode, room: room.id, layer, changes });
      }
      const records = room.records.map((record) => {
        const offsets = recordCellOffsets(record.data[0]);
        const data = record.data.slice();
        for (const at of offsets) {
          const cell = repacked((data[at] ?? 0) | ((data[at + 1] ?? 0) << 8));
          data[at + 1] = cell >> 8;
        }
        return data.some((b, k) => b !== record.data[k]) ? { ...record, data } : record;
      });
      if (records.some((r, k) => r !== room.records[k])) {
        parts.push({
          episode,
          room: room.id,
          layer: "base",
          changes: [],
          records: { before: room.records, after: records },
        });
      }
    }
    const first = parts.find((p) => p.room === shown) ?? parts.at(0);
    if (!first) return undefined;
    const edit: Edit = { ...first, parts: [first, ...parts.filter((p) => p !== first)] };
    this.apply(edit, after);
    this.push(edit);
    return edit;
  }

  endStroke(): Edit | undefined {
    const stroke = this.stroke;
    this.stroke = undefined;
    if (!stroke || stroke.changes.length === 0) return undefined;
    this.undoStack.push(stroke);
    this.redoStack.length = 0;
    return stroke;
  }

  /** The cells of an area (cut to the room) with the records their logic cells use. */
  copyArea(episode: number, roomId: number, area: Area): Clip {
    const room = this.room(episode, roomId);
    const { x, y, w, h } = clipArea(area);
    const cells = areaCells({ x, y, w, h });
    const pick = (layer: Uint16Array) => Uint16Array.from(cells, (i) => layer[i] ?? 0);
    const base = pick(room.base);
    const overlay = pick(room.overlay);
    const slots = new Set([...base, ...overlay].filter(isLogicCell).map((c) => c >> 8));
    const records = room.records
      .filter((r) => slots.has(r.slot))
      .map((r) => ({ ...r, data: r.data.slice() }));
    return { episode, w, h, base, overlay, records, origin: { room: roomId, x, y } };
  }

  /** Empties an area in both layers (records of its logic cells go too); one undo step. */
  clearArea(episode: number, roomId: number, area: Area): Edit | undefined {
    const cells = areaCells(clipArea(area));
    return this.writeArea(
      episode,
      roomId,
      cells.map((index) => ({ index, base: 0, overlay: 0 })),
      [],
    );
  }

  /**
   * Puts a clip into a room with its top left cell at (x, y), both layers (cells outside
   * the room are dropped); its logic cells get new records in free slots, the records
   * of logic cells it covers go, positions in them within the clip move with it
   * (Clip.origin). One undo step. Throws a RangeError if the records and
   * overlay objects would not fit into the game's table (recordCapacity).
   */
  pasteArea(episode: number, roomId: number, x: number, y: number, clip: Clip): Edit | undefined {
    const writes: { index: number; base: number; overlay: number }[] = [];
    for (let row = 0; row < clip.h; row++) {
      for (let col = 0; col < clip.w; col++) {
        const [cx, cy] = [x + col, y + row];
        if (cx < 0 || cy < 0 || cx >= ROOM_WIDTH || cy >= ROOM_HEIGHT) continue;
        const k = row * clip.w + col;
        writes.push({
          index: cy * ROOM_WIDTH + cx,
          base: clip.base[k] ?? 0,
          overlay: clip.overlay[k] ?? 0,
        });
      }
    }
    const { origin } = clip;
    const records = origin
      ? clip.records.map((r) => ({
          ...r,
          data: movedRecord(r.data, { ...origin, w: clip.w, h: clip.h }, { room: roomId, x, y }),
        }))
      : clip.records;
    return this.writeArea(episode, roomId, writes, records);
  }

  /**
   * Writes cells of both layers as one undo step. Logic cells written refer to the slots
   * of `incoming` and get the records' copies in free slots; records only the overwritten
   * cells used are removed (records no cell refers to, e.g. actors, stay).
   */
  private writeArea(
    episode: number,
    roomId: number,
    writes: readonly { index: number; base: number; overlay: number }[],
    incoming: readonly LogicRecord[],
  ): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    const written = new Set(writes.map((w) => w.index));
    const remaining = new Set<number>();
    const covered = new Set<number>();
    for (const layer of [room.base, room.overlay]) {
      layer.forEach((cell, i) => {
        if (isLogicCell(cell)) (written.has(i) ? covered : remaining).add(cell >> 8);
      });
    }
    const records = room.records.filter((r) => remaining.has(r.slot) || !covered.has(r.slot));
    // the slots the written logic cells use, in the order they appear
    const wanted = new Set(
      writes
        .flatMap((w) => [w.base, w.overlay])
        .filter(isLogicCell)
        .map((c) => c >> 8),
    );
    const used = new Set(records.map((r) => r.slot));
    const free = Array.from({ length: MAX_RECORD_SLOTS }, (_, k) => k).filter((k) => !used.has(k));
    const slots = new Map<number, number>();
    const added = new Map<number, LogicRecord>();
    for (const slot of wanted) {
      const record = incoming.find((r) => r.slot === slot);
      // the same slot if it is free (pasting where the cells came from changes nothing)
      if (!record || free.length === 0) continue;
      const at = Math.max(0, free.indexOf(slot));
      const to = free[at];
      free.splice(at, 1);
      slots.set(slot, to);
      added.set(to, { ...record, slot: to, data: record.data.slice() });
    }
    // the room's order stays (an unchanged area is no edit): a new record in a slot an
    // overwritten one had takes its place, the others follow
    const kept = new Set(records);
    const inPlace = room.records.flatMap((r) => {
      if (kept.has(r)) return [r];
      const again = added.get(r.slot);
      added.delete(r.slot);
      return again ? [again] : [];
    });
    const appended = [...added.values()].sort((a, b) => a.slot - b.slot);
    records.splice(0, Infinity, ...inPlace, ...appended);
    // a logic cell without its record becomes an empty cell
    const remap = (cell: number) => {
      if (!isLogicCell(cell)) return cell;
      const slot = slots.get(cell >> 8);
      return slot === undefined ? 0 : LOGIC_CELL | (slot << 8);
    };
    const changes: CellChange[] = [];
    const overlay = room.overlay.slice();
    for (const w of writes) {
      for (const layer of ["base", "overlay"] as const) {
        const before = room[layer][w.index] ?? 0;
        const after = remap(w[layer]);
        if (layer === "overlay") overlay[w.index] = after;
        if (before !== after) changes.push({ index: w.index, before, after, layer });
      }
    }
    if (changes.length === 0 && sameRecords(records, room.records)) return undefined;
    if (recordCapacity({ ...room, overlay, records }) < 0) {
      throw new RangeError(
        `the game holds ${MAX_RECORD_SLOTS} records and overlay objects per room`,
      );
    }
    return this.commit({ episode, room: roomId, layer: "base", changes }, room, records);
  }

  /** Replaces the data of the record in `slot`. */
  setRecord(episode: number, roomId: number, slot: number, data: Uint8Array): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    const i = room.records.findIndex((r) => r.slot === slot);
    if (i < 0) return undefined;
    const old = room.records[i];
    if (data.length !== old.data.length) return undefined;
    if (old.data.every((b, k) => b === data[k])) return undefined;
    const records = room.records.with(i, { ...old, data: data.slice() });
    return this.commit({ episode, room: roomId, layer: "base", changes: [] }, room, records);
  }

  /**
   * Turns a cell into a logic cell with a new record of `type` that shows the former cell
   * (fields other than the cell are zero). Returns the slot, or undefined if the cell is a
   * logic cell already, the layer is the overlay (the game drops logic cells there, see
   * recordCapacity) or the room has no room for another record.
   */
  addRecord(
    episode: number,
    roomId: number,
    layer: Layer,
    index: number,
    type: number,
  ): number | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    if (!inRoom(index) || layer === "overlay") return undefined;
    const cell = room[layer][index];
    if (isLogicCell(cell) || recordCapacity(room) < 1) return undefined;
    const used = new Set(room.records.map((r) => r.slot));
    const slot = Array.from({ length: MAX_RECORD_SLOTS }, (_, k) => k).find((k) => !used.has(k));
    if (slot === undefined) return undefined;
    const data = new Uint8Array(10);
    data[0] = type;
    new DataView(data.buffer).setUint16(type === CELL_AT_4 ? 4 : 2, cell, true);
    const records = [...room.records, { slot, data }];
    const changes = [{ index, before: cell, after: LOGIC_CELL | (slot << 8) }];
    this.commit({ episode, room: roomId, layer, changes }, room, records);
    return slot;
  }

  /** Removes the record of a logic cell; the cell becomes the cell the record showed. */
  removeRecord(episode: number, roomId: number, layer: Layer, index: number): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    if (!inRoom(index)) return undefined;
    const cell = room[layer][index];
    if (!isLogicCell(cell)) return undefined;
    const record = room.records.find((r) => r.slot === cell >> 8);
    const shown = record ? shownCell(record) : 0;
    const stillUsed = [room.base, room.overlay].some((l) =>
      l.some((c, k) => c === cell && !(l === room[layer] && k === index)),
    );
    const records = stillUsed ? room.records : room.records.filter((r) => r !== record);
    const changes = [{ index, before: cell, after: shown }];
    return this.commit({ episode, room: roomId, layer, changes }, room, records);
  }

  /**
   * Gives the room the script `source` (empty: no script), compiled with the episode's
   * constants and checked against the game's keywords; one undo step. Throws a
   * ScriptError if it does not compile.
   */
  setScript(episode: number, roomId: number, source: string): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    if (source === roomScript(room)) return undefined;
    const options = {
      constants: this.game.scriptConstants(episode),
      keywords: this.game.scriptKeywords(),
    };
    return this.commitTags(episode, room, withRoomScript(room, source, options).tags);
  }

  /** Sets what the room's exits byte says for one direction; one undo step. */
  setExitMode(
    episode: number,
    roomId: number,
    direction: Direction,
    mode: ExitMode,
  ): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    if (exitMode(room, direction) === mode) return undefined;
    return this.commitTags(episode, room, withExitMode(room, direction, mode).tags);
  }

  /**
   * Changes the room's darkness, points for the first visit, music or flags (see
   * room-tags.ts); one undo step. Throws a RangeError for values the tags cannot hold.
   */
  setRoomSettings(
    episode: number,
    roomId: number,
    settings: Partial<RoomSettings>,
  ): Edit | undefined {
    this.endStroke();
    const room = this.room(episode, roomId);
    const old = roomSettings(room);
    const changed = (Object.keys(settings) as (keyof RoomSettings)[]).some(
      (key) => settings[key] !== undefined && settings[key] !== old[key],
    );
    if (!changed) return undefined;
    return this.commitTags(episode, room, withRoomSettings(room, settings).tags);
  }

  /** Gives a room new tags as one undo step. */
  private commitTags(episode: number, room: Room, tags: readonly RoomTag[]): Edit {
    const step: Edit = {
      episode,
      room: room.id,
      layer: "base",
      changes: [],
      tags: { before: room.tags, after: tags },
    };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  private push(step: Edit): void {
    this.undoStack.push(step);
    this.redoStack.length = 0;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Reverts the last stroke and returns it (to show where it happened). */
  undo(): Edit | undefined {
    this.endStroke();
    const edit = this.undoStack.pop();
    if (!edit) return undefined;
    this.apply(edit, before);
    this.redoStack.push(edit);
    return edit;
  }

  redo(): Edit | undefined {
    this.endStroke();
    const edit = this.redoStack.pop();
    if (!edit) return undefined;
    this.apply(edit, after);
    this.undoStack.push(edit);
    return edit;
  }

  /** The mod (see asMod), from now on what saving means. */
  saveMod(): Mod {
    const mod = this.asMod();
    this.savedMod = this.undoStack.at(-1);
    this.modded = true;
    return mod;
  }

  /**
   * After the editor was made from a mod (asMod) of the work kept in the browser
   * (App.restore): whether a mod was opened or saved then, and whether there were
   * unsaved changes.
   */
  restoreSaved(modded: boolean, dirty: boolean): void {
    this.modded = modded;
    this.savedExe = this.savedMod = dirty ? null : undefined;
  }

  /**
   * The mod: the loaded one's changes the editor does not edit, and the rooms and text
   * entries that differ from the base. A text entry written here replaces its copy.
   * Nothing counts as saved by it (that is saveMod).
   */
  asMod(): Mod {
    this.endStroke();
    const rooms = [...this.edited].flatMap(([episode, list]) =>
      roomChanges(episode, this.game.episode(episode).rooms, list),
    );
    const texts = [...this.texts].flatMap(([id, source]) =>
      textChanges(id, this.game.textSource(id) ?? "", source),
    );
    const written = new Set(texts.map((t) => `${t.resource} ${t.entry}`));
    const copyTexts = this.changes.copyTexts
      .map((c) => ({
        ...c,
        entries: c.entries.filter(([to]) => !written.has(`${c.resource} ${to}`)),
      }))
      .filter((c) => c.entries.length > 0);
    const dealer = [...this.dealers]
      .filter(([episode]) => this.isDealerEdited(episode))
      .map(([episode, { goods, most }]) => ({ episode, goods, most }));
    const start = [...this.starts]
      .filter(([episode]) => this.isStartEdited(episode))
      .map(([episode, at]) => ({ episode, ...at }));
    const rucksack = [...this.rucksacks]
      .filter(([episode]) => this.isRucksackEdited(episode))
      .map(([episode, capacity]) => ({ episode, capacity }));
    const flags = [...this.flagWords]
      .filter(([episode]) => this.isFlagsEdited(episode))
      .map(([episode, word]) => ({ episode, flags: word }));
    const backdrop = [...this.backdropRules]
      .filter(([episode]) => this.isBackdropEdited(episode))
      .map(([episode, rule]) => ({ episode, rule }));
    const moves = [...this.diagonals]
      .filter(([episode]) => this.isDiagonalEdited(episode))
      .map(([episode, diagonal]) => ({ episode, diagonal }));
    const ending = [...this.endings]
      .filter(([episode]) => this.isEndingEdited(episode))
      .map(([episode, room255]) => ({ episode, room255 }));
    const fires = [...this.lastingFires]
      .filter(([episode]) => this.isFiresEdited(episode))
      .map(([episode, lasting]) => ({ episode, lasting }));
    const pictures = [...this.pictures]
      .filter(([id]) => this.isPictureEdited(id))
      .map(([id, picture]) => ({ id, pcx: pcxBytes(picture) }));
    const names = [...this.episodeNames]
      .filter(([episode]) => this.isNamesEdited(episode))
      .map(([episode, given]) => ({ episode, ...given }));
    const mod: Mod = {
      ...this.mod,
      base: this.pristineHash,
      changes: {
        music: this.changes.music,
        tileTypes: tileTypeChanges(this.changes.copies),
        events: this.changes.events,
        code: this.changes.code,
        dealer,
        copyTexts,
        texts,
        rooms,
        start,
        rucksack,
        flags,
        backdrop,
        moves,
        ending,
        fires,
        pictures,
        names,
      },
    };
    checkMod(mod);
    return mod;
  }

  /** The loaded exe with every edited episode's scene and text replaced. */
  save(): Uint8Array {
    const exe = this.build();
    this.savedExe = this.undoStack.at(-1);
    return exe;
  }

  /**
   * The edited exe in which `episode` starts in room `room`, the hero at `at` (else at
   * the episode's start cell), to try the room out in the game; with `console` the
   * game's command console is on (withConsole).
   */
  testExe(
    episode: number,
    room: number,
    at?: { x: number; y: number },
    options: { console?: boolean } = {},
  ): Uint8Array {
    this.room(episode, room);
    const { x, y } = at ?? this.start(episode);
    const start: EpisodeStart = { room, x, y };
    const exe = withEpisodeStart(parsePe(this.build()), episode, start);
    return options.console ? withConsole(parsePe(exe)) : exe;
  }

  private build(): Uint8Array {
    this.endStroke();
    let exe = this.game.image.data;
    for (const [episode, rooms] of this.edited) {
      exe = new Game(exe).withScene(episode, rooms);
    }
    for (const [id, text] of this.texts) {
      if (text !== this.game.textSource(id)) exe = new Game(exe).withText(id, text);
    }
    for (const [id, picture] of this.pictures) {
      if (!this.isPictureEdited(id)) continue;
      const game = new Game(exe);
      exe = replaceResource(game.image, game.resource("PCXBITMAP", id), pcxBytes(picture));
    }
    return this.withSettings(exe);
  }

  /**
   * `exe` with the edited dealers, starts, rucksacks, flags, backdrop rules, moves,
   * endings and fires.
   */
  private withSettings(exe: Uint8Array): Uint8Array {
    for (const [episode, dealer] of this.dealers) {
      if (this.isDealerEdited(episode)) exe = withDealer(parsePe(exe), episode, dealer);
    }
    for (const [episode, start] of this.starts) {
      if (this.isStartEdited(episode)) exe = withEpisodeStart(parsePe(exe), episode, start);
    }
    for (const [episode, capacity] of this.rucksacks) {
      if (this.isRucksackEdited(episode)) exe = withRucksack(parsePe(exe), episode, capacity);
    }
    for (const [episode, flags] of this.flagWords) {
      if (this.isFlagsEdited(episode)) exe = withEpisodeFlags(parsePe(exe), episode, flags);
    }
    for (const [episode, rule] of this.backdropRules) {
      if (this.isBackdropEdited(episode)) exe = withBackdropRule(parsePe(exe), episode, rule);
    }
    for (const [episode, diagonal] of this.diagonals) {
      if (this.isDiagonalEdited(episode)) exe = withDiagonalMoves(parsePe(exe), episode, diagonal);
    }
    for (const [episode, ends] of this.endings) {
      if (this.isEndingEdited(episode)) exe = withRoom255Ending(parsePe(exe), episode, ends);
    }
    for (const [episode, lasting] of this.lastingFires) {
      if (this.isFiresEdited(episode)) exe = withLastingFires(parsePe(exe), episode, lasting);
    }
    for (const [episode, names] of this.episodeNames) {
      if (this.isNamesEdited(episode)) exe = withEpisodeNames(parsePe(exe), episode, names);
    }
    return exe;
  }

  /** An entry of a text resource as edited (its variants), undefined if it has none. */
  textEntry(id: number, entry: number): readonly string[] | undefined {
    return this.textEntries(id)?.entries.get(entry);
  }

  /**
   * The first note message (800–927) of an episode that has no text and that no note in
   * its rooms shows, undefined if there is none.
   */
  freeNoteMessage(episode: number): number | undefined {
    const texts = this.textEntries(textsId(episode))?.entries;
    const { classes } = this.game.episode(episode);
    const used = new Set(
      this.rooms(episode).flatMap((room) =>
        [...room.base, ...room.overlay].flatMap((cell) => {
          const data = cellData(cell, classes);
          return data?.kind === "note" ? [data.message] : [];
        }),
      ),
    );
    for (let message = FIRST_NOTE_MESSAGE; message <= LAST_NOTE_MESSAGE; message++) {
      if (!texts?.has(message) && !used.has(message)) return message;
    }
    return undefined;
  }

  /** The parsed entries of a text resource as edited, undefined if the exe has none. */
  textEntries(id: number): Texts | undefined {
    // the base's are parsed once (the source would be decoded on each call)
    const source = this.texts.get(id);
    if (source === undefined) return this.game.texts(id);
    let known = this.parsed.get(id);
    if (known?.source !== source) {
      known = { source, texts: parseTexts(source) };
      this.parsed.set(id, known);
    }
    return known.texts;
  }

  private apply(edit: Edit, value: (change: CellChange) => number): void {
    if (edit.parts) {
      for (const part of value === after ? edit.parts : edit.parts.toReversed()) {
        this.apply(part, value);
      }
      return;
    }
    if (edit.text) {
      this.texts.set(edit.text.id, value === before ? edit.text.before : edit.text.after);
      return;
    }
    if (edit.picture) {
      const { id, before: old, after: now } = edit.picture;
      this.pictures.set(id, value === before ? old : now);
      return;
    }
    if (edit.dealer) {
      this.dealers.set(edit.episode, value === before ? edit.dealer.before : edit.dealer.after);
      return;
    }
    if (edit.start) {
      this.starts.set(edit.episode, value === before ? edit.start.before : edit.start.after);
      return;
    }
    if (edit.base) {
      const { base } = edit;
      this.changes = value === before ? base.before : base.after;
      this.base = this.baseWith(this.changes);
      this.texts.clear();
      for (const [id, text] of value === before ? base.texts.before : base.texts.after)
        this.texts.set(id, text);
      return;
    }
    if (edit.rucksack) {
      const { before: old, after: now } = edit.rucksack;
      this.rucksacks.set(edit.episode, value === before ? old : now);
      return;
    }
    if (edit.flags) {
      this.flagWords.set(edit.episode, value === before ? edit.flags.before : edit.flags.after);
      return;
    }
    if (edit.diagonal) {
      const { before: old, after: now } = edit.diagonal;
      this.diagonals.set(edit.episode, value === before ? old : now);
      return;
    }
    if (edit.ending) {
      const { before: old, after: now } = edit.ending;
      this.endings.set(edit.episode, value === before ? old : now);
      return;
    }
    if (edit.fires) {
      const { before: old, after: now } = edit.fires;
      this.lastingFires.set(edit.episode, value === before ? old : now);
      return;
    }
    if (edit.names) {
      const { before: old, after: now } = edit.names;
      this.episodeNames.set(edit.episode, value === before ? old : now);
      return;
    }
    if (edit.backdrop) {
      const { before: old, after: now } = edit.backdrop;
      this.backdropRules.set(edit.episode, value === before ? old : now);
      return;
    }
    const present = value === after ? edit.added : edit.removed;
    if (edit.added || edit.removed) {
      const rooms = this.writableList(edit.episode).filter((r) => r.id !== edit.room);
      // not owned by that: a room removed untouched is the base's, copied when written
      if (present) rooms.push(present);
      this.edited.set(
        edit.episode,
        rooms.sort((a, b) => a.id - b.id),
      );
      return;
    }
    const room = this.writable(edit.episode, edit.room);
    for (const change of edit.changes) {
      room[change.layer ?? edit.layer][change.index] = value(change);
    }
    if (edit.records) {
      room.records = [...(value === before ? edit.records.before : edit.records.after)];
    }
    if (edit.tags) room.tags = [...(value === before ? edit.tags.before : edit.tags.after)];
  }

  /** Applies a record edit as one undo step. */
  private commit(edit: Edit, room: Room, records: readonly LogicRecord[]): Edit {
    this.endStroke();
    const step = { ...edit, records: { before: room.records, after: records } };
    this.apply(step, after);
    this.push(step);
    return step;
  }

  /** The room in the loaded exe, undefined for added rooms. */
  private original(episode: number, id: number): Room | undefined {
    return this.game.episode(episode).rooms.find((r) => r.id === id);
  }

  /** The episode's rooms as an editable list (made on first use). */
  private writableList(episode: number): Room[] {
    let rooms = this.edited.get(episode);
    if (!rooms) {
      rooms = [...this.game.episode(episode).rooms];
      this.edited.set(episode, rooms);
    }
    return rooms;
  }

  /** The room as an editable copy (made on first use). */
  private writable(episode: number, id: number): Room {
    const rooms = this.writableList(episode);
    const i = rooms.findIndex((r) => r.id === id);
    if (i < 0) throw new Error(`episode ${episode} has no room ${id}`);
    const room = rooms[i];
    if (this.owned.has(room)) return room;
    const copy = {
      ...room,
      base: room.base.slice(),
      overlay: room.overlay.slice(),
      records: [...room.records],
      tags: [...room.tags],
    };
    this.owned.add(copy);
    rooms[i] = copy;
    return copy;
  }
}

const before = (change: CellChange) => change.before;
const after = (change: CellChange) => change.after;

/**
 * How many more records fit into the room in the game: on loading it the game turns
 * every overlay object into a record of its own on the base cell (0x4327c4; a logic
 * cell in the overlay is dropped), in a table of MAX_RECORD_SLOTS entries.
 */
export function recordCapacity(room: Room): number {
  const objects = room.overlay.reduce((n, cell) => n + Number(cell !== 0), 0);
  return MAX_RECORD_SLOTS - room.records.length - objects;
}

/**
 * Whether a room id ends in 0. Walking off an edge adds ±1 or ±10 to the id, rows or not:
 * west of room 50 is room 49, at the end of the row above (tried in the game), and east
 * of 49 is 50. No original room id ends in 0 (but for episode II's 600, which no grid
 * exit reaches), so rows never connect at their ends.
 */
export function wrapsRow(id: number): boolean {
  return id % 10 === 0;
}

/** An area cut to the room (empty if it lies outside). */
export function clipArea(area: Area): Area {
  const x = Math.max(0, area.x);
  const y = Math.max(0, area.y);
  const w = Math.max(0, Math.min(ROOM_WIDTH, area.x + area.w) - x);
  const h = Math.max(0, Math.min(ROOM_HEIGHT, area.y + area.h) - y);
  return { x, y, w, h };
}

/** The cell indices of an area inside the room, row by row. */
export function areaCells(area: Area): number[] {
  const cells: number[] = [];
  for (let y = area.y; y < area.y + area.h; y++) {
    for (let x = area.x; x < area.x + area.w; x++) cells.push(y * ROOM_WIDTH + x);
  }
  return cells;
}

/** The area spanned by two cells (both included). */
export function areaBetween(a: number, b: number): Area {
  const [ax, ay] = [a % ROOM_WIDTH, Math.floor(a / ROOM_WIDTH)];
  const [bx, by] = [b % ROOM_WIDTH, Math.floor(b / ROOM_WIDTH)];
  const [x, y] = [Math.min(ax, bx), Math.min(ay, by)];
  return { x, y, w: Math.abs(ax - bx) + 1, h: Math.abs(ay - by) + 1 };
}

/**
 * The cells a fill starting at `index` changes: the cell and its neighbours (up, down,
 * left, right) of the same value in that layer, within `within` if given. Logic cells are
 * never filled.
 */
export function fillRegion(room: Room, layer: Layer, index: number, within?: Area): number[] {
  const cells = room[layer];
  if (!inRoom(index) || isLogicCell(cells[index])) return [];
  const value = cells[index];
  const inside = (i: number) => {
    if (!within) return true;
    const [x, y] = [i % ROOM_WIDTH, Math.floor(i / ROOM_WIDTH)];
    return x >= within.x && x < within.x + within.w && y >= within.y && y < within.y + within.h;
  };
  if (!inside(index)) return [];
  const seen = new Set([index]);
  const todo = [index];
  for (let i = todo.pop(); i !== undefined; i = todo.pop()) {
    const x = i % ROOM_WIDTH;
    const next = [
      i - ROOM_WIDTH,
      i + ROOM_WIDTH,
      x > 0 ? i - 1 : -1,
      x < ROOM_WIDTH - 1 ? i + 1 : -1,
    ];
    for (const n of next) {
      if (n < 0 || n >= ROOM_CELLS || seen.has(n) || cells[n] !== value || !inside(n)) continue;
      seen.add(n);
      todo.push(n);
    }
  }
  return [...seen].sort((a, b) => a - b);
}

/** The cell a record shows (what its logic cell looks like). */
export const shownCell = recordCell;

function sameStart(a: EpisodeStart, b: EpisodeStart): boolean {
  return a.room === b.room && a.x === b.x && a.y === b.y;
}

function sameRecords(a: readonly LogicRecord[], b: readonly LogicRecord[]): boolean {
  return (
    a.length === b.length &&
    a.every((r, i) => r.slot === b[i]?.slot && r.data.every((v, k) => v === b[i]?.data[k]))
  );
}

function sameTags(a: readonly RoomTag[], b: readonly RoomTag[]): boolean {
  return (
    a.length === b.length &&
    a.every((t, i) => {
      const u = b[i];
      if (u.kind !== t.kind || u.value !== t.value) return false;
      return (
        (t.data ?? []).length === (u.data ?? []).length &&
        (t.data ?? []).every((v, k) => v === u.data?.[k])
      );
    })
  );
}

function sameCells(a: Uint16Array, b: Uint16Array): boolean {
  return a.every((v, i) => v === b[i]);
}

/**
 * The distinct cell values of a layer over all rooms of an episode, logic cells excluded;
 * the base layer adds the cells its logic records hold (recordCellOffsets), e.g. what a
 * teleporter shows, which may lie nowhere else.
 */
export function tilesOf(rooms: readonly Room[], layer: Layer): number[] {
  const values = new Set<number>([0]);
  for (const room of rooms) {
    for (const cell of room[layer]) if (!isLogicCell(cell)) values.add(cell);
    if (layer !== "base") continue;
    for (const { data } of room.records) {
      for (const at of recordCellOffsets(data[0])) {
        const cell = data[at] | (data[at + 1] << 8);
        if (!isLogicCell(cell)) values.add(cell);
      }
    }
  }
  return [...values].sort(byTile);
}

/**
 * The cells an episode's rooms place while the game runs, which may lie nowhere else:
 * those of the scripts' SetObj calls (scriptPlacedObjects; episode I's stairs down to 126
 * in room 26) and the stairs of circuit nodes (roomCircuitStairs).
 */
export function placedTiles(
  rooms: readonly Room[],
  constants: ReadonlyMap<string, number>,
  classes: EpisodeClasses,
): number[] {
  const values = new Set<number>();
  for (const room of rooms) {
    for (const cell of scriptPlacedObjects(roomScript(room), constants))
      if (!isLogicCell(cell)) values.add(cell);
    for (const { kind } of roomCircuitStairs(room, new Set()))
      values.add(stairsDown(classes) | (kind === "stairs up" ? 0x100 : 0));
  }
  return [...values].sort(byTile);
}

/** Tiles by type, then state. */
const byTile = (a: number, b: number) => (a & 0xff) - (b & 0xff) || a - b;

const sameNames = (a: EpisodeNames, b: EpisodeNames) =>
  a.folder === b.folder && a.highScores === b.highScores && a.saves === b.saves;
