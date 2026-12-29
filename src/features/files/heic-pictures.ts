// HEIC pictures become JPEG as they come in (#200, TKT-04), since only Safari can show a HEIC: by every way, before anyone sees
// them. Only the JPEG is kept. One that can't be converted stays as it came, a file with a name and size.
import { heicToJpeg } from "@/lib/heic";
import { extensionOf, FILE_MAX_BYTES } from "./file-rules";
import type { FileDeps, KeptFile } from "./files";
import type { NewFile } from "./incoming-files";

const JPEG = "image/jpeg";
type File = Omit<KeptFile, "id">;

/** The JPEG of this file, "photo.heic" being "photo.jpg", or null: it isn't a HEIC picture, or can't be converted. */
async function jpegOf(file: File, read: () => Promise<Buffer | null>): Promise<(File & { content: Buffer }) | null> {
  if (file.type !== "image/heic") return null;
  const heic = await read();
  const content = heic && (await heicToJpeg(heic));
  if (!content || content.length > FILE_MAX_BYTES) return null;
  return { name: file.name.replace(/\.[^.]*$/, `.${extensionOf(JPEG)}`), type: JPEG, size: content.length, content };
}

/** Puts the JPEG of a stored HEIC picture in its place, so that the HEIC is gone, and says what the file is now. Any other file is left alone. */
export async function storedAsJpeg({ store, workspace }: FileDeps, key: string, { name, type, size }: File): Promise<File> {
  const jpeg = await jpegOf({ name, type, size }, () => store.read(workspace.region, key));
  if (!jpeg) return { name, type, size };
  await store.put(workspace.region, key, jpeg);
  return { name: jpeg.name, type: jpeg.type, size: jpeg.size };
}

/** An email's files, with its HEIC pictures as JPEGs. */
export const asJpegs = (kept: NewFile[]): Promise<NewFile[]> => Promise.all(kept.map(async (file) => ({ ...file, ...(await jpegOf(file, async () => file.content)) })));
