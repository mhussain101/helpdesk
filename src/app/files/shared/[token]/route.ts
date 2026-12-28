import { openSharedFile } from "@/features/files/files";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createFileStore } from "@/lib/file-store";

// A file's link in a reply's email (#197), for anyone who has it, signed in or not: leads to the store, as a file on a ticket
// does for staff (../../[id]/route.ts), or to the page that says the link no longer works.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { db, workspace } = await requirePublicWorkspace();
  const link = await openSharedFile(db, { store: createFileStore(), workspace }, (await params).token);
  return new Response(null, { status: 307, headers: { location: link ?? "/files/gone", "cache-control": "private, no-store" } });
}
