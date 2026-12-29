// The reply address (#206, EML-03, baseline §1k; "Reply address" in CONTEXT.md): the one support address that emails to customers come
// from. It must be at exactly the workspace's own domain, while that is verified, and have passed its forwarding test, or customers'
// answers would vanish. One is chosen by itself, and stays until it is removed or the owner chooses another; the choice is kept with the domain.
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { ownDomain, supportAddress } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

/** The address emails to customers come from now, or null: then it is the built-in one. */
export async function replyAddressOf(db: Pick<WorkspaceDb, "select">): Promise<string | null> {
  const [{ address } = { address: null }] = await db.select({ address: ownDomain.replyAddress }).from(ownDomain).where(eq(ownDomain.verified, true));
  return address;
}

/** The support addresses at this domain that a test has reached, the oldest first. A later test that hasn't arrived changes nothing. */
async function testedAt(db: Pick<WorkspaceDb, "select">, domain: string): Promise<string[]> {
  const found = await db
    .select({ address: supportAddress.address })
    .from(supportAddress)
    .where(and(isNotNull(supportAddress.testedAt), eq(sql`split_part(${supportAddress.address}, '@', 2)`, domain)))
    .orderBy(asc(supportAddress.seq));
  return found.map(({ address }) => address);
}

/** Every address that could be the reply address now, the oldest first: none while there is no verified domain. */
export async function possibleReplyAddresses(db: Pick<WorkspaceDb, "select">): Promise<string[]> {
  const [own] = await db.select({ domain: ownDomain.domain }).from(ownDomain).where(eq(ownDomain.verified, true));
  return own ? testedAt(db, own.domain) : [];
}

/**
 * Puts the reply address right, in the transaction of whatever may have changed it: a test that passed, an address or a domain's
 * state. The one there is stays while it can; else the oldest takes over. chosen: the one the owner wants instead, if it can be.
 */
export async function settleReplyAddress(tx: Pick<WorkspaceDb, "select" | "update">, chosen?: string): Promise<void> {
  // Locked, so that two changes at once see each other.
  const [own] = await tx.select().from(ownDomain).for("update");
  if (!own) return;
  const tested = await testedAt(tx, own.domain);
  const kept = [chosen, own.replyAddress].find((address) => address && tested.includes(address));
  const replyAddress = kept ?? (own.verified ? tested[0] : undefined) ?? null;
  if (replyAddress !== own.replyAddress) await tx.update(ownDomain).set({ replyAddress });
}
