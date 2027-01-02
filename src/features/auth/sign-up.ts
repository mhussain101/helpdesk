// Sign-up: one owner, one new workspace. Used by the sign-up page's server action and by tests.
import { z } from "zod";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { hold, isFree, letGo } from "@/db/workspace-list";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { createLeakedPasswords, type LeakedPasswords } from "@/lib/leaked-passwords";
import { isRegion } from "@/lib/regions";
import { loginEmail } from "./login-email";
import { leakedPasswordError, newPassword } from "./password-rule";
import { makeSignUp, rememberBrowser, sendVerificationEmail } from "./unfinished-sign-ups";
import { claimEmailSend } from "./verification-email";
import { TAKEN, checkAddress } from "./workspace-address";
import { TIMEZONE_INVALID, isTimezone, placeTimezone } from "./timezone";

const DATA_REGION_INVALID = "Choose a data region from the list";

export const signUpInput = z.object({
  email: loginEmail,
  password: newPassword,
  workspaceName: z
    .string()
    .trim()
    .min(1, { error: "Enter your workspace name" })
    .min(3, { error: "Use at least 3 characters" })
    .max(60, { error: "Use 60 characters or fewer" }),
  workspaceAddress: z
    .string()
    .trim()
    .superRefine((address, ctx) => {
      const problem = checkAddress(address);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  timezone: z
    .string({ error: TIMEZONE_INVALID })
    .refine(isTimezone, { error: TIMEZONE_INVALID })
    // Stored as Intl spells it, e.g. europe/berlin as Europe/Berlin. Never UTC: see placeTimezone.
    .transform((tz) => placeTimezone(tz)!),
  dataRegion: z.string({ error: DATA_REGION_INVALID }).refine(isRegion, { error: DATA_REGION_INVALID }),
});

export type SignUpInput = z.input<typeof signUpInput>;
export type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

/** workspaceId: the sign-up's own ID too, and its owner's once verified. pendingCookie: the value of this browser's cookie. */
export type SignUpResult =
  | { ok: true; email: string; workspaceId: string; workspaceSlug: string; pendingCookie: string }
  | { ok: false; fieldErrors: FieldErrors };

/**
 * Holds the subdomain in the main database, makes the unfinished sign-up in the region picked (#219) and emails its link.
 * It looks no email up (#216): one that already has a workspace, or another sign-up, simply makes another.
 */
export async function signUpOwner(
  {
    regionDbs,
    main,
    chatNow,
    leakedPasswords = createLeakedPasswords(),
  }: { regionDbs: RegionDbs; main: MainDb; chatNow: ChatNowMail; leakedPasswords?: LeakedPasswords },
  raw: SignUpInput,
): Promise<SignUpResult> {
  const parsed = signUpInput.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof SignUpInput;
      fieldErrors[field] ??= issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const { email, password, workspaceName, workspaceAddress, timezone, dataRegion: region } = parsed.data;

  const leaked = await leakedPasswordError(leakedPasswords, password);
  if (leaked) return { ok: false, fieldErrors: { password: leaked } };

  if (!(await isFree(main, workspaceAddress))) return taken();

  // Hold the subdomain first, in the main database: it picks one winner of a race, before any sign-up or email exists.
  const id = crypto.randomUUID();
  const now = new Date();
  if ((await hold(main, { id, subdomain: workspaceAddress, region }, now)) === "taken") return taken();
  let db: RegionDb;
  try {
    db = await regionDbs(region);
    await makeSignUp(db, { id, email, password, workspaceName, timezone, firstSubmittedAt: now });
  } catch (error) {
    // Two databases, so no transaction undoes the hold. If this fails too, the daily cleanup lets go of it.
    await letGo(main, [id]);
    throw error;
  }

  // An address that has had its 3 emails today gets no more: the holding page says so.
  if ((await claimEmailSend(db, email, { wait: false })).status === "sent") await sendVerificationEmail({ db, region, chatNow }, { id, email });
  return { ok: true, email, workspaceId: id, workspaceSlug: workspaceAddress, pendingCookie: await rememberBrowser({ db, region }, id) };
}

function taken(): SignUpResult {
  return { ok: false, fieldErrors: { workspaceAddress: TAKEN } };
}
