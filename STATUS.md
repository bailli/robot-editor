# Project status

Where the reverse engineering of `GameOfRobot.exe` and the level editor stand: what is
decoded and verified, what the editor supports, what is still open and where to pick it up.
Setup and commands are in the [README](README.md). Last updated: 2026-11-08.

## Goal and approach

A cross-platform level editor for _The Game of Robot_ (TOM Productions, Windows version
2018; episodes Junior, I, II, III, IV, numbered 0–4 in code). The game data is decoded from
the exe itself; findings are checked three ways where possible:

1. **Data:** invariants over all episodes (e.g. every exit cell has a matching one in the
   neighbouring room, scenes re-encode byte for byte).
2. **Code:** the game's own routines, read with `objdump -d -M intel` (addresses below are
   virtual addresses in the exe; `.text` file offset = address − 0x400000).
3. **The real game:** screenshots (`pnpm robot shots`: natively with the Linux wrapper
   since 2026-11-06, under Wine with `tools/wine/harness.py` before and with
   `ROBOT_WINE=1`), compared pixel by pixel with our renderer. The harness runs the game silently and can
   press keys before the screenshot (`--keys`), e.g. to walk the hero somewhere. The
   **driver** (`packages/tools/src/driver.ts`, see "Input, time and the driver") runs the
   game step by step on virtual time instead and reads its memory: where the hero is,
   in which room, the score.

What the game itself says helps too: its help texts (text 995 in each episode: controls,
the rucksack) and the official info booklets (see Resources in the README) with hints
for episodes I–IV.

## Working conventions

- **pnpm only**, never npm. Node ≥ 22.18 runs the TypeScript sources directly.
- **TypeScript: erasable syntax only** (no enums, no parameter properties, no namespaces),
  `.ts` extensions in imports, strict settings; `noUncheckedIndexedAccess` is deliberately
  off (so typescript-eslint flags `?? 0` after array indexing as unnecessary).
- **Lint/format:** ESLint (typescript-eslint strict + stylistic, type-checked), Prettier with
  the trivago import sort plugin. `pnpm check` runs typecheck, lint, format check and tests;
  it must pass before committing.
- **Tests:** Vitest. `formats` and `tools` run in Node; `editor` runs in headless Chromium
  (browser mode via Playwright, desktop viewport 1500×900). Outputs are pinned by Vitest
  snapshots in `packages/formats/test/__snapshots__/` (small values readable, large ones as
  sha256); `pnpm snapshots` re-records them, and the diff must be reviewed. Almost all
  tests need `reference/GameOfRobot.exe`; the few that don't are listed in
  `pnpm test:without-game` (add new data-free test files there), which is what CI runs.
  `pnpm test:game` runs the tests that start the real game through the driver (opt-in:
  they need the native wrapper, `pnpm wrapper`; well under a second per start).
  `pnpm test:game:wine` runs them under Wine (Xvfb, the proxy DLL; about 4 s per test),
  `pnpm test:game:cross` compares the two (see "Native Linux wrapper"); before
  2026-11-06 `pnpm test:game` meant Wine (the "verified under Wine" notes below).
  `ROBOT_WINE=1` selects Wine for the driver, `robot shots`, `robot play` and the
  editor's "Test in game". Wrapper test runs never show a window or play sound on the
  desktop: `SDL_VIDEODRIVER=dummy`, or `x11` with a private Xvfb (SDL falls back to the
  desktop's Wayland otherwise), and `SDL_AUDIODRIVER=dummy`.
- **Git:** commit freely; subject within ~72 characters, a short body when more
  needs saying (not a longer subject), **no attribution footer**; linear history
  (`merge.ff=only`, rebase on pull), never merge commits. Identity: bailli. **Never push**: only the user pushes to `origin` (GitHub).
- **CI:** `.github/workflows/ci.yml` (typecheck, lint, format, `test:without-game`, editor
  build, `harness.py` compiled; the proxy DLL only locally, since 2026-11-07) deploys `packages/editor/dist` to GitHub Pages from `main`.
- **No game data in the repository:** `reference/` (the installer and exe), `resources/`,
  `shots/`, `.wine/`, `renders/` etc. are ignored. Snapshots store hashes, not content.
- **Wine:** the project prefix `.wine/` is sandboxed (no links into `$HOME`, no `Z:`).
  Don't run the game in other prefixes. Sound is off for screenshots (audio drivers
  disabled per run); `harness.py play` keeps it on unless `--mute`.

## Repository map

| Path                    | Content                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `packages/formats/src`  | `@robot/formats`: all decoders/encoders, no dependencies, Node and browser                         |
| `packages/editor`       | `@robot/editor`: the browser editor (Vite, static build; CodeMirror 6 for the script source)       |
| `packages/tools/src`    | `@robot/tools`: CLI `pnpm robot …` (render, compare, eval, patch, shots, script, start, play, mod) |
| `tools/wine/harness.py` | the only Python: drives the real game under Wine/Xvfb/xdotool; `serve` runs it for the driver      |
| `tools/wine/proxy`      | C: proxy `ddraw.dll` for the driver and the command console (mingw-w64, `pnpm proxy`)              |
| `tools/linux`           | C: the native Linux wrapper, the exe without Wine (`gcc -m32`, SDL2, `pnpm wrapper`)               |
| `shots.json`            | per reference screenshot: hash, palette offset, cells where our render still differs               |

Files in `packages/formats/src`:

| File                         | What it covers                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `pe.ts`, `resources.ts`      | PE headers, resource tree; replacing a resource in place or growing it at the end of `.rsrc`    |
| `crunched.ts`, `cp437.ts`    | CRUNCHED text compression (decoder and encoder), CP437                                          |
| `texts.ts`                   | text resources: tile descriptions, messages, object names; setting an entry                     |
| `scene-crypt.ts`, `scene.ts` | SCENE encryption, the SCNV3 room format (reader and writer), `resolveCell`                      |
| `omf.ts`, `shapes.ts`        | SHAPES resources (16-bit OMF objects: reader and writer), shape tables and frames               |
| `palette.ts`                 | the 16-colour palettes per episode                                                              |
| `classes.ts`                 | object classes per tile type (vtables), frame/describe methods, underlays, patterns, font       |
| `render.ts`                  | drawing cells and rooms like the game                                                           |
| `exits.ts`                   | room connections: exits, scripts, doors, stairs, oracles, teleporters, actors                   |
| `walkable.ts`                | where the hero can walk: each cell walks, blocks or depends (`heroSteps`)                       |
| `describe.ts`                | the description the game shows for a cell                                                       |
| `room-names.ts`              | the name the game shows for a room; a name's text in the episode's style                        |
| `room-tags.ts`               | a room's darkness, points for the first visit, music and episode III flags; changing them       |
| `music.ts`                   | MUSIC resources: instruments and pieces; copying pieces into another episode's                  |
| `start.ts`                   | the room and cell an episode starts in, the rucksack's capacity, and patching them              |
| `episode-flags.ts`           | the flags each episode's constructor sets (oracles that vanish, …), and patching them           |
| `episode-names.ts`           | the episode's folder, high scores' file and saves' prefix (vtable +0x78 … +0x84), in place      |
| `episode-methods.ts`         | rules by the episode vtable's methods: the backdrop room (mod 100, − 100), diagonal moves       |
| `endings.ts`                 | which episodes room 255 ends (episode I's check made a mask), and patching it                   |
| `fires.ts`                   | which episodes' fires burn until put out (the fire task's III check made a mask), and patching  |
| `pictures.ts`                | PCXBITMAP pictures (PCX, 4 or 8 bits): reader and writer, areas, fills, images to its palette   |
| `start-screen.ts`            | the start screen: an episode's button and panel texts (9900/9901) and its two pictures          |
| `console.ts`                 | the game's command console always on (two bytes), for "Test in game"; its objects' names        |
| `script.ts`                  | compiled room scripts: reader, disassembler, compiler, the game's keywords and constants        |
| `script-docs.ts`             | what the script functions and variables do, how scripts and events run                          |
| `script-handlers.ts`         | a script's handlers from its source: their events, whether they return or run on                |
| `records.ts`                 | what logic records do                                                                           |
| `circuits.ts`                | logic circuits: the game's trace and evaluation, what each node gets, problems                  |
| `events.ts`                  | the episodes' event tables: first takes and events, their points (`Enigma`); patching them      |
| `dealer.ts`                  | the dealer's goods per episode: classes, prices, how many shown; patching them                  |
| `mod.ts`, `sha256.ts`        | mods: keyed changes to the pristine exe, their JSON file, compiled to a patch and applied       |
| `kits.ts`                    | kits: an episode's feature (oracles, circuits, fire) planned into another: types, texts, events |
| `hero-states.ts`             | the hero's states: classes that set them, status-line icons, frames; patching                   |
| `actors.ts`                  | where moving actors come from (map cells, hatcheries, bombs, scorpion sand, records, scripts)   |
| `game.ts`                    | `Game`: loads an exe, episodes lazily, saves scenes, texts, tile types from other episodes      |

## What is decoded and verified

### Resources and texts

- **PE resources** are read straight from the exe (7-Zip extraction is only an optional
  comparison). Resource ids per episode E (0–4): `1E02` shapes, `1E04` scene, `1E05` music,
  `1E06` sound table, `1E10` German texts, `1E11` English texts (Junior and I only);
  `9900`/`9901` episode list.
- **Text language:** the episode constructor (0x43b317) loads `1E10` and `1E11` into
  episode +0x18 and +0x1c; without `1E11` both hold the German texts. Lookups pick the
  table by the index at 0x4c5d84 (e.g. 0x408e22); 20 reads, no direct write found, so
  where the language is set is open.
- **CRUNCHED** texts decode completely (all 15) and are encoded again (`crunch`): the 90
  most frequent characters in the table (the originals' order of equally frequent ones is
  not reproduced, the code lengths and sizes are). The game reads bytes until the
  resource ends and decodes a symbol only while more than 8 bits are left (0x4314b0), so
  the originals lose their last line feed or letters; `crunch` adds line feeds at the end
  so nothing of the text is lost. The text loader (0x438710) ignores the size, allocates
  size + 8 × entries and indexes every line starting with digits and a colon (0x431300,
  `countEntries`; equal to the header's count in all 13 texts, the sound tables are read
  elsewhere); lookups are linear (0x438850), so the order of entries does not matter.
  **Verified under Wine:** a re-encoded episode I text with a new room name entry shows
  that name in the banner and the screenshot's name.
- **Texts** (`1E10`): numbered entries `N:k` with `|`-separated variants ending in `;`;
  headers without text share the next text. The game's fetch (0x438850) ends an entry at
  the first `;`, also within a line (III's 1320 entries 120 and 1180 go on after one; the
  rest is never shown, `parseTexts` drops it too). Entries 0–127 describe tile type N, higher
  numbers are messages (`Message(id, …)`); 510 is "no description". `displayText` removes
  colour codes (`²x`) and the wrapping of the game's message boxes (a backslash breaks a
  line, also without a line feed after it); `_` is a hard space.
  **Tiles in texts** (`textPieces`, drawn by 0x42a56b): `@` + 1–4 hex digits is a tile
  (type | state << 8, e.g. "bei der Bank @14") drawn as a cell, two characters wide;
  `*0`/`*1`/`*2` after it draw it three times enlarged, one 12-pixel slice per line;
  `@@` is `@`; `@~` + up to 8 hex digits is a game object filled in by the code. Menu
  texts also use letters (`@S`, `@M`, `@T`, …; not traced). The editor draws the tiles in
  the hover line and the tile text, tooltips name them (`[Sickle]`).
- **Room names** (`room-names.ts`, 0x43c0b0): text entry 1000 + id (episode vtable
  +0x44); episode III keeps them in its own resource `1320` (name, then a description,
  marked by a leading `!`), as its diary pages and the texts of first takes and events
  (1800 + n: vtable +0x38 is 0x40b310 there, 0x409d80 elsewhere; `eventTextsId`). A
  room from 100 on whose base cell (0, 1) has class 99 (tile 0x54) shows the name of
  room id − 100 (caves, cellars). The text is cut to one line
  (0x43bfd0: underlines dropped, an empty line ends it; 0x438850 fetches texts without
  line breaks and with `_` as a hard space). Rooms without a name show "Szene <id>"
  (rooms 1 and 99, episode II's 600s, a few others). The game shows the whole text in
  the banner on entering a room (0x406560; seen under
  Wine for episode I room 42, underlines included) and names
  its own screenshots after the name (`R1-043-DER START.png`). Styles: episode I
  underlines (`DER START\` + a line of `═`), Junior and II frame with stars
  (`*** Die Festung ***`), III and IV write plainly; `roomNameText` writes new names so.
- **Room descriptions** (`splitRoomText`, `roomDescriptionText`): the text after the
  name. Two forms: a leading `!` (40 rooms of episode III) puts the description after
  the first backslash, and the banner (0x4063d0, message box flag 0x200) shows the name
  in the box's title bar; otherwise an empty line ends the name and the rest follows it
  inside the box (episode I's 27 "RING-PLATZ" and 74, episode III's 43, 48, 66, 76).
  `\` breaks lines, the game wraps the rest; it fetches at most 999 characters
  (0x438850, the banner's 1000-byte buffer). New descriptions take episode III's `!`
  form there and the empty line elsewhere. Our wrapping (78 columns) never
  leaves a line starting with digits and a colon (the text writer refuses those): no break
  before such a word, a space before a paragraph that starts with one. **Verified under Wine:** a new description
  for episode I room 43 (empty line, two paragraphs) and III room 41 (`!`, name in the
  title bar) show in the banner as written, wrapped anew.
- **MUSIC** (`1E05`, `music.ts`): songs and sound effects alike (26, 48, 72, 55, 64
  pieces), played on an OPL2 (AdLib) emulation (3579545 Hz, 0x444870) through
  DirectSound. The constructor loads it into episode +0x1d0 (0x4447d0: word 0 must be
  0x8001, the rest of the 0x1a-byte header, a name like "ROBOT1", is ignored) and
  parses the block from 0x1a (0x444490; offsets from there): "MUC1", u32 +4 offset and
  u16 +8 number of the instruments (32 bytes: an 8-byte name, the two FM operators;
  copied as they are), u32 +0x10 offset and u16 +0x14 number of the pieces (86 bytes:
  8-byte CP437 name, u32 data offset, u32 length, a u16, 16 channel slots of 4
  bytes from +0x14 (bit 0 of byte 0 plays the channel, byte 2 its instrument's index),
  u16 at +0x54; the two u16 are timing, not traced), then the data. Each piece's data is a **MIDI track** (varlen deltas,
  running status, notes, controllers, pitch bend, tempo meta; dispatch 0x443d30, jump
  table 0x4440f8): program changes do nothing, so instruments come from the slots
  alone. Channel 15 is the PC speaker's part (0x443dd7: played only in that mode,
  reading just the slot's instrument's transpose); episode I's pieces name instrument
  84 there, past its 43. In all five the tables and data follow each other without
  gaps, in table order (I has 5 more bytes at the end). Pieces are sorted by name, but
  found by a linear search (0x444820, number from 1). Every room's music names a piece
  of its episode, but for `HUMBA`. **Copying a piece** (`withMusicPieces`,
  `Game.withMusicPieces`, mod kind `music`): appended with its data, its slots pointed
  at the target's instruments (one equal byte for byte is shared, others appended), so
  the numbers of the pieces there stay; at most 127 pieces (a sound keeps the number in
  7 bits), 256 instruments. **Verified under Wine** (`pnpm test:game`): II's ORACLE
  copied into IV is the game's 65th piece there, its channels on instruments of the
  same names as in II, and a copied event's entry holds `0x80 | 65`; played by hand
  with sound, the oracle's sound plays in IV (the game tests run without audio).
- **Sound tables** (`1E06`): `N:SOUND ;note`; the notes name objects by tile type
  (`21:QFANFARE ;O_KEY`) → `game.objectNames(e)`. Only items have names. The game reads
  them line by line by number (0x4389b0: `;` ends the line, the number before `:` must
  be positive and is not checked against the table's length; the order does not
  matter): the sound (a MUSIC piece of the episode; a leading `!` sets bit 7) goes into
  event table entry N +8 (see events): the piece's number from 1 in the MUSIC list, bit 7
  for `!` (**verified under Wine** with the driver: IV's 133 `!PUTOUTFI`, and a line 197
  a mod adds). Every name is a piece of its episode's MUSIC
  (IV: one odd line).
- **Where resources come from** (opener 0x430d20, used by all resource reads; read from
  the code, not tried in the game): first a loose file, then the exe, then
  `WorldOfRobot.DLL`. Loose files only for CRUNCHED texts: if the registry value
  `RessourcePath` (HKCU `Software\TOM-Productions\Robot`) is set, `1E10`/`1E11` are read
  from `<path>\ITEM<E>GEN.CRN`/`ITEM<E>E.CRN` (E = `J` for Junior, else the digit),
  `1320` from `DIARY3GEN.CRN`, `9900`/`9901` from `INTROGEN.CRN`/`INTROE.CRN`. The
  first file found asks once (message box, texts 0x9c4c/0x9c4d, flag 0x4821dc: 2 ask,
  1 yes, 0 no). The DLL (0x405960) is only loaded when the exe has no `SHAPES` 1001
  (the shipped exe has it, so system info says "embedded"); it must export
  `R32Version` returning exactly 0x132 and `R32DateTime`, and serves only resources the
  exe lacks (handle 0x4c5d78, after the exe's 0x4c5d74).
- **The start screen** (`start-screen.ts`, the game's first window, where an episode is
  picked): a button per episode (a picture with the "ROBOT …" lettering in it and a line
  of text below) and the panel of the selected one (bars, title lines, a 300 × 120
  picture, the description). Its texts are `9900` (German) and `9901` (English), loaded
  at 0x43d043 into 0x51bfd4/0x51bfd8 and picked by the language index 0x4c5d84. Entry
  1000 + episode: variant 0 is the panel, lines ending in `\`: `I5:` a bar of colour I,
  5 pixels high; `+^=Jo:ROBOT I` the title, bold and centred, on colour J in letters of
  colour o; `=Jo:…` a second title line (all but Junior); the bar again; `@` the
  picture; then the description. Colours are letters A–P (upper case background, lower
  case letters) for the menu palette's 0–15 (the panels' PCX header: Junior and I orange
  bars and red titles, II green, III purple, IV olive; all yellow letters). Variant 1 is
  the button's line (0x43e71f); Junior has none, its picture holds two lines of
  lettering. All ten originals follow this layout (`parseStartScreen` reads them,
  `startScreenVariants` writes them back unchanged). A panel line holds 37 characters, the
  button's line 27; the originals' descriptions have up to 8 lines (III and IV English):
  **verified with the driver** a 9th still fits, touching the panel's bottom, a 10th is cut
  off by the footer. 2001–2003 are the info pages. The pictures are `PCXBITMAP`
  resources (loader 0x4309c0: PCX version 5, run-length encoded, one plane of 4 bits
  with the 16 colours in the header or 8 bits with 256 after the pixels), in tables of
  {id, handle} pairs from 0x482a38: the panels 9005–9009 at 0x482aa8 + 8 × episode, the
  buttons' slots laid out in code (0x43d310: seven slots of 0x1c bytes at menu +0x6d0,
  the selection at +0x6cc; slot n's picture entry written at 0x43d3c4…, +0x6e8 + 0x1c ×
  n): Junior 9018, I–IV 9014–9017; a click passes the slot index on as the episode
  number (0x4013e0, message 0x408). The game draws a picture 1:1 by palette index (the
  menu palette; it differs from the episodes' in a few colours, so a room's pixels keep
  their indices, not their colours), a button's colour 16 (pink) left out. The originals
  are crops of rooms, the buttons 2 × 2⅔ cells and the lettering. `parsePcx`/`pcxBytes`
  write all 27 back byte for byte (a run stops at the row's last pixel, the padding goes
  by itself). **Verified with the driver** (game test "the start screen shows a mod's
  texts and pictures"): new texts and a changed panel and button picture from a mod show
  on the start screen, the panel at (319, 103). The number and order of the episodes is
  code. The episode's name block (`episode-names.ts`; Junior: `ROBOT Junior`, `ROBJUN`,
  `WINNERJ.ROB`, `SVJ` at 0x47a7f8, I–IV at 0x476c70, 0x477b30, 0x478a54, 0x4799dc) names
  the files, not the start screen: vtable +0x78 … +0x84 are each `mov eax, imm32; ret`
  (Junior 0x40e080 …). +0x78 is the episode's folder next to the game (0x43a9b0 builds
  `.\<folder>\Saves\<file>`, 0x43aa27), +0x80 the high scores' file in it, +0x84 the
  saved games' prefix (0x43aa5f), +0x7c the MUSIC resources' name (caller not traced;
  left alone). The strings lie in slots padded to 4 bytes, the folder's up to the MUSIC
  name (Junior 15 characters, I 7, II–IV 11); `withEpisodeNames` writes in place. The
  game makes missing folders itself when writing (0x4318e0, every `\` of the path a
  CreateDirectoryA, from 0x43ab8b); the installer ships `ROBOT Junior\Saves\WINNERJ.ROB`.
  **Verified with the wrapper's trace** (ROBOT_TRACE): with Junior's names changed,
  starting Junior reads `.\Die Inselbahn\Saves\INSEL.ROB`.

### Input, time and the driver

- **Keys** reach the game only as window messages: the window procedure turns
  WM_KEYDOWN (0x404677) into a DOS-style key code (0x42cd40, table 0x481b68: per virtual
  key the code plain, with Alt, Ctrl, Shift) and hands it to the key handler 0x43bc90;
  WM_KEYUP clears the held keys 0x51bb1c/0x51bb1e. GetAsyncKeyState and GetKeyState
  only check Alt and the mouse buttons, GetCursorPos the mouse. The shortcuts are an
  accelerator table (resource type 9, id 1005; the main loop's TranslateAcceleratorA):
  Ctrl+Alt+P is command 4015, the screenshot (0x404190: named after the room, the frame
  buffer from 0x401210, written as a 640 × 348 palette PNG by 0x433710); Alt+B, E, G,
  M, S, T, V, W, Alt+Return and Alt+F8 are commands 4003–4013, F11 is 4201 (0x1069: to the tray, see "Native Linux wrapper").
- **Frames:** the game draws into a buffer of palette indices (0x401210 returns it) and
  shows it in a window, without Flip. With GDI, which it uses under Wine, WM_PAINT
  (0x402100) draws it with StretchDIBits (0x402220: 640 × 348, top-down, the colours
  indices into its palette, bitmap info at app+0x7d8). With DirectDraw, the display
  object (app+0x14: IDirectDraw2 +0x58, primary surface +0x5c, offscreen surface
  +0x60, scale +0x44/+0x48 in 1/256, depth +0x1e4) keeps the buffer at +0x4c (640 × 400
  when the screen has more than 8 bits) and presents it with 0x437620: converted
  through the colour table +0x204 into the offscreen surface, then BltFast (or a scaled
  Blt) to the primary.
- **Time:** the main loop (0x405bb4) dispatches messages; when none are waiting it
  calls 0x4016a0, which reads the game clock (0x42cf70: timeGetTime since 0x51bb40 ×
  147 / 1000, i.e. 147 units per second) and runs the game once per elapsed unit (at most
  20 per call), counting the tick 0x51bb38; then it draws (0x402740), otherwise it
  sleeps 1 ms. Every game timing comes from this clock; the window's only timer (id
  0x1234, 200 ms) comes from SetTimer. The clock stands still while a dialog is open
  (the player-name prompt, banners): the tick does not advance.
- **The hero** is the actor object at 0x53e9ac (vtable 0x46d8d8; cell x at +9, y at
  +0xa); 0x53e9a8 is the first actor of the room. 0x51a114 holds a pointer per cell (40
  per row) to the actor standing there. The player's name is at 0x4fe311.
- **Walking:** the held key (0x51bb1c, DOS codes: arrows 0x148/0x14b/0x14d/0x150, Home
  0x147, PgUp 0x149, End 0x14f, PgDn 0x151) gives the hero's step (0x4478e0, jump
  table 0x447b14); a diagonal one is checked by the episode vtable +0x1c (with the
  hero, both steps and a diagonal mark): Junior, I and II have 0x408d20, which drops
  one of the two, III and IV 0x40be60, which allows it (`readDiagonalMoves`,
  `withDiagonalMoves`). The episode flags play no part: Junior with III's whole flags
  word still does not walk diagonally. Flag 0x20000000 (III, IV) does the same for
  steering while a current carries the hero (the task 0x46cb20, 0x4274fc), and flag
  0x1000000 (II, III) gives that drift larger steps (both from the code only). **Verified under Wine**
  (`pnpm test:game`): PgDn moves Junior's hero 2 cells down and right with III's step
  method, without it not at all; in III Home, End and PgDn move him diagonally, in IV
  PgDn.
- **Where the hero can walk** (`walkable.ts`, `heroSteps`; from the code only, not tried
  in the game): every step asks the target cell (0x44c6f0). Tile type 0 lets any actor
  on; otherwise the class's touch method (vtable +0x0c) calls the handler for the
  actor's kind from its table (every class dispatches so; the hero's is entry 0,
  `ObjectClass.heroTouch`). It returns 1 (he moves on), 3 (handled: a door, a jump) or
  anything else (he stays). In memory the map words hold class | state << 8. 63 hero
  handlers: 0x41eca0 returns 1 (235 classes), 0x438d00, 0x446f10 (0) and 0x424f90 (2)
  block, the rest look at the state, the direction, the episode flags, the rucksack,
  chance or game variables. Decoded: **woods** (class 0x5b, 0x413c50) block, but in
  states 4 and 5, the ways through them, the hero passes only while carrying the hiking
  boots (item 0x86, SHOE), in state 10 (felled by the axe) with flag 0x20000 (only
  III's) with or without them, each step only on a coin flip (0x436890(0, 1); a failed
  one costs a unit of food, 0x447c60(−1) on 0x4fe300); other actors walk them freely. Sand (0x41f9d0) blocks
  from state 8 on (low nibble). Water (0x427e40) takes him unless NoSwim is set (only
  episode II's scripts do: rooms 23, 603, 683); with flag 0x4000000 (only III) only in
  states with bit 0x10; Junior's water (0x427e30) blocks. III's cave walls walk in
  states 8–15, its temple in 9 (7 and 8 with item 0xef), its finished bridge from 4,
  its pipes in 0–4 and 10; III's and IV's rock only state 0x28 on a coin flip; IV's
  rails in 3, 4, 0xc, 0xd, its sliding doors in states ≡ 2 mod 3; house cells (class 98,
  0x413d30) from state 9 on, see the episode flags; lava, cable ends, electrodes and
  IV's balls block (some kill). Depending: doors (the key of their colour, 0x422340), arrows and tunnels (the direction),
  pushable insulators, puzzles and fences (a free cell behind the row; fences kill
  without item 0x28), stones (an item of class 0x5e matching the state), stairs, doors
  in and out (room changes), expert fields (the score). An overlay object (the game's
  type 1 record) is asked first, the base only if it lets him on; a teleporter with a
  condition depends on the rucksack, one with byte 1 bit 0 always takes him, otherwise
  the cell a record shows decides. Rated is the room as entered: what the player changes
  is left out, e.g. in III woods felled with the axe give wood for bridges over water
  or, for a while, over lava (see "Axe and hammer").
- **The driver** (`driver.ts`, the proxy `tools/wine/proxy/proxy.c`, started by
  `harness.py serve`): the proxy replaces the system ddraw.dll next to the exe
  (`WINEDLLOVERRIDES=ddraw=n,b`; it forwards every export, as Wine's DxDiag, the game's
  DirectX check, loads ddraw too). It redirects the main loop's call of 0x4016a0
  (0x405bde) so that the game runs only the steps the driver grants, each advancing
  the virtual clock (timeGetTime, QueryPerformanceCounter, GetLocalTime, SetTimer's
  timers) by 7 ms; keys and clicks are posted as messages between steps, and a key
  message sets the thread's keyboard state when the game takes it (GetMessageA), so
  the accelerators work. Each present (StretchDIBits, or the calls of 0x437620 at
  0x402379 and 0x437270) is copied with its colours: `frame()` and `screenshot()`.
  Answers wait until the game is idle (back in the step after drawing, every posted
  message handled). Runs repeat exactly (same steps, same tick and hero cell).
  **Verified with the driver** (`pnpm test:game`): every episode starts in the room and
  cell `readEpisodeStart` reads; in episode I room 43 without robots and with west
  "neighbour", walking out west arrives in room 42 at (38, 15); a captured frame equals
  the game's own screenshot (Ctrl+Alt+P) pixel for pixel. From launch to the hero in
  the start room takes about 4 s per test, Wine's start included.
- **The command console** (a developer's): on only when a mutex `Robot32Command` exists
  before the game starts. 0x43c2a0 creates one by that name, closes it again and sets
  the console flag (app+0x64c) only on ERROR_ALREADY_EXISTS; the proxy holds it with
  `ROBOT_CONSOLE` in the environment (`harness.py play --console`; `serve` passes the
  variable on). Without the mutex: `withConsole` (`console.ts`) drops the check's jump
  (0x43c304 `75 23` → `90 90`), as the editor's Console chip does for "Test in game"
  (also on Windows and in the static build's download). Printable characters (WM_CHAR, 0x404508) go into an 80-character line
  in a row of its own below the picture (`>`, a message after `!!`; the game makes its
  window one text row taller for it, 0x403070, and paints 640 × 360 instead of 348,
  0x402146), Backspace edits, Return runs it
  (0x43c620), Esc clears it; while it is on, no letter reaches the game (an Esc after a
  message opened the game's menu). The first word is compared (`_stricmp`) with strings
  obfuscated by 0x431d60: a 0x06 lead byte, then each byte XORed with Borland
  `rand() & 0x1f` seeded with the low 16 bits of a key that starts at 0x53654375 and
  adds every decoded byte; the last byte decodes to the NUL. The same hides the class
  names (vtable +4, with the states a command may give: `KEY:0-15`, `LETTER:A-Z`,
  `LCARD:L` a word, `NOTE:d`), the credits at 0x482b08 and the URLs at 0x4746d0.
  Objects (0x43c390): a name of the episode's classes (`_stricmp`), `NAME(state)` where
  its suffix allows one: in a range one of it (`KEY(3)`; without a state "Object %s
  unknown!"), `d` 0–255, `L` a 4-letter word; no suffix gives state 0, a single number
  that state; the state's digits or one letter (as typed, so a capital: the game window
  gets small letters without Shift). The result is class | state << 8.
  Commands: `TAKE obj…` into
  the rucksack (0x42c010, weight checked), `DROP obj…` onto the hero's cell (0x433420),
  `INFO obj` / `INFO n [state]` its description (0x406ae0; n a tile type, 0x43a5f0),
  `TEXT n [m]` text n (variant m,
  0x4064b0), `ROOMINFO n` room n's banner (0x406560), `NOTE n` message 800 + n
  (0x4066a0), `DIARY n` diary page n (0x4067b0), `BIRNBAUM` every diary page read
  (0x4fe3c8 all set), `LIFE` 3 lives (0x4fe30d), `GOLD` 50 gold more (0x4fe30e; the
  word is the gold class's name), `ROBOTOFF` robots stand still for 500 runs of task
  0x66 (0x4fe35c, counted down every 147 ms: ≈ 73 s; 0x4462ed and 0x44ad45 skip their
  moves meanwhile), `GO dx dy` the hero moved by (dx, dy) within the map (0x44c300),
  `KILL n` the room's n-th actor (list 0x53e9a8, 0x44da70), `SPEED n` food + n
  (0x4fe300, 1…0x7fff; below 1000 text 986, hunger), `DIGEST n` + n towards the
  toilet (0x4fe302, ≤ 127; from 64 text 985), `ENIGMA n` the event with id n (0x42bef0;
  an id, unlike the script's Enigma, which takes an entry),
  `CLRENIGMA` every event new again (the 13 dwords at 0x4fe324), `SCENE n [x y]`
  NxtRoom n, arriving at (x, y), `LASTSCENE` the previous room (0x4fe2f8), `UP`/`DOWN`
  the room id − 100 (only above 100) / + 100, `PLAY name` (0x43a950, probably a MUSIC
  piece), `UNSTORE n` forget room n's stored state (frees +8, clears bit 2 of +4),
  `SCORE n` points + n (0x42b640), `NIGHT n` darkness min(n, 100) (0x4fe30f, redrawn),
  `SEND n WORD` the pair (n, the 4-letter word in 2 bits per letter, 0x42fae0) into
  the 32 pairs at 0x4fe46b (0x42fb20; kept in saved games; the code of `LCARD:L`, so
  probably the punch cards, LCARD/LCDOOR/LCREADER; not traced), `WRITE` nothing;
  anything else "Command %s unknown!" (an object: "Object %s unknown!"). **Verified
  with the driver** (episode I, `ROBOT_CONSOLE=1`): `GOLD` (0 → 50), `ROBOTOFF`
  (0x4fe35c 500, counting down), `TAKE GOLD` (class 10 in the first slot),
  `TAKE KEY(3)` (0x0315, with its first-take message), `TAKE LETTER(B)` (with Shift;
  `letter(b)`: "Object unknown!"), `SCENE 42 20 14` (room 42 at (20, 14)), `DOWN`/`UP`
  (17 → 117 → 17), an unknown word's message; without the variable `GOLD` does nothing.
  The rest from the code. The editor's help lists the commands and the opened exe's
  object names (`readConsoleObjects`: every `mov eax, imm32; ret` in .text returning
  such a name; 111 in the original).

### Scenes (rooms)

- **SCENE** resources are XOR-encrypted (key: 25 low bytes of Borland `rand` after
  `srand(0xC40C)`). Format SCNV3 (documented in `scene.ts`): per room an id, tagged words,
  an RLE map of 4 layers (base and overlay, low/high byte) of 40×29 cells, then 11-byte
  logic records. **Re-encoding reproduces all five scenes byte for byte.**
- **Cells:** low byte = tile type, high byte = state. Type `0x7f` = logic cell, high byte
  = record slot. In memory the game converts types to class ids.
- **Room tags** (loader 0x438d10; room records of 0x28 bytes, zeroed, sorted by id, so
  a missing tag is 0 and the order of rooms does not matter; documented in `scene.ts`):
  kind 1 = exits byte (+0x15), kind 2 = the room's darkness (Night, 40–100, read by
  `GetNight`; +0x14), kind 4 × 10 = points for the first visit (+0x18, 0x42b640; at most
  40,950), kind 5 = the **background music** (8 characters, +0x1c: a piece of the
  episode's MUSIC resource 1E05, started looping on entering, 0x4393e8; a piece already
  playing goes on, no tag or an unknown name (episode III's title room 1: `HUMBA`) is
  silence; Junior and I have none; **verified by playing:** Junior's start room given
  `INTRO` played it at the start and again on coming back into the room), kind 6 = length-prefixed payload (value 2 = compiled script, the only
  one read; 1 = script source, 3 = a Unix time 1993–2008 in every room, probably when the
  original editor saved it). Kind 3 (+0x16) holds two **episode III flags** (rooms
  136, 143–146, 154, 155; the other episodes ignore it): bit 0 (only room 144) builds the
  labyrinth anew when the room is entered from room 146: a random maze of walls and
  teleporters over an n × n block of rooms from 144 on, n = 1 on the first visit, 2
  later (vtable +0x5c, 0x40ca30 → 0x40c910; not tried in the game), bit 1
  makes the hero dizzy: message 944 ("…Dir wird plötzlich schwindelig…") after 15 s in
  the room, once per game unless three herb tubers were eaten (vtable +0x60, 0x40ca70;
  **verified under Wine:** in room 41 with the tag, not without; the controls still
  worked normally right after). **Verified under Wine** (episode I room 43, the start
  room, which has neither tag): darkness 100 shows the room black, 60 dimmed; 5000 points
  for the first visit are on the status line at the start. Kinds 1–3 are bytes (higher values are cut). Payloads
  and map bodies longer than 19,998 bytes overflow the loader's stack buffer
  (`MAX_ROOM_DATA`, refused by the scene writer).
- **Saving:** `Game.withScene` writes edited rooms back. The original scenes fill their
  resources exactly, so edits usually grow them; a grown resource moves to the end of
  `.rsrc` (the last section), which grows, and the Authenticode signature is dropped.
  **Verified under Wine:** the game loads such an exe and shows the edit. The PE
  checksum is not updated (Windows does not check it for exes); a moved resource
  leaves zeroed space behind.
- **The map in memory is one layer** (0x5197f8 + 0xc, 40×29 words of class | state
  << 8, followed by the actor grid at + 0x91c), while scenes store base and overlay: on
  loading, each overlay object becomes a type 1 record on its base cell (0x432cd0: lower
  cell at +2, the object at +4; an overlay logic cell makes none and is dropped), see
  logic records. A cell's **effective value** (0x433110) follows logic cells down to a
  plain word: a type 1 record's +4, any other record's +2. Setting the top (0x4331a0)
  writes there, so an object put on another record's cell replaces the cell the record
  shows (the record stays); taking the object of a type 1 record frees the record and
  its lower cell comes back. 0x433230 gives a cell's top with actors: the class of the
  actor standing there (0x0d for one whose byte 8 is neither 0 nor 1; byte 8 = 0 is
  ignored, not seen), else the effective value.

### Graphics

- **Shapes:** OMF objects with shape tables; descriptors of 12 bytes, frames of four 1-bit
  planes; pixel = 15 XOR the plane colours. `_Rob_object` is indexed by tile type,
  `_Aliens` holds the robots. The files are as SED93 wrote them: THEADR, one COMENT
  ("TOM Productions Shape editor SED93"), LNAMES, SEGDEFs `_TEXT` (frames), `_DATA`
  (descriptors, tables), `_BSS`, GRPDEF DGROUP, one PUBDEF per table, then per shape an
  LEDATA of frames, one of descriptors and a FIXUPP (descriptors → frames: far
  pointers, frame = target), the tables last (near offsets in DGROUP), MODEND; no
  displacements, every checksum set. `writeOmf` writes a parsed module back: **all 12
  SHAPES resources come out byte for byte** (test). `withShapes` puts shapes (from any
  resource) into a table: frames and planes appended, slots inside rewritten in place,
  a slot beyond the end moves the grown table to the end of its segment (its public
  with it), ended by a descriptor of width 0 with its unknown byte set: an all-zero one
  reads as an empty slot, so the frames appended behind the table read as more slots and
  a second growth wrote over the first copy's frames (review finding, fixed 2026-11-06;
  two kits from different episodes into one hit it). Appended data goes into LEDATA blocks of 1024 bytes, a block ending early
  where a frame's 4-byte far-pointer fixup would cross the boundary (every fixup must
  lie in one block; test). **Verified under Wine:** episode II's tangram (0x50) and oracle (0x51)
  shapes in Junior's grown `_Rob_object` are drawn by the game, cell for cell as our
  renderer draws them.
- **Robots in the map:** the cells that become robots on entering (`leavingRobots`, by
  `roomActors`' rules) are drawn without them (`shownCells`, so `renderRoom`, the room
  view, thumbnails and the map): Junior to III's robot tile draws nothing anyway, IV's
  (type 2, class 0xbd) is a grey "?" the game never shows there (46 cells in 25 rooms,
  5 of them the tile catalogue room 2). The tile itself keeps its shape (texts,
  palette). Other actors are drawn with their tile's shape, as the map shows them.
- **Palettes** per episode (16 colours, `palette.ts`). The game expands them into 14
  blocks of 16 (0x4023d0; its screenshots carry them all): 0 the palette, 1 brighter
  (+64), 2 grey, 3–11 darker and greyer (`darkPalette`), 12 black, 13 a grey ramp.
  **Darkness** (Night) redraws the screen in one block (0x42b170, 0x42b0b0,
  `darknessBlock`): 0 none, else the table at 0x481974 at (1100 − 11 × min(Night, 100)) /
  100, e.g. 40 → 7, 60 → 9, 80 → 11, 100 → 12 (black); light sources (0x42b230: up to 10,
  added by lamps, fires and other objects at run time) brighten circles of radius 50.
  **Verified:** the dark blocks match the game's screenshot palette exactly, and episode I
  room 43 at darkness 60 differs from its screenshot only where the actors are.
- **Object classes:** class table per episode (0x479ad8, 0x475838, 0x476e00, 0x477ca0,
  0x478c40; 128 entries); vtable +0x00 class id, +0x08 frame method, +0x28 room-load
  method (actors are created there), +0x54 describe method. A class vtable is 0x60
  bytes; a small dialog vtable (`0x402680, handler, 0x402690, 0x4026a0`) may follow it
  directly (the barrier's 0x467710, the postman's 0x4678a0, the natives' 0x468d20, the
  terminal's 0x46a5fc), so reading past +0x5c attributes a dialog to the wrong class.
  Class 0 is the shared empty class (left out of the class→type table 0x4c70e0, 0x43b46a).
- **Renderer:** draws base cells as tiles and overlay cells as sprites with each class's
  frame method (14 methods incl. walls, terrain quarters, masks, doors, letters with the
  game font, notes by state bit 7 (0x4216b0), underlays, II's amulet: frame 4, with frame
  k drawn over it as a sprite for each state bit k = 0–3, the pieces collected, 0x410c40;
  verified with II room 99's screenshot); logic cells show their
  record's cell, circuit nodes with a BULB on top (see circuits), class 99 cells the
  backdrop's (see room connections). **611 cells differ** in 31
  reference screenshots (`pnpm robot eval`), most from runtime effects (see open items).
- **Reference screenshots of any room** use a patched exe (`patch.ts`): the room in the
  start room's slot, without scripts and without anything that moves or kills
  (`calmRoom`): cells whose class becomes an actor on entering the room (vtable +0x28,
  `ACTOR_LOAD_METHODS`: robots, androids, snakes, the worm, …), delayed creature sources
  (`HATCHING_LOAD_METHODS`: eggs, snake basket, "something behind the wall"), bombs
  (they release robots), sand heaps hiding scorpions (sand states 6/7) and the records
  that let actors appear (spawners, natives, travelling actors). IV's cylinders (tile
  0x68) go too, though no actor comes from them: their task (`BLINK_LOAD_METHOD`
  0x41b030 → tick 0x419dd0) only flips state bit 0x200 of class 0xeb every 0x28 ticks,
  so the shot would depend on the frame. Otherwise the hero can
  die before the screenshot and the death's message box covers the room. A room with a
  backdrop keeps its id and its backdrop room (calm as well), and the episode starts in
  it (`withEpisodeStart`): in the start room's slot it would be its own backdrop.
- **The start room and the hero's start** are fixed per episode in the episode code
  (vtable +0x54: Junior 0x40e1a0 room 43 (2, 14), I 0x408da0 43 (5, 14), II 0x409fa0
  43 (6, 23), III 0x40b460 41 (8, 15), IV 0x40d680 53 (13, 16)): three `mov`s set the
  arrival cell (0x4fe309/0x4fe30a) and NxtRoom (0x4fe2f6), then the rucksack's capacity
  at 0x4fe0c0 (below). `start.ts` reads and patches them (`robot start`,
  the editor's "Test in game"; **verified under Wine** for episode I: a copied room 250
  and another start cell). The hero tile (type 1) in the map is cleared, not used. In
  a `robot patch` exe the hero lands at the episode's position in whatever room was put
  into the start slot (possibly in a wall or water).
- **The bank** (tile 0x14, class 20, Junior, I and II; in 5, 22 and 11 rooms; text 20
  "… der Papierkram braucht seine Zeit"; code read, 2026-11-09): walked into with gold
  (0x422090, the class's second dispatch table 0x47faec), it holds the hero (state 2)
  in a timed object (vtable 0x46b680, 0x422150): 13 points each run, one gold every 7
  runs, until the gold is gone or 40 are exchanged; then the bank cell is cleared and
  the hero walks again. Without gold the bank goes at once and gives 10 gold
  (0x422126). Its events 296 ("Zum Glück gibt es Banken…", 1000 points) and 297
  ("…bei der nächsten Bank eintauschen") are never awarded: no code raises them.
  **Tried by the user (2026-11-09)** in Junior: the bank with or without gold gives
  no bonus points; the mechanic is there, its events are unused.
- **The rucksack's capacity** is the word at 0x4fe0c0 (Junior 38, I 50, II 60, III 200,
  IV 120), set by the start method's fourth `mov` (`readRucksack`, `withRucksack`). It
  is both the number of slots (words class | state << 8 from 0x4fe0c2; the letters'
  count 0x4fe2b6 follows, so at most 250) and a weight limit: taking an item (0x42c010)
  needs a free slot and the weights carried plus the item's to stay **below** it, else
  the hero steps onto the item, it stays there, and message 998 says so ("Zum Tragen
  ist das mindestens eins zu viel.", one of three variants; the box waits for Return).
  An item's weight is the word of its shape's frame
  for its state (`Frame.word`, read through 0x43a990; 0 counts as 4); with the second
  argument set 0x42c010 skips the weight. Junior's, I's, II's and IV's items weigh 1
  (ammunition 2 or 3 in its fuller states, Junior's magnet in state 1: 2); III's up to
  10 (tools 2, the ladder 3, chests 4, wood 5, the tree and the magic pipes 10), so only
  there the weight matters. **Verified under Wine:** in III with capacity 6 the hero
  takes two of five tools of weight 2 and leaves the third, with message 998
  (`pnpm test:game`); with 200 he takes all five; in I with capacity 4 three of five
  items of weight 1, with 50 all five.
- **Episode flags** are the word at +8 of the episode object ([0x51bb18]+8): the base
  constructor 0x43b2e0 clears it, each episode's constructor ORs in a constant (Junior
  0x48012946 at 0x40e042, I 0x48012b46 at 0x408ca2, II 0x4901ed46 at 0x409ec2, III
  0x75ce0533 at 0x40b0f6, IV 0x22312ccd at 0x40d473; `readEpisodeFlags`,
  `withEpisodeFlags`). Bits the code is known to read: 0x20 robots keep their sprite's
  colours (only III; else the constructor 0x445bd0 rolls three distinct colours 8–14
  into actor +0x30), 0x400 the arrival at an edge (see open item 5), 0x2000 the
  Teleport() point is cleared on entering a room (all but III), 0x4000 and 0x8000
  oracles vanish after north and after east (only II), 0x20000 felled woods take the
  hero (only III; the only reader, 0x413c50, see "Axe and hammer"), 0x40000 house cells (class 98,
  tile 0x53) in states from 9 on block in rooms from 100 on (only III, whose caves
  have the void around them in state 10; the step-on handler 0x413d30 lets the hero on
  such cells otherwise), 0x80000 doors into buildings need no key (only III). The others are not traced. **Verified under
  Wine** (`pnpm test:game`): the oracle bits in Junior (see the oracles); with 0x20
  Junior's robots have their sprites' colours, without it three distinct ones from
  8–14; with 0x80000 the hero walks through episode II room 15's door into 115 without
  the key, without it he stays in 15; with 0x2000 (episode I) the Teleport() point a
  room's script set is room 0 after walking into the next room (x and y stay), without
  it it stays; with 0x40000 the hero stops in front of a state 10 house cell in III
  room 114, without it he walks over it, and in room 41 he walks over it with it. The
  game tests keep each rule's changed case; the originals' cases were tests up to
  10e727d.

### Room connections (`exits.ts`)

- **Grid:** north/south = id ∓ 10, west/east = id ∓ 1. The exits byte (tag kind 1, 2 bits
  per direction N, S, W, E at 0x439590): 0 = grid neighbour if it exists, 1 = room 2 (the
  "outside", e.g. episode III's sea), 2/3 = none. Walking off the map arrives on the
  opposite edge, same row/column (0x427a9b); row 0 lies under the status line. The step
  is plain arithmetic, rows and hundreds do not matter: **verified under Wine** (episode I,
  new rooms as copies of room 42): west of room 51 is 50, west of 50 is **49**, the end of
  the row above. No original room id ends in 0 (but episode II's 600, which no grid exit
  reaches; the ship's voyage leads there, see Endings), so rows never join at their ends; ids ending in 9 are common. Across hundreds
  the grid is used on purpose: episode IV's 194/195 (south) and 204/205 (north) are
  neighbours. The originals leave the exits byte at "neighbour" towards missing rooms,
  so a room added there is entered from its neighbours at once.
- **Exit tiles** `0x0017` in walls are **closed** ("…still closed: first get rid of all
  robots"). Once the room has no robots left, task 0x66 (0x433a60, every 147 ms) opens
  them on edges whose direction leads somewhere (RoomNorth… ≠ 0), one tile per run and
  tick, into `0x0110` (north/south) or `0x0010` (west/east, drawn as arrows), and closes
  open ones on edges that lead nowhere. **Verified under Wine** (episode I room 43 without
  its robots, the editor's `withExitMode`): east "none" keeps its exit tiles closed,
  otherwise they open; west "neighbour" opens the west tile and walking out arrives in
  room 42 (its banner, its darkness, 1000 points = its tag kind 4 × 10); west "outside"
  arrives in room 2; the original byte (west "none") keeps the hero in the room. The exits
  byte (tag kind 1) is present only when not 0 and is then the room's first tag; mode 3
  works like 2 but no original uses it. Both depend on the byte 0x4fe308: exit tiles
  stay closed while it is above 0 (enemies about; it counts down by one per run).
- **Barriers** (tile 0x55, class 100, "Eine Barriere für unvorsichtige Abenteurer",
  state 0 open, 1 closed; on room edges in episodes II–IV, III's only exits) work like
  exit tiles but on every edge: while the flag 0x4c7270 is set, the same task scans one
  map row per run and turns open barriers (class value 0x64 in the game's map) into closed
  ones (0x164) while 0x4fe308 is above 0, closed into open ones otherwise. **Verified under
  Wine** (a walled episode III room without enemies, barriers placed closed): the game
  shows them open and the hero walks out. Where 0x4c7270 is set is not traced (it is
  written through a pointer).
- **Scripts** (plain text, C-like) change `RoomNorth`…`RoomWest` and `BusWest`/`BusEast`
  (bus line in episode II); parsed with fixed vs. state-dependent marking.
  `Teleport(room, x, y)` does not move the hero: it stores a point (0x4fe358/35a/35b,
  0x407900) that replaces the target of teleporters whose record has flag 0x02 ("script
  may set the target", 0x44ccb1); room 0 gives them their own target back. Episodes
  whose flags (episode +8) have bit 0x2000 clear that point on every room entry, before
  the script runs (0x439426): Junior, I, II and IV set it in their constructors, III does
  not. So in episode I a redirect lasts only while the hero stays in the room (episode
  I's teleport hubs 36 and 38 send their teleporters back to where the hero came from,
  by `LastRoom`). A teleporter record's byte 8, if not 0, shows message 1200 + it when
  used, unless redirected (episode III: texts 1201–1207, "Du betrittst einen engen
  Gang…").
- **Teleporters with a condition** (record byte 7, `teleporterCondition`; 0x44c6f0, the
  check whether an actor may step on a cell): 1 lets the hero on only while he carries
  an object of the class of the cell the teleporter shows (any state; 0x42bd40 counts
  the inventory slots by class; gold, class 0x0a, counts the gold, 0x4fe30e; letters,
  class 0x3b, any letter, 0x4fe2b6), 2 only while he carries none; otherwise he cannot
  step on it. The game draws the first kind on colour 15 with the teleporter's frame 0
  (class 0x43) XORed in, the second on black, the cell on top as a sprite (0x4328f0's
  case 0x432a27, fill 0x428ea0); a forbidden GATE piece (class 76, I 128) is drawn as
  its frame by the record's slot, white on black, without the cell. 48 records need
  their object, 72 forbid it, 152 ask nothing (Junior has no teleporters). Robots never
  step on teleporters. Without a condition, byte 1 bit 0 ("Always enterable" in the
  editor) lets the hero always step on it and first step onto the shown cell as if it
  lay there (taking an item); without the bit the shown cell stays and decides whether
  he may step on it (a wall blocks). The originals' five use it for ways through what
  would block: III 14's whirlpool (water to 114), III 14's mossy stairs (back into the
  room with message 1206), III 144's cave exit to 143, III 151's invisible one on the
  floor, IV 185's wall to 285; none has bit 3. **Verified under Wine** (episode I room 21, the teleporter at (1, 2) showing
  a grain, the hero carrying nothing): with 1 he cannot step on it, with 2 he arrives in
  room 44 at (2, 15); with 0 and bit 0 he takes the grain (bonus 500) and then arrives
  there. Byte 1 bit 3 makes a teleporter a light source, in episode III only: on
  entering a room the hook of class 0xba (tile 0x72, only in III; 0x416ef0) adds a light
  (0x42b230) at every teleporter with the bit. **Verified under Wine:** in III room 13
  at darkness 100 its two teleporters glow with the bit and stay dark without it; in I
  room 21 the bit lights nothing. The renders of the screenshots of I 11, 14, 21, 99, 128 and II 4, 99 match the
  game at all their teleporters.
- **Passages ±100** ("further in": building interiors, caves): door in = class 98 (tile
  0x53, state 6/7, a roof's door) → +100; door out = class 105 (0x5a) → −100; stairs =
  class 71 (0x3d), state bit 0 clear → +100 (down), set → −100 (up). The hero arrives
  at the same (x, y) in the target room (0x426880), so all have their counterpart at the
  same place, except 5 recorded one-way stairs. Stairs need nothing but the tile (no
  record, script or tag); both layers are used (episode IV mostly the overlay); Junior
  has no stairs. A door in (0x413d30) takes only the hero walking north (state 6) or
  south (state 7), who then moves on two cells; unless the episode's flag 0x80000
  (`[0x51bb18]+8`) is set, he must carry the key 0x0f15 (0x42bcd0 searches the
  inventory slots, their count at 0x4fe0c0; in episode II it lies in room 42 at
  (16, 19)), and the score must pass the registration check (0x42f7c0, below). The
  score is kept obfuscated at 0x4fe098: 0x42b600 reads it as ~[+4] ^ [+0] ^ 0x7895321e,
  0x42b610 sets it ([+4] = [+4] × 0xbb38435 + 0x3619636b, then [+0] to match).
  Both setters (and 0x42b640, which adds) leave the result in plain at +0x258
  (0x4fe2f0): the score shown (watched at 0x51bce0) and the scripts' `Score`. A script
  writing `Score` changes only that copy: the display, and the scripts' tests, until the
  next points are added to the hidden value; the game's own checks read the hidden one.
  No original script writes `Score`.
  **Verified under Wine** in episode II room 15: without the key the hero stops at
  the door, with it he enters 115.
- **Backdrops** (`backdropRoom`, `shownCells`): a room whose cell (0, 1) or (39, 1) is
  of class 99 (tile 0x54; episode vtable +0x00: 0x409d30, IV 0x40d4a0) is drawn over
  another room: room id mod 100 in Junior to III (242 shows 42, not 142), id − 100 in
  IV. The rule is the episode vtable's +0x00 (which room, for drawing, 0x401af0) and
  +0x04 (loading the room with it, 0x432820: 0x439130, IV 0x40d780) together
  (`episode-methods.ts`, `readBackdropRule`, `withBackdropRule`; `classes.backdropRule`, which
  `backdropRoom` follows). Methods that are neither known pair (a `code` change) give
  `undefined`: the episode loads, no backdrop is drawn and the Episode tab's checkbox is
  disabled. **Verified under Wine** (`pnpm test:game`): II with both
  pointers switched to IV's draws a room 244 (a copy of 115) over 144, as our render
  does but for 144's type 0x4d (a renderer gap); with only +0x00 switched it still drew 44. Drawing the room (0x401af0, 0x401ba0) loads that room's map from the scene and
  draws its cell wherever the room's own cell is of class 99, so the house's interior
  sits in the town around it; the backdrop's actors stay cells (robots draw nothing as
  tiles but in IV, whose robot tile is a "?", so a robot in IV's backdrop shows one; from
  the code, not seen). 22 rooms in episodes II–IV, e.g. II 115 over 15, III 147 over 47, IV 441 over
  341 (marked at (39, 1) only). The name rule (`SAME_NAME_CLASS`) looks at (0, 1) alone.
  Marks and cells are the game's one-layer map word, compared with 0x0063 exactly
  (`showsBackdrop`): class 99 in state 0 and no logic cell. An overlay object turns its
  cell into a type 1 record on loading, so it, like class 99 in any other state, shows
  class 99's own drawing (white, the object on it) instead of the backdrop, and marks so
  give no backdrop at all. Entering a room draws with the map word (0x401ba0, the
  backdrop map passed in); only a redraw after a display option is toggled (0x401af0,
  from 0x404064) takes the effective value (0x433110), where a logic cell whose record
  shows class 99 in state 0 would show the backdrop. **Verified under Wine**
  (`pnpm test:game`, II 115 without its script): a key on a class 99 cell, class 99 in
  state 0x10 and a buried record showing class 99 show no backdrop, as our render draws
  them, and marks in state 0x10 leave the room without one. The originals have one class
  99 cell in another state (IV 453 at (17, 28), state 8) and none under an object.
  Nothing ties an interior to the outline of a building: III 149 is the land under the
  lake of 49, drawn over its shore. Class 99 cells block the hero (**verified under
  Wine** in 149: walking from (17, 3) east or north into them does not move him, west
  along the floor does).
  **Verified under Wine:** shots of II 115, III 147 and IV 441 differ from our render
  only where the renderer differs anyway (current arrows on water, doors, the hero; the
  74 backdrop cells with overlay objects in 441 match), II 242 shows room 42 around it
  (seen in the harness's capture: the game wrote no screenshot of that room).
- **Logic records with targets:** oracles (type 12, walked into northwards once their
  symbol is laid, see logic records), teleporters
  (13), travelling actors (8); target = room in bits 0–9 + x in bits 10–15 of offset 4,
  y at offset 6 (actors: x, y at bytes 6, 7).
- **Circuit stairs** (`roomCircuitStairs`): lit circuit nodes place stairs (see logic
  records), episode I 128 → 228 at (22, 27), II 142 → 242 at (25, 18) onto the stairs
  back at the same place. Room 228 has no way back: no exits, stairs or records; its only
  way out is the wizard's door to room 2, which needs a registered game (see
  registration).
- **The old mechanism** (episode III, `raisedRoom`, see below): room 49 takes the cells
  of room 149, which the hero never enters.
- **Reachability** from each start room, counting all of the above (snapshot in
  `exits.test.ts`): everything except room 99, a debug room in every episode, and
  episode III room 3 (no records, no script, plain terrain; its exits lead to 13 and the
  sea, but nothing leads there: probably a leftover). Room 2 is left out: in episode I
  only the title room and the wizard's hidden door in 228 (registered only) lead there.
  Some connections need a registered game (see registration).
- **Episode I's upper level** (from code and data, not played through): room 26's
  script places the stairs down to 126 on the first visit or with ≥ 225000 points
  (`if(NewRoom || (Score >= 225000))`), and they are the only way from the upper level
  down (room 38's teleporter to 128 is redirected back by its script from every upper
  room). With the colour-7 key from room 16 (next door) the door to the stairs'
  corridor opens on the first visit, so the points gate can be skipped.

### Room scripts (`script.ts`)

- **The game runs the compiled script** (tag 6/2); the source (6/1) is only text.
  **Verified under Wine:** a new compiled script in episode I's start room (a `for` loop
  placing keys with `SetObj`, source left unchanged) runs in the game.
- **Bytecode** (interpreter 0x4080e0, documented in `script.ts`): bits 4–5 of an
  instruction give the size of a signed operand (0/1/2/4 bytes), `b & 0xcf` the
  operation (push, load, store, arg, drop, call, end, jumps relative to the next
  instruction); bytes 0x80–0x96 are C operators. Values live on a ring of 30 entries,
  jumps and stores leave the top in place; arguments go to a separate stack.
- **Symbol table** at the start (`1e nn`, 14-byte entries: name, kind 1 variable /
  3 function, argument count). The loader (0x406da0) links it in place (`1e` → `1f`):
  names starting with an upper-case letter are looked up case-insensitively in the
  keyword table 0x4750d8 (62 records of 24 bytes: name, flags 0x40 function / 0x8n
  variable of width n, handler or address, arguments; `Area` exists with 3 and 4
  arguments); the others are local variables stored in the entry (0 on scene load).
- **Compiler** (`compileScript`): reproduces **all 128 compiled scripts byte for byte**
  from their sources: symbols in order of appearance, smallest operands, no constant
  folding, `&&`/`||` evaluate both sides, jump sizes from a first layout with 2-byte
  jumps. Statements: expressions, `if`/`else`, `for`, `return`, `?:`. Unknown functions,
  wrong argument counts and unknown `O_` constants are compile errors.
- **Constants** (`O_KEY`, …) are tile types: the sound table names plus
  `SCRIPT_OBJECT_CLASSES`, read from the compiled scripts and stored **by class** (their
  tile type differs per episode: `O_SAND` is class 39, tile 39 in Junior and 49
  elsewhere).
- **When scripts run** (0x4392e0…): on entering a room its script runs once from the
  top (after Newroom, RoomTime = 0, Night and the exits are set). The event functions
  (`Event(mask)`, `E_Take(class)`, `E_Drop(class)`, `E_Area(n)`, `E_NewRoom(room)`,
  `E_Slot(n)`)
  register the code after their call as a handler (0x407b30; 20 handlers at 0x4c5df8)
  and return 0, so `if (Event(…)) { … return; }` is skipped then. When the event
  happens (0x408970) the script continues at that block with E_Value set, until
  `return` (without one it runs on into the code after the block). Events: 1 take,
  2 drop (filter and E_Value: the object's **class**, with its state in the high byte,
  0x42c1e6), 4 walk areas from `SetWarea` (E_Value +n entering, −n leaving), 8 entering
  the room, 16 slots. Scripts name objects by tile type, so `E_Take(O_X)` and
  `E_Value == O_X` only work where class and tile type agree (O_KEY 21 yes, O_LAMP 27 =
  class 56 no): episode IV room 156's `E_Value == (O_LAMP|0x0100)` and room 157's
  `E_Value == O_SAVE` never match. **Verified under Wine:** in episode I's start room the
  top-level code and an `Event(8)` block both run; taking a key runs `Event(1)` and
  `E_Take(O_KEY)` handlers (there `E_Value == O_KEY` and `Possess(O_KEY)` hold); taking
  the lamp gives E_Value 56 (`PrintVal`); a `SetWarea` area raises `E_Area(1)` with
  E_Value 1 on entering. Room 1's script is the global one (episode start, game load);
  its handlers run when no room handler matches. From the code (0x407b30, 0x408970):
  every matching handler of the room runs; the call's value in the handler is the
  event when its mask names several, else E_Value (room 1's `ev == 8`); registering
  does not check for doubles, so a handler without `return` that runs on into another
  event function registers that one again (episode IV: entering room 145 and every
  take in room 156 add another area handler; not yet tried in the game; room 157
  returns just before its next handler).
  Starting a script clears its own handlers (room or global, 0x407fb4). Room 1's global
  script (Junior, I, II, IV; III has none): on take, drop or entering a room, Night
  becomes the room's darkness, or 20 in a dark room while the hero carries the lamp in
  state 1 (`SetNight` redraws at once on take and drop).
- **Event names:** `EV_TAKE` 1, `EV_DROP` 2, `EV_AREA` 4, `EV_ROOM` 8, `EV_SLOT` 16
  (`SCRIPT_EVENTS`) are ours, compiled to their numbers like the `O_` names; the
  original sources write numbers. `scriptHandlers` (`script-handlers.ts`) finds the
  handlers in a source: what each waits for, whether it returns, what it registers
  again when it runs on.
- **NewRoom** is 1 only on the first visit of a room in a game: entering a room whose
  record lacks the visited flag (+4 bit 2) sets it, sets NewRoom = 1 and awards the
  first-visit points; any later entry sets NewRoom = 0 (0x4392dc). `HaveSeen(room)`
  reads the same flag. A savegame stores every visited room (with its current state,
  0x4397d0) and loading marks them visited again (0x439e78), so visits survive saving;
  it also stores NewRoom itself, so the room saved in runs its script on loading with
  the value it had then (a game saved on a room's first visit sees NewRoom = 1 again).
- **Functions and variables:** all 62 keywords are described in `script-docs.ts`
  (decoded from their handlers): e.g.
  `Message(text, delay)` shows a text after `delay` seconds in the room (all its `|`
  variants as pages one after another; with delay 0 at once and one variant at random),
  `SetObj(obj, x, y, mode)` places objects, `Possess(obj)` tests the inventory (a state
  selects the exact variant), `SetMan` sends the dealer somewhere, `Wizzard(x, y, room,
rx, ry, …)` sets up episode I's wizard: the hidden door behind his throne at (x, y)
  leads to `room` at (rx, ry) (see registration).
  RoomTime counts seconds (147 ticks each); Val1…Val8 are free variables kept across
  rooms. Decoded in detail (0x407aa0…): `Enigma(n)` awards entry n of the episode's
  **event table** (`events.ts`, episode +0x1cc: per tile type the first take, then game
  events; points, a sound, text 1800 + n with the bonus text 516; a class's first take
  is the entry of the type its class maps to, 0x43a710) once per game, the same
  mechanism as the first take of an object (the key's 500 points; **verified:**
  `Enigma(112)` twice in episode II gives 5000 points once and returns 0 the second
  time); `Phone(text, delay, n)` rings from `delay` seconds on, walking into the phone
  then shows `text` (**verified**; by the code n + 1 rings, but it still answered after 60
  s with n = 3); `Area(x, y, size)` is the square that
  the magic words LEFT/RIGHT (LINKS/RECHTS) rotate: the player lays them with letters
  from the rucksack (words of text 514, some only with the wand in the rucksack; placing
  letters with `SetObj` does not count; **verified:** putting down L, E, F, T turns the
  square's rings a quarter anticlockwise); `Area(x, y, size, key)` the squares episode
  IV's punch cards turn a quarter clockwise when used next to a card reader;
  `ShiftArea(x, y, w, h, d)` the area episode IV's remote control shifts once with
  wrap-around when used (d 0 up, 1 left, 2 down, 3 right; both **verified**, each with a
  bonus box: "Sieh' an, da hat sich etwas gedreht!", "Bravo, das hast Du richtig
  gemacht!"). Items are used from the rucksack ("Benutzen"). StationBOff counts
  episode IV's switched power station groups (from 4 spawners stop: **verified**),
  NoSwim (episode II) forbids swimming until the ship ticket is used. The interpreter
  knows no operations beyond those our compiler emits (opcodes 0x01–0x09, 0x0e/0x0f,
  0x41–0x43, operators 0x80–0x8e and 0x91–0x96), so `while`, `break` or compound
  assignments, if the original language had them, compiled to the same forms.
- `pnpm robot script E ROOM` shows a script and its disassembly; with a source file and
  an output exe it writes the script into the room (`withRoomScript`).

### Endings

The originals' endings are from the code (none played through); the ending methods,
room 255 in every episode and Junior's goal in other episodes are **verified under
Wine** (`pnpm test:game` and tries with the driver).

- **Mechanism:** bit 0x100 of the game flags 0x4fe448 makes the main loop (0x4027ed)
  clear it and call the episode's ending method, vtable +0x6c: Junior 0x447fd0 (only
  `ret`), I 0x4095e0 (a window rolling the credits, "Das Spiel der ROBOTER – Besetzung",
  the cast of robots, to event 298's sound FINALE; then 0x401430), II 0x40a820 (NxtRoom
  = 600), III 0x40b4a0 (a window), IV 0x40d6e0 (`jmp 0x401430`: posts message 0x409,
  which ends the game). Two places set the bit: a room change to NxtRoom 255 in episode I
  (0x40281a checks the episode number, [0x51bb18]+4; elsewhere 255 is a room like any
  other: only IV has one) and episode III's 0x416700. Episode II's ship calls +0x6c
  itself; Junior and IV end without it. **Seen in the game**, with room 255 ending each
  episode (a teleporter to 255): Junior nothing (the hero walks on), I the credits and
  then the end of the game, II room 600 ("ES IST VOLLBRACHT", then the menu on Return),
  III the room darkening to black, then the high scores, IV the high scores at once.
- **The end of a game** (lives run out, Junior's goal): message 0x500 to the main
  window (0x43be71) sets the lives (0x4fe30d) to 0 and calls 0x43b560, which shows the
  rank ("Gratulation! Du bist jetzt immerhin 6ter." or "Du hast leider nichts
  dazugelernt.") and then the high scores.
- **Room 255 in any episode** (`endings.ts`, `withRoom255Ending`; Episode tab, mod kind
  `ending`): the 10 bytes at 0x40283f (`mov esi, 1; cmp [ecx+4], esi; jne 0x402851`)
  jump to a stub at 0x465e60, in the padding of .text (file bytes past its virtual size
  0x64e55 but within its raw size; the loader maps them with the last page), that tests
  the episode's bit in a mask after it (`bt`) and jumps on to 0x402849 (the bit set) or
  0x402851 (the room loaded). With episode I's bit alone the exe's own bytes are written
  back. **Verified under Wine**: the mask's episodes end at room 255 as listed above;
  without, IV's teleporter to 255 enters its room 255.
- **Junior:** the ZIEL, class 50 (tile 50, states 0–5 its 3×2 parts, "Das ist Dein
  ZIEL!") at (19–21, 2–3) in the base layer of the start room 43. Its touch (vtable
  +0x0c, 0x41d540 → table 0x47ef40) lets the hero step on; its +0x10 handler (as the
  wizard's door, table 0x47ef70, entry 0 = the hero) is 0x41f450: event 0x12a (298,
  entry 170: 10000 points, no text in Junior) and text 994 ("Du hast es geschafft! …
  Dein Ziel ist erreicht, die Diamanten sind eingesackt", two pages) with mode 2
  (0x406360): its window's handler (0x4c5dc4, vtable 0x4663c4, 0x405fe0) posts message
  0x500 on closing, so Junior's ending is the end of the game, as when the lives run
  out. Nothing else opens a text with mode 2. The window lets the game clock run.
- **The goal elsewhere** (the kit "Goal", `kits.ts`): the class works in any episode,
  but event 298's text 1800 + 170 = 1970 ("Das war's" in I and II, the helicopter's
  ending text in IV, none in Junior) shows as a bonus box together with text 994, and
  closing 994 then leaves the game running (the end comes on the second touch, the
  event being spent). So the kit moves id 298 to a free entry without text
  (`freeEventEntries`; I 131, IV 154; I's FINALE goes along, the old entry gets the free
  one's unused event; an event without a sound only to an entry without one, since its
  line would stay) or, where none is left (II: its free entries all have a text or a
  sound, and 298 brings none), removes text 1970; III has no entry for 298, which then gives entry 0 (no
  points, no text). The episodes' own 994 stay (in I and II the joke shown for
  README.TXT, 0x451f2d; in III the message for carrying too much wood, 0x415b1f): the
  goal's code is shared, so a code change makes its push (0x41f45e) show text 1700,
  which no episode has and nothing in the code names or computes (teleporter messages
  reach 1455, event texts start at 1800), and Junior's 994 is copied to 1700 in the
  episode and in Junior (German; English into 1011 and 1111 where those exist), so
  Junior's own goal stays as it was. Each episode's goal text is then its own 1700.
  **Verified under Wine**: in I the kit's goal shows Junior's text (1700) with 10000
  points, and closing it ends the game.
- **I:** room 2, the cinema ("DAS KINO", reached only through the wizard's door, so only
  registered), has a teleporter at (9, 0) with flag 0x02 (default target 43 at (4, 15));
  the room's script `Teleport(255, 0, 0)` sends it to 255, which ends the episode. The
  unregistered episode I cannot be finished.
- **II:** the ship, class 129 (0x81; tile 114, states 0–2 at (33, 17–19)) in room 603
  ("Oberer Rand der Wüste"; the 600s lie behind the bus east, registered only). Walking
  into its stern (state 1) with object 0x370 (presumably the ticket; touch 0x4117d0)
  hides the hero (mode 5, 0x4477f0) and clears NoSwim; its +0x10 handler (0x411830)
  turns the ship's cells into an actor of its class (constructor 0x44aad0). That
  actor's tick (0x44ab20) moves it a row north per step, from row 14 up also a column
  west; past the top edge it calls +0x6c, so NxtRoom = 600. Entering room 600 (open
  sea; no exits, script or records) runs 0x40a690: the hero is hidden and text 900
  ("ES IST VOLLBRACHT … auf dem Weg zur fernen Südseeinsel", leading to III) shows.
- **III:** after the last pipe piece (event 0x145, the lava mechanism), using the
  bottle next to the fiery well (class 0xee) fills it (state 1, event 0x14c, 0x415401;
  its text 1939 sends the hero back to the village), and using it next to Judith
  Birnbaum (class 169, tile 70, only room 147 at (13, 13)) empties it and sets bit 0x4
  of 0x4fe448, "healed" (0x41546b; event 0x146, 50000 points). Her touch handler
  (0x416640, table 0x47d0dc entry 0) shows text 445 before, 446 after. Healing her is
  not the end: 0x416700 (entry 12 of the table 0x47d10c behind class 169's +0x10; what
  reaches entry 12 is not known) sets the ending flag only with bit 0x4 and shows text
  442, the chief's feast speech ("Der Häuptling verkündet feierlich, daß der heilige
  'Barburok' nun besänftigt sei …").
- **IV** is started by its start room's script (room 53, "Der
  Landeplatz"): `SetWArea(13, 18, 1, 1)`, and on entering that cell with StationBOff
  == 6 it replaces the lamps (class 233) at (22, 18) and (25, 21) with O_WALL2 and calls
  `SetObj(116, 0, 30, 0)`. Tile 116 (class 0xdc) is James Blond's helicopter, an actor
  (factory 0x44e0b0, constructor 0x4468a0, 3×2 cells, drawn with `_Bond`): SetObj
  creates an actor through the factory whatever the mode, and 0x433420 enters it in the
  per-cell table only inside the map, so at row 30 it starts below the screen. A tile
  116 in the map does nothing (its room-load method 0x43ec50 only returns), so only a
  script starts the ending, from any room and on any condition. The rest is fixed in its
  tick (0x446920, from the code only): it waits for the hero standing on (13, 18),
  freezes him, plays `FANF2` and opens the `Das Ende` window with text 1970, whose
  markers `#1`…`#3` (0x446de0) start its phases, each after the one before has
  finished: #1 it flies in (y one step towards 15, while y is 11–19 x up to 11, so from
  x ≤ 11 it lands at (11, 15); `HELI`, `HELILAND`), #2 James Blond (class 0xec) at
  (13, 17) in the map (`BOND`), #3 Blond goes, the hero steps to (13, 17) and is hidden,
  the helicopter rises and flies off north-east (`DIDADA`). The removed lamps lie inside
  the window, which grows from about (28, 16) to (18, 11); they would blink through it
  (a guess from the window's arguments, 0x43e880).

### Descriptions and logic records

- **Descriptions** (`describe.ts`, 0x406ae0): the cell's class picks the variant (37
  describe methods, all modelled), the text is the entry of the class's tile type; a
  negative variant is random (0x438850), a missing one shows entry 510.
- **Expert fields** (class 66, tile 0x32 in episodes I, II and IV; Junior's 0x32 is the
  goal, III's a stool): the hero may cross only with at least **state × 10,000 points**
  (0x4264f0: score / 10000 ≥ state, else message 508 "Du brauchst mindestens %ld
  Punkte…"; e.g. 0x0c32 = 120,000). `requiredPoints`; the editor says it in the tile's
  description. Passing also goes through the registration check (below) with that
  number instead of the score.
- **Notes** (class 15: Junior tile 15, episodes I, II and IV tile 58; `noteText`): the
  state is the message, **800 + (state & 0x7f)**. With bit 7 set the tile looks and is
  described as a note ("Ein Zettel. Geh' einmal hin…") and is read on stepping onto it,
  which removes it (0x421660, entry 0 of the touch table 0x47f948). Without it, it is old
  writing (Junior–II) or a micro-cassette (IV): picked up (0x41ef00) and read with
  "Benutzen" (0x4216e0 / 0x4217f0 → 0x4066a0). In episodes with the dictionary (class 8,
  BOOK) the text loses its vowels (`aeiouyAEIOUY`, 0x475058) unless the hero carries it,
  and then gives 300 points; in IV, which has the recorder (class 0xbf), it plays only
  with the recorder (messages 973/974). Every note in the played rooms has its message
  (test); e.g. Junior's 15 notes are messages 801–815, episode II room 105's six notes
  the file listings 833–842. **Verified under Wine** (a game test up to 10e727d, episode I): a note
  with bit 7 shows its message when stepped on (the clock stands until Return) and its
  cell empties; one without is picked up (its first take: 100 points) and "Benutzen"
  shows it without vowels ("Ds Schrft st nlsrlch!"), with the dictionary carried in full
  and for 300 points, every note again (two: 600); either way the note leaves the
  rucksack. In IV a cassette without the recorder shows 974 and stays, without points;
  with it (seen in screenshots) 973 and it stays too. IV's rucksack groups the cassettes
  ("Auswählen") and lists each with a code ("19768" for state 1, "CBB4" for 2; not
  traced).
- **Diary pages** (episode III, class 164, tile 58): page = entry `state` of resource
  1320 (with the room names; date and title, then the text; 0x416400 → 0x4067b0 →
  episode method +0x40, 0x40b370), which marks bit `state` of 0x4fe3c8 as read; the
  page goes into the diary (class 164 in the rucksack). **Verified under Wine**: stepping
  on a page shows it (the first page brings the diary's bonus before it, event 164, 100
  points), sets its bit and empties the cell; the diary is one item (state 0), whose only
  action "Auswählen" lists the pages read by date and title. Only some states have a page
  (the originals use 1, 2, 4, 6, …, 146, mostly even); a state without one is taken
  silently and marks nothing.
- **Junior's own objects** (as the user knows them from playing, 2026-11-09; not traced
  in the code unless said; several descriptions mislead):
  garlic eaten starts a timer (about a minute) during which robots still chase the hero
  but back off a little when a cell away; the trap 0x1c, entered by the hero, fills the
  8 cells around him with electric fence, so a chasing robot dies in it; electric fences
  kill the hero, but with the suit 0x28 worn they push like blocks; the barrier 0x2b
  cannot be entered, but ammunition flies over it; ammunition hitting an insulator 0x09
  moves it a cell, and insulators push fences without the suit; 0x0c lets out an
  erratic hero clone that confuses the robots (they kill it, never it them); 0x2f lets
  out one robot when the hero or a robot enters it (an empty cell stays); the bomb 0x13
  blows after about 15 s (leaving the room does not reset the fuse) and makes a robot
  on every empty cell of the 8 around it, so cells filled with dropped items make it
  harmless (leaving the room at the blast also avoids them, likely unintended); 0x0e
  freezes the robots for about 20 s, when they can be pushed (perhaps at a risk);
  tunnels 0x2a connect to a tunnel facing them, else do nothing; the fly 0x11 floats
  the hero diagonally, reflected by most solid objects (not Junior's water), for a
  random time (saving in flight stores the position but not the flight); a bottle,
  used, makes every wall among the 8 cells around the hero brittle, and they dissolve
  into empty cells a moment later (one bottle, one use); sling and ammunition kill
  robots, androids, android eggs, electric fences and other hostile actors; the puzzle
  0x1a, completed, rings every robot of the room with electric fence after a few
  seconds; stepping on a tree 0x0b opens the exits even while robots live; the hatchery
  0x22 is a robot in the wall that comes out when the hero is near (its high byte not
  known). **The magnet** (0x1d, class 29; code 0x422dd0, 0x422bb0; game test
  2026-11-09): laid with "Benutzen", it turns the arrows orthogonally next to it to
  point away from it (state low nibble 0) or towards it (1) and gives 5000 points once
  (event 256); picking it up turns them a quarter clockwise; "Ablegen" does neither.
  Laid on an arrow cell the code stores it with state | 0x10 (not tried).
- **Packages** (class 109, tile 94: episode II's presents, III's chests, IV's crates;
  `packageContents`): the state is the tile type inside. "Benutzen" from the rucksack
  (0x414150) turns it into that class (0x43a5f0) on the hero's cell (0x433420: as an
  actor where the type is one, e.g. robots in II's "poisoned" presents); an electric
  fence (class 7) kills the hero (message 951). Used: robots, walls, gold, bottles,
  garlic, ammunition, suits, tonic, save clocks, jokers, food, fins, shovels, …
  **Verified under Wine**: III's chest holding gold (0x26) becomes gold on the hero's
  cell, II's present holding a robot lets a robot appear (which kills the hero), one
  holding an electric fence shows 951 and costs a life (the hero starts again). The first
  opening brings a bonus ("Sieh einer an, das Päckchen läßt sich tatsächlich öffnen!…",
  1500 points in II and III). Packages with contents changed in the editor were tried
  in the game by the user (2026-10-29): they give what the editor put inside.
- **Letters** (class 59, I's and II's tile 0x25): the state is the character, drawn as
  glyph `state & 0x7f` of the game font on frame 0 (0x40e8f0). Bit 7 is the only flag:
  drawing the cell sets the object's colour slot 0 to 0 and clears the bit, and the
  letter is drawn without its black border (in our renderer: the grey fill over the
  whole cell); nothing else tests it. Episode I's room 45 uses it for 14 blocks of
  3 × 3 "[" letters (0xdb25) that join into surfaces as decoration. Taking a letter (vtable +0x48, 0x410200; putting one
  down, 0x40e950, alike) counts only A–Z (a–z folded) into the 26 words at 0x4fe2b6 and
  returns 0 for any other state, digits and bit-7 letters included; the magic words
  (0x42ca90) compare the states unmasked. **Verified in the game** by the user
  (2026-10-29): with bit 7 set the letter has no border and cannot be picked up, an "A"
  neither.
- **Magic words** (episode I, text 514; code only, not traced in a game test): the table
  at 0x481ac0 holds 8 bytes per word in the text's order, a wand flag and the handler,
  ended by a null handler. Putting a letter down (0x40e8ba, 0x40eb11) calls 0x42ca90,
  which compares the letters from that cell on with each word; a word with the flag
  counts only while the hero carries the wand (class 0x48, 0x42bcd0): KILL, GOLDED,
  SOLIDOFF, CLEARITY and KILLHIM (as the user knows from playing). A matched word adds
  **1200 points** (0x42b640) and runs its handler. All handlers but ROBOT, DOUBLE and
  GOLD then call 0x42c890, which **re-rolls the laid letters**: from the word's first
  cell east, as long as the cells are letters (class 59), each becomes a random letter
  of a random word: word `random(0, 16)`, then a character `random(0, len − 1)` of it
  (0x436890, both inclusive). So a re-rolled letter is an F with probability
  (1/4 + 2/8) / 17 = 1/34 (LEFT, SOLIDOFF), an I with about 1/12. The letters stay on
  the floor and can be taken again, so laying a word keeps the number of letters
  carried and brings 1200 points.
  **Editing text 514** (code only, not tried): word n is variant n of text 514 in the
  current language's resource (0x42c950 → episode +0x3c → 0x438850; English 1111 has
  its own copy), and its wand flag and handler are entry n of the fixed table. So a
  word renamed keeps the effect of its position (KILLHIM's is the 17th, index 16),
  swapping two words swaps their effects, a word removed from the end (or any variant
  at or above the entry's count, `514:k`; the originals say 18 for 17 words) is
  missing: nothing matches it, and a re-rolled letter that draws it stays as it was.
  Words after the 17th do nothing (neither matched nor drawn). The reader drops
  leading spaces and line breaks, makes the others one space (a space cannot be laid,
  so such a word never matches) and keeps at most 19 characters; the match compares
  the letters' states byte for byte (upper case, as the letters in the rooms). An
  empty variant matches nothing but can be drawn: random(0, −1) = 0 gives a letter of
  state 0. The re-roll draws from the edited words, so they also change which letters
  turn up.
- **The pill** (class 0x4f, episode I's tile 0x46: "Diese Pille sieht recht übel aus…";
  from the code, the user's tries under "Cross-episode classes"): "Benutzen" (vtable
  +0x38, 0x40fff0) adds 5400 to the timer 0x4fe306 (counted down by the main loop,
  0x40177d; unit not traced) and, when it was 0, picks the form 0x4fe310 =
  `random(0, [episode + 0x2c] − 1)`. Meanwhile the hero's step (0x447bc0) puts him in
  mode 2 (+0x16, +0x50; 1 without the pill) and draws him with the **current
  episode's** form shapes, [episode + 0x3c] + form × 12 (0x447770). While it lasts:
  robots' chase (0x445e6f) no longer aims at him but at a random cell; a blast
  (0x41ede4) spares him; an actor walking into his cell meets tile type 2 instead of 1
  (0x44ca7b: the hero counts as the type of his mode), and type 2 is a different class
  object per episode (Junior and I 0x4c77bc, II 0x4c6150, III 0x4c6800, IV 0x4c6884,
  each with its own handler per actor kind: I 0x47f438, III 0x47c83c); and the
  wizard's spell spares him (below). Dying clears timer and form (0x44dbb6); saved
  games keep both in one byte (form in the top 2 bits, so at most 4 forms). How the
  pilled hero kills robots in I is not traced.
- **The wizard's area** (`Wizzard(…, ax, ay, aw, ah)`, check 0x434600): while the
  hero stands outside it, without the pill message 993 ("Der Zauberer murmelt\ MANAMA
  RARARA TABARA") and the hero dies (seen in the game); with the pill event 305
  instead (5000 points in Junior, I and II, I's text 1977 "Dank Deiner guten Tarnung
  scheint der Zauberer Tomaten auf den Augen zu haben…"; III and IV have no entry).
  Once event 305 or 0x11f (the wizard's door) is set the check is off for the rest of
  the game (**verified** in III by the user, 2026-11-02: after one pilled walk out of
  the area, leaving it again once the pill had worn off was safe).
  The check runs in task 0x76, which `Wizzard` starts (0x407f60, the task 0x435ab0).
  While that task exists, **laying letters that make no magic word** (0x42cbbb, the end
  of the matcher) shows text 991 (I: "Der böse Zauberer mag es überhaupt nicht, wenn Du
  hier Wörter legst!") and runs 0x42ca70: the hero dies with the lives set to 1, so the
  game ends. Episode III has **no text 514** (no magic words: every word fails there)
  and its own text 991, four error messages ("FATAL: Illegales Objekt", "…Spielsicherung
  ist von einer älteren Version…"), shown instead. **Seen by the user in III**
  (2026-11-02): KILLHIM with I's wizard showed the "older version" message and ended
  the game. To kill the wizard in another episode, copy I's text 514 (and 990–993 for
  the wizard's own messages) along with the wand.
  **KILL** (wand; 0x42c390) kills the room's actors of kind 0x101 (robots) and 0x104
  (androids; III's snakes), nothing else: with text 514 copied, III's snakes would die,
  its wild boars (0x108), turtles and natives not. **Seen by the user** (2026-11-02):
  KILL in III did nothing (no text 514 there).
  **KILLHIM** (wand; 0x42c820) acts only where the episode maps the wizard (0x4c7218,
  entry 78 of the class → type table 0x4c70e0): with the word's first letter at (x, y)
  it looks for class 78 in (x … x + 6, y − 2); not there: text 992, else 0x410050, which
  places the door only in a registered game (above). Once the door's event 0x11f is
  set, the wizard's task (0x4346c0) replaces his cells (class 78) run by run and, when
  none are left, returns 0 and ends; event 305 (the pill) only stops the area check.
  So **without the door the watch never ends**: every letter put down afterwards whose
  run of letters (the matcher reads the whole run through that cell, exact match) is
  no word ends the game. **Seen by the user in III** (2026-11-02, I's texts 512, 514
  and 990–993 and the wand copied, unregistered): KILLHIM re-rolled the letters, no
  door, the wizard stayed, and the next letter put down killed the hero. With text 514
  copied, KILL killed animals there: those spawned from 0x10c3 (in the user's words
  III's robot equivalent; which of kinds 0x101/0x104 they are is not checked).
  **The door elsewhere:** 0x410050 writes class 80 into the map (0x4332a0 takes
  class | state << 8), not a tile type; only I and II map class 80 (tile 0x47), III's
  0x47 is another class. Any free type of the episode given I's 0x47 (shape,
  description) will do. `Enigma(0x11f)` returns 1 the first time even without an entry
  (0x42bef0: bit set, then always 1; 0 only when already set), so the door comes
  without I's 20,000 points (Junior and I have the entry, III no spare one).
  **Seen by the user in III** (2026-11-02): with I's 0x47 copied to a free type the
  door works there.
- **The old mechanism** (episode III, class 157, tile 0x2a; text 42: states 0 pipes,
  1 boiler, 2 pistons, 3 and 7–10 the drive anchor, 4–6 steam): on entering a room every
  class's hook at vtable +0x1c runs (0x439455); this one (0x4158e0) looks for steam (state
  4–6) and an anchor (7–10) below row 0 and, if room id + 100 exists, starts a task with
  that room's map (0x4155d0). Cold steam (4) waits until episode III's lamp (class 56,
  vtable 0x46c1a0, handler 0x424d20 at +0x38; its text: "…auch noch andere Dienste")
  turns it into 5; then it puffs (5, 6) and, **only in a registered game** (0x42f910),
  counts ticks. After about 128, with pipes, boiler and pistons in a row above the steam
  (x … x + 2, y − 1), the anchor turns and the room's water cells (classes 55, 82) take
  the other room's cells where those are not class 99, row by row from the shores
  (event 0x148). Oracle hint 335: "Ein Mechanismus im fernen Osten läßt Versunkenes
  wieder auftauchen." Room 49 holds the steam at (5, 25) and anchor cells at (7, 25),
  (8, 25); the pipes, boiler and pistons lie elsewhere (room 43 at (10, 6), records in
  rooms 21 and 61; debug room 99 has all three in a row). Nothing in this depends on the
  room or the episode, but only episode III maps class 157 to a tile type (the hook
  table 0x4c6ce0 holds only the episode's classes, 0x43b46a), and the other episodes'
  lamps (0x46c200, IV 0x4698d0) do not light the steam. From the code; not yet tried in
  the game.
- **Registration (shareware limit, 0x42f7c0):** every room change (edges 0x44c6b9, doors,
  stairs) and every expert field checks a number: the score, or the field's threshold.
  Below a random limit it passes: episode method +0x28, I/II/IV 70,000–100,000 points,
  III 90,000–120,000, Junior always passes; with episode +4 set, once more than half the
  episode's rooms are visited (0x4390c0) the number counts as 500,000. Above it the game
  wants a registration: the licensee name (registry `HKCU\Software\TOM-Productions\Robot`,
  value `Licensee`, asked for on the first start, message 515) and a registration number
  (0x4fe2ec, typed into a dialog, 0x42f550, and kept in savegames) that must match a
  checksum of the name and an episode constant (0x42f910; episode vtable +0x2c: Junior and
  I 0 (base 0x44c9c0), II 0x01967385, III 0x00534542, IV 0x01436363; the high and low
  halves XORed seed the random generator 0x436850). Otherwise message
  999 ("…lass' Dich bitte registrieren", www.tom-games.de) and the room change does not
  happen. Not tried in the game (no test went above these limits).
  **Registered only**, whatever the score (the name must be set and the number match,
  0x42f910): episode I's hidden door behind the wizard's throne (`Wizzard()`, 0x407ec0:
  room 228's `Wizzard(23, 4, 2, 12, 12, …)` = the door at (23, 4) to room 2, the cinema,
  at (12, 12)). The magic word KILLHIM (text 514, needs the wand; 0x42c820) laid with the
  wizard (class 78) in the 7 cells two rows above it lets 0x410050 place class 80,
  WIZDOOR, there (event 0x11f), elsewhere message 992 ("…nicht der richtige Platz für
  diesen Spruch"); the door's state 0 handler (0x4100c0, vtable 0x467410 +0x10) sends
  the hero on. Room 228 has no other way out. Then episode II's bus east to a room
  of 100 or more (0x44a845: room 6's `BusEast = 683`; unregistered it goes to room 53)
  and episode III's old mechanism (above). The other uses of 0x42f910 are the room
  change check itself and its dialog (0x42f4f0, 0x42f660 resume the blocked room change);
  the episodes' code only keeps the number in savegames.
- **Circuits** (`circuits.ts`, episodes I and II; in III too with I's classes, see fan
  episodes): nothing but cells. LETTER cells (class 59) `1`/`0` are the sources, GATE
  cells (class 76, items the hero carries) the wiring by state (0–8 a gate's operator:
  OR, AND, NOR, NAND, XOR and the four with an inverted input; 9 NOT; 0x0a ─, 0x0b │; 0x0c ┐ and 0x0d ┘, turning west; 0x0e a
  gate's inputs half, west of its operator, A from above it, B from below), circuit
  nodes (logic records of type 11) the outputs. Taking or putting down a GATE piece
  (0x40fdf0, 0x40fc50; not letters, not entering the room) makes the game evaluate every
  node in columns 1–37, rows 2–26 (0x40f700), row by row: it traces from the cell west
  of the node (0x40f9a0, comparing class | state << 8 of the one-layer map, so pieces
  put down on other objects count) and stops at the first cell that does not continue
  the trace; anything but a `1`/`0` at the end counts as 0. Cells are found as
  x + y * 40 without a column check: west of column 0 the trace goes on at column 39 of
  the row above (read from the code, as `traceCircuit` does). In I 128 this cannot be
  used (**verified under Wine** with the driver): the hero takes a GATE piece by walking
  onto it (first take: 100 points) and both rucksack actions, "Ablegen" and "Benutzen",
  put it on his own cell, so the only column-0 cell he could reach, the west exit
  (0, 15), takes him to room 127 instead; the `1`/`0` letters there are not taken when
  he walks onto them. A node that changes places
  or empties its stairs cell (0x433300: not on water, stacked on what lies there;
  turned off, the cell becomes empty) and casts or drops a light (byte 8 holds it at run
  time). A node is drawn as its record's cell with a BULB on top (class 77, lit while
  byte 7 is 1; 0x4328f0's case 0x4329f2). **Verified under Wine:** the bulbs in I 128,
  II 142 and I 99 match the game's screenshots. The final node (the last with byte 1
  bit 0 in the scan) waits until every scanned node is on, **itself included**, then
  places its stairs (event 0x127; bit 1 remembers it) and takes them away when one goes
  off. The gates' outputs match the truth tables in the GATE tile's own texts (test).
  **Verified under Wine** (`pnpm test:game`, episode I's start room): every gate (OR,
  AND, NOR, NAND, XOR, the four with an inverted input) under all four inputs and NOT
  under both, 38 circuits whose nodes the game lights as `roomCircuit` does.
  In the originals every node is open: the hero builds the circuits from pieces lying in
  the room (I 128: spare pieces in racks, a final node behind an electric fence that
  pieces can be laid over; II 142: `1` and `0` legs that meet where a gate's inputs half
  belongs).
- **Logic records** (`records.ts`, every byte the game reads), all 1177 in the game
  classified: 1 stacked (object on another cell; byte 1 its level, e.g. bridges), 3
  buried (dug up with the shovel), 5 spawner (robots near the hero), 7 native (episode
  III's friendly native, selling an object for gold), 8 travelling actor, 11 circuit node
  (episodes I, II; lit nodes place stairs, episode I room 128's final node the stairs to
  228, II 142's node those to 242), 12 oracle (one effect per direction it is walked
  into), 13 teleporter (every byte decoded, `records.ts`: byte 7 its condition, byte 1
  bits 4–5 are set only by the game for the exit a type 8 actor leaves open, bit 2 and
  byte 9 are never read; episode III's teleporters with a condition hold 157 or 158 in
  byte 9). On loading a room the game converts the record cells to classes
  and old types (0x432e70: 2, 10 → 13; 6, 9 → 12; 2 and 6 with the room in byte 4 and x
  in byte 5; none in the originals, which use only types 1, 3, 5, 7, 8, 11, 12 and 13;
  other types show their cell and do nothing, type 4 draws nothing, code only), then turns every **overlay object into a type 1 record** on its base cell, in a
  table of 200 records (0x4327c4, 0x432e06; so records plus overlay objects ≤ 200, the
  originals reach 114); a logic cell in the overlay is dropped. **Verified under Wine**
  (episode I room 43 and the others' start rooms, records next to the hero): a stacked
  key is taken (`Possess`) and leaves the lower cell; a teleporter with flag 0x02 follows
  `Teleport()`, one to a missing room does nothing, one in the overlay does nothing; a
  spawner lets robots appear that kill the hero within seconds, not with StationBOff 4;
  a native record lets a native appear. **Oracles** work only once their symbol lies in
  the room: a 2×2 block of tangram pieces (tile 0x50, items the player collects and lays
  out) whose states are the oracle's pattern (`readOracleSymbols`, 0x47be54, 10 patterns;
  0x412860, which then draws the pieces as solved). **Verified under Wine** (episode II
  room 43): with the symbol, an oracle walked into northwards sends the hero to its target,
  eastwards it shows its hint, message 330 + n, and vanishes (the tested
  oracle 0 has none in episode II, which has 331, 332, 334 and 339), westwards it turns
  into its object, southwards it vanishes and kills (text 945); with one piece wrong
  nothing happens. Every byte of an oracle record is decoded: once found, the symbol
  is remembered in bit 4 of the oracle's state (set by 0x412860, written back to the
  record by the step-on handler; **verified under Wine:** with the bit preset the oracle
  works without any pieces laid out); the rest from the code only: n from 10 on reads past the 10 symbols (pointers, no
  pieces match). Only episode II's oracles vanish after north and east (episode flags
  0x4000 and 0x8000, see "Episode flags"; III's stay; **verified under Wine** in II
  room 43 for north). Vanishing sets the cell the logic cell shows to 0 (0x4332a0 →
  0x4331a0): the record stays, showing an empty cell, which the hero walks onto.
  Oracles that stay can be used again and again (sent once more, the hint again)
  before the hero turns one into its object, which changes how an episode plays.
  **West into a copied type** (Junior, game test 2026-11-09): with the swimming kit's
  flippers (class 111) as its object the oracle turns into them (3500 points, no box);
  the hero walks through the cell during the turn and takes them on stepping off and on
  again. The laid tangram pieces can still be picked up afterwards. Every use is event 262 + n (0x42bef0: 3500 points
  once per game; **verified:** a use gives 3500 points). Byte 7 is never read (III's hold 0,
  6, 7); byte 1 only for what every record type has: bits 6–7 a level (the step-on
  check's default case 0x44c8d2), bit 5 dissolves the record into its cell when the
  room is stored on leaving (0x431f20; all originals 0; **verified under Wine** in II
  room 43: after leaving and coming back the oracle was a plain cell that blocks the
  hero and does nothing, even with its symbol laid; likewise a teleporter). The editor shows the symbol (in the episode's tangram pieces, `tangramTile`: by class
  0x5f, so a copy elsewhere, e.g. IV's kit at 0x48, shows right),
  the hint (its message id editable, 330–345, which sets n) and "Symbol found".
  Also **verified:** using the shovel on a buried record digs it up (bonus "…gelernt,
  die Schaufel zu benutzen!"); a circuit of letters 1/0, wires and an AND gate lights
  its nodes, which place their stairs, once a circuit piece is taken (the game evaluates
  circuits only then); the hero walks up a ramp and along an episode IV bridge over a
  canal, and across under its deck.
- **Travelling actors** (record type 8, `SetMan`): byte 8 is converted on scene load
  (0x432728): with bit 0x80 an index into the episode's actor kinds (episode +0x34, e.g.
  episode I 0x475c38: 0x100…0x105), else a tile type (its class); the originals use 0x83
  = kind 0x103 = **the dealer** (class 0x2c, buys platinum for points, sells items for
  gold, 0x448440) and 0x85 = kind 0x105 = **the thief** (class 0x4a, tile 0x40 in
  episodes I/II, "helps poor people", 0x41f470: walked into, it picks floor(n / 2) + 1
  times a random index 0..n among the n items carried, both ends included, so a pick can
  miss; a picked item goes unless its class is protected (table 0x41f5c0 by class −
  0x0f: notes, garlic, ammunition, answers, save clocks, cables, pens, corn, 0x49), and
  if one went, event 300 (I: 10 points, "Vor dem Dieb solltest Du Dich in Zukunft in Acht
  nehmen") and message 513's "Vielen Dank", else "Oh, Verzeihung". **Verified under
  Wine**: of four books it took two, 10 points; of two notes none).
  The actor walks towards the hero and stops next to it (no pathfinding; 0x4480d0).
  Once the hero dealt with it (trade, theft) it wanders at random, and stepping into an
  edge wall it vanishes and leaves a teleporter there for 1–2 s (0x420c30, task 0x8a) to
  the record's room at (x, y): following it at once takes the hero there. The actor is
  not moved into that room. **Verified under Wine:** a type-8 record added to episode I
  room 43 lets the dealer appear and walk up to the hero (bytes 0x03 and 0x83 alike;
  tile 3 is class 3, which happens to map to the dealer's kind); walked into, he offers
  his items (cursor keys, Enter buys, Esc ends); after the purchase he wandered off and
  left through the bottom wall, which stood open briefly. **Verified by playing** (the
  original game, many times): following a leaving actor through that opening takes the
  hero to the record's room.
- **Actors** (`actors.ts`): entering a room (0x42b6f0) goes through rows 1–28 (row 0
  is never loaded) cell by cell: a native or travelling actor record lets its actor
  appear and leaves its cell in the map, then the cell's class gets its room-load
  method, from the top of the cell down (0x433110: an overlay object is a type 1 record
  on the base cell). Clearing the top of such a cell brings up the cell below
  (0x4331a0), which is loaded too if it differs from what was there in class or state
  (0x42b8cf): a robot under an object that stays, or under a robot in the same state,
  never appears; under a robot in another state it does. **A robot cell's state does
  nothing else** (code only): the load method (0x40a8e0) takes only x and y and creates
  kind 0x101 without it, the describe method (0x40e6d0) always gives text 2, the frame
  method (`NIBBLE`) has no shape to pick from in I, and `RandObj` compares states only
  for an argument with one (the originals use plain `O_ALIEN`). The originals have
  states 0–8, 0x0c and 0x0e (I: 0x0102 in rooms 23 and 53, 0x0202 in 53, 65 and 99,
  0x0302 and 0x0502 only in the debug room 99; II room 51: 1–8 side by side), perhaps
  left from an older version. Every actor but the hero joins the
  room's actor list (0x53e9a8, appended by 0x44c140). **Robots' sprites:** a robot takes
  `_Aliens` sprite (length of the list, itself included) mod episode +0x2c (0x445bd0 →
  0x445b60; IV's robot 0x44ac70), so a room's first actor, if a robot, takes sprite 1;
  +0x2c counts the sprites before the one with frame count 0xff, and Junior to III
  decrement it (0x40e049, 0x408ca6, 0x409ec6, 0x40b12f): 7 there, 5 in IV. Their 8th
  sprite is the scorpions' (robots from sand heaps, 0x44dcf0 with flag 1: sprite number
  +0x2c, its own colours). **Colours:** three distinct random colours 8–14 unless the
  episode flags (+8) have bit 0x20 (only III's constructor sets it) or the robot is a
  scorpion (0x445c4b: three draws of random(8, 14), each repeated while it equals an
  earlier one; `randomRobotColours`); IV's robot (class 0xbd, 0x44ac70) always copies
  its sprite's colours and reads no flag (`robotsTakeRandomColours`). The colours are
  the XOR colours of the sprite's three planes (descriptor +8, drawn by 0x428f70).
  **Other actors** are drawn with their
  class's shape (episode vtable +0xc): `_Rob_object` of the class's tile type, as the
  map; in Junior, I and II the registry option `AltShapes` (bit 4 of 0x4c5d88, off by
  default) replaces a list of types (0x4757a0, 0x476d68, 0x479a70) with the shapes of
  SHAPES 1003 (Junior) or 1903 (I, II), 0x43b220; IV draws class 0xdc (tile 0x74, in no
  room; the ending's helicopter, see room scripts) with `_Bond`. `_Dealer`, `_Android` and `_Hero1` in 1003 are never looked up.
  **Verified with the driver** (`pnpm test:game`, episode III's start room with robots,
  turtles, boars, snakes and a native, rows 0, 3 and 5, stacked robots): the game's actor
  list (class +0x16, sprite +0x28) is the order and the sprites `roomActors` and
  `robotSprite` give; the robots' colours were their sprites' own.
- **Actor kinds:** creation (0x44dc60) maps kind 0x100 + n to a class via 0x47ec98
  (the other six dwords per entry are never read; 20 factories registered by class id,
  0x44d4e0). Kinds: 0x100 hero, 0x101 robot, 0x102 the hero's double (class 3), 0x103
  the dealer (class 0x2c), 0x104 android (episode III: snake), 0x105 the thief (class
  74, tile 0x40), 0x106 turtle, 0x107 friendly native, 0x108 wild boar (the last three
  episode III), 0x109 episode IV robot, 0x10a episode IV tile 0x0c.
- **`RandObj(O_X, min, max)`** (0x4073a0, `randomPlacement`) keeps the room's number of
  tile type O_X between min and max: it counts what is there (0x407650: per cell of
  rows 1–28 the class of the actor standing there, else of the top of the cell, 0x433230,
  compared with the object's class and its state, if the argument has one; the script
  runs once the room's actors are there, so natives, the dealer and the thief count too,
  and a cell with an overlay object counts once), removes random ones above and adds
  missing ones on empty cells, 20 tries each. Empty means 0x433230 gives 0: no actor and
  an effective value of exactly 0, class 0 in state 0, which includes tile types
  without a class of their own (the shared empty class) and logic cells whose record
  shows such a cell, i.e. records on floor (actors aside, 7–111 cells per episode more
  than "base and overlay 0"; the hero's arrival cell is not known to `randomPlacement`).
  Robots and androids go within ±10 columns / ±5 rows of a reference point on the far
  side from where the hero entered (0x4fe30b/0x4fe30c, set when walking off an edge,
  0x44c5a0: entering from the west (25, 14), east (15, 14), north (20, 22), south (20,
  7); the bus (20, 14); teleporters and stairs keep the old one), other objects anywhere
  (x 0–39, y 1–28).
- **Robot-free room** (code only; 0x4fe3bc, a word in the saved game state, episode
  code +0x158): in that room no robots (kind 0x101 / class 2), androids (0x104 / class
  0x2d) or worms (class 0x45, tile 0x37) are created (0x44dc60, 0x44d520), and hatching
  sources (0x4237e0's task 0x433e80) release nothing. It is set by episode II's
  **telephone** (tile 0x5f, class 110, 12 rooms): using it asks for a number (text 400,
  4 digits, 0x41e4d0), dialled numbers are looked up in the table at 0x47efe0 (32-byte
  entries: number +0x08, text +0x0c, handler +0x18; 1141 wake-up call 402, 1131
  telegrams 403, 1191 time 404, 110 police 405, 112 fire brigade 406, 3786 travel agency
  407, 9991 "Ghostbusters" 408). The Ghostbusters (0x41e100) ask for a room number and
  then a credit card number; `atol` of it = 0x32a079 (**3317881**) stores the room for
  good (later calls say "still busy in room %d"), any other number stores −1; the next
  call ("you again, the number was wrong") then probably resets to 0 (its prompts have
  no input fields and the room is read from an empty buffer), a wrong number in that
  path stores −2 (never again). Not modelled (game state, not level data).
- **Scorpion sand** (sand, class 39, states 6 and 7: "Unter diesen kleinen Häufchen
  verbergen sich stachelige, giftige Gesellen"). An actor stepping on a cell calls its
  class's vtable +0x0c (0x44c6f0 → 0x44c98d; `touchMethod`), which for sand picks a
  handler from a table by the actor's kind (0x100 + n: entry n). Each episode group has
  its own sand class object: Junior and I vtable 0x46bd00 (table 0x48011c), II and III
  0x467c70 (0x47bcd4), IV 0x469e70 (0x47df58). In the first two the hero's entry (and in
  II and III a native's) is 0x41f9d0: the heap becomes plain sand and a scorpion comes
  out (0x44dcf0: a robot with the scorpion flag, at the cell stepped on); robots may not
  step on it. In IV every kind gets 0x41eca0 or 0x446f10, so its heaps are only sand
  ("Noch mehr Sand", text 49 there). **Verified under Wine** (a game test up to 10e727d, a heap
  next to each episode's start): in Junior to III the hero stepping on it leaves class
  0x27 there and one actor in the room's list, in IV the heap stays and no actor
  appears (first seen playing IV). `cellActorSource` and `calmRoom` follow
  it; IV's one heap (state 6) is no longer an actor source. **Known from playing:** a
  scorpion walks around and can kill the hero, and after a while burrows into the sand
  again, whatever it is doing; with the driver, about 2 s after it came out it was gone
  from the actor list and the cell was a heap again (state 6 or 7). Where the game
  decides that is not traced.
- **The dealer's goods** (code only): both constructors (record 0x448ad5, `SetMan`
  0x448c8b) take the goods table from the episode (vtable +0x10: address, entry count,
  most goods shown) and then build the offer once (0x448440, the only caller): a count
  `random(5, most)` (0x436890, inclusive) and that many distinct random entries (a
  128-bit used set); nothing in the record chooses goods, so every dealer of an episode
  sells from the same table at the same prices, rolled anew at each appearance, whatever
  the hero owns. An entry is 4 bytes: **class id** (not tile type), state, price in gold
  (word): the game's run-time form of an object (class | state << 8). The offer line
  names the class's tile type (0x4c70e0[class], 0x4485af), buying hands class | state
  to the inventory (0x42c010); a package (class 0x6d) holds a class in its state, turned
  into its tile type when offered (0x448565). (Corrected 2026-10-27: read as tile types,
  episode I's class 0x40, a BARRIER item, became the thief, II's 0x66, FOOD, fire.)
  Junior 0x479a20 (19 entries, 5–8 shown; 0x40e1e0), I 0x475730 (27, 5–10; 0x408de0), II
  0x476ce8 (31, 5–8; 0x409fe0), IV 0x478bf8 (18, 5–8; 0x40d6c0); III has none (the base
  method 0x40be40 returns null and the constructor gives up, so no dealer there). By
  the tiles of their classes (unnamed ones as tile type), all four sell SLING 14, GARLIC
  2, TREE (0x0b) 20, BOTTLE 10, 0x09 5, SUIT (55 in Junior, else 85), AMMU 5, MAGNET
  10, 0x1c 15, TONIC 30/32, SAVE 28/48; all but IV 0x0c 22 and PUZZLE 0–3 at 8; Junior
  also FLY 25 and KEY 9, 3; I SICKLE 27, 0x39 1, NOTE/0x1c 4, BARRIER 7, 0x12/2 12, LAMP
  15 and KEY 2, 5, 9, 7, 8 (10–14); II like I (no NOTE, no 0x12) with KEY 6, 3, 1, 15
  (25–35), WAND 60, FOOD 15 and 5, GIFT (holding class 0x71) 30, MONEY 3, KOMPASS 17,
  AMMUL 25; IV KEY 6, 3, 1, 15, LAMP and FOOD twice. More
  entries need a code patch (the count is an immediate); a table of fewer than 5 would
  hang the distinct pick. Esc pays (0x4487d0): marked goods costing more than the hero's
  gold (0x4fe30e) take all of it and give nothing (text 507 entry 4); otherwise event
  0x101, the gold is paid, and goods the inventory does not take (0x42c010) are placed
  on the dealer's cell (0x433300; then text 507 entry 5).
  **Editable** (`dealer.ts`; code only: **no game test**, never tried in the game): the goods method is
  `mov [eax], count; mov [ecx], most; mov eax, table` (immediates at +0x0b, +0x11,
  +0x16), so `withDealer` rewrites the table's entries in place and both counts. The
  table has no room to grow (a 4-byte pad, then other data): at most as many goods as
  the original (`dealerCapacity`), fewer are fine; at least 5 (the distinct pick);
  most shown 5–10 (the offer holds 20, 0x448458; more than I's 10 not tried) and no
  more than there are goods. Giving III a dealer would need a goods method of its own
  (a vtable entry and code).

## The editor (`pnpm editor`)

A static web page (Vite build, relative paths, no server; module scripts need any static
web server, not `file://`). The exe is read in the browser and never uploaded.

Supported:

- open/drop an exe (in development `reference/GameOfRobot.exe` opens by itself)
- episode and room selection: the room's title opens the room picker (the episode,
  "Go to room" and the episode's rooms, edited ones marked); the status bar along the
  window's bottom has the last message left and the hover line (the cell under the
  mouse, what the game says about it) right; the page is the window's height, the room
  (as large as its column allows) and the side panel scroll on their own
- room drawn exactly as the renderer draws it (cell image cache, per-cell redraws); a
  room with a backdrop (house interiors, see room connections) shows the backdrop room
  slightly dimmed in its class 99 cells, in the view and on the map; painting over its
  marks at (0, 1) and (39, 1) removes it
- painting base or overlay with a tile from the episode's tiles (those its rooms use in
  that layer, and the tile types copied from other episodes in each state their shape
  has a frame for; the base layer's also those only logic records hold, e.g. IV 185's
  teleporter wall 0xd044; both layers' also those the rooms place while the game runs,
  `placedTiles`: constant objects of the scripts' `SetObj` calls and circuit nodes'
  stairs, e.g. episode I's stairs down 0x003d, which lie in no room; robots show their first sprite on an empty cell (Junior to
  III draw nothing as tiles, IV's tile is a "?" the game never shows), in random colours
  where the game rolls them (fixed per palette and per cell, following the flag); other invisible tiles a hatching; a filter
  by name, text or hex value) or any hex value; right click picks; dragging fills lines;
  the last 12 tiles painted with (per episode, kept until the page reloads or another
  exe or mod is opened) in a row above the palette; undo/redo
  per stroke; grid (G); Dark (D) draws the room and the map as dark as the game
  on entering (the darkness setting; scripts and light sources are not modelled);
  Walkable (W) shades the cells that keep the hero off and hatches those he steps on
  only sometimes (`heroSteps`: the ways through woods that need the hiking boots, doors,
  pushable blocks…), so paths through woods and mazes stand out
- tools Paint (P), Fill (F; the connected cells of the clicked value, 4 neighbours,
  within the selected area if clicked inside it), Select (S; drag a rectangle) and
  Inspect (I; opens the tab of what is at the cell: its logic record, else the actor
  placed there, its row marked, else the circuit it belongs to, else the Record tab);
  L switches the layer; tools and layers are segmented buttons (radio buttons
  underneath), so the header takes three short rows; the Area
  buttons and keys work on the selection in both layers: Copy (Ctrl+C), Cut (Ctrl+X),
  Clear (Delete), Fill (the area's cells of the current layer); Paste (Ctrl+V) shows the
  clip under the mouse until a click puts it down (Shift+click: again, Esc or right click:
  stop), in any room or episode; logic cells take their records along (new slots, the
  same ones where free), the records of covered logic cells go, a paste beyond the game's
  200 records and overlay objects is refused; positions in records that lay in the copied
  area move with it (`movedRecord`: a circuit node's stairs, an oracle's or teleporter's
  target in the same room, which then is the room pasted into); each one undo step
- layout: the room fits the window's height with its exits around it (north above, south
  below, west and east written vertically at the sides; doors, stairs, bus, oracles,
  teleporters and actors in a line above); the column right of it has the tool and layer
  settings (always visible) and tabs (what is edited first, from the cell out: Tiles,
  Record, Room, Script, Episode, Texts; then what is there to look at: Actors, Circuit;
  keys 1–8) that scroll on their own, its width can be dragged (remembered in
  the browser); clicking a logic cell opens the Record tab, which with no cell selected
  lists the room's records (click selects the cell, hover outlines it; Escape drops the
  selected cell and goes back to the list); the tab buttons tell what is there without
  opening them (`SidePanel.setState`): dimmed and dashed when empty for the shown room
  (no records, no actors, no circuit nodes, no script, no dealer), a badge with the
  number of records, of actors and RandObj calls, the circuit's nodes on of all (orange
  with problems), ● for a script (✎ in orange while a draft is not applied), ● in
  orange for an edited dealer; the tooltip says it in words, with the tab's key
- help (button "Help", key ?): a dialog with two pages, the keys and mouse buttons and
  the game's console commands with the opened exe's object names (`help-dialog.ts`;
  the ? next to the Console chip opens that page); keys typed in a dialog do not reach
  the room
- exits: N/S/W/E targets incl. script changes; arrow keys follow fixed exits, Page
  Down/Up the doors and stairs in or down (+ 100) and out or up (− 100); per
  direction the exits byte's setting (neighbour / outside / none) can be changed,
  undoably (`withExitMode`)
- map (button "Map", key M): the episode's rooms as thumbnails on their grid (row =
  tens, column = ones of the id, one block per hundred), named; between grid
  neighbours one arrow per direction: green open (exits byte), orange open but with exit
  tiles that do not arrive on exit tiles of the neighbour, dashed opened only by the
  script, grey closed; clicking an arrow opens or closes that exit (undoable); badges
  for the other links (doors, stairs, teleporters, oracles, actors, outside, far script
  exits) go to their room; clicking a room opens it; free spots next to rooms (not in
  column 0) show a + that adds a room there; the map scrolls on its own, within the window
- visited rooms go into the browser's history and address (`#3/147`): the browser's
  back/forward (buttons, Alt+←/→, mouse buttons), the editor's own ◀/▶ buttons (showing
  the room they lead to) and Backspace move between them, across episodes; loading the
  page with a room in the address opens that room
- the room's name next to the title (and in the room list's, exits' and history's
  tooltips; the description in the name's tooltip), editable in place: written
  in the episode's style into the German texts (episode III: resource 1320, keeping a
  description), saved CRUNCHED; rooms showing the name of the room 100 below rename
  that room; empty removes the name; undoable
- the description of the room's name in the Room tab (rooms with a name; caves and
  cellars that of the room above): lines as typed, applied on leaving the field or
  Ctrl+Enter (Escape reverts), in the entry's form or the episode's (see Room
  descriptions above); empty removes it; undoable
- rooms added ("New room…" below the episode, or a map's + slot) in a dialog: the id
  (1–1023, at most 200 per episode; a free one after the shown room is offered, never one
  ending in 0), checked while typing (taken, out of range; its grid neighbours and how
  their exits stand, also across a row's end or a hundred; rooms ± 100); the content:
  walls and exits (a wall chosen from the episode's wall tiles most used on the originals'
  edges, by class: 6, 199 walls, 93 rock, 215/216 episode IV's walls; five exit cells in
  the middle of each edge, like most Junior and I rooms: exit tiles, or the barriers
  the originals have on edges (class 100, tile 0x55, closed like exit tiles while
  enemies are about, see room connections; the default in episode III, whose rooms
  have no exit tiles); **verified under Wine**
  in episodes I, III and IV: the tiles towards existing rooms open, walking out arrives
  there; III's originals use no exit tiles at all), empty floor,
  a copy of any room (the shown one by default; cells, records, tags, script), or the
  interior of the room 100 below (episodes II–IV, `interiorCells`: class 99 everywhere,
  so that room shows around it; at each of its doors into buildings a door out at the
  same cell with walls beside it and two cells of floor where the hero walks on, at its
  stairs down stairs up; picking it moves an offered id to the shown room + 100; with a
  cell picked there (Select tool, one cell, or Inspect), new stairs down at it and up in the interior, in the same undo
  step, e.g. for a floor above an interior (episode II's 244 over 144 shows 44 around
  it, like 242 over 142); the dialog names the room drawn around it and episode II's
  key; **verified under Wine**: a generated 115 under room 15 is entered with the key
  and left northwards, a generated 244 by new stairs in 144); and
  whether closed exits of its neighbours open towards it; one undo step. "Go to room"
  opens a room by id. Rooms deleted ("Delete room…" next to the name; not room 1, the
  title screen with the global script, nor the start room; the confirmation names the
  rooms whose exits, passages, records or scripts lead there, which then lead nowhere;
  the name stays in the texts); undoable
- "Test in game": the edited exe with the episode starting in the shown room, the hero
  at the picked cell (Select tool, one cell, or Inspect) or the episode's (edited) start cell; `pnpm editor` runs it under Wine
  (`/play` on the dev server, only for requests from the editor's own page;
  `harness.py play`, the game window on this display; the episode is chosen by hand;
  when the harness refuses, e.g. without DISPLAY, the editor says why and downloads the
  exe), the static build downloads it; with the Console chip on (kept in the browser's
  store with the work, not forgotten with it) the game's command console is on in that
  exe only (`withConsole`; never in "Save exe" or mods)
- tile names (items) and the game's descriptions in tooltips and the hover line; logic
  cells say what their record does, notes and diary pages their message, packages what
  they hold (drawn in the hover line)
- the data some classes keep in their state (`cellData`/`withCellData`): a package's
  contents (a tile type with a class; an electric fence is flagged), a note's message
  (800–927) and whether it is read when stepped on (bit 7), a diary page, an expert
  field's points (steps of 10,000 up to 2,550,000) and a letter's character (printable
  ASCII) and whether it is drawn without its border and cannot be picked up (bit 7). A
  field under the current tile sets it for painting, one in the Record tab changes the
  selected cell (base and overlay, one undo step; a click on a package's contents puts the
  current tile's type inside, a right-click paints with them); ✎ opens a note's message or
  a diary page in the Texts tab (an entry not there yet is created when written), "New"
  takes the first message from 800 on that has no text and no note shows
  (`Editor.freeNoteMessage`) and opens it there. The current tile's preview and the recent
  tiles draw a package's contents small in its corner (the room view draws the package as
  the game does). The palette offers these classes in one tile per look (rendered pixels:
  one package, one expert field, a note and old writing, each letter) instead of every
  state the rooms use
- logic records: clicking a magenta cell (or any cell with the Inspect tool) opens an
  inspector with the record's fields per type (cells with previews: click takes the
  current tile, right-click paints with the cell; target room with
  "Go", which marks the cell it leads to with a bullseye until another room is shown
  (Ctrl+click on a teleporter, oracle or travelling actor in the room does the same,
  `recordTarget`), arrival position, a travelling actor picked from the episode's actors, spawner radius/period, a native's object, price and chatter,
  circuit stairs, an oracle's symbol, its hint shown (330 + n: the cell's state sets it) with its text, "Symbol found", a teleporter's condition and message,
  …, "Gone after leaving" (byte 1 bit 5, every type)) and the raw
  bytes; change the type (listed by number), add a record to a plain cell
  (in the base layer, where the game keeps them; it shows the cell it replaces, lowest
  free slot, refused once records and overlay objects fill the game's 200), remove one
  (the cell becomes what it showed); all undoable; an edit keeps the inspector's
  controls (`patch.ts`), so focus stays and Tab goes on to the next field
- circuit (tab Circuit): the room's circuit evaluated as the cells are now
  (`roomCircuit`): how many nodes are on, the final node's stairs and what they wait for,
  per node on/off/no signal with where its trace stops, problems (nodes the game never
  evaluates, broken pieces, extra final nodes, stairs on water or on top of objects, the
  bytes the game keeps at run time not 0);
  in the room each traced cell framed in its signal's colour (amber on, blue off, grey
  dashed none), the nodes' bulbs lit as the circuit lights them (in the list too), nodes
  the game never evaluates framed red, broken ends as crosses, the stairs nodes place; a palette of the pieces (`1`, `0`, every GATE state with the game's
  graphics) to paint with, and "Add node" at the cell selected with the Inspect tool
- actors (toggle "Actors", key A): marks where actors appear (ring: placed in the map;
  dashed: appear later or from a record; spawner radius; arrow: heading somewhere),
  robots drawn with the `_Aliens` sprite the game gives them (by their place among the
  room's actors; Junior, I and II roll random colours for them, here picked by room and
  cell, so they stay while the editor runs; the flag 0x20 gives their sprite's), actors from records (dealer 0x2c, thief 0x40, natives) with the tile
  that names them, their logic cell then only framed; the hover line describes such an
  actor once (by its record); a list (tab Actors) groups them with name, origin and positions (click
  to select), plus what the script's `RandObj(…)` does with the room's current number
- the room's settings (tab Room): darkness, points for the first visit, music (the
  episode's pieces, the ones rooms play first), episode III's flags (dizzy, labyrinth),
  each change one undo step; the original editor's save date
- the room's script (tab Script): names explain themselves on hover (functions,
  game variables, `O_` constants as tiles, message ids as their text, room numbers as
  room names, `Enigma` entries as their points and text), calls with plain coordinates (`SetWarea`, `SetObj`, `Area`, …) outline
  their cells on the map; the bytecode on request; Edit (CodeMirror, marked up the same
  way while typing, its own undo, completion of the game's functions with their arguments
  as fields, variables, constants and the script's own variables) compiles while typing (errors with line and column,
  syntax errors underlined where they are) and Apply sets source and compiled script as
  one undo step; a draft not applied stays with its room when another is shown (status
  line, ✎ in the room list) and comes back there until Apply or Cancel; saving says
  which drafts are not saved; another exe or mod drops them; handlers are marked (a bar along their lines, a line above naming the
  events, a warning below one that has no `return` and runs on, naming the handlers it
  registers again)
- buttons: in every dialog and editor Cancel comes first, the confirming action last and
  filled (Create, Apply, Delete room); actions that remove something are red; "Save
  exe" (once a mod is in use "Save mod") is filled while there are unsaved changes;
  questions (deleting a room, discarding changes) use the editor's own dialog, not the
  browser's
- save: downloads the exe with all edited episodes and texts (without a work store, see
  below, warns about unsaved changes on leave)
- tile types from other episodes (tab Kits, `tile-types-view.ts`; mod kind
  `tileTypes`): the copies, each with its picture in this episode, removable (×, not
  while rooms use the type); a form: the episode (Junior … IV), a type with a class
  there (named, its picture in its own palette), the free type it goes to (the same
  number where free, else the first that is no copy yet; free: no class in the exe as loaded and no room uses it, or a
  copy already, which it then replaces); "Copy". Each one undo step, which makes a new
  base (`Editor.setTileType`): text entries edited before stay as they are, the copied
  description comes along; refused: a copy of a copy, a type without a class, a type
  an edited dealer then lacks. Warned (not refused): a type whose class the episode has
  already by another type, own or copied (`Editor.classTakenBy`; the form says so, the
  list marks such a copy ⚠): the game's map holds classes, so in the game the copy is
  that other type (see "Cross-episode classes in general"). The tiles, names and drawings follow at once; the tile
  list offers a copy in each state its shape has a frame for and each state its type has
  in the source episode's rooms (a letter's state is its character: I's 0 and 1, A–Z). A copy
  whose class shows texts of its own (`classTexts`: the oracle's hints 330 + n and 945, III's timber 994 and hammer 285) that the episode lacks gets "Texts", which copies those its source has (II's
  oracle: 331, 332, 334, 339, 945) in one undo step. **Tried in
  the game** (by hand): Junior's book copied to IV and placed next to the start, taken:
  its first-take box came and its points were added
- events from other episodes (tab Kits, `events-view.ts`; mod kinds `events` and
  `copyTexts`): the entries the mod sets (entry ← episode and entry whose text it
  copies: event id, points), each removable (×: the entry as the exe has it, its text
  copy gone too); a form: the episode, one of its events (entries from 128 on, not its
  unused ones, as loaded) whose id this episode's table lacks, the free entry it goes to
  (`Editor.eventTargets`, `freeEventEntries` for the episode as edited: Junior 37, I
  22, II 4, III 1, IV 16; those without a text or sound of their own first, the first
  no copy has); "Copy" sets the entry's id and points and copies text 1800 + n
  (`Editor.copyEvent`). Each one undo step, which makes a new base like a tile type
  copy; refused: an id the table has already, an entry that is not free, an event
  without a text (or sound) into an entry with one of its own, which would stay. The sound
  (its sound table line, `Game.sound`) comes along, and its MUSIC piece where the
  episode lacks it (mod kind `music`, `Game.lackedPieces`; II's oracle event into IV
  brings ORACLE); I's thief bribe `!THIEFIRI` into IV (**verified under Wine**: the
  game's entry holds it), II's `!ORACLE` with its piece likewise. A copied piece stays
  while an event's sound, a copied tile type's sound line or a room's music names it,
  else the next change of the base drops it (`Editor.neededMusic`); a tile type copy
  brings its sound's piece the same way (I's GATE into III: FANFA2). The copied pieces
  are listed below the events (`music-view.ts`, `Editor.musicCopies`: the piece, its
  episode, what plays it: "entry 197", "type 0x59", "room 53"); × (`Editor.removeMusic`,
  one undo step making a new base) takes one out: the events lose their sound, copied
  tile types keep the episode's own line; refused while a room plays it. A form below
  copies a piece by itself (for a room's music, tab Room): the episode, one of its
  pieces as loaded that this episode lacks (`Editor.sourceMusic`; songs, those some
  room plays, first), "Copy" (`Editor.copyMusic`, one undo step making a new base;
  refused: a piece the episode has, more than 127). Such a piece is kept
  (`BaseChanges.kept`, listed "by itself") until ×: `neededMusic` keeps it while
  nothing plays it; a loaded mod's pieces that nothing plays count as kept. The Room
  tab's music list follows each new base (it was the loaded exe's before). II's oracle events 263 and 266 into
  IV's 197 and 198 save as the mod the oracle game test uses (verified under Wine)
- texts (tab Texts, `texts-view.ts`; mod kind `texts`): the episode's entries
  (`Editor.textStates`; III: its texts or its resource 1320 of room names, diary pages
  and event texts, `textResources`), found by number or words, each with what it is for
  (a tile type's description, a room's name, a first take's or event's text, a diary
  page, an oracle's hint, notes' messages, …) and marked where edited (written, new,
  removed, ← a copy); opened, its variants as the game stores them (`\` breaks a line,
  `@` tiles, colour codes) with how each reads, tiles drawn; Apply (Ctrl+Enter), Cancel
  (Escape, again: back to the list), Remove, "Original" (the base's: the exe with the
  mod's copies); a number no entry has can be written. `Editor.setText`: one undo step,
  variants trimmed, lines longer than the format holds (254) wrapped at 78 (`wrapLine`;
  the game reads a line break as a space); refused (`textWriteProblem`): `|`, `;`, a line
  starting like a header, characters outside CP437, empty variants, room texts longer
  than the game reads (999). Room names, descriptions, tile descriptions, notes, hints
  and script hovers show the texts as written. **Jumps** open an entry in the tab from
  where it is shown (`App.editText`; "← <tab>" goes back, the entry kept open; refused
  while another entry's draft is not applied): ✎ next to a record's text (an oracle's
  hint, a teleporter's message), "Texts of the cell" in the Record tab (the selected
  cell's description, a note's message, a diary page, base and overlay;
  `TileNames.cellTexts`), Ctrl+click on a script's text or Enigma number, ✎ on an event
  copied from another episode (its text 1800 + n)
- texts from other episodes (tab Texts, below the entries; mod kind `copyTexts` into the
  episode's texts, `textsId`): the copies (entry ← episode and entry, the text's start),
  each removable (×); a form: the episode, an entry of its texts as loaded (number),
  the entry it goes to (below 1800, the same number by default), what it says and what
  it replaces; "Copy" (`Editor.setTextCopies`, one undo step, a new base like a tile
  type copy). Refused: a text the source lacks, an entry from 1800 on (event texts come
  with their events), an entry written here. Written over a copy, the written text wins
  (saveMod drops the copy); "Original" goes back to the copy. Copies into other resources (III's 1320) are kept from a mod but not listed
- code patches (tab Kits, `code-view.ts`; mod kind `code`, all episodes; folded
  while the mod has none, it opens when the first comes): the byte writes by address
  (`Editor.codePatches`): section, the bytes the exe holds there and those written, and
  a warning where edits made here write over some of them (the start, rucksack, flags,
  backdrop rule, moves, ending, fires and dealer come later, kinds 5 and 8–14; they are settings of
  their own, never patches); each removable (× → `Editor.removeCode`). A form writes
  one: address and bytes in hex, what the exe holds there shown while typing
  (`Editor.codeBytes`: the base, kinds 1–3 applied, which `expect` gets); refused
  outside initialised sections, in `.rsrc`, over another patch's bytes, bytes the exe
  holds already, more than 4096 (`codeProblem`). Each one undo step making a new base.
  A mod opens only where the exe holds each patch's `expect`
- kits (tab Kits since 2026-11-06, with the tile types, events, music and code below them; each kit folded to a line saying what adding it would do, `<details>` with an arrow that turns when opened, opened ones stay open; `kits-view.ts`; `kits.ts`: `KITS`, `planKit`, `kitChanges`): oracles
  (II's tangram 0x50 and oracle 0x51, events 262–271), circuits (I's letter 0x25,
  gate 0x42, bulb 0x43, stairs 0x3d; event 293) and the goal (Junior's 0x32, its text
  994 moved to 1700, `Kit.textMove`: a code change, `KitPlan.code`, and copies into
  the episode and Junior, `KitPlan.textCopies`; event 298 kept quiet,
  `Kit.quietEvents`: moved to a free entry without text, `KitPlan.moved`, or its text
  removed, `KitPlan.silenced`, as text edits in the same undo step; see Endings), and
  from III (2026-11-06): woods & boots (0x4c, 0x4b), axe & bridges (axe 0x61, hammer
  0x62, timber 0x2b, bridge 0x6e, woods and river where missing; events 335, 331; the
  timber's 994 moved to 1701, push at 0x415b1f; `Kit.flags` 0x20000, `KitPlan.flags`,
  set in the same undo step as an episode edit), fire & bucket (bucket 0x67, fire
  0x66, ash 0x4f, river 0x12 and water 0x25 where missing; fire's 947 by
  `classTexts`), swimming (flippers 0x60, river, water; `Kit.texts`: 230). See "Kits
  from III" under Fan episodes. From I and IV (2026-11-07): computer (I's 0x08 and
  interface 0x41; texts 550–555; events 289, 290), punch cards (IV's card 0x59, reader
  0x62, punch 0x5c, terminal 0x5b, sliding door 0x61; texts 532, 520–524, 965, 533;
  events 352, 353, 350, 351, 370),
  train & tracks (IV's train 0x4a, rails 0x39); see "Kits from I and IV". Per kit what
  adding it to the shown
  episode copies: the types whose class the episode lacks (stairs only to Junior; II
  and III have oracles, I and II circuits: "has … already"), each at the same number
  where free, else the first free type no copy has (free: no class, and no room's map
  or record cells, `recordCellOffsets`, hold it; `Editor.freeTileTypes` and removing a
  copy look at both too; where they do not suffice, own types the author gives up, see
  "Replacing an episode's own types"); the texts the kit's classes show
  that the episode lacks (`classTexts`, for classes it does not have by itself, so a
  type copied by hand still gets them); the events its table lacks, in free entries
  the mod does not set yet (`Editor.kitPlan`, `freeEventEntries` with the kit's own
  classes counted as present; those without a text or sound first; an event without a
  sound only where the line has none; an entry's old text goes where the event brings
  none, `KitPlan.cleared`). Where they do not all fit (III: one entry for the punch
  cards' five events) checkboxes pick which (the first ones by default), the rest give
  no points; kits share the free entries (IV's oracles and circuits together). Types and events take their sounds as copies do, with the pieces the
  episode lacks (`KitPlan.music`, listed as "Music"): oracles into IV bring ORACLE
  (II and III have it), circuits FANFA2 (the gate's and bulb's) into Junior and III,
  FANFA2 and the lit node's BULBON into IV. "Add oracles" / "Add circuits" (`Editor.addKit`) is one undo step making a
  new base; the parts then show in the lists of tile types, events and texts, each
  removable there. **Verified under Wine** (`pnpm test:game`, the circuit and oracle
  game tests now build their mods with `planKit` and `kitChanges`): circuits in III
  (types 0x0e, 0x0f, 0x43; since package contents count, 2026-11-07, 0x0e, 0x40, 0x43,
  not rerun), IV and Junior, oracles in Junior, I and IV. "Place example"
  (once the episode has the kit's types, by copy or its own; `kitExample`) pastes a
  working setup like Ctrl+V: circuits (7 × 3) letters 1 and 0 into an OR gate, a wire
  on to a node with its stairs two cells east, the wire missing and lying below its gap;
  oracles (4 × 3) the tangram block laid as a symbol (the first whose event has an entry
  and whose hint exists: symbol 1 with II's texts), the oracle east of it sending the
  hero below the block. The pieces (letters, gate pieces, the loose wire, the tangram
  block) lie in the overlay, only the node and the oracle (logic cells) in the base, so
  the floor under them can be painted (the game stacks overlay objects on their base
  cell). **Verified under Wine**: in III, IV and Junior the wire taken and
  used in the gap ("Benutzen") lights the node and places its stairs (with the wire's
  first take and, but in III, 4000 points); in IV and Junior the laid symbol is found and
  walked into northwards the oracle sends the hero below it (3500 points). An opened
  kit shows `Kit.note` (what it does) and, below "Place example", `Kit.example` as text
  (before 2026-11-07 only tooltips); an example whose next steps depend on where it
  lies (`KitExample.placed`, carried by the clip as `Clip.placed`) says them in the
  status line once pasted: the punch cards' `Area(x, y, 3, 1);` line for its square and
  the sliding door's code word there
- copying tile types, events and texts and adding kits make a new base (applyMod over
  the whole exe: 0.3–0.6 s, then the redraw): meanwhile the side panel is locked (inert,
  dimmed) with what runs in the status line ("Adding the circuits…"); clicks made
  meanwhile are dropped (`App.busy`, `App.idle()` for tests). Undo and redo of such a
  step take a moment too and are not locked
- the episode's settings (tab Episode, `episode-view.ts`): the rucksack's capacity
  (1–250); the rules, episode flags as checkboxes: oracles vanish after north, after
  east (0x4000, 0x8000), doors into buildings open without the key (0x80000), robots
  keep their sprite's colours (0x20), Teleport() points last only in their room
  (0x2000), house cells in states 9+ block from room 100 on (0x40000), the hero stays
  on the edge cell he arrives on (0x400, II–IV; since 2026-11-10: Junior's and I's
  arrive a cell further in, which looks odd in rooms without walls);
  diagonal moves;
  backdrops show the room 100 below (else id mod 100; the room and the map draw by it
  at once); fires burn until put out (`fires.ts`; Junior to III, IV's fixed: its own
  path); "Ending": room 255 ends the episode, with what its ending method does and,
  for IV, that its own room 255 can then not be entered; one undo step each, saved
  into the exe and the mod (`rucksack`, `flags`, `backdrop`, `moves`, `ending`, `fires`)
- the episode's start (tab Episode, `episode-view.ts`): the room and the hero's cell
  there; "Start here" sets the shown room and the picked cell (Select tool, one cell,
  or Inspect; else the start's cell), "Original start" goes back to the exe's; one undo
  step each; not room 1, nor a cell under the status line (row 0); the cell is marked
  with a green S in the room, the hover line says so; opening an episode shows its
  start room; saved into the exe and the mod (`start`); the start room cannot be deleted
- the episode's dealer (tab Episode, `dealer-view.ts`): the goods every dealer of the
  episode sells, with picture and name (the tile the game makes of the class,
  `goodTile`; a picked tile becomes its class, `cellGood`, tiles without one are
  refused) and price, the most shown at once, the rooms with
  a dealer record (links); a picture click sells the current tile instead, right-click
  paints with it; prices typed, goods moved, removed (at least 5) or added (the current
  tile, up to the table's size), "Original goods"; each change one undo step (patched
  in place: focus stays, Tab goes on); saved into the exe and the mod (`dealer`)
- the episode's start screen (tab Episode, `start-screen-view.ts`; mod kinds `texts` for
  9900/9901 entry 1000 + episode and `pictures`): by language the title, a second line,
  the button's line, the description (lines longer than 37 characters broken at spaces)
  and the colours of the bars, the title and its letters, with a rough preview of the
  button and the panel; "Apply", "Original". The two pictures (panel and button): an
  area of the picture filled with the shown room as drawn from a cell on ("From room",
  `Editor.pictureFromRoom`) or with a colour ("Fill"; the button's background colour 16
  makes the lettering go), an image of the picture's size imported (nearest colours,
  transparent pixels the background), saved as PNG, "Original"; each one undo step,
  saved into the exe and the mod. The texts of other episodes' entries stay unwritable
  (`textWriteProblem`). Below the preview, "Files": the episode's folder, high scores'
  file and saves' prefix (`Editor.setNames`, mod kind `names`), so a fan episode keeps its
  high scores and saved games apart from the original's
- mods (see "The mod format"): "Open mod…" (or dropping a `.json`) opens a mod for the
  loaded exe, "Save mod" downloads the edits as one (named after the opened mod, else
  the exe); with a mod "Save exe" makes the exe from it at any time
- the work kept in the browser (`work-store.ts`, IndexedDB, never uploaded): the exe last
  opened and the work on it (the edits as a mod, `Editor.asMod`; whether they are saved;
  the opened mod's file and the mod as last opened or saved; script drafts not applied),
  written at most a second after a change and when the page or the window loses focus,
  and the settings (the Console chip), written when changed and kept across exes.
  A reload, or a new start of the browser, brings it back (`App.start`; not the undo
  history, the clip or the recent tiles); work that no longer restores is downloaded as
  `unrestored.robotmod.json`. One tab at a time (Web Locks): another one says so and
  offers "Open here instead", which stops the first. "Reset…" lists what is kept and
  offers "Discard changes" (back to the exe as opened or the mod as last opened or
  saved) and "Forget everything" (the editor starts empty; the settings stay). Without IndexedDB (some
  private windows) the work lasts as long as the page

Not supported (yet):

- texts: which scripts, records and cells use an entry (the Texts tab says what an entry
  is for by its number, not where it is used); a check of what the game's message boxes
  and buffers fit (the fetch 0x438850 cuts a text at its caller's buffer, 2000 or 2048
  bytes for some callers, others not traced)
- painting over logic cells (use the inspector or the area tools); records are edited
  field by field
- painting exit tiles is plain painting (0x0017 in the base layer)
- English texts: room names and descriptions are edited in the German texts only
  (Junior and I also have English ones, which keep the old names, or none for new rooms)
- copying areas between editor windows or exes (the clip lives in the page)
- English UI texts / English descriptions (German only; English exists for Junior and I)
- any check that an edited room is still playable

## Fan episodes: plan and decisions

Where the work towards fan episodes (new content beyond the original episodes' toolkit)
stands, decided 2026-10-27; details in the sections named.

- **Delivery stays exe patching.** A new episode needs more than resources: the start
  (code, `start.ts`), class table entries (data), maybe code patches. Planned: a mod
  format, changes applied to a pristine exe (checked by hash), shared as a file holding
  only its own data; see "The mod format" below.
- **Rejected:** `WorldOfRobot.DLL` for episode data (see "Where resources come from":
  the exe only falls back to it for resources it lacks, and code-side changes need the
  exe anyway). **Started 2026-11-06:** a native Linux wrapper instead of Wine (see "Native
  Linux wrapper"). **Deferred:** a decompilation
  (only if playing in the editor in the browser becomes a goal; incremental path: a
  loader that replaces functions one by one), the proxy as an in-memory mod loader (the
  plan is in "The mod format", "Two forms"; the only place that says how).
  Untried: the `RessourcePath` loose text files.
- **Done:** the driver (proxy DLL, `driver.ts`, `pnpm test:game`) to verify edits in the
  game; the OMF writer and `withShapes`; `withClassEntries`; the **pilot: oracles in
  Junior**, working and visible (see "A class table entry" under Limits): class table
  entries, texts and shapes copied from episode II. The **pilot: circuits in episode
  III**, **verified under Wine** (`pnpm test:game`): `Game.withTileTypes(3, 1, …)`
  makes III's free types 0x40, 0x59, 0x43 episode I's LETTER, GATE and BULB (0x25,
  0x42, 0x43); in room 41 three circuits of 1 and 1 (AND; XOR then NOT; NAND) lit
  the first two nodes, which placed their stairs, once the hero took a spare piece; the
  frames before and after equal our render (bulbs lit or not, stairs, the piece gone),
  and the first take showed I's text with its 100 points. The circuit code works by
  class (the map holds class | state << 8), none of it checks the episode. **Both
  pilots in other episodes, as mods (now the editor's kits, see "kits"), verified under
  Wine** (`pnpm test:game`, the episode's start room): circuits in III, IV and Junior
  (with I's stairs, which Junior lacks), oracles in Junior, I and IV (north sends to the
  target cell, east shows the copied hint 331).
- **`Game.withTileTypes(episode, from, types)`** copies what belongs to a tile type:
  the class table entry, the `_Rob_object` shape, the description (entry n), the sound
  table line (I's sound only where the episode has that MUSIC piece, else its own: a
  mod's kind `music` copies the piece first, e.g. FANFA2 for III's GATE) and the first take (event table entry
  n, its text 1800 + n, in III in resource 1320). Not covered: other texts a class
  shows (the oracle's hints and messages: the editor offers them, `classTexts`), English
  texts, code that checks the episode.
- **Cross-episode classes in general:** free tile types per episode (no class): Junior
  69 (0x39–0x7d), I 47, II **none**, III 18, IV 15. Some of them lie in rooms anyway
  (cells without a class): Junior 0x39 (room 51, 12 cells), I 0x53 (room 14), III 0x11
  (room 99, one cell), IV 0x03 (room 2), and packages hold some (III 0x0f, a chest in
  room 99), so a copy should not go there (the editor and the kits leave them out:
  `roomTileTypes` counts map cells, records' cells, buried objects among them, and
  package contents). II would need a type that none of its rooms uses. Copied shapes keep their colour indices, and palettes
  differ per episode (I's BULB uses colours 1 and 6, which differ in III: the game draws
  them with III's colours, as we do; remap if it matters). Junior, I, II and IV share
  the 16 base colours; III differs in 1, 2, 4 and 6 (2026-11-09). Of the kits
  copied into Junior (oracles, circuits, swimming, fire, axe, punch cards, train), only III's woods 0x4c (20 pixels in 11 frames) and ash 0x4f
  (11 in 5) use one of them: colour 2, III's dark red (136, 14, 25), Junior's dark blue
  (0, 0, 82); scattered pixels that read as shadow, left as they are (the nearest
  Junior colour would be 10). Some class code checks the episode number (e.g. describe
  method 0x4145b0): every class needs a try in its new episode. **A copy whose class
  the episode has already** (by another type) is that other type in the game: the map
  holds classes, and drawing and behaviour go by class (class → type, 0x4c70e0). **Seen
  in the game** (2026-11-10, in Junior): II's forest 0x4c (class 91) drew as III's woods, which the axe kit had brought with the same class, and IV's
  path 0x31 (class 39) as Junior's sand, which slows the hero; our renderer drew the
  copies by type, so only the game showed it. The kits skip such classes ("has …
  already"); the editor's copy form warns (`Editor.classTakenBy`, 2026-11-10).
  **Circuits** need 3
  free types and stairs (a lit node places class 71): Junior has **no stairs class**
  (I's 0x3d as a fourth type works), IV has them. Their code checks no episode.
  Lighting nodes is event 293 (0x125): 4000 points and "Na also, wieder etwas
  gelernt…" in I and II, 4000 points without a text in Junior, nothing in
  III and IV (no entry; seen in the game: the event's bit is set, no points); with I's
  entry copied to IV's spare entry 197 (the circuits kit) IV gives the 4000 points too
  (**verified under Wine**: taking the piece adds its first take and 4000). **Oracles**
  need 2 types (tangram, oracle; I has 0x50 and 0x51 free), their texts (`copyTexts`;
  Junior, I and IV have nothing at 331, 334, 945) and, for their 3500 points, events
  262–271: Junior, I, II and III have them, **IV not** (no points there, seen in the
  game; with `events` giving IV's entries 197 and 198 ids 263 and 266, and II's texts
  1935 and 1938 copied to 1997 and 1998, the oracles give 3500 points and their bonus
  box, **verified**; the box comes before the oracle sends the hero). Junior and I have
  no texts for those events (no box, the points still count). Their code checks
  the episode only for the flags 0x4000/0x8000 (0x412ae0). After the east hint the
  hero stands on the oracle's cell (in II it vanishes; elsewhere it stays under him).
- **Oracles that vanish** elsewhere than in II: the mod kind `flags` with 0x4000/0x8000
  set; **verified under Wine** (`pnpm test:game`): in Junior with them both oracles
  are drawn as empty floor after north and east and walking north into the first
  again goes on north; without them it sends the hero once more.
- **Tried in the game by the user (2026-11-02)**, classes copied with the editor:
  IV's punch cards and card reader in episode I turn the `Area(x, y, size, key)` square
  as in IV; IV's train and tracks in I carry the hero; I's pill in III turns the hero
  into one of III's animals (III's own form shapes, see "The pill"), but an animal
  touching him still kills him, whereas in I the pilled hero kills robots by touching
  them (probably because the pilled hero counts as tile type 2, which is III's own
  class there, not I's; not traced further); I's wizard in III with a `Wizzard` script
  kills the hero when he leaves the safe area and spares him with the pill (no points:
  III has no event 305); after that he spares him without the pill too. KILLHIM there
  ended the game: III has no magic words (text 514), see "The wizard's area"; with
  I's texts 512, 514 and 990–993, the wand and the door (I's 0x47 in a free type)
  KILL and the wizard's door work there too. The **computer** (I and II: tile 8, the
  portable computer, and 0x41, the interface) works in another episode with both tile
  types and its texts 550–555 (the programs: GAME OF ROBOT, STERNCHEN, SUPERHIRN,
  MEMORY, the command replies) copied. II's flippers in I let the hero swim against the current; II's bucket in I
  is filled by swimming (slowly; without the flippers he drifts with the current a
  while) and puts out fires; the shovel digs things up there too (2026-11-06).
- **Axe and hammer** (III's 0x61, class 179, use 0x416a10; 0x62, class 180, 0x416a80;
  code only, 2026-11-06): using one puts the hero into state 10 or 11 of his 13 state
  objects (0x4477f0, table 0x4830f0), not while he stands on river or water. The
  states act on the cell he walks into, by class (the map holds classes):
  - **The axe** (0x447230) fells only **woods** (class 91, tile 0x4c in II, III and IV)
    in **state 0** (the impenetrable stretch), not the trees 0x0b (their hero
    handler 0x424f90 just blocks, in every episode): the cell becomes state 10,
    timber (class 158, III's 0x2b) is put on it (0x433300) and event 335 is raised.
    III's own woods are only a quarter state 0 (3463 of 14264 cells; states 1-3, round
    trees and palms, 6197; edges 6-9 1341): the rest blocks for good, axe or not, so
    room borders that must hold use those states.
    Woods in state 10 are a way only with episode flag 0x20000 (only III's; 0x413c50),
    and then each step on a coin flip, boots or not; elsewhere a felled stretch blocks,
    so the timber on it cannot be taken (the user, IV, 2026-11-06). The flag has no
    other reader, and no room outside III has woods in state 10, so setting it in II
    or IV changes only stretches the axe fells (`WOODS_CUT_THROUGH`; the editor's
    Episode tab offers it).
  - **Timber** fills a counter (0x4fe3c6): taking a piece adds 20 (0x415b00; full at
    80, then message 994, III's "Du schleppst schon genug Bauholz…", which is Junior's
    goal and a joke in I and II), dropping it takes 20 (0x417c90).
  - **The hammer** (0x447370) builds with one unit of it: on the river (class 55)
    only in state 2, the straight stretch (other states: text 285, "only at straight
    shores", from state 5 "shallows"); on water (class 82) in any state; on lava
    (class 171, III's 0x48) in states 0–2. It puts the unfinished bridge there (class
    183, III's 0x6e; text 285 variant 3 if it cannot) and raises a bridge's state by
    one up to 4, from which the hero walks on it (0x416b20, no episode flags), each
    with event 331.
  - **Elsewhere:** only III has these classes. A copied axe needs woods (II and IV
    have them) and III's timber in a free type, or the timber has no tile type
    (0x4c70e0 is built from the episode's classes); the felled woods block unless
    the episode gets flag 0x20000 (`flags`). A copied hammer needs the timber and the
    bridge 0x6e; rivers (all episodes, Junior's 0x12 is another class) and water
    (class 82) are there. Text 285 is free elsewhere; 994 clashes.
  - **The hero's frames:** the axe's state draws the hero with frames 6 and 7 of his
    shape (tile 1; 0x4471f0), the hammer's with 8 and 9 (0x447330), by the step's
    parity, the bridle's (state 12, 0x447590) 10 or 11 by direction; all other
    states draw the episode's own. The hero shape has 12 frames in III and IV but
    only 6 in Junior, I and II, so there he was invisible while holding them (an
    index past the table). **Fixed** (2026-11-06): a tile type copy appends the
    source hero's missing frames (`Game.withHeroStates`, below; drawn in the
    episode's hero colours, 7, 8, 1 instead of III's 7, 13, 1: III's tool poses in
    I's green coat). IV's hero is another figure with 12 frames of its own, so there
    the axe shows IV's frames 6 and 7.
  - **Tried in the game by the user (2026-11-06), in episode I:** III's hammer,
    timber and bridge build bridges; the hero is invisible in hammer mode, which Esc
    ends (using the hammer again does not). The item bar (Enter, 0x42dda0) lists the
    wood with its count ("%d Stck", string 40009; an entry from 20 units on), but the
    status line does not show it as in III: the status line's **indicators** are
    static objects made at start-up (0x435b10–0x436290: vtable, kind, the variable,
    its last value; the wood's is 0x51bcfc on 0x4fe3c6, drawn as `@%04X%02d`, the
    timber's tile type and the count, by 0x435ea0), and each episode's method returns
    a null-terminated list of them (I 0x475710, II 0x476cc8, III 0x477c50, IV 0x478bd0,
    Junior 0x479a00, another at 0x47a820). All have the same seven; III adds
    0x4c6174, the wood 0x51bcfc and 0x4c6164, IV the room and cell 0x51bd44. Other
    data follows each list, so showing the wood elsewhere means moving that
    episode's list (its `mov eax, list`: I 0x408d10, II 0x409f40, IV 0x40d670).
  - **In IV III's axe crashes the game** when used (the user; reproduced under Wine
    2026-11-06: page fault reading 0x7D0 at 0x43A60E, about a second after the use):
    the status line's indicator 0x51bcf0 (in every episode's list; 0x435c70,
    0x435c90) shows an icon whenever the hero's state s is not 0: class 135's tile
    type in state `table[s][episode] − 1`, the table at 0x4831a8 (6 bytes per state,
    Junior, I, II, III, IV, the sixth list), written as `@%04X`. A 0 there makes
    `type − 0x100`, printed `FFFFFF78`, read by the text renderer as type 0xFF, whose
    class the unchecked lookup 0x43a5f0 takes from past the class table: in Junior,
    I and II that reads 0 (no icon, no harm; the hammer works in I), in IV 0x7D0
    (crash). Non-zero: Junior states 2, 3, 8; I 1, 2, 3, 7; II 1–7; III 1, 10, 11,
    12 (the axe's, hammer's and bridle's icons, III's 0x35 in states 0–2); IV 3, 9.
    So in IV every other state crashes: the axe (10), hammer (11), bridle (12) and
    whatever II's states 4–7 are (not tried); not I's pill, which sets the hero's
    mode (+0x50), not his state. **Fixed** (2026-11-06), see "Hero states copied"
    below.
  - **Hero states copied** (`hero-states.ts`, `Game.withHeroStates`, called by
    `withTileTypes`, so mods, kits and the editor's copies get it): classes that put
    the hero into a state (`CLASS_HERO_STATES`, calls of 0x4477f0 with a constant:
    17 → 3, 20 → 2, 25 → 6, 42 → 8, 103 → 1, 127 → 4, 129 → 5, 166 (bridle) → 12,
    179 (axe) → 10, 180 (hammer) → 11, 221 → 9; two calls in II's code with 4 and 5
    belong to no class) bring, where the episode lacks them and the source has
    them, the state's icon (the source's class-135 frame appended to the episode's
    class-135 shape, unless one alike is there, at most 16 frames as the class draws
    `state & 0xf`; the icon byte set to it) and the hero's frames. III's axe, hammer
    and bridle in IV: icons 5, 6, 7 (IV's class 135 has 4 frames), in I 8, 9, 10.
    **Verified with the driver** (`pnpm test:game`): III's axe copied into I and IV,
    taken and used, leaves the hero in state 10 with the game running, draws him
    with frame 6 or 7 and the status line with the icon; without the copy's extras
    the hero is not drawn in I and IV hangs. Open: II's and IV's 0x19 (class 25)
    sets state 6, for which IV has no icon (would it crash IV's own game? not tried).
- **Kits from III** (2026-11-06; `kits.ts`, verified under Wine, `pnpm test:game`):
  - **Woods & boots** (I): with the boots the hero gets through the woods' way (state
    4), each step on a coin flip; without them he stops in front of it.
  - **Axe & bridges** (IV and Junior): the axe used (state 10) fells woods in state 0
    (bonus box of event 335, 6000 points), the hero then gets onto the felled cell
    (flag 0x20000, coin flips) and takes the timber (counter 20, then 0x0a5b on the
    map); Esc ends the axe's state; with the hammer (state 11) five hits finish a
    bridge on the river (state 2), a unit of wood each (20 → 15; event 331, 12000
    points), and the hero walks over it. The rucksack (Return) lists the wood first
    (from 20 units), then the items; Right moves to the next, Return "Benutzen". The
    timber's message shows only with the registry option **`GoldWarn`** (bit 0x40 of
    0x4c5d88, set from the registry at 0x403765; 0x42c320 checks it for gold, class
    10, and timber, class 158): then, at 80 units, the timber stays and its message
    (now text 1701, III's 994 copied: "Du schleppst schon genug Bauholz…") shows in a
    box that lets the clock run but takes the keys; without the option the timber
    silently stays. **On water** (class 82, Junior, game test 2026-11-09) the hammer
    builds in any state (0, 5, 0x23 tried) as on the river's state 2: five hits a cell,
    one unit each, so a piece of timber (20 units) makes four bridge cells.
  - **Fire & bucket** (Junior, with III's river and water): the bucket fills while the
    hero swims against the current (0x4276e7: slot word 0x76 → 0x176 when a drift
    component and his swimming have opposite signs; always with flag 0x2000000), and
    used (0x4142c0) it puts out every fire (class 117) in the 3 × 3 cells around him:
    event 261 each (with flag 0x100000 also 75 points), the cell becomes ash (class
    136, set with state 0), the bucket empty. At a tap (class 238) with event 325 new
    it fills instead. Fire's hero touch lets him on, and the hero's death handler
    0x41ecf0 (by class, table 0x41ee44/0x41ee28) gives text 947.
    **Filling** (game tests 2026-11-10): only on a pressed key's axis is the stroke
    compared with the summed drift, so the bucket fills while the hero pushes against
    the current, with or without flippers (within one 20-step slice), and never while he
    drifts with it, pressed key or none (60 s at the east edge: still empty); no timer.
    **Spreading** (code and game tests, Junior, 2026-11-10): the fire class has no task
    of its own; a room task (0x435010, Junior's else path 0x435300) scans 25 cells a
    tick (about 45 ticks a pass), and each pass a fire cell steps with chance 1/3: state
    0 is rekindled to 5–12, else it drops by 1, and at 0 the fire **burns out**: the cell
    becomes ash (class 136, state 0) and its four orthogonal neighbours are lit (0x4343e0;
    new fire in state 4–15). About 8 s a cell (measured: 22 cells in a row, about 1,200
    ticks a cell). It burns floor, items (the hero's items lying there included: keys,
    flippers, timber), water (class 82) and the fences; it does not take classes 6, 16,
    23, 25, 34, 35, 39 (sand), 55 (river), 57, 92, 93, 98, 99, 105, 117, 123, 136 (ash)
    or 199, so it ends at them; woods (91) get the fire stacked on top. Fire lit on the
    hero's cell, or burning out there, kills him (947, a life). No spreading while the
    hero is in another room. Episode flag 0x10 (only III's) is read only where a
    neighbour is lit (0x4343e0, its default case): with it, only woods (91) and timber
    (158) catch fire; the countdown and burning out stay. On woods the fire is stacked
    (woods state 0 under it) and burns out like any other, leaving plain ash: the woods
    are consumed, never a fuel; the bucket instead leaves ash on top of the woods, which
    stay (event 261, 2000 points in Junior). **Persistent fire is III's alone:** the
    task's path is chosen by the episode number (+4), and III's (0x4350bb–0x435288)
    lets a fire of state 0x80 and up fall a step on about half the passes and jump back
    from 0x81 to 0xfe, so it never burns out (seen: room 114's fires, state 128, 160 s in
    the game). In Junior such a fire still burns out after 128–255 steps, about 2–4
    minutes of the hero's time in the room (code only). Game tests: flag 0x10 clear and
    set, III's persistent fire, the bucket on a fire on woods (2026-11-10).
    **The rule "Fires burn until put out"** (`fires.ts`, `withLastingFires`; Episode
    tab, mod kind `fires`, 2026-11-10): the 9 bytes at 0x4350bb (`cmp eax, 3; jne
0x4352d9`) jump to a stub at 0x465e80 (after the room 255 one) that tests the
    episode's bit in a mask after it (`bt`) and goes on to III's path (0x4350c4) or
    Junior's (0x4352d9); with III's bit alone the exe's own bytes are written back. III's
    path also turns state 0 into 0xff, so the fire kit's fires (state 0) last; states
    1–0x7f still burn out, each neighbour then catching on a third of the burn-outs
    (Junior's lights all four). IV checks its own path first (0x43501c: on a third of the
    passes a random state 0–10; never burns out nor spreads), so it has no bit. **Game
    test** (Junior, the kit's example): without the rule both fires are ash after
    4,500 ticks and their neighbours lit; with it both still burn (states 0x80+), nothing
    around them is lit, and the bucket puts them out.
  - **Swimming** (Junior): the copied river carries the hero east along a water cell's
    current. **Currents**: entering a room (0x427f90) lists up to 40 water cells (class 82) as current points (0x4c78b8: x, y, the state's low nibble, its high nibble + 1);
    the swim task (0x427450) sums each point's strength × direction / distance (low
    nibble 0–7: N, NE, E, SE, S, SW, W, NW, table 0x481054; from 8 another kind, scaled
    by distance), without points a drift of 3 north; the flippers (class 111) make the
    hero's own strokes 3 or 5 instead of 1 (2 and 3 with flag 0x1000000). River cells
    with states 6–9 (low nibble) get an animation task. Water's step handler shows text
    230 only while NoSwim (0x4fe3c4) is set, or under III's flag 0x4000000 without
    state bit 0x10; the kit copies 230 for scripts that set NoSwim.
  - **II has no free type**, so no kit with types to copy goes to II (axe & bridges
    would need 4). The types no room of II uses are the game's own pictures, not free:
    0x4b (class 84) the dealer's pointing hand (read at 0x448759 in the dealer's code),
    0x75 (class 132) the red border of a box (states 3 and 7 at 0x43ec93, 0x44005d), 0x76
    (class 133) key caps (Pos1, Bild↑, End, Bild↓, the arrows), 0x7e (class 52) a pair
    of eyes (4 frames in I and II, none elsewhere); for the last two no code or text
    naming them was found yet (the user noticed them; a fallback reusing all four was
    taken out again, 2026-11-06). Others are referenced by code: class 135 (the
    hero-state icons), the wizard's door, the fireman, the beam, the hero's doubles
    (3–5), class 13. Room for copies in II: the author gives up own types, see
    "Replacing an episode's own types".
  - **Replacing an episode's own types** (2026-11-06, the editor; any episode, needed
    in II): a copy may go to one of the episode's own types (a class in the exe as
    loaded) that nothing holds on to (`Editor.ownTypes`, `ownTypeProblem`): no room's
    cells or records (as edited), no room script naming it (an `O_` constant) or
    placing it (SetObj), not the dealer's goods, no copy in another episode made from
    it, and not needed by the game's code where no other type of the episode has the
    class: `CODE_LOOKUP_CLASSES` (`class-links.ts`: a scan of the exe for fixed entries
    of the class → type table 0x4c70e0, 31 classes, e.g. the dealer's hand 84 at
    0x448759, the box border 132, the hero-state icons 135), `ENGINE_CLASSES` (actor
    kinds, stairs, doors in and out, the backdrop cell, the wizard's door 80, the beam,
    class 13, which the code sets at 0x434212) and every class no room of any episode
    has (the hero's doubles 4, 5, the fireman 124, the key caps 133, the eyes 52, II's
    97 and 130: the game shows or places them by itself). The classes that need it
    (`CLASS_NEEDS`, from "Classes that need other classes", e.g. II's 0x5c needs the
    skateboard 0x5d) are a warning, not a refusal. In the mod it is a plain copy (kind
    tileTypes); removing it gives the type its own class back. As loaded, II's rooms
    hold all its types (room 99 shows most objects; packages count, II's presents hold
    e.g. the skateboard and the fins). 0x10 was offered until 2026-11-07, but it is the
    **open exit** (class 16, the arrows): the room task 0x433a60 opens closed exits
    (class 23, 0x17) into it and closes them again through 0x433c30 (→ 0x4332a0),
    which the needs scan missed (it took constants given to the setters directly);
    given up, opened exits were drawn empty (the user). Both are ENGINE_CLASSES now. A
    second-level scan (constants given to functions that pass an argument on to the
    setters: 0x42c540, 0x433580, 0x433c30, 0x42c2e0, …) found no other class outside
    CLASS_NEEDS that shared code sets (0x433580 turns class 54 state 1 into 0 in the
    same task: its own class). The copy form lists the types to replace in its target
    list ("Replace one of this episode's types", ⚠ where a class needs it) with a note
    on what giving it up means, and folded the own types **only rooms hold** (`roomsOnly`;
    those held by scripts, the dealer, copies or the code are only counted), fewest
    cells first, records last, each with its cells, rooms (room 99: the debug room),
    the records and packages holding it and a **Clear** button (`Editor.clearType`):
    every cell of it in every room becomes empty or a chosen type in one undo step,
    packages get the chosen type inside (with "empty" they keep it), records stay. A
    kit whose free types do not suffice offers a choice per type lacking ("Give up").
    Not tried in the game.
- **Kits from I and IV** (2026-11-07; `kits.ts`, code read, verified with the native
  wrapper, `pnpm test:game`, each kit's example; since 2026-11-09 each also in
  Junior):
  - **Computer** (I's 0x08, class 53, use 0x40e800; the interface 0x41, class 75, which
    only blocks): used, it opens its dialog (0x4524e0: event 289, 1000 points; DOS-like
    commands, the games STERNCHEN, SUPERHIRN, MEMORY; texts 550–555). Its RCP connects
    when an interface is next to the hero (0x451577, table 0x483498: dx, dy and the map
    word, class 75 with state 1 west of him, 3 east, 2 north, 0 south), by class, so in
    any episode; the password TOBOR (551 variant 10) raises event 290 (5000 points),
    then commands switch the room's doors, beam and arrows and show the hero (555). It
    sends nothing to the network below: the send routine 0x42fb20 is called by MsgSend
    (0x407e56), the card at a reader (0x419cc3), IV's terminal (0x41a3d9, 0x41ac67), the
    device tasks (0x430582) and the console's SEND (0x43cdb2), not from 0x450000 on.
    **Verified:** in IV the copied computer used gives 1000 points from free entry 154
    (with I's text, a bonus box); Junior has events 289 and 290 itself, in entries
    161 and 162 without texts, so there the same 1000 points come without a box.
  - **Punch cards** (IV): a card (0x59, class 226) holds its key as its state (0:
    blank). Used (0x419b30) it looks at its cell and the eight around it (0x47e6d8) and
    stops at the first punch or reader: next to the punch (0x5c, class 228), blank and
    the punch empty (state bit 1 clear), the card goes into it (bit 1, event 228, the
    punch's first use); next to a reader (0x62, class 232), punched, event 232 and, if
    one of the four `Area(x, y, size, key)` slots (0x4fe45b: x, y, size, key; set by the
    script) has its key, event 352 (3500) and the square's rings turn a quarter
    clockwise (0x4302f0), else the reader sends (its state >> 4, the key), which a
    script's MsgPoll hears; next to a train, event 351 and the key as its driving program
    (actor +0x13). The **network**: words (address, byte) in 32 pairs at 0x4fe46b, sent
    by the terminal's `MSG <dev> <msg>` (texts 520–524; the word up to four letters,
    each (c − 1) & 3, so A–D = 0–3, AAAB = 1, either case; 0x42fae0), a script's
    `MsgSend(address, word)` or the console's SEND. **Device tasks** (0x4304d0) for
    punches (address (state & 0xf0) + 2, the number on its sign, text 532), sliding doors
    (7) and readers are made by the scan 0x419fc0, which the terminal class's
    room-entered method (vtable +0x20; every class of the episode gets it after a room
    loads, 0x42b90e) runs: so the punch works only where the terminal's class is in the
    episode (in the room or not). A punch's task, while a word for its address waits
    and it holds a card, sets bit 0 (event 353); walked into, the punch then hands out
    the card with the word as key, and the word is used up (0x41a8b0); empty, it shows
    its sign. The terminal shows 965 instead while 0x4fe4e8 is set (a power station
    off). **Sliding doors** (0x61, class 231, in the kit since 2026-11-07; states 0–2 in
    an east–west wall, 3–5 in a north–south one, by state & 0xf mod 3 closed, opening,
    open; the hero passes in the open state, 0x41a9e0, else the sign 533 with the code)
    are devices with address 7 ("Tür 7" in 524). The code (0x42fc00, `slidingDoorCode`)
    is (room id & 0xff) ^ (state & 0xf0) ^ ((x ^ y) & 0xff); the word for it,
    `networkWord`. The door's task (0x4307a2) opens it a step per run while a word equal
    to its code waits at 7 (event 350 as it starts), else closes it a step unless the
    hero stands in it; the hero through it (vtable +0x10, handler 0x41aaa0) uses the
    word up (event 370), so it closes behind him. Words reach 7 from readers with state
    0x70 (a card whose key no Area has), the terminal's `MSG 7 word`, MsgSend, SEND,
    and the remote control. **Words wait across rooms** (Junior, game test 2026-11-09):
    a word sent at a terminal in one room stays in the network (0x4fe46b, unchanged by
    the room change) and opens a sliding door with that code in another room as soon as
    the hero enters it; it stays until he walks through. **Area squares** are devices too: task kind 0xff at address
    5 + slot (0x43083f; "Drehkr. 5"): a word equal to the slot's key turns it clockwise
    (event 352), its complement anticlockwise; IV's readers with state 0x50 send there.
    The editor's cell info (`networkNote`) shows a door's code and word where it lies,
    a card's key and word, a punch's and a reader's address. The **printer** of the
    terminal's help (522, 523 "PRINTER": "Lochkarten-Stanzer") is the punch: its address
    is (state & 0xf0) + 2 (the scan 0x419fc0 `or 2`, the sign 0x41a8b0 `add 2`), so 2,
    18, 34, … 242 by the state's high nibble, and only its sign (532) tells it: the
    server list (524) says "Drucker entfällt". IV's punches: 0x00 → 2 (rooms 1, 2, 51,
    193, 252), 0x10 → 18, 0x20 → 34, 0x30 → 50, 0x50 → 82, 0x60 → 98, 0x70 → 114,
    0x80 → 130, 0x90 → 146, 0xa0 → 162, 0xb0 → 178, 0xc0 → 194, 0xd0 → 210, 0xe0 → 226.
    A **reader's** state: the high nibble is its address (a card whose key no Area has
    is sent there, 0x419cc3), the low nibble its frame, whose bit 0 its task flips
    (0x430835; so it blinks, not seen); IV's readers are 0x70 (by the doors, address 7)
    and 0x50 (address 5, the first Area's device); other addresses reach only a script's
    MsgPoll.
    **IV's remote control** (0x64, class 234, use 0x41ab70; not in a kit): its state's
    top two bits are charges (a use takes 0x40; none left, nothing happens), and a use
    raises event 347 and does effect state & 7 or (state >> 3) & 7, on a coin flip
    (0x436890), by the table at 0x41ad08: 0 the exits and barriers open (0x4fe308, the
    "enemies about" byte, set to −100, which counts back up to 0; unless it is below 0
    already), 1 the cylinders stop blinking (their tasks, kind 0x8c, ended, 0x408ba0),
    2 every sliding door in the room gets its code at 7 (all open), 3 nothing, 4 the
    exits and barriers close (0x4fe308 = 127, counting down), 5 the robots stop for
    120–350 runs (0x4fe35c, as the console's ROBOTOFF), 6 the room's ShiftArea shifts
    once (0x42fdc0), 7 every arrow (class 24) and revolving door (class 194) turns a
    step (0x422bb0). IV's own: room 62's (state 0xd2, effects 2 and 2: doors, three
    uses), room 341's (0xf6: 6 and 6, the shift, three uses). **Verified** (doors) in I
    and Junior: a card with the door's code (room 43, the door at (9, 17): 51) used at
    the example's reader opens it (state 2), the hero walks through, and it is closed
    again after. **Verified** (punch) in I and Junior: blank card into the punch (2000),
    at the terminal `MSG 2 AAAB`, the punch punched (state 3), the card taken with key
    1, used by the reader with `Area(10, 14, 3, 1)` in the script: 4000 + 3500 points
    and the square's card a quarter clockwise.
  - **Train & tracks** (IV): the train (0x4a, class 221) is an actor (room-load
    0x41c570: kind 0xdd, direction state >> 1: 0 north, 1 east, 2 south, 3 west; its
    factory registered for every episode) running on rails (0x39, class 208; ways per
    state at 0x483150: N 1, E 2, S 4, W 8, 0x10 a crossing, 0x20 a station: 0 north–
    south, 1 east–west, 2 crossing, 3 and 4 stations, 5–8 bends east–south, south–west,
    north–east, north–west, 9–15 again); off the rails it leaves the room (0x44da70). At
    a station it waits a while (+0x12 counts down, 15–25 or 20–40); the hero walks only
    on stations (0x4196f0) and gets on by walking into a waiting train (0x4199b0: hero
    state 9, the train's place kept in 0x4fe455/6), steps off at a station with an
    arrow key, and the rails' room-entered method (0x419620) puts the train back under
    him in the next room. **Verified** in I and Junior: the hero walks into the waiting
    train at the example's station and rides it round the loop (hero state 9).
    **Across rooms** (Junior, 2026-11-09, game tests with a second room): the hero rides
    off the edge into the neighbour (still state 9) and steps off at its station (the
    first arrow press is sometimes missed). The train goes **with him**: 0x419620 takes
    the train at his cell in the new room, or makes one, so the room he left has no train
    any more (only the rail) when he walks back. Rails that end at an edge with no room
    beyond leave him stuck in state 9 off the map (x = 40): no dead ends at edges. A
    train **without** the hero does not leave: it waits just off the edge (x = 40) for
    100 or more ticks, turns and drives back; a room's actors keep their places while
    the hero is away. A room's own train and the hero's share a station cell and both run
    on (no collision); a train placed on a station leaves at once, one that arrives
    waits (20–40 counts, 15–25 with the hero aboard). Riding, the hero is safe from
    robots beside or on the rails; at a station, where the train stops, a robot catches
    him (state 0, a box, back at the room's entry cell).
    **Driving program** (0x44b9b0, seen in the game): a punch card used within the 8
    cells around a train (waiting or moving) sets its program (+0x13) to the card's key
    (event 351). Only crossings (rail state 2) read it, two bits at a time from the top:
    0 straight on, 1 left, 2 right, 3 back; after each crossing the key shifts up two
    bits. So the words `BAAA` (0x40) turn left, `CAAA` (0x80) right, `DAAA` (0xc0) back
    at the first crossing, `BBAA` (0x50) left at the first and left again at the second;
    no program (0) goes straight on. Stations ignore it. It travels with the hero into
    the next room (0x4fe458). Only in room id 1 (`[0x5197f8] == 1`) a new train gets a
    random program 1–10 and the key acts as a start delay.
    **A train made by a room script** (game tests 2026-11-10): on entering,
    `if (Exist(T) == 0) SetObj(T | 2 << 8, 28, 14, 0);` (T the train's tile type, on a
    rail cell) puts a new train there that runs, waits at the station and takes the hero on, every
    time he comes back on foot after riding the old one away; mode 1 alike (the rail
    stays under it), mode 2 clears the cell first, so the rail is gone and the train
    leaves the room. `Exist` scans the map cells (0x407650), and on entering it counts
    the room's train wherever it is (parked, running, waiting off the edge at x = 40),
    so the trains never pile up; it is 0 only once the train left with the hero.
- **Classes that need texts beyond their own** (survey, code only, 2026-11-05, corrected
  2026-11-06: every call that shows text n or raises event n with a constant, traced
  to the one class whose vtable (0x60 bytes) or 12-entry touch table reaches it,
  dialogs to the class that creates them, and the hero's 13 state objects; rerun over
  the whole exe. Missed: numbers computed at run time (the pen's 512, the chief's 443,
  notes, room names) and about 60 call sites in shared code, tasks, the magic words and
  the computer's programs (0x451420), which belong to no class; branches only one
  episode takes are not told apart; a number another episode uses for other text is
  not reported, see the clashes below). **Known and tried:** letters 514 (magic words, I and II only) with
  the wand for flagged words and the pen 512 ("Was schreibst Du ?"); the wizard
  990–993 (991 is III's error message), his door class 80; the computer 550–555; the
  oracle 330–345 and 945; Junior's goal 994. **Candidates, not tried:** the slot
  machine 0x39 (class 70, I and II) 509, its reels; the expert field 0x32 (class 66,
  I, II and IV) 508; II's barrier 0x5b 894 (the question) and 895–897 with event 308
  (the answer); the travel agency 0x64 260; the postman 0x65 270; the bus 0x70 282;
  the ship 0x72 290; the bones 0x68 (class 119, also in III) 240, only in II's texts;
  III's natives 0x2c 300, 319 and 444; the researcher 0x46 445 and 446; the chief 0x47
  440–442 and event 339; the lava 0x48 288; the decoy whistle 0x42 only event 345;
  IV's terminal 0x5b 520–524 and 965; the punch 0x5c 532; the sliding door 0x61 533.
  The rerun adds: II's and III's food (0x56, 0x57) and the bones 985 (too much
  eaten; IV has the classes but not the text); 0x58 949 ("Aaaaah !"); the hammer
  (hero state 11) 285; the thief 0x40 (I, II) 513, also reached from the hero; the
  notes (class 15) 973 and 974, IV's cassette in the mini recorder (only when 0x4c73dc
  is set, 0x4066a0; not traced). **Clashes** (same number, other text): 507 is the
  dealer's in Junior, I and II and III's compass "too dark"; 960 is III's ladder and
  the robot pushing elsewhere; 991 the word warning in I, errors in III and IV, none
  in II; 994 III's timber, Junior's goal, a joke in I and II.
  **Tried by the user (2026-11-06):** III's timber in IV shows no message at 80 units
  (IV has no 994); the editor's "Texts" now offers the timber's 994 and the hammer's
  285 (`TIMBER_CLASS`, `HAMMER_CLASS` in `classTexts`) where the episode lacks them,
  so in IV, not in Junior, I and II, whose own 994 shows instead.
- **Classes that need other classes** (scan, code only, 2026-11-06): constant class
  numbers given to "carries" 0x42bcd0, take 0x42c010/0x42c2e0, place 0x433300, set a
  cell 0x4332a0, put 0x433420, compared after the cell readers 0x433230/0x433110 or a
  class id call (vtable +0), vtable compares and fixed entries of 0x4c70e0, traced to
  owners as in the text survey. Missed: jump tables on a class (the hammer's, found
  by hand), classes in variables, shared state (counters, timers, the hero's modes).
  Compares with small numbers may be states, not classes, and are left out here.
  Links to a class some episodes lack (the class's types in brackets):
  - **Items the hero must carry:** woods (II–IV 0x4c) the boots (II 0x77, III 0x4b,
    IV 0x51); river and water (classes 55, 82, all) the fins (II–IV 0x60), the bucket
    (II–IV 0x67), III's oxygen bottle 0x63 and red gem 0x44; letters the wand (I, II
    0x3e); I's and II's seed 0x2a the sickle (0x2b); notes (class 15) the solution
    book (Junior 0x08, I, II 0x3b) and IV's mini recorder 0x08; II's 0x5c the
    skateboard 0x5d; IV's 0x2a the skates 0x2b; III's natives and 0x4e the red gem;
    II's telephone 0x5f the phone card 0x62 (and money 0x59 on a cell); the postman
    the phone card; the bus and the ship II's tickets 0x61 (states 1, 4; 3).
  - **Classes placed or set:** the lamp (0x1b, all) puts flames (II–IV 0x66, state 12)
    and looks for III's pipes 0x2a and torch 0x72; the bucket (II–IV 0x67) looks for
    fire 0x66 and III's tap 0x41 and makes ash (II 0x79, III 0x4f, IV 0x65); the
    machete (II, III 0x6a) turns the bones 0x68 into state 9; II's 0x69 sets sand; the travel
    agency hands out the ticket 0x61; the axe and hammer (see "Axe and hammer").
  - **Within one episode's set:** II's bones with the machete and the ticket; III's
    0x1a with the researcher and the tap, 0x2e with the stool 0x32, the red gem with
    its socket 0x22; IV's punch card with the punch 0x5c and reader 0x62, the
    cylinders 0x68 with the electrodes, punch and sliding doors, 0x64 with arrows and
    the revolving door 0x14, 0x37 with 0x3c; I's, II's and IV's beam, electrodes and
    cable ends (0x23, 0x22, 0x27).
  - **By name of type** (0x4c70e0, a text or description names the other type): food
    and the bones name II's and III's toilet 0x58, the postman the credit card 0x63,
    the false wall 0x19 the magic jumping boots (II 0x7a), II's and III's stones 0x4d
    the amulet (II 0x4f), 0x51 III's tangram 0x52, the natives III's 0x75.
    Outside classes (engine code, the hero, tasks): the red gem (0x447de0, 0x445db0),
    food (0x449100), the watch, III's sextant, the wizard and his door, the pen.
    Text 230 (no swimming; only while NoSwim is set, see "Kits from III") is shown by the river 0x12 (class 55) and water (class 82),
    which every episode has, but only II and III have the text. The first survey also
    named II's money, phone card, credit card, telephone, skateboard, road and traffic,
    III's bridle, pipes and timber, and IV's punch card and cylinders; those came from
    neighbouring vtables and tables and were wrong. Event 110 is Junior's 0x32. The editor's copy of a type offers only `classTexts` (oracle, goal, timber, hammer, fire, computer, terminal, punch, sliding door), in the
    first language only, and skips a number the episode already uses for another text
    (III's 991).
- **A fan episode** built from these kits (design, a playable slice, its build) is on
  the branch `fan-episode`.
- **Free event entries** (done 2026-11-08; `freeEventEntries` in `events.ts`, details,
  scripts and the per-id table's source in
  [research/event-entries/README.md](research/event-entries/README.md)): an entry from
  128 on is free when nothing the episode runs uses the event it holds (in the pristine
  table, so an entry a mod refilled stays free): no code of its classes (copies
  included), its own methods or engine code raises the id (0x42bef0) or plays its sound
  (0x43a780: 298, 304, 317, 318), and no room's script awards the entry (`Enigma(n)`
  takes entry n, 0x407aa0 → 0x43a750, then its id; a non-constant n takes all). The
  oracle's 262–277 count where the oracle class is. Free in the originals: Junior 37
  (168, 169, 181, 188, 190 nothing uses; 32 whose events only classes it lacks use,
  the oracle's 134–143 among them), I 22, II 4 (168, 169, 170, 188), III 1 (186),
  IV 16 (186, 187, 189, 190 have texts no room awards; 197–200 are empty), against 1, 1,
  0, 0, 4 before. Found on the way: the take function raises III's gems' 321 + state
  (0x42c1a1), the slot machine 315 on a second path (0x40f511); 276 is the rucksack's
  joker (class 73: used on an item, it doubles it); saving keeps raised events by entry
  number (0x438ca0, loading 0x438bc5), so an event without an entry loses its
  once-only state, and a mod that changes entry ids reads old savegames by entry; the
  console's `ENIGMA n` takes an id. The fallback below is not needed.
  The plan as it was (2026-11-07): an episode's game events can only live in its entries from 128 on
  (the constructor maps id → entry only from there, 0x43b4b1; entries below are reached
  only through a class's first take), and `SPARE_ENTRIES` lists only the entries no
  original uses (Junior and I: 190). Junior's entries 128–191 hold ids 256–318 (190: id
  0); the kits need seven more there (331, 335 for Axe & bridges; 350–353, 370 for Punch
  cards). Every award goes through 0x42bef0 with an id (bit `id` of 0x4fe324, entry by
  0x4c70e0[id], ids below 0x188); an entry is free for an episode when nothing that
  episode runs raises its id. Found so far: 117 calls of 0x42bef0, 97 with the id as an
  immediate. Of Junior's ids, no call pushes 262–271 (the oracles compute theirs), 296,
  297, 304, 309, 315, 316 or 318. Plan: trace the other 20 calls, map each call to
  the class (vtable) or episode method it belongs to, add the ids each episode's rooms
  award (`Enigma` in scripts, records), and compute per episode and set of rooms and
  kits the entries no class, method or room of it raises (`freeEventEntries`, replacing
  `SPARE_ENTRIES` in the kit planner and the editor). For a mod that replaces all of an
  episode's rooms, as a fan episode in its slot would, entries raised only by the old rooms are
  free too. Check on the way whether `Enigma(n)` (0x407aa0) hands 0x42bef0 an entry or
  an id: the docs say entry, 0x42bef0 takes an id. **Fallback** if that frees too
  little: a larger table in a new section (writable, initialised; the game writes the
  sound into +8), its address and count patched where the constructor and two other
  places push them (Junior: 0x40e011 count 0xc0, address 0x479ef8 at 0x40e016,
  0x40e25e, 0x40e40e; probably saving and loading, so old savegames of that episode no
  longer load), and a mod kind for it.
- **Next:** the proxy as an in-memory loader ("The mod format", "Two forms").
- **Deferred:** English texts for classes from episodes II–IV. Those episodes have no
  English texts (`1E11` exists only for Junior and I), so there is nothing to copy:
  English would be our own translations (for the oracles in Junior: 80, 81, 331, 334,
  945), better carried by the mod format.

### The mod format

Drafted 2026-10-27 from the two pilots and the editor as it is. **Implemented** in
`mod.ts` (all kinds, the file, compiling and applying; tested, and the circuits pilot's
game test now runs an exe made from a mod), `robot mod apply` and the editor (`Editor`
with a mod, `saveMod`; "Open mod…", "Save mod"); **not yet** the proxy loader.

- **A mod is a set of keyed changes, not a log.** Each change has a key (below) and
  appears once; changing the same thing again replaces it. Applying a mod replays the
  changes through the functions the editor and the pilots already use, in a **fixed
  order of kinds**, so the file needs no ordering and a later kind wins over an earlier
  one (a text change beats the description `tileTypes` copied). Within a kind the
  changes apply in key order, the file's, so the result does not depend on the order
  they were made in (new text entries, sound lines and shapes are appended). Later
  kinds as needed: shapes of the mod's own.
  1. `music` (key: episode, piece): `{ episode, from, pieces: [name, …] }` → MUSIC
     pieces of episode `from` that `episode` lacks, added with their instruments
     (`Game.withMusicPieces`, see Resources), first, so the sounds of copied tile types
     and events (kinds 2 and 3) can name them; the mod carries their names only.
     Refused: a piece `from` lacks or `episode` has, more than 127 pieces.
  2. `tileTypes` (key: episode, target type): `{ episode, from, types: [[to, of], …] }`
     → `Game.withTileTypes`. `checkMod` refuses a copy of a copy (a source type that is a target of
     the mod), as the editor does: copies apply in episode order and would chain.
  3. `events` (key: episode, entry): `{ episode, entry, id, points, sound? }` →
     `withEventEntries`, after the tile types (it may override a copied first take);
     `sound` (a MUSIC piece of the episode, `!` before it for bit 7) sets line `entry` of
     the sound table, its note kept (`Game.withSounds`; refused for a piece the episode
     lacks, its own or copied by kind 1), without it the line stays. From entry 128 on the id is 0 or 256–391: the
     constructor maps id → entry in 0x4c70e0 (0x43b4bf, shared with class → type below
     256, 0x188 long, no bounds check); a tile type's entry (below 128) has an id of 0–255 in all
     originals (mostly its class id) and the mod format takes only those, so it never shares
     a key with an event; applying refuses two entries with one id from 256 on. The
     tables are full, so a new event takes over an entry holding an event the episode
     never uses (`freeEventEntries`, see "Free event entries" under Fan episodes).
  4. `code` (key: address): `{ va, expect, bytes }` (hex) → bytes written at `va` only
     if the exe holds `expect` there (e.g. the oracle flags in Junior).
  5. `dealer` (key: episode): `{ episode, most, goods: [[class, state, price], …] }` →
     `withDealer` (see "The dealer's goods"): the episode's whole list, at most as many
     goods as its table has room for, each of a class the episode has a tile of.
  6. `texts` (key: resource id, entry): `{ resource, entry, variants | null }` →
     `withTextEntry`, entry by entry (room names, descriptions, hints, messages), never
     whole resources: the file holds only what the mod wrote, and two changes to one
     resource compose. `copyTexts` (same keys: an entry is either copied or written):
     `{ resource, from, entries: [[to, of], …] }` copies entries of resource `from` (as
     kinds 1–4 left the exe) into `resource`, e.g. episode II's oracle hints and death
     message (1210: 331, 334, 945) into Junior's 1010, so the mod carries no text of
     the game's own.
  7. `rooms` (key: episode, room id): the room as its SCNV3 bytes (id, tags with the
     script, map, records; as `serializeScene` writes one room), base64; `null` removes
     the room. Others keep their place; once a room is added or removed, the episode's
     rooms are sorted by id, as the editor keeps them → `withScene`.
  8. `start` (key: episode): `{ episode, room, x, y }` → `withEpisodeStart`.
  9. `rucksack` (key: episode): `{ episode, capacity }` → `withRucksack` (1–250).
  10. `flags` (key: episode): `{ episode, flags }` (the whole word, hex in the file) →
      `withEpisodeFlags`.
  11. `backdrop` (key: episode): `{ episode, rule }` ("mod100", "minus100") →
      `withBackdropRule`.
  12. `moves` (key: episode): `{ episode, diagonal }` → `withDiagonalMoves`.
  13. `ending` (key: episode): `{ episode, room255 }` → `withRoom255Ending` (see
      Endings; the episodes share one mask).
  14. `fires` (key: episode, Junior to III): `{ episode, lasting }` → `withLastingFires`
      (see Fire & bucket; the episodes share one mask, IV is refused: its own path).
  15. `pictures` (key: PCXBITMAP id): `{ id, pcx }` (base64 of the PCX file) → the
      resource replaced, refused unless of the exe's picture's size and bits (the start
      screen's, see Resources).
  16. `names` (key: episode): `{ episode, folder, highScores, saves }` →
      `withEpisodeNames` (see The start screen in Resources; refused when applied if a
      name is longer than its slot or not a file name).
- **File:** one JSON file (`*.robotmod.json`) with `format` (1), `name`, `author`,
  `description`, `base` (`{ sha256 }`) and `changes` (`music`, `tileTypes`, `events`, `code`,
  `dealer`, `copyTexts`, `texts`, `rooms`, `start`, `rucksack`, `flags`, `backdrop`, `moves`, `ending`, `fires`, `pictures`, `names`: arrays of the
  changes above; a kind left out is empty). `base` is the sha256 of the whole
  pristine exe (the Windows version 2018, `reference/GameOfRobot.exe`); applying
  refuses any other exe. A changed room carries the original content it keeps (a fan
  episode's rooms are mostly new; cell diffs only if that matters).
- **Two forms.** The mod above is what authors write and share. Applying it first
  **compiles** it against the user's own pristine exe into a low-level patch: byte
  writes in the image (`va`, bytes: class and event tables, the start method, code)
  and whole replaced resources (type, id → bytes: scenes, texts, shapes). Both delivery
  paths apply that patch and nothing else: the **exe writer** (`replaceResource`, byte
  writes; what "Save exe" and "Test in game" use) and later the **proxy as an
  in-memory loader**. That one needs no TypeScript logic in C: `DDRAW.dll` is a static
  import, so the proxy's `DllMain` runs before the game's startup code and the episode
  constructors; it writes the bytes (`VirtualProtect`) and hooks `FindResourceA`,
  `SizeofResource`, `LoadResource` and `LockResource` (imported; every resource read
  goes through the opener 0x430d20) to serve the replaced resources. The compiled patch
  holds whole original resources, so it stays on the user's machine; only the mod is
  shared. The patch carries the base's sha256 (`ModPatch.base`)
  and `applyPatch` refuses any other exe, so a patch is never written onto the wrong one. The game reads its own file only for its date (0x4058c0, `GetFileTime`, for
  system info) and version info (0x428b20, `GetFileVersionInfoA`), neither of which a
  mod changes; its other `CreateFileA` calls open loose resource files, savegames and
  screenshots by name.
- **Code:** `mod.ts`: the types, `checkMod` (value ranges, `textEntryProblem`, keys
  changed twice; messages name the change), `parseMod` and `modJson` (the file; arrays of
  numbers on one line), `compileMod(image, mod)` (checks the base, applies the changes
  through the editing functions, then diffs: writes outside `.rsrc`, changed resources),
  `applyPatch` and `applyMod`; `sha256.ts` (synchronous, for the browser too);
  `serializeRoom`/`parseRoom` in `scene.ts`. On the command line
  `robot mod apply MOD OUT.exe`, later `robot mod compile MOD OUT.patch` for the proxy.
- **The editor** works on two images: the **base** (pristine + kinds 1–4 and the text
  copies: the music, tile types, events, code and text copies, which it edits by making a new
  base (`BaseChanges`; events copied with their texts and pieces)) and
  the **edited** state on top (kinds 5–14: the dealers, rooms, texts, the start, the
  rucksack, the flags, the backdrop rule, diagonal moves, the ending and the fires). Opening takes an exe and, optionally, a
  mod; "Save mod" writes the music, tile types, events, code and text copies as edited plus kinds
  5–14 as the difference between the edited state and the base (dealers, starts,
  rucksacks, flags, backdrop rules, moves, endings and fire rules that differ, rooms that
  differ byte for byte, text entries that differ), so text copied by `tileTypes` never shows up as an edit; a text entry
  written in the editor replaces its copy in `copyTexts`. "Save exe" and "Test in
  game" stay, built from the base and the edits. Undo/redo, dirty state (either save
  clears it) and the room list work as now; rooms the mod changes show as edited.
- **Invariants for tests:** for any editor state, applying `saveMod()` to the pristine
  exe gives the exe the editor saves: the same rooms byte for byte, the same text
  entries (their order in a resource may differ), all else byte for byte; a mod opened
  and saved unchanged gives the same file; later, the game state through the proxy loader equals the one
  from the written exe (the driver can read both).
- **Out of scope:** a sixth episode (the episode list and factories are code: a mod
  builds a fan episode in the slot of one of the five), mods on top of mods, other exe
  versions.
- **Decided 2026-10-27:** whole rooms (no cell diffs); English texts later. (The editor
  UI for tile types, events, texts and code, first left to the file and the command
  line, came on 2026-10-27/28.) Open: the patch file's format for the proxy (only when
  the loader is built).

## Trying edits in the game

The driver tests (`packages/tools/test/driver.test.ts`, `pnpm test:game`) verify an
edit repeatably: a mod or patched exe, the change next to the hero's start, then the
game's memory (hero, map, actor list, score) or a frame compared with our render. What
they cover: the driver (every episode's start, runs repeat exactly, a frame equals the
game's screenshot); the command console patched on (`GOLD`, `TAKE KEY(3)`, `SCENE`); episode I's room 43 to 42 and every gate and NOT, against our
circuit model; the circuits and oracles kits (examples too) in III, IV, Junior and I; an
event copied with its sound, and one with a MUSIC piece IV lacked (IV); robots' sprites (III) against `robotSprite`; the
episode rules as changed (Junior's oracles vanishing, robots' own colours, doors without
the key, Teleport() points kept, house cells, diagonal moves, the backdrop rule); class 99
cases against our render; the rucksack's capacity (III); room 255 ending IV; fires
burning until put out (Junior, the fire kit's example with and without the rule); the goal
kit in I; the computer kit in IV, punch cards (with the sliding door) and train & tracks in I. There is no game test for the
dealer. Tests of what the originals do by themselves (the rules unchanged, sand heaps,
notes, a cassette, diary pages, packages, the thief) ran up to 10e727d and are recorded
here only: the exe does not change, so they cannot fail again; `git show
10e727d:packages/tools/test/driver.test.ts` has them. Likewise what copied classes do
in Junior (2026-11-09/10: trains across rooms, their driving program, robots and
a second train at a station, a train made by a room script, network words across rooms,
the magnet and arrows, an oracle west into a copied type, the hammer on water, the
bucket in a stream, fire spreading, flag 0x10, fire on woods, III's persistent fire),
28 tests with the helpers `kitsMod` and `addRoom` (a kit set and a second room in one
mod): in the history of the branch `fan-episode` (`git log fan-episode --
packages/tools/test/driver.test.ts`).
By hand or with the screenshot harness:

- Build the exe (`Game.withScene`, or the editor's "Save exe"), put the change next to
  the hero's start (see "The hero's start" above) and run
  `python3 -I tools/wine/harness.py shot E OUT.png --exe EXE --keys Right:0.1 wait:2`
  (`--debug DIR` saves every step and a capture after each key); the game's screenshot
  file name tells the room it ended in, and the cells that differ from our render show
  where the hero and what changed are.
- `robot start E ROOM OUT.exe --at X,Y` makes an exe starting the hero anywhere (the
  whole episode stays as it is); `robot play` and the editor's "Test in game" run one
  to be played by hand.
- The editor's Console chip (for "Test in game") or `harness.py play --console` (proxy
  built, any exe) turns on the game's command console (see "Input, time and the
  driver"): `SCENE n x y`, `TAKE obj`, `GOLD`, `ROBOTOFF`, `NIGHT 0` set up a state by
  hand.
- Exits open only once a room's robots are gone, so tests of walking out remove them
  (`calmRoom`); a 0.1 s key press moves the hero 2 cells, 0.3 s several (the game
  misses presses now and then). Message boxes (first takes, bonuses) stay until Return.
- The rucksack: Return opens it, a letter key or the arrows pick an item (letters first
  appear as one "?" item to choose with Return), Down picks the action, Return does it
  ("Benutzen" puts a letter down next to the hero). With one item it offers that item's
  actions at once ("Benutzen", then "Ablegen"); both put a circuit piece on the hero's
  cell, only "Benutzen" has the circuits evaluated (**verified**). The driver's `pickUp`
  (walk onto an item, close its boxes) and `putDown` (one item: "use" or "drop") do that; `closeBoxes` presses Return while the
  game clock stands still (a message box).
- `PrintVal(x)` in a script shows a value in a box. Put objects the hero needs on the
  map to be taken: a shovel given by `Take()` in a script did not show up in the
  rucksack. Episode IV's status line shows the room and the hero's cell
  (`[183,26/15]`); `SetNight(0)` lights a dark room.

## Native Linux wrapper (`tools/linux`)

Started 2026-11-06: `GameOfRobot.exe`, unchanged, as a 32-bit Linux program (`pnpm
wrapper`, usage in the README). `loader.c` maps the image at 0x400000 (it has no
relocations), binds all 196 imports to our functions by name or ordinal, gives each thread
a thread information block through an LDT entry in %fs (the C runtime's SEH chain at
fs:0), and jumps to the entry point; a function not written yet stops with its name and
the caller. One file per DLL: `kernel32.c` (C runtime plumbing: heap, VirtualAlloc, files
with `C:\` = the exe's directory and names matched without regard to case, code pages
1252/437, events, mutexes, threads, resources), `user32.c` (classes, windows, the message
queue with timers and WM_PAINT, key state, accelerators, menus as data, string tables,
clipboard, wsprintf), `gdi32.c`, `ddraw.c` (DirectDraw objects: surfaces in memory, 32-bit
XRGB, display modes), `dsound.c` (DirectSound on SDL audio), `registry.c` (the registry in
a `.reg` file), `misc.c` (the rest); `sdl.c` is the screen and input, `ui.c` what stands in
for Windows' own UI (headless dialogs, SDL message boxes, the wrapper's shortcuts),
`settings.c` the command line's `--settings`/`--set` and the wrapper's own settings.

**Milestones 1–3 and sound reached** (2026-11-06): the game runs in an SDL window, plays
and sounds (checked under Xvfb with xdotool: episode chosen by key and by mouse, the game
started, the hero walked, the accelerators, fullscreen on and off, the shortcuts, the
dialogs, the screenshot, quitting; the sound recorded with SDL's `disk` driver). **The
driver's protocol** too: all 35 game tests pass natively as under Wine (2026-11-06); the
wrapper is now the default for the game tests, the reference screenshots and playing.

- **Picture:** in a window the game presents with GDI (WM_PAINT's `StretchDIBits`, 640 ×
  348 palette indices), shown scaled; Alt+Enter (command 4007, only once an episode runs)
  switches DirectDraw to exclusive mode (`SetCooperativeLevel(0x11)`), sets 640 × 400 ×
  32 (8 bits with `UseTrueColor` 0, which the wrapper refuses), recreates its surfaces at
  that size, makes the window a popup at 0,0 and draws onto the primary surface, which the
  wrapper then shows instead (letterboxed); back with `SetCooperativeLevel(DDSCL_NORMAL)`
  and `RestoreDisplayMode`. In DirectDraw mode WM_PAINT presents by itself and passes the
  message on to `DefWindowProcA` without BeginPaint (0x405310), which validates the
  window as Windows does; the wrapper did not, so after Alt+Enter WM_PAINT came forever
  and the game stood still (review finding, fixed 2026-11-06). Back in the window the
  game waits (0x4c5d80 below 0: the main loop at 0x405bcb steps only while it is above 0)
  until its 200 ms timer (0x403c23) counts it up, about 770 ms. Under the driver
  `GetMessageA` then waits on the virtual clock: each granted step passes as time
  (`driver_wait_message`), else nothing would advance the timer; the proxy's GetMessageA hook does the same (not yet run under Wine). Game test "Alt+Return … and back".
- **Input:** SDL keys become WM_KEYDOWN/WM_KEYUP with Windows virtual keys (Alt
  combinations WM_SYSKEY*, the keypad without Num Lock the navigation keys the game's
  diagonal moves use), typed text WM_CHAR in code page 1252; `TranslateAcceleratorA` reads
  the accelerator resource (1005) itself; the mouse is scaled to the client area. The
  client area follows the game's own arithmetic: 646 × 392 = 640 × 348 plus a 3-pixel
  frame, a 19-pixel caption and a 19-pixel menu bar.
- **Stack alignment:** the game calls us with the stack aligned to 4 bytes; SDL's SSE code
  needs 16 (a `movaps` crashed). The wrapper is built with `-mincoming-stack-boundary=2`.
- **Windows' UI is not reproduced** (decided 2026-11-06): no menu bar (the menu is data;
  the commands without an accelerator are Ctrl+Shift+key, README), dialogs run unseen and
  are cancelled (`ROBOT_DIALOG_OK` confirms them instead), their settings live in the
  registry file; message boxes are SDL's.
- **Dialogs** (`DialogBoxParamA` at 0x42d6d8 and 0x42da20, template 2031 or 2041 + the
  language index 0x4c5d84, which nothing writes: always German): **system information**
  (2031, proc 0x42d570, menu command 0x10d1): a read-only edit filled line by line
  (0x42d130: `EM_SETTABSTOPS`, then `EM_REPLACESEL`/`EM_SETSEL` per line, strings from 40001) and "In Zwischenablage" (clipboard). **Configuration** (2041, proc 0x42d6e0, command
  0xfb2): OK writes REG_DWORDs under `HKCU\Software\TOM-Productions\Robot` (helpers
  0x4288e0 get, 0x428890 set, 0x428740 the key): `SampleRate` (0 no sound, 22050, 32000,
  44100; default 32000, 44100 when `~MHz` of `HKLM\Hardware\Description\System\
CentralProcessor\0` ≥ 650; an invalid value is rewritten, 0x42cbe0), `DisableOpl` (1:
  PC speaker emulation only), `Force640x480`, `UseTrueColor` (default 1), `MinimizeToTray`,
  `AudioVolume` (default 230; the slider shows 255 − it, used clamped to 10..250, 0x4442e0;
  its WM_VSCROLL tells the slider by `GetMenu(child)` = its id). A changed `SampleRate` or
  `DisableOpl` restarts the sound. The beta dialog (2021/2022) is never opened.
- **Menu** (MENU 2012 always, `LoadMenuA` at 0x402e34 and 0x405181; `WM_COMMAND` dispatch
  0x403e2b, jump tables 0x4053b0 for 0xfa1–0xfb2 and 0x4053f8 with the byte table 0x405434
  from 0x1005): the option toggles 0xfa5 (S), 0xfa8 (E), 0xfa6 (M), 0xfa9 (T), 0xfac (W),
  0xfaa (G), 0xfad (B), 0xfab (V) with Alt+letter, each written to the registry;
  fullscreen 0xfa7 (Alt+Enter, 0x401600) and 0x10c4; tray 0x1069 (F11, only with
  `MinimizeToTray`); screenshot 0xfb0 (Ctrl+Alt+P); without accelerator: quit 0xfa1,
  open the game files 0xfb1, configuration 0xfb2, episodes 0x1004–0x1008 (0x4013e0),
  about ROBOT/TOM/shareware 0x10cd–0x10cf (in-game screens via 0x43ddc0), web site 0x10d0,
  registration 0x10d2, forum 0x10d3 (`ShellExecuteA` of URLs kept obfuscated at 0x4746d0,
  0x4746f4, 0x474720, decoded in place by 0x431d60), system information 0x10d1. The
  2010/2011 menus' Deutsch/Englisch (0xfb4/0xfb5) have no handler.
- **Message boxes:** "No DirectX detected" (0x404c50), the WorldOfRobot.DLL errors
  (0x4059fe…0x405aa0), "Externe Ressource gefunden" (0x430ef5, yes/no, default no: whether
  to use loose `.CRN` files from `RessourcePath`), "DirectDraw Init FAILED" (0x436e92), the
  DirectSound errors (0x442486, 0x4427a5).
- **Registry file:** `~/.config/robot/registry.reg` (or `ROBOT_REGISTRY`), Wine's `.reg`
  style, written whole after each change. At its start the game writes the save and
  screenshot paths (`FilePathSV1` … `FilePathSVJScreen`, relative: `.\ROBOT I\Saves\`), and
  reads `Licensee` and `RessourcePath` again and again while it runs. The Alt+letter
  options are `NoSound` (S, walking sounds), `NoEffects` (E), `NoMusic` (M), `DoorNumbers`
  (T), `GoldWarn` (W, default on), `AltShapes` (G), `AltBeam` (B, default on), `NestWarn`
  (V, default on); `FullScreen` (Alt+Enter), `CurrentEpisode`. `robot --settings` lists
  all with their meanings, `--set NAME=VALUE` writes them; the wrapper's own `Volume` and
  `Mute` are under `HKCU\Software\robot-wrapper` in the same file.
- **Sound** (`dsound.c`): the game mixes everything itself (OPL2 emulation, effects,
  `AudioVolume`) into 16-bit stereo PCM and streams it through one DirectSound buffer. Its
  start 0x442490(hwnd, guid or −1, `SampleRate`, …) first shuts down (0x442380);
  `SampleRate` 0 returns before any DirectSound call (no sound, no thread). It enumerates
  devices (callback 0x4421e0 takes the first with a non-NULL GUID and a module name; none
  found: silent, no message), `DirectSoundCreate` (IDirectSound at 0x51c020),
  `SetCooperativeLevel(DSSCL_PRIORITY)`, a primary buffer only for `SetFormat` (PCM, 2
  channels, `SampleRate`, 16 bits) and `GetFormat`, then a secondary buffer of `SampleRate`
  / 15 × 8 bytes (1/7.5 s; flags 0x10128, no volume control: volume is the game's mixer's)
  with IDirectSoundNotify (IID at 0x46d9f0) at offsets 0 and half, three auto-reset events
  (0x51c044, the third stops the thread), `Play(LOOPING)`. Its thread (`CreateThread` at
  0x442759, function 0x442270) waits on the events and refills the half just played
  (`Lock`, the mixer 0x444160, `Unlock`); stop flag 0x51c058. Not used: SetVolume, SetPan,
  SetFrequency, GetCurrentPosition. `waveOutGetDevCapsA` only feeds the system information.
  The wrapper mixes the playing buffers on SDL's audio thread (stereo S16 at the primary's
  rate, 1024-frame periods), signals the events as the play cursor passes them (one at the
  start position at once on `Play`, as Windows does), and applies its own master volume
  (Ctrl+Shift+Up/Down/M). Recorded: 11.8 s of audio in 12.1 s, 98.5 % of samples non-zero,
  no jumps at the buffer's halves, at 22050, 32000 and 44100 Hz.

What the start needs, found on the way to milestone 1:

- **DirectDraw is required**, even though the game presents with GDI: without
  `DirectDrawCreate` it stops ("DirectDraw Init FAILED", DX error, "Basis init"). It wants
  IDirectDraw2 (QueryInterface), `SetCooperativeLevel(DDSCL_NORMAL)`, `GetCaps`, the
  primary surface (whose pixel format decides: above 8 bits it converts its frame through
  a colour table of its own, 0x436b70) and two 640 × 400 offscreen surfaces.
- **The DirectX check** (the SDK's GetDXVersion): DxDiag over COM (CLSID a65b8071…), else
  the file versions of `ddraw.dll`, `d3d8.dll`, `d3d9.dll`, `dpnet.dll` and others in
  `C:\WINDOWS\SYSTEM32`; none found means "No DirectX detected" and the end. The wrapper
  answers 4.09.00.0900 (DirectX 9.0). The footer's version (`V0.99 RC46`) is the exe's own
  version resource, `\StringFileInfo\<translation>\FileVersion`.
- **Frames** come from WM_PAINT's `StretchDIBits` with `DIB_PAL_COLORS`: the colour table
  holds indices into the palette selected into the DC (`CreatePalette`, `SelectPalette`).
- **Single instance:** an event and then a mutex both named `Robot32`; the second create
  fails (a name clash between types, error 6), as on Windows, and the game goes on.
- **The console mutex** `Robot32Command` is created and closed, then created again: named
  objects must go with their last handle, or the console is always on.
- **Registry** (`HKCU\Software\TOM-Productions\Robot`): read are `RessourcePath`,
  `WndScaleX`, `WndScaleY`, `NoMusic`, `NoSound`, `NoEffects`, `DoorNumbers`, `AltShapes`,
  `AltBeam`, `MinimizeToTray`, `NestWarn`, `GoldWarn`, `CurrentEpisode`; written
  `FilePathSV1`… (save paths, after `SHGetFolderPathA` is not found in shell32).

**Tray** (stand-in, no tray here): with `MinimizeToTray` 1, F11 (command 0x1069, 0x404ded)
hides the window (`ShowWindow(SW_HIDE)`, then the icon: `Shell_NotifyIconA` add 0x402ba0,
tip 0x402c40, delete 0x402c10; `NOTIFYICONDATA` 0x58 bytes, id 0x1000, callback 0x40a).
The wrapper minimizes the window instead of hiding it (the game hides it for nothing else)
and, when it is restored from the taskbar while the icon exists, sends the icon's
callback with WM_LBUTTONDBLCLK: the game shows its window and removes the icon (checked
under Xvfb with an isolated KWin).

**The driver** (`driver.c`, `robot --serve [--port N] GAME.exe`, used by `Driver.start`
unless `ROBOT_WINE=1`): proxy.c's protocol and behaviour,
answered by the wrapper itself. The main loop's call at 0x405bde and the DirectDraw present
calls (0x402379, 0x437270) are redirected as by the proxy; one clock (`clock_ms`) gives
timeGetTime, QueryPerformanceCounter, GetLocalTime and the USER32 timers their virtual
time (timers keep their cadence, as the proxy's); `peek`/`poke` go through
`process_vm_readv`/`writev`, so bad addresses answer an error; no sound and no window
(`ROBOT_SERVE_WINDOW` shows one), the keyboard state follows a key message when the game
takes it, typed letters become WM_CHAR in `TranslateMessage` (SDL's text input is absent).
`Driver.start` copies the exe into a fresh directory with its own settings file and
removes it on `close` (`gameDir`: there the game keeps its screenshots).

- **The window's scale** is the game's choice when `WndScaleX`/`WndScaleY` are not set:
  the table at 0x47474c lists screen sizes with scales in 1/256 (X, Y; 640 × 400 at 1 × 1,
  800 × 480 at 1 × 1.25, 1280 × 768 at 1.5 × 2, …) and 0x4034xx takes the largest that fits
  the screen; 0x401000 makes the picture's size in the window from it (0x474db4 = scale X ×
  640 / 256, 0x474db8 = scale Y × 348 / 256), and the game divides mouse positions by it.
  Under the harness's 1024 × 768 Wine desktop that is 640 × 435, in the wrapper 640 × 348:
  `Driver.click` takes picture coordinates and converts them with 0x474db4/0x474db8.
- **Sections are mapped as Windows does:** the raw data up to the virtual size rounded up
  to whole pages. Mods place code after the used part of `.text` (e.g. the room-255 ending
  check jumps to 0x465e60, past `VirtualSize` 0x64e55); copying only `VirtualSize` bytes
  left zeros there.
- **Reference screenshots natively** (`shots.ts`): the driver starts the episode (or the
  patched room), runs `wait` (1 s of virtual time) and the `keys`, and copies the game's
  own Ctrl+Alt+P PNG from its directory (its palette has 225 entries, its name the room
  name in code page 1252). **`shots.json` is native since 2026-11-06:** taken the same way
  under the driver, Wine and the wrapper give identical frames for all 31 screenshots, so
  the native ones are the reference now (reproducible: virtual time). Against the earlier
  ones from the Wine harness (real-time waits) the 11 static rooms are the same; the other
  20 caught actors or animated tiles at other moments: their differing cells 736 → 612 in
  all (e.g. `ep2-room123` 104 → 39, `ep1-room14` 92 → 29; up where actors now stand in
  the open, e.g. `ep4-room183` 5 → 29). A checkout's `shots/` from the Wine harness no
  longer matches: retake it (`pnpm robot shots`, `--room …` for the rest of `shots.json`).
- **Playing** (`robot play`, the editor's "Test in game"): the wrapper on the user's
  display in `.native/play/` (saves stay; the user's settings file; `--mute` with SDL's
  dummy audio, `--console` with `ROBOT_CONSOLE`; the editor's Console chip patches the
  exe). The dev server runs one game at a time, ends the one it started before, answers
  after a second unless the wrapper has ended (its log's last lines then). Without any
  video driver the wrapper ends at once ("no video"), unless `SDL_VIDEODRIVER=dummy`.
  With the console on, the game's GDI picture is 640 × 360 (its line below the room):
  the wrapper shows frames at their size and makes the window that much taller, keeping
  its width (until 2026-11-07 it cut them to 640 × 348, so the console ran but the line
  typed was never seen, and clicks were 360/348 off vertically).
- **Wrapper against Wine** (`pnpm test:game:cross`, the same input on both): the hero, the
  game tick, the virtual time and every frame are the same in all five episodes
  (2026-11-06; the colours compared are those a frame uses). Sprites' colour cycling
  follows the frames presented (WM_PAINT), not the game clock, so a different number of
  repaints shows as other sprite colours. What it took: **the game's random sequence**
  (its generator 0x436870, state 0x482318, a constant start value; MSVC's `rand` is never
  seeded and barely used) — Windows and Wine send WM_GETMINMAXINFO when the game sizes its
  window after creating it (and at creation, before WM_NCCREATE, when the game still lets
  it pass), and the game answers it (0x4038c0) with its console check 0x43c2a0, whose
  string decoder 0x431d60 draws from the generator and reseeds it with that draw; without
  the message the sequence was one step off from the start, so the title screens chose
  other wipes (rows instead of columns), which repaint a different number of times. The
  wrapper sends it as Wine does (a thick frame, or neither popup nor child; on creation and
  on SetWindowPos/MoveWindow changing the size). Found by reading the state with `peek` on
  both backends and replaying the generator. Also fixed on the way: `InvalidateRect`
  ignored its rectangle — Windows repaints only for a non-empty part inside the client
  area, and the game invalidates empty ones while a box is open (the wrapper repainted
  every step there); `GetDeviceCaps(LOGPIXELSX/Y)` answered 0 — the game scales the
  screen's size by DPI / 96 (app+0x620, 0x403432) before choosing its window's scale, so
  it took 1 × 1; now 96, and under the driver the wrapper reports the harness's 1024 × 768
  desktop, so the game picks 1 × 1.25 (640 × 435) as under Wine. Wine repaints once more
  with an empty box after each real repaint (`WINEDEBUG=+win`); the game draws nothing
  then, so it counts no frame. The palette's last 32 slots
  differ as well: the game's DIB_PAL_COLORS table holds leftover words of its own memory
  there (unused by the frames; the test compares only the colours a frame uses).
- **Closing the window** sends WM_SYSCOMMAND/SC_CLOSE first, as Windows does for the close
  button: the game (0x403d6b) asks "Spiel abbrechen?" while an episode runs and closes
  otherwise (WM_CLOSE, 0x403aca, is no question: it closes). Its SC_* cases there: 0x1069
  (to the tray), SC_MINIMIZE (to the tray with `MinimizeToTray`), SC_CLOSE.

**Next:** untested: restarting the sound after a changed `SampleRate`/`DisableOpl` (the
release path). No SEH: a hardware fault in the game ends the wrapper (Windows would run
the game's exception handlers; none was needed so far). The player-name prompt is the
game's own (drawn, not a dialog).

## Open items and leads

Roughly by value for the editor.

1. **Logic records in play:** a final
   node waiting for itself (from the code), records in rooms whose objects and records
   exceed the table.
2. **Actors:** the robot-free room and the telephone (code only;
   what the Ghostbusters' second call stores), RandObj's empty cell (code only).
3. **Scripts:** what `Phone`'s n limits (still
   answered after 60 s), whether `Area`/`ShiftArea` settings survive leaving the room,
   RIGHT and the wand words. Possibly worth adding to the compiler: `while`,
   `break`, compound assignments (they compile to existing operations).
4. **Room tags:** bit 0 of kind 3 not tried in the game (the
   labyrinth: entering room 144 from 146 generates a new maze of teleporters, 0x40c910;
   the booklet confirms the labyrinth "changes its size and its paths"; a test starting
   in 146 could not reach its teleporters, which lie in the cave wall).
5. **Rooms and connections:** not tried in the game: the old mechanism raising 149 into
   49 (needs a licensee and a matching number in the harness's prefix), the wizard's
   door. Two edge-exit
   code paths: 0x427a9b (arrival only) and 0x44c5a0 (also sets the RandObj reference
   point; with game flag bit 10 of [0x51bb18]+8 clear, the arrival moves one cell
   further in); which one runs when is not known.
6. **Renderer gaps** (`pnpm robot eval --types`): empty floor in episodes I/II (runtime:
   actors, hero, animations), episode IV types 95/106/79/99/70, episode III types 83, 37,
   49, 76, episode II 85/77/110/25, Junior 23/25 (animated). Some are runtime effects that
   a static render cannot match. The game draws a logic cell by its record's type
   (0x4328f0, jump table 0x432c90 by type − 1), of which we follow circuit nodes (the
   bulb) and teleporters (their condition, see above): type 1 adds the stacked cell
   (offset 4) as a sprite unless word 0 bits 14–15 are set, type 5 class 0x34 in state
   byte 7 − 1 while byte 7 is set, type 8 depends on byte 8 (0x103: class 0x2c, the
   dealer). Not traced further. A teleporter with byte 1 bits 6–7 (a level) and no
   condition is not drawn there (no original has one). A state whose frame the shape
   lacks: we draw frame 0, the game reads past the shape's frames (class 99, one frame,
   in state 1: specks in the game, seen with the driver; IV 453's state 8 cell).
7. **Description extras:** key colours (strings 0x9c50/0x9c51 from the exe's string
   table), messages 200/201 added by two classes, codes formatted by 0x41d2c0/0x40ff80, and
   four describe methods that depend on game flags/options.
8. **Not decoded at all:** the fields of MUSIC's instruments (OPL operator settings)
   and pieces beyond what copying needs (see Resources). The info pages' and frames'
   PCXBITMAP pictures are read but not offered in the editor.

## Limits and what is shared between episodes

- **Rooms:** at most 200 per episode (scene loader 0x438d10). Room ids are free 16-bit
  numbers; the game finds rooms by id (0x4390f0). Practical limits: targets in records
  have 10 bits (≤ 1023); room names are text entries 1000 + id (e.g. 1043 "DER START",
  episode III: resource 1320) below a limit per episode (`NAMED_ROOMS`: 200, 300, 700,
  200, none), written with `crunch`. Start rooms are fixed in the episode code (+0x54
  of the episode vtable, `start.ts`). Adding a room to an episode is therefore possible
  (new id, link it by grid id, stairs ±100 or a teleporter); the editor does it.
- **Episodes** are objects with their own vtables (Junior 0x466cd8, I 0x466458, II
  0x4665a8, III 0x466b08, IV 0x466c38, base 0x46cdf0, whose constructor 0x43b2e0 each
  episode's constructor calls first); each registers a factory at startup (0x43bc00, a
  list at 0x51bfc0 sorted by episode number); 22 of 28 slots are overridden
  somewhere (start position, special events, episode II's jump to room 600, …).
- **Engine-wide:** logic record handling (lookup, step-on 0x44cb60, room load 0x42b6f0,
  the spawner tick 0x435650 in the global task list 0x46cc24…) and the class code itself.
  Any record type works in any episode, as far as the classes and actors it refers to
  exist there.
- **Per episode:** the tile type → class table (128 entries, fixed data in the exe), the
  shapes (`1E02`), texts (`1E10`), sound table (`1E06`) and palette. Classes only one
  episode maps: Junior 5, I 3, II 28, III 46, IV 50. Using such a class elsewhere would
  need a patched class table (an unused tile type), new shapes in that episode's SHAPES
  resource (OMF) and texts; some class code also checks the episode number (e.g. describe
  method 0x4145b0).
- **A class table entry** is 8 bytes: a pointer to the class object (a vtable pointer
  set at startup for every episode, so any episode may point to any class) and a
  second dword that is mostly the class id but not always (455 of 640 entries; 0x33 in
  unused ones) and that nothing in the game seems to read (the constructor 0x43b46a and
  0x43a5f0 read only the object); unused types point to the empty class object
  0x4c777c (class 0). `readClassTable`, `freeTileTypes` and `withClassEntries`
  (`classes.ts`) read and patch them; the test redoes the pilot's patch byte for byte. What a
  cell does when walked into is its class's method: the oracle class (0x60, object
  0x4c6754, vtable 0x467d90) dispatches through 0x47be24 (0x412ae0, the oracle handler)
  and 0x47bdf4 (0x412860, the symbol check); a record showing a cell of another class
  does nothing. **Verified under Wine (oracles in Junior):** Junior's entries for 0x50
  and 0x51 copied from II's (tangram 0x5f at 0x4c6758, oracle 0x60; 16 bytes at
  0x479d58), the texts 80, 81, 331, 334 and 945 copied from II, and five oracle
  records in room 43: with the symbol preset, north led to room 42, east showed hint
  331, west turned it into a key, south killed; one without it showed hint 334 once
  symbol 4 lay as tangram pieces in the map. As in III, they stay after north and east
  (only II's constructor sets the flags 0x4000/0x8000). Without shapes both are
  invisible: Junior's `_Rob_object` has 57 entries (types 0–0x38), II's 127 (0x50: 5
  frames, 0x51: 10), and the game draws nothing past the end. With II's shapes added
  (`withShapes`, the table grown to 0x52) the game draws them, the laid symbol as
  solved pieces (**verified**, captured frame equal to our render but for runtime
  effects).

## Useful addresses

| Address                      | What                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------ |
| 0x438d10                     | scene loader (tags → room record +0x14…)                                       |
| 0x439590                     | exit target per direction from the exits byte                                  |
| 0x427a9b                     | hero leaves the map → `NxtRoom` (0x4fe2f6), arrival x/y 0x4fe309/0x4fe30a      |
| 0x433a60, 0x433c30           | open/close exit tiles on the edges (task 0x66, started on entering a room)     |
| 0x413d30, 0x4140d0, 0x426880 | door in, door out, stairs                                                      |
| 0x412ae0, 0x44cc30           | oracle, teleporter (step-on handler 0x44cb60)                                  |
| 0x40281a, 0x465e60           | NxtRoom 255 ends episode I (the check at 0x402844); the stub of `endings.ts`   |
| 0x435010, 0x4350bb, 0x465e80 | the fire task; its III check; the stub of `fires.ts`                           |
| 0x41f450, 0x406360           | the goal's +0x10 handler (push 994 at 0x41f45e); a text window (mode 2: ends)  |
| 0x43be71, 0x43b560           | message 0x500: the lives to 0, the end of the game (rank, high scores)         |
| 0x44c6f0, 0x42bd40           | may an actor step on a cell (teleporter conditions); count a class carried     |
| 0x44c9d0, 0x42bcd0           | an actor's step (1 moves, 3 handled); does the hero carry an item word         |
| 0x42b6f0                     | room load: records 7/8 spawn actors                                            |
| 0x432fd0, 0x433110           | logic record lookup; a cell's effective value                                  |
| 0x433230, 0x4331a0           | a cell's top with actors (RandObj: 0 = empty); set the top of a cell           |
| 0x44c98d, 0x41f9d0, 0x44dcf0 | class vtable +0x0c on stepping; sand heap → scorpion; create a scorpion        |
| 0x401af0, 0x409d30, 0x439130 | draw a room over its backdrop; which room; load it (IV 0x40d4a0, 0x40d780)     |
| 0x406ae0, 0x438850           | describe a cell; fetch a text variant                                          |
| 0x43c0b0, 0x43bfd0           | a room's name; cut a text down to one line                                     |
| 0x43b2e0, 0x43b46a           | episode constructor; class tables 0x4c6ce0 (objects) / 0x4c70e0 (class → type) |
| 0x4fe2fc, 0x4fe35e…0x4fe364  | current room; RoomNorth/South/West/East                                        |
| 0x53e9ac, 0x53e9a8, 0x51a114 | the hero (x +9, y +0xa); the room's first actor; actor per cell (40 per row)   |
| 0x405bb4, 0x4016a0, 0x42cf70 | main loop; run the game per elapsed clock unit (tick 0x51bb38); clock 147/s    |
| 0x404677, 0x42cd40, 0x43bc90 | WM_KEYDOWN; virtual key → DOS key code (table 0x481b68); the key handler       |
| 0x401210, 0x402100, 0x437620 | the frame buffer; WM_PAINT (StretchDIBits); DirectDraw present (display obj.)  |
| 0x404190, 0x433710           | the screenshot command (4015, Ctrl+Alt+P); write a palette PNG                 |
| 0x43c2a0, 0x43c620, 0x43ce10 | command console: on (mutex `Robot32Command`); run a line; its keys             |
| 0x431d60, 0x43c390           | decode an obfuscated string (0x06 lead byte); a class by name (`NAME(state)`)  |
| 0x44c5a0, 0x44c680           | hero walks off an edge (sets the RandObj reference point); pending room change |
| 0x44dc60, 0x44d520           | create an actor (kind, x, y); factory lookup by class                          |
| 0x4073a0, 0x407650           | script RandObj; count a class in the room (actors, else the top of each cell)  |
| 0x445bd0, 0x445b60, 0x44ac70 | robot constructor; its sprite and colours; episode IV's robot                  |
| 0x41e4d0, 0x47efe0, 0x41e100 | telephone (episode II): dial; numbers → handlers; Ghostbusters (robot-free)    |
| 0x4827f0                     | base palette (episode III: 0x477c10)                                           |
| 0x4314b0, 0x438710, 0x431300 | CRUNCHED: next character; load a text resource; parse an entry header          |
| 0x432560, 0x4327c4, 0x432e06 | room load: convert records; overlay objects → type 1 records; allocate one     |
| 0x42bef0, 0x407aa0           | an event's first time (sound, points, text 1800 + n); script Enigma            |
| 0x43a780, 0x438ca0           | play an event's sound by id; save the raised events by entry (load 0x438bc5)   |
| 0x4389b0, 0x43a710           | read the sound table into the event table; a class's event table entry         |
| 0x4447d0, 0x444490, 0x444820 | MUSIC: load (episode +0x1d0); parse the MUC1 block; find a piece by name       |
| 0x443d30, 0x4440f8           | MUSIC: a piece's next MIDI event; its jump table by status (C0 does nothing)   |
| 0x4393d8, 0x4393e8, 0x439537 | entering a room: episode III kind 3 bit 0; background music; kind 3 bit 1      |
| 0x40f700, 0x40f9a0           | circuits: evaluate the nodes (after taking or putting down a piece); trace     |
| 0x4328f0, 0x432c90           | draw a map cell (classes; logic cells by record type); its jump table          |
| 0x412860, 0x47be54           | an oracle's symbol check; the 10 symbols                                       |
| 0x431f20                     | storing a room: records with byte 1 bit 5 dissolve into their cell             |
| 0x42ca90, 0x430110, 0x430210 | read a word laid with letters; turn the Area square left, right                |
| 0x42fdc0, 0x4302f0           | ShiftArea's shift; turn a punch card's square                                  |
| 0x4130b0, 0x41f730, 0x448440 | dig (shovel); level tiles and bridges; the dealer's offer (goods)              |
| 0x4487d0, episode +0x10      | the dealer's trade keys (Esc pays); the episode's goods table                  |
| 0x408da0 (per episode)       | episode start: arrival cell, start room, rucksack (vtable +0x54, `start.ts`)   |
| 0x4fe0c0, 0x4fe0c2, 0x42c010 | the rucksack's capacity; its slots; take an item (slot and weight)             |
| 0x408ca0 (per episode)       | the constructor's flags ([0x51bb18]+8, `episode-flags.ts`)                     |
| 0x481170                     | 8×8 font                                                                       |
| 0x4750d8                     | script keywords (functions and variables)                                      |
| 0x406da0, 0x4080e0, 0x407fa4 | link a compiled script; run it; clear a room's handlers                        |
| 0x407b30, 0x408970           | register an event handler; raise an event                                      |
| 0x4392dc, 0x4394f3           | entering a room: visited flag and NewRoom; runs its script                     |
| 0x439426, 0x44ccb1           | clear the Teleport() point on entering (flag 0x2000); teleporter uses it       |
| 0x421660, 0x4216e0, 0x4066a0 | note: step on (bit 7), read from the rucksack; show message (dictionary/tape)  |
| 0x416400, 0x414150           | episode III diary page; open a package (its state = the tile type inside)      |
| 0x439455                     | entering a room: every class's hook (vtable +0x1c)                             |
| 0x4158e0, 0x4155d0, 0x424d20 | old mechanism (III): start (room + 100); its task; the lamp lights the steam   |
| 0x42f910, 0x42f3a0           | registration: checksum of name and episode value; licensee name set            |
| 0x407ec0, 0x42c820, 0x410050 | script Wizzard; the word KILLHIM; place the wizard's door (registered only)    |
| 0x434600                     | the wizard's area: outside it text 993 and death, with the pill event 305      |
| 0x42cbbb, 0x42ca70           | no magic word during task 0x76 (Wizzard): text 991, hero dies with 1 life      |
| 0x42c390, 0x42c820           | the words KILL (kinds 0x101, 0x104) and KILLHIM (wizard two rows up, 992)      |
| 0x40fff0, 0x4fe306, 0x4fe310 | use the pill; its timer; the form (the episode's shapes, [episode + 0x3c])     |
| 0x445e6f, 0x44ca7b           | robots' chase skips a pilled hero; an actor meets the hero as tile type 1 or 2 |
| 0x44a831                     | the bus: BusWest, or BusEast (≥ 100 only registered, else room 53)             |
| 0x407160, 0x433420           | script SetObj; place a value (an actor if its class has a factory)             |
| 0x4027ed, 0x40281a           | game flag 0x100 → episode +0x6c (the ending); NxtRoom 255 sets it (episode I)  |
| 0x41f450, 0x44ab20, 0x40a690 | Junior's ZIEL; episode II's ship sailing off; II entering room 600 (text 900)  |
| 0x41546b, 0x416640, 0x416700 | episode III: Judith healed (bit 0x4); her handler; the ending (text 442)       |
| 0x446920, 0x446de0           | episode IV's ending: the helicopter's tick; text 1970's `#n` markers           |
| 0x4477f0, 0x4830f0, 0x4831a8 | set the hero's state; its 13 objects; their icons (`hero-states.ts`)           |
| 0x427f90, 0x427450, 0x481054 | currents: water cells listed on entering; the swim step; 8 directions          |
| 0x4142c0, 0x41ecf0, 0x4c5d88 | the bucket used; the hero's death by class; options (`GoldWarn` 0x40)          |

## Gotchas

- Tile type 0x53 is the **roof** (state 6/7 its door), not a staircase; real stairs are 0x3d.
- Records store cells as tile types (like the map), even though the game holds class ids
  in memory.
- Vitest browser tests: `page.getByTitle` did not match multi-line titles; query the DOM
  instead. Failure screenshots go to `.vitest/` (ignored).
- `pkill -f "<pattern>"` in a shell whose command line contains the pattern kills that
  shell; use `pkill -f "[v]ite …"`.
- The game names its screenshots after the room; a name with `_` (a hard space, 0x1f)
  makes that fail ("Screenshot ERROR 123", e.g. episode I room 42), so the harness gets
  no file in such rooms (its `--debug` captures still show the screen).
- Wine harness: the game sometimes does not come up in time ("xdotool search …" fails);
  just run the shot again. Debug room 99 shows no room banner on a repeated start (the
  harness only warns). After the dialogs the harness presses Return until nothing
  reacts; a Return that opens something in the room would end up in the screenshot
  (not seen so far, review finding).
- The game evaluates circuits only when a circuit piece is taken or used ("Benutzen"),
  not on entering the room and not when it is put down with "Ablegen" (**verified**: in
  III the example's wire dropped into its gap with "Ablegen" lay there, the node stayed
  dark, also after stepping off; with "Benutzen" it lit): a test needs the hero to take
  or use a piece.
- Each `App` in the editor listens on `window`; tests must `dispose()` old instances,
  or they react to history and key events too.
- `harness.py play`, `shot` and `serve` share the prefix: each ends a game another
  started (`wineserver -k`; the editor's "Test in game" runs `play`, so it fails a
  running `pnpm test:game`), and `shot` deletes `Documents/Robot` in the prefix, i.e.
  also the screenshots and saved games of played games. A worktree of the repository
  has its own `.wine/` (run `harness.py setup` there), so its games do not collide.
  `Driver.close()` resolves only after `serve` has cleaned up, so the next game is not
  ended by the previous one's `wineserver -k`: await it.
- The proxy does nothing but forward unless `ROBOT_PROXY_PORT` is set;
  `ROBOT_PROXY_LOG=C:\…` makes it write a log (a path in the prefix, e.g.
  `C:\robot-drive\proxy.log`), including a port it could not listen on. `serve` picks a
  free port and a token; a driver's first command must be `hello TOKEN` (protocol
  version 2, the wrapper's `--serve` alike), else the connection is dropped, and a
  connection that has not said it yet gives way to the next: no other process on the
  machine can drive the game or read and write its memory (review finding), and two
  checkouts' games never get mixed up; it reports ready only once the game waits for its
  first step.
- `run` answers "stalled" when the game stops stepping for 3 s: a message box or a
  modal dialog, or a crash (Wine's crash dialog is then on the virtual display).
