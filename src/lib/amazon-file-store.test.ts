// Files in Amazon's stores (#195): what we ask of it, and what we make of its answers. Its network is stood in for.
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { amazonEnv, storeIn } from "@/test/amazon";
import { amazonFileStore } from "./amazon-file-store";

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-28T09:00:00Z"), toFake: ["Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Asked = { method: string; hostname: string; path: string; headers: Record<string, string> };

/** A store whose every call gets this answer. */
function storeWith(answer: (asked: Asked) => { status?: number; headers?: Record<string, string>; body?: string | Buffer } = () => ({})) {
  const asked: Asked[] = [];
  const requestHandler = {
    async handle({ method, hostname, path, headers }: Asked) {
      asked.push({ method, hostname, path, headers });
      const { status = 200, headers: given = {}, body = "" } = answer({ method, hostname, path, headers });
      return { response: { statusCode: status, headers: given, body: Readable.from([Buffer.from(body)]) } };
    },
  };
  return { asked, store: amazonFileStore({ env: amazonEnv, requestHandler: requestHandler as never }) };
}

const REGION_PLACES = [
  ["uk", "eu-west-2"],
  ["eu", "eu-central-1"],
];
const file = "files/w-acme/t-1/f-1";

describe("an upload", () => {
  it.each(REGION_PLACES)("from a %s workspace goes to that region's own store, in %s", async (region, place) => {
    const { url } = await storeWith().store.uploadTarget(region, "uploads/w-acme/u-1", { type: "image/png", maxBytes: 500 });
    expect(new URL(url).host).toBe(`${storeIn(region)}.s3.${place}.amazonaws.com`);
  });

  it("may be one file only, of this type and size, for 15 minutes", async () => {
    const { fields } = await storeWith().store.uploadTarget("uk", "uploads/w-acme/u-1", { type: "image/png", maxBytes: 500 });
    expect(fields).toMatchObject({ key: "uploads/w-acme/u-1", "Content-Type": "image/png" });
    const policy = JSON.parse(Buffer.from(fields.Policy, "base64").toString());
    expect(policy.expiration).toBe("2026-12-28T09:15:00Z");
    expect(policy.conditions).toEqual(
      expect.arrayContaining([["content-length-range", 1, 500], { key: "uploads/w-acme/u-1" }, { "Content-Type": "image/png" }, { bucket: storeIn("uk") }]),
    );
    expect(JSON.stringify(fields)).not.toContain(amazonEnv.AMAZON_SECRET_ACCESS_KEY);
  });

  it("may have longer, as by an upload link (#506)", async () => {
    const { fields } = await storeWith().store.uploadTarget("uk", "uploads/w-acme/u-1", { type: "image/png", maxBytes: 500, minutes: 120 });
    expect(JSON.parse(Buffer.from(fields.Policy, "base64").toString()).expiration).toBe("2026-12-28T11:00:00Z");
  });
});

describe("a stored file", () => {
  it("that the app has itself, such as one on an email, is put in its region's own store with its type (#198)", async () => {
    const { asked, store } = storeWith();
    await store.put("uk", file, { type: "image/png", content: Buffer.from("picture") });
    expect(asked).toMatchObject([{ method: "PUT", hostname: `${storeIn("uk")}.s3.eu-west-2.amazonaws.com`, path: `/${file}`, headers: { "content-type": "image/png", "content-length": "7" } }]);
  });

  it("is looked at by its size, its start and its end, without fetching it all", async () => {
    const { asked, store } = storeWith(({ method, headers }) =>
      method === "HEAD" ? { headers: { "content-length": "1000000" } } : { status: 206, body: headers.range.startsWith("bytes=0-") ? "start" : "end" },
    );
    expect(await store.look("uk", file)).toEqual({ size: 1000000, start: Buffer.from("start"), end: Buffer.from("end") });
    expect(asked.flatMap(({ headers }) => headers.range ?? [])).toEqual(["bytes=0-4095", "bytes=737856-999999"]);
  });

  it.each([403, 404])("that isn't there (%i) is told apart from a store that fails", async (status) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store } = storeWith(() => ({ status }));
    expect(await store.look("uk", file)).toBeNull();
    expect(await store.read("uk", file)).toBeNull();
    expect(await store.copy("uk", "uploads/w-acme/u-1", file)).toBe(false);
    await expect(storeWith(() => ({ status: 500 })).store.look("uk", file)).rejects.toThrow();
  });

  it("is read whole, to be emailed (#197)", async () => {
    const { asked, store } = storeWith(() => ({ body: "%PDF paper" }));
    expect(await store.read("eu", file)).toEqual(Buffer.from("%PDF paper"));
    expect(asked).toMatchObject([{ method: "GET", hostname: `${storeIn("eu")}.s3.eu-central-1.amazonaws.com`, path: `/${file}` }]);
    expect(asked[0].headers.range).toBeUndefined();
  });

  it("is copied inside its own store, and removed from it", async () => {
    const { asked, store } = storeWith(({ method }) => (method === "PUT" ? { headers: { "content-type": "application/xml" }, body: "<CopyObjectResult><ETag>x</ETag></CopyObjectResult>" } : { status: 204 }));
    expect(await store.copy("eu", "uploads/w-acme/u-1", file)).toBe(true);
    await store.remove("eu", [file, "uploads/w-acme/u-1"]);
    expect(asked.map(({ method, path }) => `${method} ${path}`)).toEqual([`PUT /${file}`, `DELETE /${file}`, "DELETE /uploads/w-acme/u-1"]);
    expect(asked[0].headers["x-amz-copy-source"]).toBe(`${storeIn("eu")}/uploads/w-acme/u-1`);
    expect(new Set(asked.map(({ hostname }) => hostname))).toEqual(new Set([`${storeIn("eu")}.s3.eu-central-1.amazonaws.com`]));
  });
});

describe("a link", () => {
  it.each(REGION_PLACES)("in the %s region opens the file from its own store for 5 minutes", async (region, place) => {
    const link = new URL(await storeWith().store.link(region, file, { name: "lid.png", type: "image/png", inline: true }));
    expect(`${link.host}${link.pathname}`).toBe(`${storeIn(region)}.s3.${place}.amazonaws.com/${file}`);
    expect(link.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(link.searchParams.get("X-Amz-Date")).toBe("20261228T090000Z");
    expect(link.searchParams.get("response-content-type")).toBe("image/png");
    expect(link.searchParams.get("response-content-disposition")).toMatch(/^inline; filename="lid\.png"/);
  });
});

describe("missing settings", () => {
  it.each(["AMAZON_ACCOUNT_ID", "AMAZON_ACCESS_KEY_ID", "AMAZON_SECRET_ACCESS_KEY"])("%s: only an error once a file needs it", async (name) => {
    const store = amazonFileStore({ env: { ...amazonEnv, [name]: undefined } });
    await expect(store.look("uk", file)).rejects.toThrow("must all be set to store files");
  });
});
