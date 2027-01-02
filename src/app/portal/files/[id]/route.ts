import { openFile } from "@/features/portal/requests";
import { requireCustomer } from "@/features/portal/require-customer";
import { createFileStore } from "@/lib/file-store";

// A file on a request (#519), for the signed-in customer whose request it is and nobody else: leads to the store, as a file on a ticket does
// for staff (src/app/files/[id]/route.ts). Any other file gets "We can't find that request", the page of a reference that is no request's
// (../../[reference]/page.tsx).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { workspace, ...reader } = await requireCustomer();
  const link = await openFile(reader, { store: createFileStore(), workspace }, (await params).id);
  return new Response(null, { status: 307, headers: { location: link ?? "/portal/not-found", "cache-control": "private, no-store" } });
}
