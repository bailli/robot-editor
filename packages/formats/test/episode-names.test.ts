import { expect, test } from "vitest";

import {
  episodeNameSlots,
  episodeNamesProblem,
  readEpisodeNames,
  withEpisodeNames,
} from "../src/episode-names.ts";
import { Game } from "../src/game.ts";
import { parsePe } from "../src/pe.ts";
import { exe } from "./data.ts";

const game = new Game(exe());

test("the episodes' folders, high scores and saves as the exe names them", () => {
  expect([0, 1, 2, 3, 4].map((e) => readEpisodeNames(game.image, e))).toEqual([
    { folder: "ROBOT Junior", highScores: "WINNERJ.ROB", saves: "SVJ" },
    { folder: "ROBOT I", highScores: "WINNER1.ROB", saves: "SV1" },
    { folder: "ROBOT II", highScores: "WINNER2.ROB", saves: "SV2" },
    { folder: "ROBOT III", highScores: "WINNER3.ROB", saves: "SV3" },
    { folder: "ROBOT IV", highScores: "WINNER4.ROB", saves: "SV4" },
  ]);
  // the slots: Junior's block at 0x47a7f8, the folders up to the MUSIC name
  expect(episodeNameSlots(game.image, 0)).toEqual({
    folder: { va: 0x47a7f8, most: 15 },
    highScores: { va: 0x47a810, most: 11 },
    saves: { va: 0x47a81c, most: 3 },
  });
  expect([1, 2, 3, 4].map((e) => episodeNameSlots(game.image, e).folder.most)).toEqual([
    7, 11, 11, 11,
  ]);
});

test("new names are written into their slots, too long or bad ones refused", () => {
  const names = { folder: "Die Inselbahn", highScores: "INSEL.ROB", saves: "SVI" };
  const image = parsePe(withEpisodeNames(game.image, 0, names));
  expect(readEpisodeNames(image, 0)).toEqual(names);
  for (const e of [1, 2, 3, 4]) {
    expect(readEpisodeNames(image, e)).toEqual(readEpisodeNames(game.image, e));
  }
  // shorter names leave no rest of the old behind; the MUSIC name stays
  const back = parsePe(withEpisodeNames(image, 0, readEpisodeNames(game.image, 0)));
  expect(Buffer.from(back.data).equals(Buffer.from(game.image.data))).toBe(true);
  const ok = readEpisodeNames(game.image, 0);
  for (const bad of [
    { folder: "" },
    { folder: "Die Inselbahn 2026" },
    { folder: "a/b" },
    { folder: "Inselbahn." },
    { folder: "Fähre" },
    { highScores: "WINNERJROB.X" },
    { highScores: "A.B.C" },
    { saves: "SVJX" },
    { saves: "S-J" },
  ]) {
    expect(
      episodeNamesProblem(game.image, 0, { ...ok, ...bad }),
      JSON.stringify(bad),
    ).toBeDefined();
    expect(() => withEpisodeNames(game.image, 0, { ...ok, ...bad })).toThrow(RangeError);
  }
  expect(episodeNamesProblem(game.image, 0, names)).toBeUndefined();
});
