// A HEIC picture made a JPEG (#200), with a real one: src/test/photo.heic.
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bytes, CONTENT, realHeic } from "@/test/files";
import { heicToJpeg } from "./heic";

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

/** The colour this far across and down, as shares of the picture. */
async function colourAt(jpeg: Buffer, across: number, down: number): Promise<number[]> {
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  const at = (Math.floor(info.height * down) * info.width + Math.floor(info.width * across)) * info.channels;
  return [...data.subarray(at, at + 3)];
}

describe("a HEIC picture", () => {
  it("becomes a JPEG of the same size in pixels, the right way up", async () => {
    const jpeg = (await heicToJpeg(realHeic()))!;
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 1536, height: 2048 });
    const strongest = async (across: number, down: number) => {
      const [red, green, blue] = await colourAt(jpeg, across, down);
      return red > 150 && green > 150 ? "yellow" : red > green && red > blue ? "red" : green > blue ? "green" : "blue";
    };
    expect([await strongest(0.05, 0.05), await strongest(0.95, 0.05), await strongest(0.05, 0.95), await strongest(0.95, 0.95)]).toEqual(["red", "green", "blue", "yellow"]);
  });

  it("loses its hidden details, such as where it was taken and on what, but keeps its colour profile", async () => {
    expect(realHeic().includes("Hidden Camera Co")).toBe(true);
    const jpeg = (await heicToJpeg(realHeic()))!;
    expect(jpeg.includes("Hidden Camera Co")).toBe(false);
    const { exif, xmp, iptc, orientation, icc } = await sharp(jpeg).metadata();
    expect({ exif, xmp, iptc, orientation }).toEqual({});
    expect(realHeic().includes(icc!)).toBe(true);
  });

  it.each([
    ["isn't one at all", bytes(CONTENT.heic)],
    ["is empty", Buffer.alloc(0)],
    ["is cut off, though part of it could be read", realHeic().subarray(0, -200)],
    ["is spoilt", Buffer.concat([realHeic().subarray(0, 400), Buffer.alloc(9000, 7)])],
  ])("that %s can't be converted", async (_, content) => {
    expect(await heicToJpeg(content)).toBeNull();
  });

  it("with more pixels than the limit can't, nor one that says it has fewer than it does", async () => {
    expect(await heicToJpeg(realHeic(), { maxPixels: 1536 * 2048 })).not.toBeNull();
    expect(await heicToJpeg(realHeic(), { maxPixels: 1536 * 2048 - 1 })).toBeNull();
    const lying = realHeic();
    for (let at = lying.indexOf("ispe"); at >= 0; at = lying.indexOf("ispe", at + 1)) {
      lying.writeUInt32BE(16, at + 8);
      lying.writeUInt32BE(16, at + 12);
    }
    expect(await heicToJpeg(lying)).toBeNull();
  });

  it("that takes too long is given up, and the next one is still converted", async () => {
    const [late, next] = await Promise.all([heicToJpeg(realHeic(), { withinMs: 1 }), heicToJpeg(realHeic())]);
    expect(late).toBeNull();
    expect(next).not.toBeNull();
  });
});
