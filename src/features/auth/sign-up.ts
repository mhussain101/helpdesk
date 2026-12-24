// Sign-up: one owner, one new workspace. Used by the sign-up page's server action and by tests.
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import type { Auth } from "@/lib/auth";
import { DATA_REGION_INVALID, isDataRegion, type DataRegion } from "./data-region";
import { leakedPasswordError, newPassword } from "./password-rule";
import type { Mailer } from "@/lib/mailer";
import { resendExistingAccountEmail } from "./existing-account";
import { startPendingVerification } from "./verification";
import { addressAvailability, isUniqueViolation } from "./address-availability";
import { TAKEN, checkAddress } from "./workspace-address";
import { TIMEZONE_INVALID, isTimezone, placeTimezone } from "./timezone";

export const signUpInput = z.object({
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  password: newPassword,
  workspaceName: z
    .string()
    .trim()
    .min(2, { error: "Enter your workspace name" })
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
  dataRegion: z
    .string({ error: DATA_REGION_INVALID })
    .refine(isDataRegion, { error: DATA_REGION_INVALID })
    .transform((region) => region as DataRegion),
});

export type SignUpInput = z.input<typeof signUpInput>;
export type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

/** ok whether or not the email already had an account (#6): the caller must not show any difference. */
export type SignUpResult =
  | { ok: true; userId: string; email: string; workspaceSlug: string; pendingSecret: string }
  | { ok: false; fieldErrors: FieldErrors };

export async function signUpOwner(
  deps: { auth: Auth; db: Db; mailer: Mailer; headers?: Headers },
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
  const { email, password, workspaceName, workspaceAddress, timezone, dataRegion } = parsed.data;

  // Before the known-email branch, so a leaked password is refused the same whoever's email it is (#6, #9).
  const leaked = await leakedPasswordError(deps.auth, password);
  if (leaked) return { ok: false, fieldErrors: { password: leaked } };

  // Before the known-email branch, so a taken address reads the same whoever is asking (#6).
  if ((await addressAvailability(deps.db, workspaceAddress)) === "taken") return taken();

  // Claim the address first, for a known email too (#44): the unique constraint picks one winner of a race, before
  // any account or email exists. It holds the data region too, so a change of email keeps it (#94).
  const workspaceId = crypto.randomUUID();
  try {
    await deps.db.insert(organization).values({ id: workspaceId, name: workspaceName, slug: workspaceAddress, timezone, dataRegion });
  } catch (error) {
    if (isUniqueViolation(error)) return taken();
    throw error;
  }

  // A known email gets the same answer as a new one (#6): no account, and the address is emailed instead. The form
  // is kept, the password only as a hash, so "Change email address" can make the sign-up a new address needs (#44).
  const [existing] = await deps.db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (existing) {
    const passwordHash = await (await deps.auth.$context).password.hash(password);
    await resendExistingAccountEmail(deps, email);
    const pendingSecret = await startPendingVerification(deps.db, existing.id, {
      keptForm: { organizationId: workspaceId, passwordHash },
    });
    return { ok: true, userId: existing.id, email, workspaceSlug: workspaceAddress, pendingSecret };
  }

  let userId: string;
  try {
    // Opens no session: the owner must verify the emailed link first.
    const created = await deps.auth.api.signUpEmail({
      body: { email, password, name: email.split("@")[0] },
      headers: deps.headers,
    });
    userId = created.user.id;
  } catch (error) {
    await deps.db.delete(organization).where(eq(organization.id, workspaceId));
    throw error;
  }
  await deps.db.insert(member).values({ id: crypto.randomUUID(), organizationId: workspaceId, userId, role: "owner" });

  const pendingSecret = await startPendingVerification(deps.db, userId);
  return { ok: true, userId, email, workspaceSlug: workspaceAddress, pendingSecret };
}

function taken(): SignUpResult {
  return { ok: false, fieldErrors: { workspaceAddress: TAKEN } };
}
