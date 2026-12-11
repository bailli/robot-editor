import { expect, test } from "vitest";

import {
  PcxFormatError,
  indexedPixels,
  parsePcx,
  pcxBytes,
  pixelsProblem,
  samePixels,
  withArea,
  withFill,
  withPixels,
} from "../src/pictures.ts";
import { resources } from "./data.ts";

const pictures = resources("PCXBITMAP");

test("all 27 pictures read and are written back byte for byte", () => {
  expect(pictures).toHaveLength(27);
  const kinds = new Set<string>();
  for (const { id, data } of pictures) {
    const picture = parsePcx(data);
    kinds.add(`${picture.bits} bits, ${picture.palette.length} colours`);
    expect(picture.pixels).toHaveLength(picture.width * picture.height);
    expect(Buffer.from(pcxBytes(picture)).equals(data), id).toBe(true);
  }
  expect([...kinds].sort()).toEqual(["4 bits, 16 colours", "8 bits, 256 colours"]);
  const panel = parsePcx(pictures.find((p) => p.id === "9005")?.data ?? new Uint8Array());
  expect([panel.width, panel.height, panel.bits]).toEqual([300, 120, 4]);
  // the menu's palette: orange 8, red 9, yellow 14
  expect([panel.palette[8], panel.palette[9], panel.palette[14]]).toEqual([
    [255, 172, 0],
    [255, 0, 0],
    [255, 255, 0],
  ]);
  const button = parsePcx(pictures.find((p) => p.id === "9018")?.data ?? new Uint8Array());
  expect([button.width, button.height, button.bits]).toEqual([130, 32, 8]);
  expect(button.palette[16]).toEqual([255, 187, 252]);
});

test("other pixels, areas, fills and images matched to the palette", () => {
  const picture = parsePcx(pictures.find((p) => p.id === "9005")?.data ?? new Uint8Array());
  const filled = withFill(picture.pixels, 300, { x: 290, y: -5, w: 20, h: 10 }, 9);
  // clipped to the picture: columns 290-299 of rows 0-4
  expect(filled.filter((p, i) => p !== picture.pixels[i]).every((p) => p === 9)).toBe(true);
  expect(filled[4 * 300 + 299]).toBe(9);
  expect(filled[5 * 300 + 299]).toBe(picture.pixels[5 * 300 + 299]);
  const source = Uint8Array.from({ length: 16 }, (_, i) => i);
  const put = withArea(picture.pixels, 300, source, 4, { x: 1, y: 1, w: 2, h: 2 }, { x: 0, y: 0 });
  expect([put[0], put[1], put[300], put[301]]).toEqual([5, 6, 9, 10]);
  const changed = withPixels(picture, put);
  expect(samePixels(parsePcx(pcxBytes(changed)), changed)).toBe(true);
  expect(samePixels(changed, picture)).toBe(false);
  expect(pixelsProblem(picture, new Uint8Array(3))).toMatch(/3 pixels/);
  expect(pixelsProblem(picture, new Uint8Array(300 * 120).fill(16))).toMatch(/colour 16/);
  expect(() => withPixels(picture, new Uint8Array(3))).toThrow(RangeError);
  // a near red and a transparent pixel
  const rgba = Uint8Array.from([250, 10, 5, 255, 0, 0, 0, 0]);
  expect([...indexedPixels(rgba, picture.palette, 16, 15)]).toEqual([9, 15]);
  expect([...indexedPixels(rgba, picture.palette, 16)]).toEqual([9, 0]);
});

test("refused: not a PCX, more planes, cut short", () => {
  const data = pictures.find((p) => p.id === "9005")?.data ?? new Uint8Array();
  expect(() => parsePcx(new Uint8Array(10))).toThrow(PcxFormatError);
  expect(() => parsePcx(data.with(0, 0))).toThrow(PcxFormatError);
  expect(() => parsePcx(data.with(65, 4))).toThrow(/4 bits in 4 planes/);
  expect(() => parsePcx(data.subarray(0, 500))).toThrow(/end early/);
  const button = pictures.find((p) => p.id === "9018")?.data ?? new Uint8Array();
  expect(() => parsePcx(button.subarray(0, button.length - 1))).toThrow(/palette/);
});
