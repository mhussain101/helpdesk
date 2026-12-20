// Sign-up: one owner, one new workspace. Used by the sign-up page's server action and by tests.
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { organization, user } from "@/db/schema";
import type { Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { resendExistingAccountEmail } from "./existing-account";
import { startPendingVerification } from "./verification";
import { firstFreeSlug, slugFromName } from "./workspace-slug";

export const signUpInput = z.object({
  email: z.email({ error: "Enter a valid email address" }).trim().toLowerCase(),
  password: z.string().min(8, { error: "Use at least 8 characters" }).max(128),
  workspaceName: z
    .string()
    .trim()
    .min(2, { error: "Enter your workspace name" })
    .max(60, { error: "Use 60 characters or fewer" }),
});

export type SignUpInput = z.input<typeof signUpInput>;
export type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

/** ok whether or not the email already had an account (#6): the caller must not show any difference. */
export type SignUpResult =
  | { ok: true; userId: string; email: string; workspaceSlug?: string; pendingSecret: string }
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
  const { email, password, workspaceName } = parsed.data;

  // A known email gets the same answer as a new one (#6): create nothing, and email the address instead.
  const [existing] = await deps.db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (existing) {
    // Hash the password anyway, so this answer takes about as long as a real sign-up.
    await (await deps.auth.$context).password.hash(password);
    await resendExistingAccountEmail(deps, existing.id);
    const pendingSecret = await startPendingVerification(deps.db, existing.id, { existingAccount: true });
    return { ok: true, userId: existing.id, email, pendingSecret };
  }

  // Opens no session: the owner must verify the emailed link first.
  const created = await deps.auth.api.signUpEmail({
    body: { email, password, name: email.split("@")[0] },
    headers: deps.headers,
  });
  const userId = created.user.id;

  const slug = await firstFreeSlug(slugFromName(workspaceName), async (candidate) => {
    const rows = await deps.db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, candidate))
      .limit(1);
    return rows.length > 0;
  });

  // No headers: this is a server-side "system" call that creates the workspace with this user as owner.
  await deps.auth.api.createOrganization({ body: { name: workspaceName, slug, userId } });

  const pendingSecret = await startPendingVerification(deps.db, userId);
  return { ok: true, userId, email, workspaceSlug: slug, pendingSecret };
}
