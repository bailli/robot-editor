import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, test } from "vitest";

import {
  BUTTON_BACKGROUND,
  type BackdropRule,
  CIRCUIT_PIECES,
  EVENT_TEXT,
  GATE_CLASS,
  Game,
  HERO_ICON_CLASS,
  KITS,
  type Kit,
  type KitPlan,
  LETTER_CLASS,
  LOGIC_CELL,
  type LogicRecord,
  type Mod,
  type ModChanges,
  NO_CHANGES,
  ORACLE_VANISHES_EAST,
  ORACLE_VANISHES_NORTH,
  type Picture,
  ROOM_CELLS,
  ROOM_WIDTH,
  type Room,
  STAIRS_CLASS,
  START_SCREEN_TEXTS,
  TRANSPARENT,
  applyMod,
  backdropRoom,
  emptyMod,
  eventTextsId,
  findResource,
  kitChanges,
  kitExample,
  movedRecord,
  musicName,
  parsePcx,
  parseStartScreen,
  pcxBytes,
  planKit,
  readEpisodeFlags,
  readEpisodeStart,
  readEventTable,
  readHeroStateIcons,
  readMusic,
  renderRoom,
  robotSprite,
  robotSpriteCount,
  roomActors,
  roomCircuit,
  shapePixels,
  slidingDoorCode,
  startScreenEntry,
  startScreenPictures,
  startScreenVariants,
  withConsole,
  withExitMode,
  withFill,
  withRoomScript,
} from "@robot/formats";

import { Driver, NATIVE } from "../src/driver.ts";
import { ROOT, loadGame } from "../src/game.ts";
import { calmRoom } from "../src/patch.ts";
import { readIndexedPng } from "../src/png.ts";
import { differingCells } from "../src/shots.ts";

/**
 * Runs the real game through the native Linux wrapper, or with ROBOT_WINE=1 under Wine
 * through the proxy DLL (see driver.ts). Opt-in, as it starts the game for every test:
 * `pnpm wrapper` once, then `pnpm test:game`; or `pnpm proxy`, then `pnpm test:game:wine`.
 */
const enabled = process.env["ROBOT_GAME_TESTS"] === "1";
const built = existsSync(
  new URL(NATIVE ? "tools/linux/robot" : "tools/wine/proxy/ddraw.dll", ROOT),
);
const HINT = NATIVE
  ? "`pnpm wrapper`, then `pnpm test:game`"
  : "`pnpm proxy`, then `pnpm test:game:wine` (needs Wine, Xvfb, harness.py setup)";

async function withGame<T>(exe: string | undefined, use: (d: Driver) => Promise<T>): Promise<T> {
  const d = await Driver.start(exe ? { exe } : {});
  try {
    return await use(d);
  } finally {
    await d.close();
  }
}

/**
 * The game's own screenshots, by modification time: in the Wine prefix (Documents/Robot/…),
 * or natively below the game's directory (it has no Documents folder there).
 */
function gameScreenshots(d: Driver): Map<string, number> {
  const found = new Map<string, number>();
  const collect = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
      const path = join(dir, file);
      if (file.endsWith(".png")) found.set(path, statSync(path).mtimeMs);
    }
  };
  if (d.gameDir) {
    collect(d.gameDir);
    return found;
  }
  const users = fileURLToPath(new URL(".wine/prefix/drive_c/users", ROOT));
  for (const user of existsSync(users) ? readdirSync(users) : []) {
    collect(join(users, user, "Documents", "Robot"));
  }
  return found;
}

/** The game's map in memory: a word per cell, class | state << 8. */
const MAP = 0x5197f8 + 0xc;

/** Cells of the map in memory whose class is `classId` (state ignored). */
async function cellsOfClass(d: Driver, classId: number, cells: number[]): Promise<number[]> {
  const map = await d.peek(MAP, 2 * ROOM_CELLS);
  const view = new DataView(map.buffer, map.byteOffset);
  return cells.filter((cell) => (view.getUint16(2 * cell, true) & 0xff) === classId);
}

/**
 * A mod for `episode` whose start room (made calm, cells x0..x1, y0..y1 cleared) gets
 * what `fill` puts there, the hero starting at (x, y). `fill` adds records with `record`
 * and overlay cells with `stack`.
 */
function startRoomMod(
  game: Game,
  episode: number,
  changes: Partial<ModChanges>,
  area: { x0: number; x1: number; y0: number; y1: number },
  hero: { x: number; y: number },
  fill: (
    set: (x: number, y: number, cell: number) => void,
    record: RecordAdder,
    stack: (x: number, y: number, cell: number) => void,
  ) => void,
): Mod {
  const id = readEpisodeStart(game.image, episode).room;
  const room = calmRoom(game.room(episode, id), game.episode(episode).classes);
  const base = room.base.slice();
  const overlay = room.overlay.slice();
  for (let y = area.y0; y <= area.y1; y++) {
    for (let x = area.x0; x <= area.x1; x++)
      base[x + y * ROOM_WIDTH] = overlay[x + y * ROOM_WIDTH] = 0;
  }
  const records = room.records.slice();
  const used = new Set(records.map((r) => r.slot));
  const set = (x: number, y: number, cell: number) => {
    base[x + y * ROOM_WIDTH] = cell;
  };
  fill(
    set,
    (x, y, data) => {
      let slot = 0;
      while (used.has(slot)) slot++;
      used.add(slot);
      records.push({ slot, data: Uint8Array.from({ length: 10 }, (_, k) => data[k] ?? 0) });
      set(x, y, LOGIC_CELL | (slot << 8));
    },
    (x, y, cell) => {
      overlay[x + y * ROOM_WIDTH] = cell;
    },
  );
  return {
    ...emptyMod(game.image.data),
    changes: {
      ...NO_CHANGES,
      ...changes,
      rooms: [{ episode, id, room: { ...room, base, overlay, records } }],
      start: [{ episode, room: id, ...hero }],
    },
  };
}

type RecordAdder = (x: number, y: number, data: number[]) => void;

/** A kit of formats' KITS. */
function kit(key: string): Kit {
  const found = KITS.find((k) => k.key === key);
  assert.ok(found, key);
  return found;
}

/** The type a kit's plan copies `of` to. */
function kitType(plan: KitPlan, of: number): number {
  const to = plan.types.find(([, o]) => o === of)?.[0];
  assert.ok(to !== undefined, `the plan copies no type 0x${of.toString(16)}`);
  return to;
}

/**
 * The circuits kit in `episode` (episode I's LETTER, GATE, BULB, and STAIRS where the
 * episode has none, event 293 where it fits) and three circuits in its start room, west
 * of a spare piece the hero takes: AND, XOR then NOT, NAND, each of 1 and 1, the node's
 * stairs east of it at x = 12; the hero starts at (2, 16). Returns the mod, the rows
 * whose nodes the circuit lights and the gate piece's type.
 */
function circuitsMod(game: Game, episode: number): { mod: Mod; lit: number[]; gate: number } {
  const circuits = kit("circuits");
  const plan = planKit(game, episode, circuits);
  assert.equal(plan.problem, undefined);
  const letter = kitType(plan, 0x25);
  const gate = kitType(plan, 0x42);
  const one = letter | (0x31 << 8);
  const piece = (state: number) => gate | (state << 8);
  const [AND, NAND, XOR, NOT, ACROSS] = [1, 3, 4, 9, 0x0a];
  const mod = startRoomMod(
    game,
    episode,
    kitChanges(game, episode, circuits, plan),
    { x0: 1, x1: 14, y0: 11, y1: 24 },
    { x: 2, y: 16 },
    (set, record) => {
      /** A gate west of a node at row y: A and B from 1s, the pieces from x = 9 on. */
      const circuit = (y: number, pieces: number[]) => {
        set(7, y - 1, one);
        set(7, y + 1, one);
        set(8, y - 1, piece(0x0c));
        set(8, y + 1, piece(0x0d));
        set(8, y, piece(0x0e));
        pieces.forEach((state, k) => {
          set(9 + k, y, piece(state));
        });
        record(9 + pieces.length, y, [11, 0, 0, 0, 12, y]); // stairs down at (12, y)
      };
      circuit(14, [AND]);
      circuit(18, [XOR, NOT]);
      circuit(22, [NAND]);
      set(4, 16, piece(ACROSS));
    },
  );
  // the circuit as the editor sees it, with the classes the mod gives the episode
  const classes = new Game(applyMod(game.image, mod)).episode(episode).classes;
  const room = mod.changes.rooms[0]?.room;
  assert.ok(room);
  const lit = roomCircuit(room, classes).nodes.flatMap((n) =>
    n.signal === 1 ? [Math.floor(n.cell / ROOM_WIDTH)] : [],
  );
  return { mod, lit, gate };
}

/**
 * The oracles kit in `episode` (episode II's tangram and oracle, their hints and death
 * text, the events of the symbols `events` where the episode lacks them, with their
 * texts) and two oracles with their symbols found in the start room: north of the
 * hero's start (4, 16) one that sends him to (10, 16), at (12, 16) one that shows hint
 * 331 when walked into eastwards. Returns the mod and whether the events come with a
 * text (a bonus box).
 */
function oraclesMod(
  game: Game,
  episode: number,
  events?: readonly number[],
): { mod: Mod; box: boolean } {
  const oracles = kit("oracles");
  const plan = planKit(game, episode, oracles, events ? { events } : {});
  assert.equal(plan.problem, undefined);
  const oracle = kitType(plan, 0x51);
  const room = readEpisodeStart(game.image, episode).room;
  const target = room | (10 << 10);
  const changes = kitChanges(game, episode, oracles, plan);
  const box = changes.copyTexts.some((c) =>
    c.entries.some(([to]) => to >= EVENT_TEXT && c.resource === eventTextsId(episode)),
  );
  const mod = startRoomMod(
    game,
    episode,
    changes,
    { x0: 2, x1: 12, y0: 12, y1: 18 },
    { x: 4, y: 16 },
    (_, record) => {
      // state 0x10 | n: symbol n found; target room | x << 10, y
      const oracleRecord = (n: number) => [12, 0, oracle, 0x10 | n, target & 0xff, target >> 8, 16];
      record(4, 15, oracleRecord(4));
      record(12, 16, oracleRecord(1));
    },
  );
  return { mod, box };
}

/**
 * A kit (planKit, kitChanges) in `episode` and its example (kitExample) with its top left
 * cell at `at` in the start room, the hero starting at `hero` (the area around cleared).
 */
function exampleMod(
  game: Game,
  episode: number,
  key: string,
  at: { x: number; y: number },
  hero: { x: number; y: number },
): Mod {
  const chosen = kit(key);
  const changes = kitChanges(game, episode, chosen, planKit(game, episode, chosen));
  // the example's types are those the kit gives the episode
  const withKit = new Game(
    applyMod(game.image, { ...emptyMod(game.image.data), changes: { ...NO_CHANGES, ...changes } }),
  );
  const room = readEpisodeStart(game.image, episode).room;
  const example = kitExample(withKit, episode, chosen, room);
  assert.ok(example);
  const area = { room, x: 0, y: 0, w: example.w, h: example.h };
  return startRoomMod(
    game,
    episode,
    changes,
    { x0: 2, x1: 16, y0: 12, y1: 20 },
    hero,
    (set, record, stack) => {
      const xy = (k: number) => [at.x + (k % example.w), at.y + Math.floor(k / example.w)] as const;
      example.base.forEach((cell, k) => {
        set(...xy(k), cell);
      });
      example.overlay.forEach((cell, k) => {
        stack(...xy(k), cell);
      });
      for (const r of example.records)
        record(at.x + r.x, at.y + r.y, [...movedRecord(r.data, area, { room, ...at })]);
    },
  );
}

/** Writes the mod's exe to a temporary directory for `use`. */
async function withModExe<T>(game: Game, mod: Mod, use: (exe: string) => Promise<T>): Promise<T> {
  return withExeFile(applyMod(game.image, mod), use);
}

/** `bytes` as a GameOfRobot.exe in a temporary folder, for `use`. */
async function withExeFile<T>(bytes: Uint8Array, use: (exe: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "robot-driver-"));
  try {
    const exe = join(dir, "GameOfRobot.exe");
    writeFileSync(exe, bytes);
    return await use(exe);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

/**
 * The actors in the room's list (0x53e9a8, linked by +4) in their order: class (+0x16)
 * and, for robots (class 2), the `_Aliens` sprite (+0x28).
 */
async function actorList(d: Driver): Promise<string[]> {
  const list: string[] = [];
  for (let p = await d.u32(0x53e9a8); p !== 0 && list.length < 200;) {
    const bytes = await d.peek(p, 0x2c);
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const cls = view.getUint16(0x16, true);
    list.push(cls === 2 ? `2:${String(view.getUint32(0x28, true))}` : String(cls));
    p = view.getUint32(4, true);
  }
  return list;
}

/**
 * Episode II's room 115 (drawn over room 15) as the start room, the hero at (21, 9) in
 * the house, with `edit` applied to its cells; the cells where the game's frame differs
 * from our render, and those where our render differs from the unedited room's.
 */
async function backdropCells(
  game: Game,
  edit: (base: Uint16Array, overlay: Uint16Array) => LogicRecord[],
): Promise<{ game: number[]; edited: number[] }> {
  const ep = game.episode(2);
  const room = calmRoom(game.room(2, 115), ep.classes);
  const base = room.base.slice();
  const overlay = room.overlay.slice();
  // without its script, which lays eggs in the house's corners on the first visit
  const tags = room.tags.filter((t) => t.kind !== 6);
  const records = [...room.records, ...edit(base, overlay)];
  const edited = { ...room, base, overlay, records, tags };
  const render = (r: Room) =>
    renderRoom(r, ep.objects, ep.classes, backdropRoom(r, ep.rooms, ep.classes));
  const cells = (pairs: [number, number][]) => pairs.map(([x, y]) => x + y * ROOM_WIDTH);
  const mod: Mod = {
    ...emptyMod(game.image.data),
    changes: {
      ...NO_CHANGES,
      rooms: [{ episode: 2, id: 115, room: edited }],
      start: [{ episode: 2, room: 115, x: 21, y: 9 }],
    },
  };
  const frame = await withModExe(game, mod, (exe) =>
    withGame(exe, async (d) => {
      await d.startEpisode(2);
      await d.run(20);
      return d.frame();
    }),
  );
  const ours = render(edited);
  return {
    game: cells(differingCells(frame.indices, ours)),
    edited: cells(differingCells(render(room), ours)),
  };
}

// asked for but not built: a failure, not a run that passes without playing
test.runIf(enabled && !built)("the game tests need the build", () => {
  assert.fail(`not built: ${HINT}`);
});

describe.skipIf(!enabled || !built)(`the game through the proxy (${HINT})`, () => {
  const game = loadGame();

  for (const episode of [0, 1, 2, 3, 4]) {
    test(`episode ${String(episode)} starts in the room and cell of its start method`, async () => {
      const hero = await withGame(undefined, (d) => d.startEpisode(episode));
      assert.deepEqual(hero, readEpisodeStart(game.image, episode));
    }, 60_000);
  }

  test("runs repeat exactly: the same steps reach the same game tick", async () => {
    const ticks = [];
    for (let run = 0; run < 2; run++) {
      ticks.push(
        await withGame(undefined, async (d) => {
          await d.startEpisode(1);
          await d.hold("right", 100);
          return { status: await d.status(), hero: await d.hero() };
        }),
      );
    }
    assert.deepEqual(ticks[1], ticks[0]);
  }, 60_000);

  test("Alt+Return (full screen, DirectDraw) and back: the game keeps running", async () => {
    await withGame(undefined, async (d) => {
      await d.startEpisode(1);
      for (let k = 0; k < 2; k++) {
        await d.key("alt", true);
        await d.hold("return", 5);
        await d.key("alt", false);
        // its WM_PAINT passes on to DefWindowProc without BeginPaint: that validates; back
        // in the window it waits for its 200 ms timer to count 0x4c5d80 up (about 110 steps)
        assert.ok(await d.running(300), `running after Alt+Return ${String(k + 1)}`);
      }
    });
  }, 60_000);

  test("a frame is what the game's own screenshot (Ctrl+Alt+P) saves", async () => {
    await withGame(undefined, async (d) => {
      await d.startEpisode(1);
      await d.hold("right", 30);
      await d.run(20);
      const frame = await d.frame();
      const before = gameScreenshots(d);
      await d.key("control", true);
      await d.key("alt", true);
      await d.hold("P".charCodeAt(0), 5);
      await d.key("alt", false);
      await d.key("control", false);
      await d.run(50);
      const saved = [...gameScreenshots(d)].filter(([file, time]) => before.get(file) !== time);
      assert.equal(saved.length, 1, "the game saved one screenshot");
      const [file] = saved[0] ?? [""];
      const shot = readIndexedPng(file);
      assert.deepEqual([shot.width, shot.height], [frame.width, frame.height]);
      assert.ok(Buffer.from(shot.indices).equals(frame.indices), "same palette indices");
    });
  }, 60_000);

  test("episode I: without robots and with a west neighbour, room 43 leads to 42", async () => {
    const dir = mkdtempSync(join(tmpdir(), "robot-driver-"));
    try {
      const exe = join(dir, "GameOfRobot.exe");
      const ep = game.episode(1);
      const rooms = ep.rooms.map((r) =>
        r.id === 43 ? withExitMode(calmRoom(r, ep.classes), "west", "neighbour") : r,
      );
      writeFileSync(exe, game.withScene(1, rooms));
      const arrived = await withGame(exe, async (d) => {
        await d.startEpisode(1);
        // around the inner wall west of the start: east, north, west, south to the exit
        await d.walk("right", (h) => h.x >= 8);
        await d.walk("up", (h) => h.y <= 8);
        await d.walk("left", (h) => h.x <= 2);
        await d.walk("down", (h) => h.y >= 15);
        return d.walk("left", (h) => h.room !== 43);
      });
      assert.deepEqual(arrived, { room: 42, x: 38, y: 15 });
    } finally {
      rmSync(dir, { recursive: true });
    }
  }, 60_000);

  // the circuits kit; a lit node is event 293: 4000 points in Junior (its own entry),
  // IV and III (a free entry the kit gives it; III's only one, 186)
  const CIRCUITS = [
    { episode: 3, nodePoints: 4000 },
    { episode: 4, nodePoints: 4000 },
    // Junior has no stairs: they come along from episode I
    { episode: 0, nodePoints: 4000 },
  ];
  for (const { episode, nodePoints } of CIRCUITS) {
    test(`episode ${String(episode)} with the circuits kit: taking a piece lights the nodes`, async () => {
      const { mod, lit, gate } = circuitsMod(game, episode);
      assert.deepEqual(lit, [14, 18], "AND and NOT XOR give 1, NAND 0");
      // the piece's first take, as the kit copied it from episode I
      const firstTake = readEventTable(new Game(applyMod(game.image, mod)).image, episode)[gate];
      assert.ok(firstTake);
      const stairsCells = [14, 18, 22].map((y) => 12 + y * ROOM_WIDTH);
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          assert.deepEqual(await cellsOfClass(d, STAIRS_CLASS, stairsCells), [], "none before");
          const before = await d.score();
          await d.walk("right", (h) => h.x >= 4); // takes the spare piece
          await d.run(60);
          return {
            stairs: await cellsOfClass(d, STAIRS_CLASS, stairsCells),
            points: (await d.score()) - before,
          };
        }),
      );
      assert.deepEqual(
        seen.stairs,
        lit.map((y) => 12 + y * ROOM_WIDTH),
      );
      assert.equal(seen.points, firstTake.points + nodePoints);
    }, 60_000);
  }

  // the kits' examples next to the start, as "Place example" puts them: the circuit's
  // missing wire lies below its gap; the oracle's symbol is laid out (not preset)
  for (const { episode, nodePoints } of CIRCUITS) {
    test(`episode ${String(episode)}: the circuit example lights once its wire is put into the gap`, async () => {
      const mod = exampleMod(game, episode, "circuits", { x: 6, y: 14 }, { x: 9, y: 18 });
      // the wire's first take, as the kit copied it from episode I
      const gate = kitType(planKit(game, episode, kit("circuits")), 0x42);
      const wire = readEventTable(new Game(applyMod(game.image, mod)).image, episode)[gate];
      assert.ok(wire);
      const stairsCell = [12 + 15 * ROOM_WIDTH];
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          await d.pickUp("up", (h) => h.y <= 16); // the wire, with its first take's box
          const taken = await cellsOfClass(d, STAIRS_CLASS, stairsCell);
          await d.walk("up", (h) => h.y <= 15); // into the gap
          await d.putDown("use"); // "Benutzen": onto the hero's cell, the circuits evaluated
          return {
            taken,
            stairs: await cellsOfClass(d, STAIRS_CLASS, stairsCell),
            score: await d.score(),
          };
        }),
      );
      assert.deepEqual(seen.taken, [], "no stairs while the wire is missing");
      assert.deepEqual(seen.stairs, stairsCell);
      assert.equal(seen.score, wire.points + nodePoints);
    }, 60_000);
  }

  test("episode I: every gate and NOT give their truth table", async () => {
    const { classes } = game.episode(1);
    const type = (classId: number) => {
      const found = classes.typeOfClass.get(classId);
      assert.ok(found !== undefined);
      return found;
    };
    const [letter, gate] = [type(LETTER_CLASS), type(GATE_CLASS)];
    const piece = (state: number) => gate | (state << 8);
    const bit = (b: number) => letter | ((0x30 + b) << 8);
    // a gate under each pair of inputs (A, B), NOT under each input; 7 circuits a row
    interface Circuit {
      state: number;
      a: number;
      b?: number;
      out: number;
    }
    const circuits = CIRCUIT_PIECES.flatMap((p): Circuit[] => {
      const { output } = p;
      if (output) {
        return [0, 1, 2, 3].map((k) => {
          const [a, b] = [k >> 1, k & 1];
          return { state: p.state, a, b, out: output(a, b) };
        });
      }
      return p.kind === "not" ? [0, 1].map((a) => ({ state: p.state, a, out: a ? 0 : 1 })) : [];
    }).map((c, k) => ({ ...c, x: 2 + 5 * (k % 7), y: 3 + 3 * Math.floor(k / 7) }));
    assert.equal(circuits.length, 38);
    const mod = startRoomMod(
      game,
      1,
      {},
      { x0: 1, x1: 38, y0: 1, y1: 27 },
      { x: 2, y: 24 },
      (set, record) => {
        for (const { state, a, b, x, y } of circuits) {
          if (b === undefined) set(x + 1, y, bit(a));
          else {
            // A above the inputs half, B below; the node at x + 3, its stairs east of it
            set(x, y - 1, bit(a));
            set(x, y + 1, bit(b));
            set(x + 1, y - 1, piece(0x0c));
            set(x + 1, y + 1, piece(0x0d));
            set(x + 1, y, piece(0x0e));
          }
          set(x + 2, y, piece(state));
          record(x + 3, y, [11, 0, 0, 0, x + 4, y]);
        }
        set(4, 24, piece(0x0a)); // the spare piece the hero takes
      },
    );
    const stairsCells = circuits.map(({ x, y }) => x + 4 + y * ROOM_WIDTH);
    const lit = circuits.flatMap((c, k) => (c.out ? [stairsCells[k] ?? -1] : []));
    // our model agrees with the truth tables
    const room = mod.changes.rooms[0]?.room;
    assert.ok(room);
    const nodes = roomCircuit(room, classes).nodes;
    assert.deepEqual(
      nodes.filter((n) => n.signal === 1).map((n) => n.cell + 1),
      lit,
    );
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(1);
        assert.deepEqual(await cellsOfClass(d, STAIRS_CLASS, stairsCells), [], "none before");
        await d.walk("right", (h) => h.x >= 4); // takes the spare piece
        await d.run(60);
        return cellsOfClass(d, STAIRS_CLASS, stairsCells);
      }),
    );
    const name = (cell: number) => {
      const c = circuits[stairsCells.indexOf(cell)];
      const p = CIRCUIT_PIECES.find((q) => q.state === c.state);
      return `${p?.name ?? ""} ${c.a}${c.b ?? ""}`;
    };
    assert.deepEqual(seen.map(name), lit.map(name));
  }, 60_000);

  test("episode IV: events copied with their sounds, a piece IV lacked among them", async () => {
    // I's thief bribe (entry 130, event 258) into IV's free entry 197, as copyEvent does;
    // II's oracle event 263 (entry 135) into 198, with its !ORACLE, which IV lacks
    const bribe = game.sound(1, 130);
    const oracle = game.sound(2, 135);
    assert.deepEqual([bribe, oracle], ["!THIEFIRI", "!ORACLE"]);
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        music: [{ episode: 4, from: 2, pieces: ["ORACLE"] }],
        events: [
          { episode: 4, entry: 197, id: 258, points: 5000, sound: bribe },
          { episode: 4, entry: 198, id: 263, points: 3500, sound: oracle },
        ],
      },
    };
    // entry n +8: the piece's number from 1, bit 7 for "!" (0x4389b0); 133 is IV's own !PUTOUTFI
    const sounds = (d: Driver) =>
      Promise.all([133, 197, 198].map((n) => d.u32(0x479068 + 12 * n + 8)));
    const before = await withGame(undefined, async (d) => {
      await d.startEpisode(4);
      return sounds(d);
    });
    const modded = new Game(applyMod(game.image, mod));
    const after = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(4);
        // the episode's music as the game's parser (0x444490) made it: counts, then the
        // pieces (0x9c bytes; channel c's instrument at +0x1c + 8c) and instruments (63)
        const music = await d.u32((await d.u32(0x51bb18)) + 0x1d0);
        const [instruments, pieces, piecesAt, instrumentsAt] = await Promise.all(
          [0, 4, 8, 12].map((k) => d.u32(music + k)),
        );
        const name = async (at: number) => musicName(await d.peek(at, 8));
        const copy = piecesAt + 0x9c * (pieces - 1);
        const used = [];
        for (let c = 0; c < 15; c++) {
          const at = await d.u32(copy + 0x1c + 8 * c);
          if (at !== 0) used.push(await name(at));
        }
        return {
          sounds: await sounds(d),
          counts: [instruments, pieces],
          name: await name(copy),
          used,
          firstInstrument: await name(instrumentsAt),
        };
      }),
    );
    const piece = (name: string) => 0x80 | (modded.musicPieces(4).indexOf(name) + 1);
    const own = piece("PUTOUTFI");
    assert.equal(before[0], own);
    assert.notEqual(before[2], after.sounds[2]);
    assert.deepEqual(after.sounds, [own, piece("THIEFIRI"), piece("ORACLE")]);
    const music = readMusic(modded.resource("MUSIC", 1405).data);
    assert.deepEqual(after.counts, [music.instruments.length, music.pieces.length]);
    assert.equal(after.name, "ORACLE");
    assert.equal(after.firstInstrument, musicName(music.instruments[0].subarray(0, 8)));
    // the channels II's ORACLE plays, on instruments of the same names
    const ii = readMusic(game.resource("MUSIC", 1205).data);
    const source = ii.pieces.find((p) => p.name === "ORACLE")?.entry ?? new Uint8Array(86);
    const played = Array.from({ length: 15 }, (_, c) => 0x14 + 4 * c)
      .filter((at) => (source[at] & 1) !== 0)
      .map((at) => musicName(ii.instruments[source[at + 2]].subarray(0, 8)));
    assert.ok(played.length > 0);
    assert.deepEqual(after.used, played);
  }, 60_000);

  for (const episode of [4, 0]) {
    test(`episode ${String(episode)}: the oracle example sends the hero below its symbol`, async () => {
      // the example at (6, 14): symbol (6..7, 14..15), oracle (9, 15), target (6, 16)
      const mod = exampleMod(game, episode, "oracles", { x: 6, y: 14 }, { x: 9, y: 17 });
      const room = readEpisodeStart(game.image, episode).room;
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          await d.hold("up", 40); // into the oracle
          await d.run(200);
          // IV's copied event brings its text: a bonus box, then the oracle sends
          if (episode === 4) await d.press("return", 200);
          return { hero: await d.hero(), score: await d.score() };
        }),
      );
      assert.deepEqual(seen.hero, { room, x: 6, y: 16 });
      assert.equal(seen.score, 3500);
    }, 60_000);
  }

  // the oracles kit; IV's table has no oracle events: the kit gives two of its spare
  // entries those of the two oracles (262 + symbol), with II's texts for them
  const ORACLES: readonly { episode: number; events?: readonly number[] }[] = [
    { episode: 0 },
    { episode: 1 },
    { episode: 4, events: [263, 266] },
  ];
  for (const { episode, events } of ORACLES) {
    const points = 3500;
    test(`episode ${String(episode)} with the oracles kit: north sends, east hints`, async () => {
      const { mod, box } = oraclesMod(game, episode, events);
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          const room = (await d.startEpisode(episode)).room;
          await d.hold("up", 40); // into the oracle north of the start
          await d.run(200);
          // the bonus box with the event's text, where the mod brings one: the oracle
          // sends the hero once it is closed
          if (box) await d.press("return", 200);
          const sent = await d.hero();
          const afterNorth = await d.score();
          await d.walk("right", (h) => h.x >= 11);
          await d.hold("right", 40); // into the oracle at (12, 16): hint 331
          await d.run(60);
          return { room, sent, afterNorth, afterEast: await d.score() };
        }),
      );
      assert.deepEqual(seen.sent, { room: seen.room, x: 10, y: 16 });
      assert.deepEqual([seen.afterNorth, seen.afterEast], [points, 2 * points]);
    }, 60_000);
  }

  test("episode III: robots take their sprite by their place among the room's actors", async () => {
    const [ROBOT, TURTLE, BOAR, SNAKE, ITEM] = [0x02, 0x2e, 0x37, 0x2d, 0x08];
    const row = [ROBOT, ROBOT, TURTLE, ROBOT, BOAR, ROBOT, ROBOT, SNAKE, ROBOT, ROBOT, ROBOT];
    const mod = startRoomMod(
      game,
      3,
      {},
      { x0: 2, x1: 36, y0: 0, y1: 6 },
      { x: 8, y: 15 },
      (set, record) => {
        set(20, 0, ROBOT); // row 0 is not loaded
        for (const [i, cell] of row.entries()) {
          set(3 + 3 * i, 3, cell);
          set(4 + 3 * i, 5, cell);
        }
        record(6, 5, [7, 0, 0, 0, 0, 0, 0, 1]); // a native
        for (const x of [30, 32, 34]) set(x, 3, ROBOT);
      },
    );
    const [change] = mod.changes.rooms;
    assert.ok(change);
    const room = change.room;
    assert.ok(room);
    const overlay = room.overlay.slice();
    overlay[30 + 3 * ROOM_WIDTH] = ITEM; // hides the robot under it
    overlay[32 + 3 * ROOM_WIDTH] = ROBOT; // so does a robot in the same state
    overlay[34 + 3 * ROOM_WIDTH] = ROBOT | 0x100; // not one in another state
    const edited = { ...room, overlay, tags: room.tags.filter((t) => t.kind !== 6) };
    const modded = { ...mod, changes: { ...mod.changes, rooms: [{ ...change, room: edited }] } };
    const classes = game.episode(3).classes;
    const count = robotSpriteCount(3, game.aliens(3).length);
    const expected = roomActors(edited, classes)
      .filter((a) => a.order !== undefined)
      .map((a) => {
        if (a.source === "creature") return "159";
        const cls = classes.classes.get(a.type ?? 0)?.id ?? 0;
        return cls === 2 ? `2:${String(robotSprite(a, count))}` : String(cls);
      });
    const seen = await withModExe(game, modded, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(3);
        return actorList(d);
      }),
    );
    assert.equal(expected.length, 2 * row.length + 1 + 2);
    assert.deepEqual(seen, expected);
  }, 60_000);

  const at = (x: number, y: number) => x + y * ROOM_WIDTH;
  const HERO = at(21, 9);

  // the episode rules as a mod changes them; what the originals do is in STATUS.md
  test("Junior's oracles vanish with II's flags after north and east", async () => {
    const oracles = ORACLE_VANISHES_NORTH | ORACLE_VANISHES_EAST;
    const { mod } = oraclesMod(game, 0);
    const flags = readEpisodeFlags(game.image, 0) | oracles;
    const cells = [at(4, 15), at(12, 16)];
    const seen = await withModExe(
      game,
      { ...mod, changes: { ...mod.changes, flags: [{ episode: 0, flags }] } },
      (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(0);
          await d.hold("up", 40); // into the oracle north of the start: sent to (10, 16)
          await d.run(200);
          await d.walk("right", (h) => h.x >= 11);
          await d.hold("right", 40); // into the oracle at (12, 16): its hint
          await d.run(60);
          await d.press("return", 100); // the hint's box
          // away from it, to see what lies there: the record shows an empty cell (0x4331a0
          // sets the cell a logic cell shows) or still the oracle
          await d.walk("left", (h) => h.x <= 9);
          const frame = await d.frame();
          const pixels = (cell: number) => {
            const [x, y] = [(cell % ROOM_WIDTH) * 16, Math.floor(cell / ROOM_WIDTH) * 12];
            const row = (r: number) => (y + r) * frame.width + x;
            return Array.from({ length: 12 }, (_, r) =>
              frame.indices.subarray(row(r), row(r) + 16).join(","),
            ).join(";");
          };
          const floor = pixels(at(6, 13));
          const gone = cells.map((cell) => pixels(cell) === floor);
          // the north oracle once more: it sends again, or the hero walks on
          await d.walk("left", (h) => h.x <= 4);
          await d.hold("up", 40);
          await d.run(200);
          return { gone, again: await d.hero() };
        }),
    );
    assert.deepEqual(seen.gone, [true, true], "the oracles drawn as empty floor");
    assert.deepEqual(seen.again, { room: 43, x: 4, y: 12 }, "the hero walks on");
  }, 60_000);

  test("Junior's robots keep their sprite's colours with flag 0x20", async () => {
    const start = readEpisodeStart(game.image, 0);
    const area = { x0: 10, x1: 20, y0: 5, y1: 5 };
    const flags = readEpisodeFlags(game.image, 0) | 0x20;
    const mod = startRoomMod(game, 0, { flags: [{ episode: 0, flags }] }, area, start, (set) => {
      for (const x of [10, 13, 16, 19]) set(x, 5, 0x02);
    });
    const robots = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(0);
        // the actors (0x53e9a8, linked by +4): robots (class 2) with their sprite (+0x28)
        // and colours (+0x30, rolled by the constructor 0x445bd0 without the flag)
        const found: { sprite: number; colours: number[] }[] = [];
        for (let p = await d.u32(0x53e9a8); p !== 0 && found.length < 50;) {
          const bytes = await d.peek(p, 0x34);
          const view = new DataView(bytes.buffer, bytes.byteOffset);
          if (view.getUint16(0x16, true) === 2) {
            found.push({
              sprite: view.getUint32(0x28, true),
              colours: [...bytes.subarray(0x30, 0x33)],
            });
          }
          p = view.getUint32(4, true);
        }
        return found;
      }),
    );
    assert.equal(robots.length, 4);
    const aliens = game.aliens(0);
    for (const { sprite, colours } of robots) assert.deepEqual(colours, aliens[sprite]?.colours);
  }, 60_000);

  test("episode II: a door in takes the hero without the key with flag 0x80000", async () => {
    const ep = game.episode(2);
    const room = calmRoom(game.room(2, 15), ep.classes);
    const flags = readEpisodeFlags(game.image, 2) | 0x80000;
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        rooms: [{ episode: 2, id: 15, room }],
        // north of the house's door (26, 8), state 7: entered walking south
        start: [{ episode: 2, room: 15, x: 26, y: 7 }],
        flags: [{ episode: 2, flags }],
      },
    };
    const hero = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(2);
        await d.hold("down", 40);
        await d.run(100);
        return d.hero();
      }),
    );
    assert.equal(hero?.room, 115, "in the house, without the key");
  }, 60_000);

  test("episode I: the Teleport() point is kept on entering a room without flag 0x2000", async () => {
    const ep = game.episode(1);
    const options = { constants: game.scriptConstants(1), keywords: game.scriptKeywords() };
    const room43 = withRoomScript(
      withExitMode(calmRoom(game.room(1, 43), ep.classes), "west", "neighbour"),
      "Teleport(44, 5, 6);",
      options,
    );
    const flags = readEpisodeFlags(game.image, 1) & ~0x2000;
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        rooms: [{ episode: 1, id: 43, room: room43 }],
        flags: [{ episode: 1, flags: flags >>> 0 }],
      },
    };
    // the point: room (word), x, y at 0x4fe358
    const point = async (d: Driver) => [...(await d.peek(0x4fe358, 4))];
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(1);
        const set = await point(d);
        // around the inner wall west of the start, as in the test above
        await d.walk("right", (h) => h.x >= 8);
        await d.walk("up", (h) => h.y <= 8);
        await d.walk("left", (h) => h.x <= 2);
        await d.walk("down", (h) => h.y >= 15);
        const arrived = await d.walk("left", (h) => h.room !== 43);
        return { set, arrived: arrived.room, after: await point(d) };
      }),
    );
    assert.deepEqual(seen, {
      set: [44, 0, 5, 6],
      arrived: 42,
      // with the flag (the originals) room 0: teleporters go to their own target again
      after: [44, 0, 5, 6],
    });
  }, 60_000);

  // a house cell in state 10 east of the hero, floor behind it; with the flag (III's) it
  // blocks from room 100 on
  test("episode III room 114: a house cell in state 10 lets the hero on without flag 0x40000", async () => {
    const id = 114;
    const ep = game.episode(3);
    const room = calmRoom(game.room(3, id), ep.classes);
    const base = room.base.slice();
    const overlay = room.overlay.slice();
    const [x, y] = [14, 22];
    for (let k = 0; k < 6; k++) base[at(x + k, y)] = overlay[at(x + k, y)] = 0;
    base[at(x + 2, y)] = 0x53 | (10 << 8); // class 98, state 10
    const flags = readEpisodeFlags(game.image, 3) & ~0x40000;
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        rooms: [{ episode: 3, id, room: { ...room, base, overlay } }],
        start: [{ episode: 3, room: id, x: x + 1, y }],
        flags: [{ episode: 3, flags: flags >>> 0 }],
      },
    };
    const hero = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(3);
        await d.hold("right", 30);
        await d.run(30);
        return d.hero();
      }),
    );
    assert.ok((hero?.x ?? 0) > x + 1, "on the house cell");
  }, 60_000);

  test("episode II with the backdrop rule of IV: room 244 shows 144 behind it", async () => {
    const ep = game.episode(2);
    const house = calmRoom(game.room(2, 115), ep.classes);
    // without its script, which lays eggs in the house's corners on the first visit
    const room = { ...house, id: 244, tags: house.tags.filter((t) => t.kind !== 6) };
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        rooms: [{ episode: 2, id: 244, room }],
        start: [{ episode: 2, room: 244, x: 21, y: 9 }],
        backdrop: [{ episode: 2, rule: "minus100" }],
      },
    };
    const rooms = [...ep.rooms, room];
    const render = (rule: BackdropRule) => {
      const classes = { ...ep.classes, backdropRule: rule };
      return renderRoom(room, ep.objects, classes, backdropRoom(room, rooms, classes));
    };
    assert.ok(
      differingCells(render("mod100"), render("minus100")).length > 100,
      "44 and 144 differ",
    );
    const frame = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(2);
        await d.run(20);
        return d.frame();
      }),
    );
    // not in our render: the hero at (21, 9) and 144's type 0x4d (frame method 0x4127a0,
    // a renderer gap, see the open items)
    const behind = game.room(2, 144);
    const gaps = [[21, 9]];
    for (let i = 0; i < ROOM_CELLS; i++) {
      if ((behind.base[i] ?? 0) % 0x100 === 0x4d && room.base[i] === 0x54)
        gaps.push([i % ROOM_WIDTH, Math.floor(i / ROOM_WIDTH)]);
    }
    const seen = differingCells(frame.indices, render("minus100"));
    assert.deepEqual(
      seen.toSorted((a, b) => a[1] - b[1] || a[0] - b[0]),
      gaps.toSorted((a, b) => a[1] - b[1] || a[0] - b[0]),
    );
  }, 60_000);

  test("Junior: the hero walks diagonally with III's step method", async () => {
    const hero = { x: 5, y: 15 };
    const area = { x0: 2, x1: 10, y0: 12, y1: 19 };
    const changes = { moves: [{ episode: 0, diagonal: true }] };
    const mod = startRoomMod(game, 0, changes, area, hero, () => undefined);
    const after = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(0);
        await d.key(34, true); // PgDn: down and right (DOS key 0x151)
        await d.run(20);
        await d.key(34, false);
        await d.run(30);
        return d.hero();
      }),
    );
    assert.deepEqual(after, { room: 43, x: 7, y: 17 }, "2 down, 2 right (without: none)");
  }, 60_000);

  // a teleporter to room 255 east of the hero: with the ending on, IV's ending method
  // ends the game at once (its box, then the high scores; the hero object's x is 255)
  test("episode IV: a teleporter to room 255 ends the episode once room 255 ends it", async () => {
    const hero = { x: 5, y: 16 };
    const area = { x0: 2, x1: 10, y0: 14, y1: 18 };
    const seen = [];
    for (const room255 of [false, true]) {
      const changes = { ending: [{ episode: 4, room255 }] };
      const mod = startRoomMod(game, 4, changes, area, hero, (_, record) => {
        record(7, 16, [13, 1, 0, 0, 255, 0, 0]);
      });
      seen.push(
        await withModExe(game, mod, (exe) =>
          withGame(exe, async (d) => {
            await d.startEpisode(4);
            await d.hold("right", 40);
            await d.run(150);
            // the end's box ("Du hast leider nichts dazugelernt."), where it waits
            await d.closeBoxes(1);
            await d.run(50);
            return d.hero();
          }),
        ),
      );
    }
    // IV has a room 255 of its own, which the ending makes unreachable
    assert.deepEqual(seen, [
      { room: 255, x: 0, y: 0 },
      { room: 53, x: 255, y: 0 },
    ]);
  }, 60_000);

  test("episode I: Junior's goal (the kit) ends the game on the first touch", async () => {
    const mod = exampleMod(game, 1, "goal", { x: 8, y: 13 }, { x: 5, y: 14 });
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(1);
        await d.hold("right", 40);
        await d.run(60);
        // the 10000 points of event 298 (no bonus box) and text 994, Junior's, whose
        // window lets the game clock run
        const score = await d.score();
        const on = await d.hero();
        // its two pages (the first Return does not reach them), then the end of the
        // game: the rank (here none: "Du hast leider nichts dazugelernt.")
        for (let box = 0; box < 4; box++) await d.press("return", 150);
        return { score, on, after: await d.hero() };
      }),
    );
    assert.deepEqual(seen, {
      score: 10000,
      on: { room: 43, x: 8, y: 14 },
      // the high scores: no game (with I's bonus box "Das war's" first, closing the
      // goal's text left the game running)
      after: { room: 43, x: 255, y: 0 },
    });
  }, 60_000);

  test("episode I: with the console patched on, GOLD, TAKE KEY(3) and SCENE work", async () => {
    const seen = await withExeFile(withConsole(game.image), (exe) =>
      withGame(exe, async (d) => {
        // letters arrive in lower case (WM_CHAR without Shift); ( and ) need Shift
        const type = async (line: string) => {
          for (const c of line) {
            const shift = "()".includes(c);
            if (shift) await d.key("shift", true);
            await d.press(c === "(" ? 0x39 : c === ")" ? 0x30 : c.charCodeAt(0), 5);
            if (shift) await d.key("shift", false);
          }
          await d.press("return", 50);
        };
        await d.startEpisode(1);
        await type("GOLD");
        const gold = (await d.peek(0x4fe30e, 1))[0];
        await type("TAKE KEY(3)");
        await d.closeBoxes();
        const slot = new DataView((await d.peek(0x4fe0c2, 2)).buffer).getUint16(0, true);
        await type("SCENE 42 20 14");
        await d.run(300);
        await d.closeBoxes();
        return { gold, slot, hero: await d.hero() };
      }),
    );
    assert.deepEqual(
      seen,
      { gold: 50, slot: 0x0315, hero: { room: 42, x: 20, y: 14 } },
      "without: 0 gold, an empty rucksack, room 43",
    );
  }, 60_000);

  test("episode III: the rucksack holds a weight below its capacity", async () => {
    // shovel, hammer, axe, bucket, sextant: weight 2 each (their shapes' frame word)
    const items = [0x69, 0x62, 0x61, 0x67, 0x23];
    const start = readEpisodeStart(game.image, 3);
    const area = { x0: start.x + 1, x1: start.x + 8, y0: start.y, y1: start.y };
    const changes = {
      rucksack: [{ episode: 3, capacity: 6 }],
      // no first-take boxes
      texts: items.map((n) => ({ resource: eventTextsId(3), entry: 1800 + n, variants: null })),
    };
    const mod = startRoomMod(game, 3, changes, area, start, (set) => {
      items.forEach((item, k) => {
        set(start.x + 1 + k, start.y, item);
      });
    });
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(3);
        // onto the third, which stays: message 998 ("Zum Tragen ist das mindestens eins zu
        // viel.") waits for Return
        await d.hold("right", 120);
        await d.run(30);
        const third = await d.peek(MAP + 2 * at(start.x + 3, start.y), 2);
        const slots = await d.peek(0x4fe0c0, 2 + 2 * 6);
        const words = Array.from({ length: 7 }, (_, k) => slots[2 * k] | (slots[2 * k + 1] << 8));
        return { words, hero: await d.hero(), third: third[0] | (third[1] << 8) };
      }),
    );
    // capacity 6 and the slots (class | state << 8): two items, 2 + 2 + 2 would reach 6;
    // with the original 200 the hero takes all five
    assert.deepEqual(seen, {
      words: [6, 0x78, 0xb4, 0, 0, 0, 0],
      hero: { room: start.room, x: start.x + 3, y: start.y },
      third: game.episode(3).classes.classes.get(items[2])?.id, // the map holds classes
    });
  }, 60_000);

  test("episode II: class 99 under an object, in another state or a logic cell shows no backdrop", async () => {
    const [KEY, BURIED] = [0x15, 3];
    const probes = [at(16, 5), at(18, 5), at(16, 7)];
    const seen = await backdropCells(game, (base, overlay) => {
      const wall = base[at(17, 6)] ?? 0; // class 99, state 0: room 15's wall shows there
      overlay[at(16, 5)] = KEY;
      base[at(18, 5)] = wall | 0x1000; // still frame 0 (state & 0xf)
      base[at(16, 7)] = LOGIC_CELL; // slot 0: room 115 has no records
      return [{ slot: 0, data: Uint8Array.of(BURIED, 0, wall, 0, KEY, 0, 0, 0, 0, 0) }];
    });
    assert.deepEqual(seen.edited, probes, "our render no longer shows room 15 there");
    assert.deepEqual(seen.game, [HERO], "the game draws as we do");
  }, 60_000);

  test("episode II: marks in another state give no backdrop", async () => {
    const seen = await backdropCells(game, (base) => {
      for (const mark of [at(0, 1), at(39, 1)]) base[mark] = (base[mark] ?? 0) | 0x1000;
      return [];
    });
    assert.ok(seen.edited.length > 100, "our render shows no room 15");
    assert.deepEqual(seen.game, [HERO], "the game draws as we do");
  }, 60_000);

  for (const [episode, type] of [
    [1, 0x4c],
    [4, 0x6e],
  ] as const) {
    test(`episode ${episode}: III's axe used shows the hero with it and its icon`, async () => {
      // the copy brings the state's icon (IV crashed without it) and, in I, the hero's
      // frames 6 and 7 (without them he was not drawn)
      const start = readEpisodeStart(game.image, episode);
      const area = { x0: start.x + 1, x1: start.x + 4, y0: start.y, y1: start.y };
      const changes = { tileTypes: [{ episode, from: 3, types: [[type, 0x61]] as const }] };
      const mod = startRoomMod(game, episode, changes, area, start, (set) => {
        set(start.x + 2, start.y, type);
      });
      // what the game should draw: the hero's frame 6 or 7, the state's icon (class 135's
      // type in state icon - 1), compared by the low 4 bits where the shape has pixels
      const moddedGame = new Game(applyMod(game.image, mod));
      const modded = moddedGame.episode(episode);
      const shape = (t: number | undefined) => {
        const found = t === undefined ? undefined : modded.objects[t];
        assert.ok(found);
        return found;
      };
      const hero = shape(1);
      const iconShape = shape(modded.classes.typeOfClass.get(HERO_ICON_CLASS));
      const icon = readHeroStateIcons(moddedGame.image, episode)[10] ?? 0;
      const heroFrames = [6, 7]
        .filter((f) => f < hero.frames.length)
        .map((f) => shapePixels(hero, f));
      const iconPixels = icon > 0 ? shapePixels(iconShape, (icon - 1) & 0xf) : undefined;
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          await d.pickUp("right", (h) => h.x >= start.x + 2);
          await d.putDown("use"); // the rucksack's only item: "Benutzen"
          await d.run(300); // IV crashed about a second after the use
          const frame = await d.frame();
          const shows = (pixels: Uint8Array | undefined, x0: number, y0: number) =>
            !!pixels &&
            pixels.every((c, k) => {
              const at = (y0 + Math.floor(k / 16)) * frame.width + x0 + (k % 16);
              return c === TRANSPARENT || ((frame.indices[at] ?? 0) & 0xf) === c;
            });
          const [x, y] = [(start.x + 2) * 16, start.y * 12];
          return {
            state: (await d.peek((await d.u32(0x53e9ac)) + 0x10, 1))[0],
            running: await d.running(),
            drawn: heroFrames.some((f) => shows(f, x, y)),
            // the status line: row 0
            icon: Array.from({ length: frame.width - 15 }, (_, x0) => x0).some((x0) =>
              shows(iconPixels, x0, 0),
            ),
          };
        }),
      );
      assert.deepEqual(seen, { state: 10, running: true, drawn: true, icon: true });
    }, 60_000);
  }

  /** The map word (class | state << 8) at (x, y) and the hero's state (hero +0x10). */
  const cellAt = async (d: Driver, x: number, y: number) => {
    const b = await d.peek(MAP + 2 * (x + y * ROOM_WIDTH), 2);
    return new DataView(b.buffer, b.byteOffset).getUint16(0, true);
  };
  const heroState = async (d: Driver) => (await d.peek((await d.u32(0x53e9ac)) + 0x10, 1))[0];
  /**
   * The map word on top at (x, y), as the cell reader 0x433110 finds it: a word whose
   * class byte is 0xff names entry `state` of the stack table (0x5197f8 + 0x1b3c, 10
   * bytes each), whose kind 1 holds the object on top at +4, other kinds the cell at +2.
   */
  const topAt = async (d: Driver, x: number, y: number) => {
    let word = await cellAt(d, x, y);
    for (let k = 0; k < 8 && (word & 0xff) === 0xff; k++) {
      const entry = await d.peek(0x5197f8 + 0x1b3c + 10 * (word >> 8), 6);
      word = new DataView(entry.buffer, entry.byteOffset).getUint16(entry[0] === 1 ? 4 : 2, true);
    }
    return word;
  };
  /** Holds `key` a little at a time until `done` holds for the hero (coin flips, boxes). */
  const reach = async (
    d: Driver,
    key: "left" | "right" | "up" | "down",
    done: (h: { x: number; y: number }) => boolean,
    most = 30,
  ) => {
    for (let k = 0; k < most; k++) {
      const hero = await d.hero();
      if (hero && done(hero)) break;
      await d.hold(key, 20);
      await d.run(10);
      await d.closeBoxes();
    }
    return d.hero();
  };

  for (const episode of [4, 0]) {
    test(`episode ${String(episode)}: the axe & bridges kit fells woods, takes timber, builds a bridge`, async () => {
      // the example at (6, 14): axe (6, 14), hammer (6, 16), woods x = 8, river x = 11
      const mod = exampleMod(game, episode, "axe", { x: 6, y: 14 }, { x: 4, y: 14 });
      const WOOD = 0x4fe3c6;
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          await d.pickUp("right", (h) => h.x >= 6);
          await d.pickUp("down", (h) => h.y >= 16);
          // the rucksack's first item, "Benutzen": the axe
          await d.press("return", 100);
          await d.press("return", 100);
          const axe = await heroState(d);
          // into the woods: felled (event 335's bonus box), then onto them with the flag,
          // a step on a coin flip, which takes the timber
          await reach(d, "right", (h) => h.x >= 7);
          await d.hold("right", 20);
          await d.run(20);
          const boxes = await d.closeBoxes();
          await reach(d, "right", (h) => h.x >= 8);
          const wood = (await d.peek(WOOD, 1))[0];
          const felled = await cellAt(d, 8, 16);
          // Esc ends the axe's state; the rucksack now lists the wood first, then axe, hammer
          await d.press("escape", 50);
          const after = await heroState(d);
          await d.press("return", 100);
          await d.press("right", 100);
          await d.press("right", 100);
          await d.press("return", 100);
          const hammer = await heroState(d);
          // five hits finish the bridge (a unit of wood each), then the hero walks over it
          await reach(d, "right", (h) => h.x >= 12, 20);
          return {
            axe,
            boxes,
            wood,
            felled,
            after,
            hammer,
            hero: await d.hero(),
            left: (await d.peek(WOOD, 1))[0],
          };
        }),
      );
      assert.deepEqual(seen, {
        axe: 10,
        boxes: 1,
        wood: 20,
        felled: 0x0a5b,
        after: 0,
        hammer: 11,
        hero: { room: seen.hero?.room, x: 12, y: 16 },
        left: 15,
      });
    }, 120_000);
  }

  test("episode I: the woods & boots kit, the boots take the hero through the way", async () => {
    // the example at (6, 14): boots (6, 15), woods x = 7..10, its way in row 15
    const mod = exampleMod(game, 1, "woods", { x: 6, y: 14 }, { x: 4, y: 15 });
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(1);
        await d.pickUp("right", (h) => h.x >= 6);
        return reach(d, "right", (h) => h.x >= 11, 60);
      }),
    );
    // past the woods (x = 7..10), on their way's row
    assert.ok(seen && seen.x >= 11 && seen.y === 15, JSON.stringify(seen));
  }, 120_000);

  test("Junior: the fire & bucket kit, filled against the current, puts out fires", async () => {
    // the example at (6, 13): a river in row 13 with a current east (water at x = 9),
    // the bucket (6, 15), fires at (11, 14) and (11, 15)
    const mod = exampleMod(game, 0, "fire", { x: 6, y: 13 }, { x: 4, y: 15 });
    const kitGame = new Game(applyMod(game.image, mod)).episode(0).classes;
    const ash = kitGame.typeOfClass.get(136);
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(0);
        await d.pickUp("right", (h) => h.x >= 6);
        // into the river, then west against the current
        await reach(d, "up", (h) => h.y <= 13);
        await d.hold("left", 60);
        const slot = new DataView((await d.peek(0x4fe0c2, 2)).buffer).getUint16(0, true);
        // out of the river and along row 15 to the fires
        await reach(d, "down", (h) => h.y >= 15);
        await reach(d, "right", (h) => h.x >= 10);
        const by = await d.hero();
        await d.putDown("use");
        return {
          slot,
          by,
          cells: [await cellAt(d, 11, 14), await cellAt(d, 11, 15)].map((c) => c & 0xff),
          bucket: new DataView((await d.peek(0x4fe0c2, 2)).buffer).getUint16(0, true),
        };
      }),
    );
    assert.ok(ash !== undefined);
    assert.deepEqual(seen, {
      slot: 0x176,
      by: { room: 43, x: 10, y: 15 },
      cells: [136, 136],
      bucket: 0x76,
    });
  }, 120_000);

  // the fire kit's example (fires in state 0 at (11, 14) and (11, 15)), with and without the
  // episode rule (fires.ts): Junior's path rekindles a fire of state 0 to 5..12 and burns it
  // out within seconds (about 1,200 ticks); III's makes state 0 a lasting 0xff
  test("Junior: with the rule, fires burn until the bucket puts them out; without, they burn out", async () => {
    const fires = [
      [11, 14],
      [11, 15],
    ] as const;
    const around = [
      [10, 14],
      [12, 14],
      [10, 15],
      [12, 15],
      [11, 16],
    ] as const;
    const seen = [];
    for (const lasting of [false, true]) {
      const kitMod = exampleMod(game, 0, "fire", { x: 6, y: 13 }, { x: 4, y: 15 });
      const mod = { ...kitMod, changes: { ...kitMod.changes, fires: [{ episode: 0, lasting }] } };
      seen.push(
        await withModExe(game, mod, (exe) =>
          withGame(exe, async (d) => {
            await d.startEpisode(0);
            const cells = (list: readonly (readonly [number, number])[]) =>
              Promise.all(list.map(([x, y]) => cellAt(d, x, y)));
            const before = await cells(around);
            // 4,500 ticks (about 30 s): well past a burn-down, short of fire spreading the
            // seven cells to the hero
            for (let k = 0; k < 15; k++) {
              await d.run(300);
              await d.closeBoxes();
            }
            const burning = await cells(fires);
            const untouched = (await cells(around)).every((w, k) => w === before[k]);
            if (!lasting) return { burning: burning.map((w) => w & 0xff), untouched };
            // the bucket as in the kit's test: filled against the current (slot 0x176), used
            // next to the fires
            await d.pickUp("right", (h) => h.x >= 6);
            await reach(d, "up", (h) => h.y <= 13);
            await d.hold("left", 60);
            const slot = new DataView((await d.peek(0x4fe0c2, 2)).buffer).getUint16(0, true);
            // row 14 or 15 (a step may overshoot by one): its 3 x 3 holds both fires
            await reach(d, "down", (h) => h.y >= 14);
            await reach(d, "right", (h) => h.x >= 10);
            await d.putDown("use");
            const out = (await cells(fires)).map((w) => w & 0xff);
            return {
              burning: burning.map((w) => [w & 0xff, w >> 8 >= 0x80]),
              untouched,
              slot,
              out,
            };
          }),
        ),
      );
    }
    assert.deepEqual(seen, [
      // burnt out to ash, the floor around lit
      { burning: [136, 136], untouched: false },
      // still fire in a lasting state, nothing around lit; put out, ash
      {
        burning: [
          [117, true],
          [117, true],
        ],
        untouched: true,
        slot: 0x176,
        out: [136, 136],
      },
    ]);
  }, 300_000);

  test("Junior: the swimming kit's river carries the hero along its current", async () => {
    // the example at (6, 13): a river in rows 13 and 14, the current east (water at
    // (8, 13)), the flippers at (6, 15)
    const mod = exampleMod(game, 0, "swimming", { x: 6, y: 13 }, { x: 5, y: 14 });
    const seen = await withModExe(game, mod, (exe) =>
      withGame(exe, async (d) => {
        await d.startEpisode(0);
        await d.hold("right", 20);
        const in_ = await d.hero();
        await d.run(150);
        return { in: in_, carried: await d.hero() };
      }),
    );
    assert.equal(seen.in?.x, 6);
    assert.ok((seen.carried?.x ?? 0) > 6, JSON.stringify(seen));
  }, 120_000);

  for (const episode of [4, 0]) {
    test(`episode ${String(episode)}: the computer kit's computer, used, gives event 289`, async () => {
      // the example at (6, 14): the interface (7, 14), the computer (6, 15)
      const mod = exampleMod(game, episode, "computer", { x: 6, y: 14 }, { x: 4, y: 15 });
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          await d.pickUp("right", (h) => h.x >= 6);
          await d.walk("right", (h) => h.x >= 7);
          const before = await d.score();
          // the rucksack's only item, "Benutzen": the computer starts, event 289
          await d.press("return", 100);
          await d.press("return", 100);
          await d.run(100);
          const boxes = await d.closeBoxes();
          return { boxes, points: (await d.score()) - before };
        }),
      );
      // I's 1000 points: in IV from a free entry (154) with I's text, a bonus box; Junior
      // has the event itself (entry 161) without a text, so no box
      assert.deepEqual(seen, { boxes: episode === 4 ? 1 : 0, points: 1000 });
    }, 120_000);
  }

  for (const episode of [1, 0]) {
    test(`episode ${String(episode)}: the punch cards kit, a card punched at the terminal turns an Area`, async () => {
      // the example at (6, 14): the punch (6, 14), a blank card (7, 15), the reader
      // (9, 15), the terminal (6, 16), the square (10..12, 14..16) with a card at (11, 14)
      const mod = exampleMod(game, episode, "punchcards", { x: 6, y: 14 }, { x: 8, y: 15 });
      const options = { constants: game.scriptConstants(episode), keywords: game.scriptKeywords() };
      const [change] = mod.changes.rooms;
      assert.ok(change.room);
      change.room = withRoomScript(change.room, "Area(10, 14, 3, 1);", options);
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          const punch = async () => (await topAt(d, 6, 14)) >> 8;
          await d.startEpisode(episode);
          await d.pickUp("left", (h) => h.x <= 7);
          const before = await d.score();
          await d.putDown("use"); // next to the punch: into it
          const loaded = { punch: await punch(), points: (await d.score()) - before };
          // the terminal, south-west: MSG 2 AAAB (the punch's address, key 1)
          await d.walk("down", (h) => h.y >= 16);
          await d.hold("left", 20);
          await d.run(60);
          for (const ch of "MSG 2 AAAB") await d.press(ch.charCodeAt(0), 60);
          await d.press("return", 100);
          // the card punched: event 353 (a free entry of I, IV's text), its box over the
          // terminal; then the terminal closes
          await d.closeBoxes();
          await d.press("escape", 100);
          await d.run(60);
          const punched = await punch();
          // the card from the punch, north-west; walked into again, the empty punch's sign
          await d.walk("up", (h) => h.y <= 14);
          await d.hold("left", 20);
          await d.run(60);
          await d.press("return", 100);
          const item = await d.peek(0x4fe0c2, 2);
          // by the reader (9, 15), south-east
          await d.walk("right", (h) => h.x >= 8);
          const read = await d.score();
          await d.putDown("use");
          return {
            loaded,
            punched,
            after: await punch(),
            card: [item[0], item[1]],
            points: (await d.score()) - read,
            square: [await topAt(d, 11, 14), (await topAt(d, 12, 15)) & 0xff],
          };
        }),
      );
      assert.deepEqual(seen, {
        // the card in the punch (state bit 1), the punch's first use: 2000
        loaded: { punch: 2, points: 2000 },
        // the word for its address punched it (bit 0), and taking the card empties it
        punched: 3,
        after: 0,
        // the card with key 1
        card: [226, 1],
        // the reader's first use (4000) and event 352 in a free entry of I (131, 3500)
        points: 7500,
        // the square's ring a quarter clockwise: the card from its top middle to the right
        square: [0, 226],
      });
    }, 120_000);
  }

  for (const episode of [1, 0]) {
    test(`episode ${String(episode)}: the punch cards kit's sliding door opens for its code at the reader`, async () => {
      // the example at (6, 14): a card (7, 15), the reader (9, 15) with address 7, the
      // door (9, 17) in state 0; the card punched with the door's code here
      const at = { x: 6, y: 14 };
      const mod = exampleMod(game, episode, "punchcards", at, { x: 8, y: 15 });
      const [change] = mod.changes.rooms;
      assert.ok(change.room);
      const room = change.room;
      const code = slidingDoorCode(room.id, 9, 17, 0);
      const card = room.overlay[7 + 15 * ROOM_WIDTH] ?? 0;
      room.overlay[7 + 15 * ROOM_WIDTH] = (card & 0xff) | (code << 8);
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          const door = async () => (await topAt(d, 9, 17)) >> 8;
          await d.startEpisode(episode);
          await d.pickUp("left", (h) => h.x <= 7);
          await d.walk("right", (h) => h.x >= 8);
          const closed = await door();
          await d.putDown("use"); // by the reader: the code sent to address 7
          await d.run(100);
          // the door opened: event 350 in a free entry of I, with IV's text
          await d.closeBoxes();
          const opened = await door();
          // down through the door
          await d.walk("down", (h) => h.y >= 16);
          await d.walk("right", (h) => h.x >= 9);
          // in the door the hero has passed it: event 370 (the door closed behind)
          await d.walk("down", (h) => h.y >= 17);
          await d.run(100);
          await d.closeBoxes();
          const through = await d.walk("down", (h) => h.y >= 18);
          await d.run(200);
          await d.closeBoxes();
          return { closed, opened, through: through.y, after: await door() };
        }),
      );
      assert.deepEqual(seen, { closed: 0, opened: 2, through: 18, after: 0 });
    }, 120_000);
  }

  for (const episode of [1, 0]) {
    test(`episode ${String(episode)}: the train kit's train takes the hero on at its station`, async () => {
      // the example at (6, 13): a loop of rails (6..11, 13..15), the station (6, 14), the
      // train at (8, 13) heading east; the hero west of the station
      const mod = exampleMod(game, episode, "train", { x: 6, y: 13 }, { x: 5, y: 14 });
      const seen = await withModExe(game, mod, (exe) =>
        withGame(exe, async (d) => {
          await d.startEpisode(episode);
          /** The train actor's cell and its wait at a station (+0x12), if it is in the room. */
          const train = async () => {
            for (let p = await d.u32(0x53e9a8); p !== 0;) {
              const b = await d.peek(p, 0x18);
              const view = new DataView(b.buffer, b.byteOffset);
              if (view.getUint16(0x14, true) === 0xdd) return { x: b[9], y: b[10], wait: b[0x12] };
              p = view.getUint32(4, true);
            }
            return undefined;
          };
          // round the loop to the station, where it waits a while: then the hero walks in
          await d.until(async () => {
            const t = await train();
            return t?.x === 6 && t.y === 14 && t.wait > 0;
          }, 3000);
          await d.hold("right", 10);
          await d.run(20);
          const on = { hero: await d.hero(), state: await heroState(d) };
          // carried: north out of the station, then east along the top
          await d.until(async () => ((await d.hero())?.x ?? 0) >= 9, 3000);
          return { on, carried: await d.hero(), state: await heroState(d), train: await train() };
        }),
      );
      assert.deepEqual(seen.on, { hero: { room: seen.on.hero?.room, x: 6, y: 14 }, state: 9 });
      assert.equal(seen.state, 9);
      // the hero on the top row, where the train is
      const { carried, train } = seen;
      assert.ok(carried && train);
      assert.deepEqual([carried.y, train.x, train.y], [13, carried.x, 13]);
    }, 120_000);
  }

  test("the start screen shows a mod's texts and pictures", async () => {
    const W = 640;
    const menu = (exe: string | undefined) =>
      withGame(exe, async (d) => {
        await d.until(async () => (await d.status()).tick > 100); // the menu is up
        await d.run(30);
        return (await d.frame()).indices;
      });
    /** Where the picture lies in the frame (indices as in the file; `skip` = left out). */
    const locate = (picture: Picture, frame: Uint8Array, skip?: number) => {
      for (let y = 0; y + picture.height <= frame.length / W; y++) {
        for (let x = 0; x + picture.width <= W; x++) {
          const same = (r: number) =>
            Array.from(
              { length: picture.width },
              (_, c) => picture.pixels[r * picture.width + c],
            ).every((v, c) => v === skip || v === frame[(y + r) * W + x + c]);
          if (same(0) && same(picture.height - 1) && same(picture.height >> 1)) return { x, y };
        }
      }
      return undefined;
    };
    /** The frame's pixels of a rectangle. */
    const area = (frame: Uint8Array, at: { x: number; y: number }, w: number, h: number) =>
      Array.from({ length: h }, (_, r) => [
        ...frame.slice((at.y + r) * W + at.x, (at.y + r) * W + at.x + w),
      ]);

    const { panel, button } = startScreenPictures(game.image, 0);
    const pcx = (id: number) =>
      parsePcx(findResource(game.resources, "PCXBITMAP", id)?.data ?? new Uint8Array());
    const [panelPcx, buttonPcx] = [pcx(panel), pcx(button)];
    // the pictures are drawn 1:1 with their file's indices (the menu's palette), a
    // button's colour 16 (its pink background) left out
    const [panelFill, buttonFill] = [
      { x: 0, y: 0, w: 100, h: 40 },
      { x: 34, y: 16, w: buttonPcx.width, h: buttonPcx.height }, // the "Junior" lettering
    ];
    const fillColour = 6;
    const panelNew = withFill(panelPcx.pixels, panelPcx.width, panelFill, fillColour);
    const buttonNew = withFill(buttonPcx.pixels, buttonPcx.width, buttonFill, BUTTON_BACKGROUND);

    const text = parseStartScreen(
      game.texts(START_SCREEN_TEXTS.de)?.entries.get(startScreenEntry(0)) ?? [],
    );
    assert.ok(text);
    const variants = startScreenVariants({
      ...text,
      title: "ROBOT Inselbahn",
      description: [
        "Eine Inselbahn mit vielen",
        "Schienen, Weichen und Zügen.",
        "Bring den Zug ans Ziel.",
      ],
      button: "Die Inselbahn",
    });
    const mod: Mod = {
      ...emptyMod(game.image.data),
      changes: {
        ...NO_CHANGES,
        // the game picks the language itself: both
        texts: Object.values(START_SCREEN_TEXTS).map((resource) => ({
          resource,
          entry: startScreenEntry(0),
          variants,
        })),
        pictures: [
          { id: panel, pcx: pcxBytes({ ...panelPcx, pixels: panelNew }) },
          { id: button, pcx: pcxBytes({ ...buttonPcx, pixels: buttonNew }) },
        ],
      },
    };

    const before = await menu(undefined);
    const after = await withModExe(game, mod, menu);

    // the panel: the picture's place found in the original, the new picture there
    const panelAt = locate(panelPcx, before);
    assert.ok(panelAt, "the original panel picture is in the frame");
    assert.deepEqual(
      area(after, panelAt, panelPcx.width, panelPcx.height),
      Array.from({ length: panelPcx.height }, (_, r) => [
        ...panelNew.slice(r * panelPcx.width, (r + 1) * panelPcx.width),
      ]),
    );
    assert.equal(area(after, panelAt, 1, 1)[0]?.[0], fillColour, "the filled rectangle");
    assert.notEqual(before[panelAt.y * W + panelAt.x], fillColour);

    // the panel's head (the title, 20 pixels above the picture) and the description
    // (below it) hold other pixels
    const head = (frame: Uint8Array) =>
      area(frame, { x: panelAt.x, y: panelAt.y - 20 }, panelPcx.width, 20);
    const below = (frame: Uint8Array) =>
      area(frame, { x: panelAt.x, y: panelAt.y + panelPcx.height }, panelPcx.width, 60);
    assert.notDeepEqual(head(after), head(before));
    assert.notDeepEqual(below(after), below(before));

    // the button: its picture (colour 16 left out) found in the original; above the
    // lettering unchanged, the lettering's area now holds other pixels (the background
    // and the button's new line of text)
    const buttonAt = locate(buttonPcx, before, BUTTON_BACKGROUND);
    assert.ok(buttonAt, "the original button picture is in the frame");
    assert.deepEqual(
      area(after, buttonAt, buttonPcx.width, buttonFill.y),
      area(before, buttonAt, buttonPcx.width, buttonFill.y),
      "the button above its lettering",
    );
    const lettering = { x: buttonAt.x + buttonFill.x, y: buttonAt.y + buttonFill.y };
    assert.notDeepEqual(
      area(after, lettering, buttonPcx.width - buttonFill.x, buttonPcx.height - buttonFill.y),
      area(before, lettering, buttonPcx.width - buttonFill.x, buttonPcx.height - buttonFill.y),
    );
    // the other episodes' buttons are as before
    assert.deepEqual(
      area(after, { x: buttonAt.x, y: buttonAt.y + 40 }, 200, 150),
      area(before, { x: buttonAt.x, y: buttonAt.y + 40 }, 200, 150),
    );
  }, 120_000);
});
