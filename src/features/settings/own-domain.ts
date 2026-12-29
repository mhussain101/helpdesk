// The business's own domain (#205, baseline §1k, §1l; "Own domain" in CONTEXT.md): added, proven with 3 DNS records, and removed. As in
// email-settings.ts, each function that takes the signed-in staff member answers null to anyone who may not change settings.
//
// "Found" is our own look at the DNS; "verified" is the mail service's answer, and the only one that counts. A domain is one
// helpdesk's from the moment it is added, in every data region; which one's, is in the region database. Someone who adds a domain that isn't
// theirs can't prove it, and after 7 days it is free for any other helpdesk, and 7 days later for theirs.
import { domainToASCII } from "node:url";
import { and, eq, lte, ne, sql } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { claimedDomain } from "@/db/schema";
import { ownDomain as ownDomainRow, unprovenDomain, type OwnDomainRecord } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { settleReplyAddress } from "@/features/customer-email/reply-address";
import { addressDomain } from "@/features/tenancy/site";
import { may } from "@/features/workspaces/permissions";
import { settingsOf, type StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { DnsLookup } from "@/lib/dns-lookup";
import type { DomainService } from "@/lib/domain-service";
import type { HandOverDeps } from "@/lib/hand-over";
import { mailDomains } from "@/lib/mail-service";
import { REGIONS } from "@/lib/regions";
import { emailOwner } from "./own-domain-emails";
import type { Asking as AskingHere } from "./workspace-settings";

/** Who is asking, and in which workspace: what these functions need of a StaffInWorkspace. */
type Asking = AskingHere & { workspace: Pick<StaffInWorkspace["workspace"], "id" | "region"> };
/** The databases that workspaces share: whose a domain is, is asked across them all. */
type Shared = { main: MainDb; regionDbs: RegionDbs };
/** service: what the mail service knows of domains. dns: the public DNS. */
type Outside = { service: DomainService; dns: DnsLookup };
/** What emails the owner that the domain broke, or works again (#207). */
type Telling = Shared & HandOverDeps;

/** What changed for a domain that had been verified (#207), which its owner is told once: it no longer is, or it is again. */
export type DomainChange = "broke" | "works";

const DAY_MS = 24 * 60 * 60 * 1000;
const PROVE_WITHIN_MS = 7 * DAY_MS;
/** How long a helpdesk waits to add one again that it didn't prove in time (owner, 29 Dec 2026), so that it can't keep a domain from the business it belongs to. */
const ADD_AGAIN_AFTER_MS = 7 * DAY_MS;
/** How much longer one has whose records are all there: the mail service may only just have begun to look again. */
const ALL_FOUND_MS = DAY_MS;
/** By when an "Add domain" is over, whatever became of it. */
const ADDED_WITHIN_MS = 60 * 60 * 1000;

const NONE_TYPED = "Enter a domain, like acme.com";
const NOT_A_DOMAIN = "That isn't a domain. Enter it like acme.com";
const FREE_MAIL = "Free email domains like gmail.com can't be used. Enter a domain your business owns.";
const ANOTHERS = "Another helpdesk already uses that domain";
const tooSoon = (domain: string, days: number) => `${domain} wasn't verified within 7 days. You can add it again in ${days} ${days === 1 ? "day" : "days"}.`;
const NOT_ADDED = "We couldn't add the domain. Try again in a moment.";
const NOT_CHECKED = "We couldn't check the domain. Try again in a moment.";
const NOT_REMOVED = "We couldn't remove the domain. Try again in a moment.";

/** Where anyone can have an address. Not every one there is: nobody can prove one of these, so this only says so sooner. */
const FREE_MAIL_DOMAINS = [
  ...["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.co.uk", "live.com", "live.co.uk", "msn.com", "yahoo.com", "yahoo.co.uk", "ymail.com"],
  ...["icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.de", "gmx.net", "web.de", "mail.com", "zoho.com", "yandex.com"],
  ...["btinternet.com", "sky.com", "talktalk.net", "virginmedia.com"],
];

/** The product's own domain, wherever the app runs. */
const CHATNOW = "chatnow.help";

/** daysLeft: until it is removed for not being proven, or null once it has been. noDmarc: we looked, and it has none. checkedAt: null before the first check. */
export type OwnDomain = { domain: string; verified: boolean; records: OwnDomainRecord[]; noDmarc: boolean; checkedAt: Date | null; daysLeft: number | null };

export type Changed = { ok: true } | { ok: false; error: string };
const refused = (error: string) => ({ ok: false, error }) as const;

const isUnder = (domain: string, parents: string[]) => parents.some((parent) => domain === parent || domain.endsWith(`.${parent}`));
const isLabel = (label: string) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label);

/** What was typed as a domain, in lower case and as the DNS writes it (müller.de is xn--mller-kva.de), or why it can't be used. */
function domainOf(typed: string): { domain: string } | { error: string } {
  const bare = typed.trim().replace(/\.$/, "");
  if (bare === "") return { error: NONE_TYPED };
  // Before domainToASCII, which reads some of these as part of a link.
  const domain = /[\s/\\:@?#%]/.test(bare) ? "" : domainToASCII(bare);
  const labels = domain.split(".");
  if (domain.length > 253 || labels.length < 2 || !labels.every(isLabel) || /^\d+$/.test(labels.at(-1)!)) return { error: NOT_A_DOMAIN };
  if (isUnder(domain, FREE_MAIL_DOMAINS)) return { error: FREE_MAIL };
  // Ours are proven already, so a helpdesk that had one could send as ChatNow, or as another helpdesk.
  if (isUnder(domain, [CHATNOW, addressDomain(), ...mailDomains()])) return { error: ANOTHERS };
  return { domain };
}

const saved = async (db: Pick<WorkspaceDb, "select">) => (await db.select().from(ownDomainRow))[0] ?? null;

const daysUntil = (then: Date, now: Date) => Math.ceil((then.getTime() - now.getTime()) / DAY_MS);

/** The workspace's own domain, or none. */
export async function ownDomain({ staff, db }: AskingHere, now = new Date()): Promise<{ domain: OwnDomain | null } | null> {
  if (!may(staff, "settings")) return null;
  const row = await saved(db);
  if (!row) return { domain: null };
  const { domain, verified, records, hasDmarc, checkedAt, proveBy } = row;
  // One day at least, until the daily job comes round.
  const daysLeft = proveBy && Math.max(1, daysUntil(proveBy, now));
  return { domain: { domain, verified, records, noDmarc: hasDmarc === false, checkedAt, daysLeft } };
}

/** Makes the domain this workspace's, unless it is another's. Two workspaces at once, in any regions, take turns on a lock in the one database they share, which keeps no trace of it. */
async function claim({ main, regionDbs }: Shared, domain: string, workspace: Asking["workspace"], claimedAt: Date): Promise<boolean> {
  return main.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`own-domain:${domain}`}, 0))`);
    const others = await Promise.all(
      REGIONS.map(async ({ code }) => (await regionDbs(code)).$count(claimedDomain, and(eq(claimedDomain.domain, domain), ne(claimedDomain.workspaceId, workspace.id)))),
    );
    if (others.some((found) => found > 0)) return false;
    await (await regionDbs(workspace.region)).insert(claimedDomain).values({ domain, workspaceId: workspace.id, claimedAt }).onConflictDoUpdate({ target: claimedDomain.domain, set: { claimedAt } });
    return true;
  });
}

/** Lets go of a domain that was this workspace's. claimedBy: only if it hasn't asked for it again since. */
async function release(regionDbs: RegionDbs, domain: string, workspace: Asking["workspace"], claimedBy?: Date): Promise<void> {
  await (await regionDbs(workspace.region))
    .delete(claimedDomain)
    .where(and(eq(claimedDomain.domain, domain), eq(claimedDomain.workspaceId, workspace.id), claimedBy && lte(claimedDomain.claimedAt, claimedBy)));
}

/**
 * Until when the domain may be proven, if it is added now: 7 days, or what is left of them when this helpdesk had it before. Or the days to wait,
 * once those are over.
 */
async function timeToProve(db: WorkspaceDb, domain: string, now: Date): Promise<{ proveBy: Date } | { wait: number }> {
  const [before] = await db.select().from(unprovenDomain).where(eq(unprovenDomain.domain, domain));
  if (before && before.proveBy > now) return { proveBy: before.proveBy };
  const again = before && new Date(before.proveBy.getTime() + ADD_AGAIN_AFTER_MS);
  if (again && again > now) return { wait: daysUntil(again, now) };
  return { proveBy: new Date(now.getTime() + PROVE_WITHIN_MS) };
}

/** Adds the domain, and registers it with the mail service, which gives its records. A workspace that has one keeps it: the page shows it. */
export async function addOwnDomain({ service, dns, ...shared }: Shared & Outside, { staff, workspace, db }: Asking, typed: string, now = new Date()): Promise<Changed | null> {
  if (!may(staff, "settings")) return null;
  if (await saved(db)) return { ok: true };
  const read = domainOf(typed);
  if ("error" in read) return refused(read.error);
  const { domain } = read;
  const time = await timeToProve(db, domain, now);
  if ("wait" in time) return refused(tooSoon(domain, time.wait));
  if (!(await claim(shared, domain, workspace, now))) return refused(ANOTHERS);
  try {
    const [asked, hasDmarc] = await Promise.all([service.add(workspace.region, domain), dns.hasDmarc(domain)]);
    const records = asked.map((record) => ({ ...record, found: false }));
    await db.transaction(async (tx) => {
      const added = await tx.insert(ownDomainRow).values({ domain, records, hasDmarc, proveBy: time.proveBy }).onConflictDoNothing().returning({ domain: ownDomainRow.domain });
      if (added.length > 0) await tx.delete(unprovenDomain).where(eq(unprovenDomain.domain, domain));
    });
    // Another was added at the same moment, and there is room for one.
    if ((await saved(db))?.domain !== domain) {
      await service.remove(workspace.region, domain);
      await release(shared.regionDbs, domain, workspace);
    }
    return { ok: true };
  } catch (error) {
    console.error("Own domain not added. Workspace:", workspace.id, String(error));
    try {
      if ((await saved(db))?.domain !== domain) await release(shared.regionDbs, domain, workspace);
    } catch (alsoDown) {
      console.error("Own domain still claimed; the daily job lets go of it. Workspace:", workspace.id, String(alsoDown));
    }
    return refused(NOT_ADDED);
  }
}

/** What a check found. verified, hasDmarc: null when nobody could say, which leaves what was known. */
type Answer = { verified: boolean | null; records: OwnDomainRecord[]; hasDmarc: boolean | null };

/**
 * Keeps what was found out about the domain, in a transaction, unless it was removed meanwhile. Once verified it is never removed for not being
 * proven, and may have a reply address (#206). Two at once take turns, so only one of them is told of a change.
 */
async function recordAnswer(tx: Pick<WorkspaceDb, "select" | "update">, domain: string, { verified, records, hasDmarc }: Answer, now: Date): Promise<DomainChange | null> {
  const [before] = await tx.select().from(ownDomainRow).where(eq(ownDomainRow.domain, domain)).for("update");
  if (!before) return null;
  await tx
    .update(ownDomainRow)
    .set({ records, checkedAt: now, ...(verified !== null && { verified }), ...(verified && { proveBy: null }), ...(hasDmarc !== null && { hasDmarc }) })
    .where(eq(ownDomainRow.domain, domain));
  await settleReplyAddress(tx);
  // Without a time to prove it by, it was verified before.
  if (verified === null || verified === before.verified || before.proveBy) return null;
  return verified ? "works" : "broke";
}

/**
 * Looks for the domain's records and asks the mail service about it. Throws when that can't be reached. Whether it is verified now, and
 * whether every record was found. The owner is told of a change. It takes turns with a removal (takeOff), as asking the mail service about a domain can register it again.
 */
async function check(deps: Outside & Telling, db: WorkspaceDb, workspace: Asking["workspace"], now: Date): Promise<{ verified: boolean; allFound: boolean }> {
  const { service, dns } = deps;
  const known = await saved(db);
  if (!known) return { verified: false, allFound: false };
  const { domain } = known;
  const [hasDmarc, ...looked] = await Promise.all([dns.hasDmarc(domain), ...known.records.map(({ name, value }) => dns.hasCname(name, value))]);
  const records = known.records.map((record, i) => ({ ...record, found: looked[i] ?? record.found }));
  const allFound = records.every(({ found }) => found);
  const { change, verified } = await db.transaction(async (tx) => {
    const [still] = await tx.select().from(ownDomainRow).where(eq(ownDomainRow.domain, domain)).for("update");
    if (!still) return { change: null, verified: false };
    const answer = await service.look(workspace.region, domain, allFound);
    // It may ask for other records than before: those nobody has looked for yet.
    const asked = answer.records.map(({ name, value }) => ({ name, value, found: records.some((one) => one.name === name && one.value === value && one.found) }));
    return { change: await recordAnswer(tx, domain, { verified: answer.verified, records: asked, hasDmarc }, now), verified: answer.verified ?? still.verified };
  });
  if (change) await emailOwner({ ...deps, db }, workspace, domain, { what: change, at: now });
  return { verified, allFound };
}

/**
 * The mail service refused an email because this domain isn't verified (any more, #207): emails come from the built-in address from now on, and the
 * owner is told, unless that was known. Which records are missing is looked up, for Settings to show.
 */
export async function refuseOwnDomain(
  deps: Telling & Pick<Outside, "dns">,
  { workspace, db }: Pick<Asking, "db"> & { workspace: Asking["workspace"] },
  domain: string,
  now = new Date(),
): Promise<void> {
  const known = await saved(db);
  if (known?.domain !== domain) return;
  const looked = await Promise.all(known.records.map(({ name, value }) => deps.dns.hasCname(name, value)));
  const records = known.records.map((record, i) => ({ ...record, found: looked[i] ?? record.found }));
  const change = await db.transaction((tx) => recordAnswer(tx, domain, { verified: false, records, hasDmarc: null }, now));
  if (change) await emailOwner({ ...deps, db }, workspace, domain, { what: change, at: now });
}

/** "Check now". */
export async function checkOwnDomain(deps: Outside & Telling, { staff, workspace, db }: Asking, now = new Date()): Promise<{ ok: true; verified: boolean } | { ok: false; error: string } | null> {
  if (!may(staff, "settings")) return null;
  try {
    return { ok: true, verified: (await check(deps, db, workspace, now)).verified };
  } catch (error) {
    console.error("Own domain not checked. Workspace:", workspace.id, String(error));
    return refused(NOT_CHECKED);
  }
}

/**
 * Takes the domain from the workspace and from the mail service, and lets any helpdesk add it: all of that, or it can be done again.
 * False when someone else just did. unprovenBy: only if it still had to be proven by then. One that wasn't proven is remembered, for timeToProve.
 */
async function takeOff(
  { service, regionDbs }: Pick<Shared, "regionDbs"> & Pick<Outside, "service">,
  db: WorkspaceDb,
  workspace: Asking["workspace"],
  domain: string,
  unprovenBy?: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [gone] = await tx
      .delete(ownDomainRow)
      .where(and(eq(ownDomainRow.domain, domain), unprovenBy && lte(ownDomainRow.proveBy, unprovenBy)))
      .returning({ proveBy: ownDomainRow.proveBy });
    if (!gone) return false;
    if (gone.proveBy) {
      const proveBy = unprovenBy ?? gone.proveBy;
      await tx.insert(unprovenDomain).values({ domain, proveBy }).onConflictDoUpdate({ target: unprovenDomain.domain, set: { proveBy } });
    }
    await service.remove(workspace.region, domain);
    await release(regionDbs, domain, workspace);
    return true;
  });
}

/** "Remove domain". With none there it changes nothing. */
export async function removeOwnDomain(deps: Pick<Shared, "regionDbs"> & Pick<Outside, "service">, { staff, workspace, db }: Asking): Promise<Changed | null> {
  if (!may(staff, "settings")) return null;
  const known = await saved(db);
  if (!known) return { ok: true };
  try {
    await takeOff(deps, db, workspace, known.domain);
    return { ok: true };
  } catch (error) {
    console.error("Own domain not removed. Workspace:", workspace.id, String(error));
    return refused(NOT_REMOVED);
  }
}

/**
 * What the mail service says of a domain by itself (WebhookCall): its records with it, all there or all gone. Which helpdesk's
 * it is, by name, and what changed for its owner, whom the caller tells (tellOwner); or null when nobody has it.
 */
export async function receiveDomainState(
  { regionDbs, workspaces }: { regionDbs: RegionDbs; workspaces: Pick<WorkspaceDirectory, "open"> },
  { domain, verified }: { domain: string; verified: boolean },
  now = new Date(),
): Promise<DomainState | null> {
  for (const { code } of REGIONS) {
    const [claimed] = await (await regionDbs(code)).select().from(claimedDomain).where(eq(claimedDomain.domain, domain));
    if (!claimed) continue;
    const db = await workspaces.open(claimed.workspaceId);
    const known = await saved(db);
    if (known?.domain !== domain) return null;
    const records = known.records.map((record) => ({ ...record, found: verified }));
    const change = await db.transaction((tx) => recordAnswer(tx, domain, { verified, records, hasDmarc: null }, now));
    return { workspace: (await settingsOf(db)).name, change: change && { db, workspace: { id: claimed.workspaceId, region: code }, domain, what: change, at: now } };
  }
  return null;
}

/** change: null when there is nothing to tell. */
export type DomainState = { workspace: string; change: OwnersNews | null };
export type OwnersNews = { db: WorkspaceDb; workspace: Asking["workspace"]; domain: string; what: DomainChange; at: Date };

export const tellOwner = (deps: Telling, { db, workspace, domain, what, at }: OwnersNews): Promise<void> => emailOwner({ ...deps, db }, workspace, domain, { what, at });

/**
 * The daily job: checks every workspace's domain, so that one that broke is no longer used and one that works again is (#207). Then it removes
 * each that wasn't proven within its 7 days, and emails the workspace's owner; one whose records are all there has one more day. One it can't check stays until tomorrow's, and so does all
 * of a region whose database is down (failedDomainChecks). It also lets go of a domain that a workspace claimed but never got, as its "Add domain" broke off. service: null where the mail service has no own domains.
 */
export async function checkOwnDomains(
  deps: Shared & HandOverDeps & { workspaces: Pick<WorkspaceDirectory, "open">; service: DomainService | null; dns: DnsLookup },
  now = new Date(),
): Promise<{ removedDomains: number; failedDomainChecks: number }> {
  const result = { removedDomains: 0, failedDomainChecks: 0 };
  const { regionDbs, workspaces, service } = deps;
  if (!service) return result;
  const failed = (what: string, error: unknown) => {
    console.error("Own domain not checked or removed; tomorrow's job tries again.", what, String(error));
    result.failedDomainChecks += 1;
  };
  for (const { code: region } of REGIONS) {
    let claimed: (typeof claimedDomain.$inferSelect)[] = [];
    try {
      claimed = await (await regionDbs(region)).select().from(claimedDomain);
    } catch (error) {
      failed(`Region: ${region}`, error);
    }
    for (const { domain, workspaceId, claimedAt } of claimed) {
      const workspace = { id: workspaceId, region };
      try {
        const db = await workspaces.open(workspaceId);
        const known = await saved(db);
        if (known?.domain !== domain) {
          const overBy = new Date(now.getTime() - ADDED_WITHIN_MS);
          if (claimedAt > overBy) continue;
          await service.remove(region, domain);
          await release(regionDbs, domain, workspace, overBy);
          continue;
        }
        const { proveBy } = known;
        const { verified, allFound } = await check({ ...deps, service }, db, workspace, now);
        if (!proveBy || proveBy > now || verified || (allFound && now.getTime() < proveBy.getTime() + ALL_FOUND_MS)) continue;
        if (!(await takeOff({ service, regionDbs }, db, workspace, domain, now))) continue;
        result.removedDomains += 1;
        await emailOwner({ ...deps, db }, workspace, domain, { what: "removed", at: proveBy });
      } catch (error) {
        failed(`Workspace: ${workspaceId}`, error);
      }
    }
  }
  return result;
}
