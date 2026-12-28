// The file store under Amazon S3 (#195, ADR-0008): a private store in each data region, which also keeps that region's raw
// emails (amazon-notices.ts). docs/runbooks/189-amazon-receiving.yaml makes them, lets the app's pages upload to them, and
// deletes an upload that nobody attached after a day; docs/runbooks/195-amazon-files.md has the access key's rights.
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { contentDisposition, END_BYTES, LINK_MINUTES, START_BYTES, UPLOAD_MINUTES, type FileStore } from "./file-store";
import { regionOf } from "./regions";

/** A region's store, by the name the template gives it. place: Amazon's name for the region. */
export const amazonStoreName = (account: string, place: string) => `chatnow-store-${account}-${place}`;

/** How long one call may take. Copying 50 MB inside a store takes about a second. */
const TIMEOUT_MS = 20_000;
/** Less for reading a file to email it: with the three tries at sending, that must end within the minute after which it shows as not sent. */
const READ_TIMEOUT_MS = 10_000;

/** requestHandler: the network, for tests. Settings that are missing are only an error once a file needs them. */
export function amazonFileStore({ env, requestHandler }: { env: Record<string, string | undefined>; requestHandler?: S3ClientConfig["requestHandler"] }): FileStore {
  const clients = new Map<string, S3Client>();
  const storeIn = (region: string) => {
    const { AMAZON_ACCOUNT_ID: account, AMAZON_ACCESS_KEY_ID: accessKeyId, AMAZON_SECRET_ACCESS_KEY: secretAccessKey } = env;
    if (!account || !accessKeyId || !secretAccessKey) {
      throw new Error("AMAZON_ACCOUNT_ID, AMAZON_ACCESS_KEY_ID and AMAZON_SECRET_ACCESS_KEY must all be set to store files. Add them in Vercel > Settings > Environment Variables.");
    }
    const { place } = regionOf(region).mail;
    const client = clients.get(place) ?? new S3Client({ region: place, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 2, requestHandler });
    clients.set(place, client);
    return { client, Bucket: amazonStoreName(account, place) };
  };
  const inTime = () => ({ abortSignal: AbortSignal.timeout(TIMEOUT_MS) });

  /** Null when the file isn't there. Amazon says 403 for that, as our key may not list what is; so a missing right looks the same, and is logged. */
  async function unlessMissing<T>(region: string, call: Promise<T>): Promise<T | null> {
    try {
      return await call;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 403) console.error(`Amazon's store in ${regionOf(region).mail.place} has no such file, or the access key has no right to it (docs/runbooks/195-amazon-files.md).`);
      if (status === 403 || status === 404) return null;
      throw error;
    }
  }

  return {
    async uploadTarget(region, key, { type, maxBytes }) {
      const { client, Bucket } = storeIn(region);
      return createPresignedPost(client, {
        Bucket,
        Key: key,
        Fields: { "Content-Type": type },
        Conditions: [["content-length-range", 1, maxBytes]],
        Expires: UPLOAD_MINUTES * 60,
      });
    },
    async put(region, key, { type, content }) {
      const { client, Bucket } = storeIn(region);
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: content, ContentType: type }), inTime());
    },
    async look(region, key) {
      const { client, Bucket } = storeIn(region);
      const head = await unlessMissing(region, client.send(new HeadObjectCommand({ Bucket, Key: key }), inTime()));
      if (!head) return null;
      const size = head.ContentLength ?? 0;
      if (size === 0) return { size, start: Buffer.alloc(0), end: Buffer.alloc(0) };
      const read = async (from: number, to: number) => {
        const { Body } = await client.send(new GetObjectCommand({ Bucket, Key: key, Range: `bytes=${from}-${to}` }), inTime());
        return Buffer.from(await Body!.transformToByteArray());
      };
      const [start, end] = await Promise.all([read(0, Math.min(size, START_BYTES) - 1), read(Math.max(0, size - END_BYTES), size - 1)]);
      return { size, start, end };
    },
    async read(region, key) {
      const { client, Bucket } = storeIn(region);
      const abortSignal = AbortSignal.timeout(READ_TIMEOUT_MS);
      const found = await unlessMissing(region, client.send(new GetObjectCommand({ Bucket, Key: key }), { abortSignal }));
      return found && Buffer.from(await found.Body!.transformToByteArray());
    },
    async copy(region, from, to) {
      const { client, Bucket } = storeIn(region);
      return (await unlessMissing(region, client.send(new CopyObjectCommand({ Bucket, Key: to, CopySource: `${Bucket}/${from}` }), inTime()))) !== null;
    },
    async remove(region, keys) {
      if (keys.length === 0) return;
      const { client, Bucket } = storeIn(region);
      await Promise.all(keys.map((Key) => client.send(new DeleteObjectCommand({ Bucket, Key }), inTime())));
    },
    async link(region, key, { name, type, inline }) {
      const { client, Bucket } = storeIn(region);
      const command = new GetObjectCommand({ Bucket, Key: key, ResponseContentType: type, ResponseContentDisposition: contentDisposition({ name, inline }) });
      return getSignedUrl(client, command, { expiresIn: LINK_MINUTES * 60 });
    },
  };
}
