// Onboarding (#77, baseline §1e) against a real Postgres (PGlite, in memory). No mocks.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDirectory } from "@/db/workspaces";
import { settingsOf } from "@/features/workspaces/workspaces";
import { getOnboarding, isOnboarded, saveName, savePhone, saveTeamSize } from "./onboarding";

let db: Db;
let workspaces: WorkspaceDirectory;
let deps: { db: Db; workspaces: WorkspaceDirectory };

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  await db.insert(organization).values({ id: "w1", name: "Acme Support", slug: "acme" });
  workspaces = createWorkspaceDirectory({ accounts: db, servers: { eu: memoryServer() } });
  deps = { db, workspaces };
});

/** A verified person in Acme, as sign-up leaves them: no names yet, nothing answered. */
async function person(id: string, role: "owner" | "member" = "owner") {
  await db.insert(user).values({ id, name: "priya", email: `${id}@example.com`, emailVerified: true });
  await db.insert(member).values({ id: `m-${id}`, organizationId: "w1", userId: id, role });
  return id;
}

const row = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];

describe("a new owner", () => {
  it("starts at the name step, with three steps, and the app is closed to them", async () => {
    const owner = await person("u1");
    expect(await getOnboarding(deps, owner)).toEqual({
      steps: ["name", "phone", "team-size"],
      next: "name",
      answers: { firstName: "", surname: "", phone: null, teamSize: null },
      workspaceName: "Acme Support",
    });
    expect(await isOnboarded(db, owner)).toBe(false);
  });

  it("goes through name, phone and team size, then is onboarded", async () => {
    const owner = await person("u1");
    expect(await saveName(deps, owner, { firstName: "Priya", surname: "Shah" })).toEqual({ ok: true, finished: false });
    expect((await getOnboarding(deps, owner)).next).toBe("phone");
    expect(await savePhone(deps, owner, { country: "GB", number: "020 7946 0000" })).toEqual({ ok: true, finished: false });
    expect((await getOnboarding(deps, owner)).next).toBe("team-size");
    expect(await isOnboarded(db, owner)).toBe(false);
    expect(await saveTeamSize(deps, owner, "2-5")).toEqual({ ok: true, finished: true });

    expect(await isOnboarded(db, owner)).toBe(true);
    expect(await getOnboarding(deps, owner)).toMatchObject({
      next: null,
      answers: { firstName: "Priya", surname: "Shah", phone: "+442079460000", teamSize: "2-5" },
    });
  });
});

describe("the name step", () => {
  it("trims the names and saves them as the person's name too", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "  Priya ", surname: " Shah  " });
    expect(await row(owner)).toMatchObject({ firstName: "Priya", surname: "Shah", name: "Priya Shah" });
  });

  it("says which name is missing, after trimming", async () => {
    const owner = await person("u1");
    expect(await saveName(deps, owner, { firstName: "  ", surname: "" })).toEqual({
      ok: false,
      fieldErrors: { firstName: "Enter your first name", surname: "Enter your surname" },
    });
    expect((await getOnboarding(deps, owner)).next).toBe("name");
  });

  it("allows 50 characters in each name, and no more", async () => {
    const owner = await person("u1");
    expect(await saveName(deps, owner, { firstName: "a".repeat(51), surname: "b".repeat(51) })).toEqual({
      ok: false,
      fieldErrors: { firstName: "Use 50 characters or fewer", surname: "Use 50 characters or fewer" },
    });
    expect(await saveName(deps, owner, { firstName: "a".repeat(50), surname: "b".repeat(50) })).toEqual({ ok: true, finished: false });
  });
});

describe("the phone step", () => {
  it("is skipped by an empty number, which saves no phone", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "Priya", surname: "Shah" });
    expect(await savePhone(deps, owner, { country: "GB", number: "" })).toEqual({ ok: true, finished: false });
    expect((await row(owner)).phone).toBeNull();
    expect((await getOnboarding(deps, owner)).next).toBe("team-size");
  });

  it("refuses a number that isn't valid for the chosen country, and stays on the step", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "Priya", surname: "Shah" });
    expect(await savePhone(deps, owner, { country: "GB", number: "12345" })).toEqual({ ok: false, error: "Enter a valid phone number" });
    expect(await savePhone(deps, owner, { country: "GB", number: "030 1234567" })).toEqual({ ok: false, error: "Enter a valid phone number" });
    expect((await getOnboarding(deps, owner)).next).toBe("phone");
    expect(await savePhone(deps, owner, { country: "DE", number: "030 1234567" })).toEqual({ ok: true, finished: false });
    expect((await row(owner)).phone).toBe("+49301234567");
  });

  it("clears a number saved earlier when the step is answered again with none", async () => {
    const owner = await person("u1");
    await savePhone(deps, owner, { country: "GB", number: "+44 20 7946 0000" });
    await savePhone(deps, owner, { country: "GB", number: "" });
    expect((await row(owner)).phone).toBeNull();
  });
});

describe("the team size step", () => {
  it.each(["1", "2-5", "6-10", "11-25", "26+"])("saves %s in the workspace's own database", async (size) => {
    const owner = await person("u1");
    expect(await saveTeamSize(deps, owner, size)).toEqual({ ok: true, finished: false });
    expect((await settingsOf(await workspaces.open("w1"))).teamSize).toBe(size);
  });

  it("refuses anything else", async () => {
    const owner = await person("u1");
    expect(await saveTeamSize(deps, owner, "")).toEqual({ ok: false });
    expect(await saveTeamSize(deps, owner, "100")).toEqual({ ok: false });
    expect((await getOnboarding(deps, owner)).answers.teamSize).toBeNull();
  });

  it("is not for a staff member who isn't the owner, who is onboarded after the phone step", async () => {
    await person("u1");
    const agent = await person("u2", "member");
    expect((await getOnboarding(deps, agent)).steps).toEqual(["name", "phone"]);
    expect(await saveTeamSize(deps, agent, "1")).toEqual({ ok: false });
    await saveName(deps, agent, { firstName: "Sam", surname: "Lee" });
    await savePhone(deps, agent, { country: "GB", number: "" });
    expect(await isOnboarded(db, agent)).toBe(true);
  });
});

describe("the step that finishes onboarding (#90)", () => {
  it("says so once, even when it is sent twice at the same moment", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "Priya", surname: "Shah" });
    await savePhone(deps, owner, { country: "GB", number: "" });
    const sent = await Promise.all([saveTeamSize(deps, owner, "2-5"), saveTeamSize(deps, owner, "2-5")]);
    expect(sent.filter((result) => result.ok && result.finished)).toHaveLength(1);
    expect(await saveTeamSize(deps, owner, "2-5")).toEqual({ ok: false });
  });

  it("is the phone step for a staff member who isn't the owner", async () => {
    await person("u1");
    const agent = await person("u2", "member");
    expect(await saveName(deps, agent, { firstName: "Sam", surname: "Lee" })).toEqual({ ok: true, finished: false });
    expect(await savePhone(deps, agent, { country: "GB", number: "" })).toEqual({ ok: true, finished: true });
  });
});

describe("after onboarding", () => {
  it("never changes the team size again", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "Priya", surname: "Shah" });
    await savePhone(deps, owner, { country: "GB", number: "" });
    await saveTeamSize(deps, owner, "1");
    expect(await saveTeamSize(deps, owner, "26+")).toEqual({ ok: false });
    expect((await getOnboarding(deps, owner)).answers.teamSize).toBe("1");
  });
});

describe("someone with no workspace", () => {
  it("gets the name and phone steps rather than an error", async () => {
    await db.insert(user).values({ id: "lone", name: "lone", email: "lone@example.com", emailVerified: true });
    expect(await getOnboarding(deps, "lone")).toMatchObject({ steps: ["name", "phone"], next: "name", workspaceName: "" });
    expect(await saveTeamSize(deps, "lone", "1")).toEqual({ ok: false });
  });
});

describe("earlier answers and older accounts", () => {
  it("resumes at the first unfinished step, keeping the answers given", async () => {
    const owner = await person("u1");
    await saveName(deps, owner, { firstName: "Priya", surname: "Shah" });
    await savePhone(deps, owner, { country: "GB", number: "020 7946 0000" });
    expect(await getOnboarding(deps, owner)).toMatchObject({
      next: "team-size",
      answers: { firstName: "Priya", surname: "Shah", phone: "+442079460000", teamSize: null },
    });
  });

  it("takes an account from before onboarding through it once, and never again", async () => {
    // Made before #77: a name from the email, and nothing answered.
    const older = await person("u1");
    expect((await getOnboarding(deps, older)).next).toBe("name");
    await saveName(deps, older, { firstName: "Priya", surname: "Shah" });
    await savePhone(deps, older, { country: "GB", number: "" });
    await saveTeamSize(deps, older, "1");
    expect(await isOnboarded(db, older)).toBe(true);

    // Answers changed later (as "Your details" will) don't reopen it.
    await db.update(user).set({ firstName: null }).where(eq(user.id, older));
    expect(await isOnboarded(db, older)).toBe(true);
    expect((await getOnboarding(deps, older)).next).toBeNull();
  });
});
