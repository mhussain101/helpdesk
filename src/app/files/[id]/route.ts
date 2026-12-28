import { fileLink } from "@/features/files/files";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createFileStore } from "@/lib/file-store";

// A file on a ticket (#195), for a signed-in staff member of its workspace and nobody else: leads to the store, by a link made
// for this one opening, which works for 5 minutes. So a ticket's page never has a link that is too old.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { db, workspace } = await requireWorkspace();
  const link = await fileLink(db, { store: createFileStore(), workspace }, (await params).id);
  if (!link) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 307, headers: { location: link, "cache-control": "private, no-store" } });
}
