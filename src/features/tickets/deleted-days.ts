// How long a deleted ticket can be restored (#92, #93). Kept apart from deleted-tickets.ts, as scripts/email-totals.mts loads this file with
// plain Node (#292).

/** How many days a deleted ticket can be restored for, before it is deleted for good (baseline §1d). */
const DELETED_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When a ticket deleted at `deletedAt` is gone for good. From that moment it is in no list and can't be restored
 * (owner, 24 Dec 2026); the next daily job erases it (eraseDeletedTickets).
 */
export const goneAt = (deletedAt: Date) => new Date(deletedAt.getTime() + DELETED_DAYS * DAY_MS);

/** A ticket deleted at this moment or before is gone for good by `now`; one deleted after it can still be restored. */
export const goneIfDeletedBy = (now: Date) => new Date(now.getTime() - DELETED_DAYS * DAY_MS);

/** The days a ticket deleted at `deletedAt` has left: 30 on the day it is deleted, 1 on the last. */
export const daysLeft = (deletedAt: Date, now: Date) => Math.min(DELETED_DAYS, Math.ceil((goneAt(deletedAt).getTime() - now.getTime()) / DAY_MS));
