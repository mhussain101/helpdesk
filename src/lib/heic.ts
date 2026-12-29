// Makes a JPEG of a HEIC picture (#200). HEICs come from strangers, so one is read in a thread of its own (heic-worker.mjs): it can
// be stopped when it takes too long, and what it used of the memory, up to 1 GB for an iPhone's largest, is given back. One is
// read at a time, as two of those wouldn't fit in the 2 GB that Vercel gives us.
import path from "node:path";
import { Worker } from "node:worker_threads";
import sharp from "sharp";

/** The largest picture that is converted (owner, 29 Dec 2026): an iPhone's largest is 48 megapixels. */
const MAX_PIXELS = 50_000_000;
/** How long one picture may take, its wait for those before it included: Vercel stops us after 5 minutes. Ten ordinary photos take 18 seconds there. */
const WITHIN_MS = 120_000;
/** How long reading one may take, so that one that hangs leaves time for the rest. The largest takes 5 seconds on Vercel. */
const READ_WITHIN_MS = 20_000;
const QUALITY = 85;

/** data: red, green, blue and transparency, a byte each, the right way up. profile: which colours those mean, if it says. */
type Picture = { width: number; height: number; data: Uint8Array; profile: Uint8Array | null };

/** Done once the last picture asked for is. */
let queue: Promise<void> = Promise.resolve();

/**
 * The JPEG, the right way up and as many pixels, without the HEIC's hidden details (where and when it was taken, and on what;
 * owner, 29 Dec 2026). Null when it can't be made: the picture is broken, too large, or takes too long. It never throws.
 */
export function heicToJpeg(content: Buffer, { maxPixels = MAX_PIXELS, withinMs = WITHIN_MS } = {}): Promise<Buffer | null> {
  const until = Date.now() + withinMs;
  const jpeg = queue.then(async () => {
    try {
      if (!isWhole(content)) throw new Error("It is cut off");
      return await encode(await read(content, maxPixels, Math.min(until - Date.now(), READ_WITHIN_MS)));
    } catch (error) {
      console.error("A HEIC picture is kept as it is, as it can't be converted:", String(error));
      return null;
    }
  });
  // Not the JPEG itself, which would stay in memory until the next one.
  queue = jpeg.then(() => {});
  return jpeg;
}

/** Whether its last part ends where the file does. One that was cut off would be read with some of the picture missing. */
function isWhole(content: Buffer): boolean {
  let at = 0;
  while (at + 8 <= content.length) {
    let size = content.readUInt32BE(at);
    // 0: to the end of the file. 1: too big for four bytes, so it comes after the part's name.
    if (size === 0) return true;
    if (size === 1) size = at + 16 <= content.length ? Number(content.readBigUInt64BE(at + 8)) : Infinity;
    if (size < 8) return false;
    at += size;
  }
  return at > 0 && at <= content.length;
}

function read(content: Buffer, maxPixels: number, withinMs: number): Promise<Picture> {
  if (withinMs <= 0) return Promise.reject(new Error("There was no time left for it"));
  return new Promise<Picture>((resolve, reject) => {
    // A copy of its own, which the thread takes over: a Buffer can be a part of something bigger, such as the whole email.
    const own = Uint8Array.from(content);
    const worker = new Worker(/* turbopackIgnore: true */ path.join(process.cwd(), "src/lib/heic-worker.mjs"), { workerData: { content: own, maxPixels }, transferList: [own.buffer], stdout: true });
    const timer = setTimeout(() => end(() => reject(new Error("It took too long"))), withinMs);
    let ended = false;
    /** The first of these counts: every thread stops in the end. */
    const end = (settle: () => void) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      // Its memory is free before the next one starts.
      void worker.terminate().then(settle, settle);
    };
    worker.once("message", (picture: Picture) => end(() => resolve(picture)));
    worker.on("error", (error) => end(() => reject(error)));
    worker.once("exit", () => end(() => reject(new Error("Its thread stopped"))));
  });
}

async function encode({ width, height, data, profile }: Picture): Promise<Buffer> {
  const jpeg = await sharp(data, { raw: { width, height, channels: 4 } }).flatten({ background: "white" }).jpeg({ quality: QUALITY }).toBuffer();
  return profile ? withProfile(jpeg, profile) : jpeg;
}

/** The JPEG with this colour profile, without which an iPhone's colours look duller. sharp can only add one by converting the colours. */
function withProfile(jpeg: Buffer, profile: Uint8Array): Buffer {
  const name = Buffer.from("ICC_PROFILE\0\x01\x01", "latin1");
  const length = 2 + name.length + profile.length;
  // More than one part holds; an iPhone's is about 500 bytes.
  if (length > 0xffff) return jpeg;
  const head = Buffer.from([0xff, 0xe2, length >> 8, length & 0xff]);
  // After the start (2 bytes) and the first part, which says that it is a JPEG.
  const at = jpeg.readUInt16BE(2) === 0xffe0 ? 4 + jpeg.readUInt16BE(4) : 2;
  return Buffer.concat([jpeg.subarray(0, at), head, name, profile, jpeg.subarray(at)]);
}
