// Sign-up: one owner, one new workspace. Used by the sign-up page's server action and by tests.
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { organization } from "@/db/schema";
import type { Auth } from "@/lib/auth";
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

export type SignUpResult =
  | { ok: true; userId: string; workspaceSlug: string }
  | { ok: false; fieldErrors: FieldErrors };

export async function signUpOwner(
  deps: { auth: Auth; db: Db; headers?: Headers },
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

  let userId: string;
  try {
    const result = await deps.auth.api.signUpEmail({
      body: { email, password, name: email.split("@")[0] },
      headers: deps.headers,
    });
    userId = result.user.id;
  } catch (error) {
    if (error instanceof APIError && /already exists/i.test(error.message)) {
      return { ok: false, fieldErrors: { email: "An account with this email already exists. Sign in instead." } };
    }
    throw error;
  }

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

  return { ok: true, userId, workspaceSlug: slug };
}
