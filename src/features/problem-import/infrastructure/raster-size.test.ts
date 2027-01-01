import { describe, expect, test } from "vitest";
import { readRasterSize } from "./raster-size";

const PNG_1X1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("readRasterSize", () => {
  test("reads a PNG width and height", () => {
    expect(readRasterSize(PNG_1X1)).toEqual({ width: 1, height: 1 });
  });

  test("returns null for invalid data", () => {
    expect(readRasterSize("not-an-image")).toBeNull();
  });
});
