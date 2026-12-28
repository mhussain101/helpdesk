import { LOCAL_FILES } from "@/lib/file-store";
import { localFileStore, readLocalFile, receiveLocalUpload } from "@/lib/local-file-store";

// Stands in for Amazon's file store on a laptop and in CI (#195): takes uploads and gives files, only at the addresses the
// store signed. On Vercel, previews too, it isn't there: files are in Amazon's.
const here = (answer: typeof readLocalFile) => async (request: Request) =>
  process.env.VERCEL ? new Response("Not found", { status: 404 }) : answer(localFileStore(LOCAL_FILES), request);

export const GET = here(readLocalFile);
export const POST = here(receiveLocalUpload);
