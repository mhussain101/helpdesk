// The thread that reads one HEIC picture, for heic.ts. Plain JavaScript, as Node runs it as it is: the build doesn't touch it.
import { parentPort, workerData } from "node:worker_threads";
import libheif from "libheif-js/wasm-bundle.js";

const { content, maxPixels } = workerData;

await libheif.ready;
const pictures = new libheif.HeifDecoder().decode(content);
// A live photo or a burst has more than one: the first is the one to show, unless the file names another.
const picture = pictures.find((one) => one.is_primary()) ?? pictures[0];
if (!picture) throw new Error("There is no picture in it");

// Turned the right way up, as the pixels are. libheif itself refuses one whose parts are bigger than this says.
const [width, height] = [picture.get_width(), picture.get_height()];
if (!(width > 0 && height > 0 && width * height <= maxPixels)) throw new Error(`${width} × ${height} pixels is too large`);

const data = new Uint8Array(width * height * 4);
const read = await new Promise((resolve) => picture.display({ data, width, height }, resolve));
if (!read) throw new Error("The picture in it can't be read");

parentPort.postMessage({ width, height, data, profile: profileOf(picture) }, [data.buffer]);

/** The colour profile, or null when it has none. libheif-js has no call of its own for it, so this asks libheif. */
function profileOf({ handle }) {
  const pointer = handle.$$?.ptr;
  const size = pointer ? libheif._heif_image_handle_get_raw_color_profile_size(pointer) : 0;
  if (size === 0) return null;
  const [profile, error] = [libheif._malloc(size), libheif._malloc(16)];
  libheif._heif_image_handle_get_raw_color_profile(error, pointer, profile);
  // An error starts with its code, 0 when there is none.
  if (libheif.HEAPU8[error] !== 0) return null;
  return libheif.HEAPU8.slice(profile, profile + size);
}
