// Runs the real sign-up against a real Postgres (PGlite, in memory). No mocks.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { createAuth, type Auth } from "@/lib/auth";
import { fileMailer } from "@/lib/mailer";
import { signUpOwner } from "./sign-up";

let db: Db;
let auth: Auth;
let emailDir: string;

beforeEach(async () => {
  emailDir = await mkdtemp(path.join(tmpdir(), "mail-"));
  db = await createPgliteDb("memory://");
  auth = createAuth(db, { mailer: fileMailer(emailDir), nextjs: false });
});

const valid = { email: "Priya@Example.com", password: "correct-horse-1", workspaceName: "Acme Support" };

describe("signUpOwner", () => {
  it("creates the owner, their workspace, and makes them its owner", async () => {
    const result = await signUpOwner({ auth, db }, valid);
    expect(result).toMatchObject({ ok: true, workspaceSlug: "acme-support" });

    const [owner] = await db.select().from(user).where(eq(user.email, "priya@example.com"));
    expect(owner).toBeDefined();
    const memberships = await db
      .select({ role: member.role, name: organization.name })
      .from(member)
      .innerJoin(organization, eq(member.organizationId, organization.id))
      .where(eq(member.userId, owner.id));
    expect(memberships).toEqual([{ role: "owner", name: "Acme Support" }]);
  });

  it("lets the new owner sign in with the same password once verified", async () => {
    await signUpOwner({ auth, db }, valid);
    await db.update(user).set({ emailVerified: true });
    const signedIn = await auth.api.signInEmail({ body: { email: "priya@example.com", password: valid.password } });
    expect(signedIn.user.email).toBe("priya@example.com");
  });

  it("refuses an email that already has an account", async () => {
    await signUpOwner({ auth, db }, valid);
    const again = await signUpOwner({ auth, db }, { ...valid, workspaceName: "Other" });
    expect(again).toEqual({
      ok: false,
      fieldErrors: { email: "An account with this email already exists. Sign in instead." },
    });
  });

  it("gives a second workspace with the same name its own address", async () => {
    await signUpOwner({ auth, db }, valid);
    const second = await signUpOwner({ auth, db }, { ...valid, email: "tom@example.com" });
    expect(second).toMatchObject({ ok: true, workspaceSlug: "acme-support-2" });
  });

  it("explains each bad field and creates nothing", async () => {
    const result = await signUpOwner({ auth, db }, { email: "not-an-email", password: "short", workspaceName: " " });
    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        email: "Enter a valid email address",
        password: "Use at least 8 characters",
        workspaceName: "Enter your workspace name",
      },
    });
    expect(await db.select().from(user)).toHaveLength(0);
  });
});
