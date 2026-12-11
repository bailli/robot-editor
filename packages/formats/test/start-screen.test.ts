import { expect, test } from "vitest";

import { EPISODES, Game } from "../src/game.ts";
import {
  START_SCREEN_TEXTS,
  type StartScreenText,
  descriptionLines,
  parseStartScreen,
  startScreenEntry,
  startScreenPictures,
  startScreenProblem,
  startScreenVariants,
} from "../src/start-screen.ts";
import { exe } from "./data.ts";

const game = new Game(exe());

test("every episode's button and panel, in both languages, read and written back", () => {
  for (const resource of Object.values(START_SCREEN_TEXTS)) {
    for (const episode of EPISODES) {
      const variants = game.texts(resource)?.entries.get(startScreenEntry(episode)) ?? [];
      const text = parseStartScreen(variants);
      expect(text, `${resource} ${episode}`).toBeDefined();
      if (!text) continue;
      expect(startScreenVariants(text)).toEqual(variants);
      expect(startScreenProblem(text)).toBeUndefined();
    }
  }
  expect(parseStartScreen(game.texts(9900)?.entries.get(1001) ?? [])).toEqual({
    title: "ROBOT I",
    subtitle: "Die Verließe des Schulzasar",
    description: [
      "Dein Ziel ist es, den bösen Zauberer",
      "Schulzasar in seiner Burg zu finden.",
      "Auf Deinem Weg mußt Du eine ganze",
      "Reihe Rätsel lösen und mit vielen",
      "Robotern kämpfen, welche Dich ständig",
      "am Vorankommen hindern.",
    ],
    button: "Die Verließe des Schulzasar",
    bar: 8,
    background: 9,
    letters: 14,
  });
  // Junior: no second title line, no button line
  const junior = parseStartScreen(game.texts(9901)?.entries.get(1000) ?? []);
  expect([junior?.title, junior?.subtitle, junior?.button]).toEqual(["ROBOT Junior", "", ""]);
  // not the originals' layout
  expect(parseStartScreen(["Shareware\\\nBei …"])).toBeUndefined();
  expect(parseStartScreen(["I5:\\\n+^=Jo:A\\\n=Ko:B\\\nI5:\\\n@\\\nx"])).toBeUndefined();
});

test("the pictures by episode, from the menu's tables", () => {
  expect(EPISODES.map((e) => startScreenPictures(game.image, e))).toEqual([
    { panel: 9005, button: 9018 },
    { panel: 9006, button: 9014 },
    { panel: 9007, button: 9015 },
    { panel: 9008, button: 9016 },
    { panel: 9009, button: 9017 },
  ]);
  expect(() => startScreenPictures(game.image, 5)).toThrow(RangeError);
});

test("what the panel and the button hold", () => {
  const text: StartScreenText = {
    title: "ROBOT Inselbahn",
    subtitle: "",
    description: ["Eine Insel.", "Eine Bahn."],
    button: "Die Inselbahn",
    bar: 5,
    background: 13,
    letters: 15,
  };
  expect(startScreenVariants(text)).toEqual([
    "F5:\\\n+^=Np:ROBOT Inselbahn\\\nF5:\\\n@\\\nEine Insel.\\\nEine Bahn.",
    "Die Inselbahn",
  ]);
  expect(parseStartScreen(startScreenVariants(text))).toEqual(text);
  expect(parseStartScreen(startScreenVariants({ ...text, description: [] }))).toEqual({
    ...text,
    description: [],
  });
  const problems: Partial<StartScreenText>[] = [
    { title: " " },
    { title: "x".repeat(38) },
    { button: "x".repeat(28) },
    { description: Array<string>(9).fill("x") },
    { description: ["a;b"] },
    { subtitle: "a\\" },
    { letters: 16 },
  ];
  for (const p of problems) expect(startScreenProblem({ ...text, ...p })).toBeDefined();
  expect(startScreenProblem({ ...text, title: "x".repeat(37) })).toBeUndefined();
  expect(
    descriptionLines("Die kleine Inselbahn fährt durch den Wald zum Hafen.\n\nEnde\n"),
  ).toEqual(["Die kleine Inselbahn fährt durch den", "Wald zum Hafen.", "", "Ende"]);
});
