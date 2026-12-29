// The reply address (#206, EML-03, baseline §1k; "Reply address" in CONTEXT.md): the one support address that emails to customers come
// from. It must be at exactly the workspace's own domain, while that is verified, and have passed its forwarding test, or customers'
// answers would vanish. One is chosen by itself, and stays until it is removed or the owner chooses another; the choice is kept with the domain.
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { ownDomain, supportAddress } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

/** The support addresses at this domain that a test has reached, the oldest first. A later test that hasn't arrived changes nothing. */
async function testedAt(db: Pick<WorkspaceDb, "select">, domain: string): Promise<string[]> {
  const found = await db
    .select({ address: supportAddress.address })
    .from(supportAddress)
    .where(and(isNotNull(supportAddress.testedAt), eq(sql`split_part(${supportAddress.address}, '@', 2)`, domain)))
    .orderBy(asc(supportAddress.seq));
  return found.map(({ address }) => address);
}

/**
 * inUse: the address emails to customers come from now, or null: then it is the built-in one. possible: every address that could be it, the
 * oldest first: none while there is no verified domain. The stored choice counts only while it is one of those, as the version of the app before
 * #206, which a rollback brings back, changes addresses without settling it.
 */
export async function replyAddresses(db: Pick<WorkspaceDb, "select">): Promise<{ inUse: string | null; possible: string[] }> {
  const [own] = await db.select({ domain: ownDomain.domain, stored: ownDomain.replyAddress }).from(ownDomain).where(eq(ownDomain.verified, true));
  if (!own) return { inUse: null, possible: [] };
  const possible = await testedAt(db, own.domain);
  return { inUse: possible.find((address) => address === own.stored) ?? possible[0] ?? null, possible };
}

/** The address emails to customers come from now, or null: then it is the built-in one. */
export const replyAddressOf = async (db: Pick<WorkspaceDb, "select">): Promise<string | null> => (await replyAddresses(db)).inUse;

/**
 * Puts the stored choice right, in the transaction of whatever may have changed it: a test that passed, an address or a domain's
 * state. The one there is stays while it can; else the oldest takes over. chosen: the one the owner wants instead, if it can be.
 */
export async function settleReplyAddress(tx: Pick<WorkspaceDb, "select" | "update">, chosen?: string): Promise<void> {
  // Locked, so that two changes at once see each other.
  const [own] = await tx.select().from(ownDomain).for("update");
  if (!own) return;
  const tested = await testedAt(tx, own.domain);
  const kept = [own.verified ? chosen : undefined, own.replyAddress].find((address) => address && tested.includes(address));
  const replyAddress = kept ?? (own.verified ? tested[0] : undefined) ?? null;
  if (replyAddress !== own.replyAddress) await tx.update(ownDomain).set({ replyAddress });
}
