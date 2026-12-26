// "Your details" (#81, baseline §1e) against a real Postgres (PGlite, in memory). No mocks.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { getDetails, saveDetails } from "./your-details";

let db: Db;
const onboardedAt = new Date("2026-12-20T09:00:00Z");

beforeEach(async () => {
  db = await createPgliteDb("memory://");
  await db.insert(organization).values({ id: "w1", name: "Acme Support", slug: "acme", teamSize: "2-5" });
});

/** An onboarded staff member of Acme, as onboarding leaves them. */
async function staff(id: string, firstName: string, surname: string, phone: string | null = null) {
  await db.insert(user).values({
    id,
    name: `${firstName} ${surname}`,
    email: `${id}@example.com`,
    emailVerified: true,
    firstName,
    surname,
    phone,
    phoneAnswered: true,
    onboardedAt,
  });
  await db.insert(member).values({ id: `m-${id}`, organizationId: "w1", userId: id, role: "owner" });
  return id;
}

const row = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];

const details = { firstName: "Priya", surname: "Shah", country: "GB", number: "", ticketEmails: false };

describe("opening Your details", () => {
  it("shows the names, and a saved phone with its own country chosen", async () => {
    const me = await staff("u1", "Priya", "Shah", "+49301234567");
    expect(await getDetails(db, me)).toEqual({
      firstName: "Priya",
      surname: "Shah",
      phone: { country: "DE", number: "030 1234567" },
      ticketEmails: false,
    });
  });

  it("shows no phone when none was given", async () => {
    const me = await staff("u1", "Priya", "Shah");
    expect((await getDetails(db, me)).phone).toBeNull();
  });
});

describe("saving Your details", () => {
  it("saves the trimmed names as the person's name too, and the phone in international form", async () => {
    const me = await staff("u1", "Priya", "Shah");
    expect(await saveDetails(db, me, { firstName: " Aisha ", surname: "Khan  ", country: "GB", number: "020 7946 0000", ticketEmails: false })).toEqual({
      ok: true,
    });
    expect(await row(me)).toMatchObject({ firstName: "Aisha", surname: "Khan", name: "Aisha Khan", phone: "+442079460000" });
  });

  it("clears the phone when the number is emptied", async () => {
    const me = await staff("u1", "Priya", "Shah", "+442079460000");
    expect(await saveDetails(db, me, { ...details, number: "  " })).toEqual({ ok: true });
    expect((await row(me)).phone).toBeNull();
  });

  it("turns the emails about tickets on and off (#154); they start off", async () => {
    const me = await staff("u1", "Priya", "Shah");
    expect((await getDetails(db, me)).ticketEmails).toBe(false);
    expect(await saveDetails(db, me, { ...details, ticketEmails: true })).toEqual({ ok: true });
    expect((await getDetails(db, me)).ticketEmails).toBe(true);
    expect(await saveDetails(db, me, details)).toEqual({ ok: true });
    expect((await getDetails(db, me)).ticketEmails).toBe(false);
  });

  it("refuses missing names with onboarding's words, after trimming, and saves nothing", async () => {
    const me = await staff("u1", "Priya", "Shah", "+442079460000");
    expect(await saveDetails(db, me, { firstName: " ", surname: "", country: "GB", number: "", ticketEmails: true })).toEqual({
      ok: false,
      fieldErrors: { firstName: "Enter your first name", surname: "Enter your surname" },
    });
    expect(await row(me)).toMatchObject({ firstName: "Priya", surname: "Shah", phone: "+442079460000", ticketEmails: false });
  });

  it("allows 50 characters in each name, and no more", async () => {
    const me = await staff("u1", "Priya", "Shah");
    expect(await saveDetails(db, me, { ...details, firstName: "a".repeat(51), surname: "b".repeat(51) })).toEqual({
      ok: false,
      fieldErrors: { firstName: "Use 50 characters or fewer", surname: "Use 50 characters or fewer" },
    });
    expect(await saveDetails(db, me, { ...details, firstName: "a".repeat(50), surname: "b".repeat(50) })).toEqual({ ok: true });
  });

  it("refuses a number that isn't valid for the chosen country, together with any name error, and saves nothing", async () => {
    const me = await staff("u1", "Priya", "Shah");
    expect(await saveDetails(db, me, { firstName: "", surname: "Khan", country: "GB", number: "030 1234567", ticketEmails: false })).toEqual({
      ok: false,
      fieldErrors: { firstName: "Enter your first name", number: "Enter a valid phone number" },
    });
    expect(await row(me)).toMatchObject({ firstName: "Priya", surname: "Shah", phone: null });
    expect(await saveDetails(db, me, { ...details, country: "DE", number: "030 1234567" })).toEqual({ ok: true });
    expect((await row(me)).phone).toBe("+49301234567");
  });

  it("changes only the person saving: nobody else's details", async () => {
    const me = await staff("u1", "Priya", "Shah");
    const colleague = await staff("u2", "Sam", "Lee", "+442079460000");
    await saveDetails(db, me, { firstName: "Aisha", surname: "Khan", country: "GB", number: "", ticketEmails: true });
    expect(await row(colleague)).toMatchObject({ firstName: "Sam", surname: "Lee", name: "Sam Lee", phone: "+442079460000", ticketEmails: false });
  });

  it("leaves the email, the team size and the finished onboarding as they were", async () => {
    const me = await staff("u1", "Priya", "Shah");
    await saveDetails(db, me, { firstName: "Aisha", surname: "Khan", country: "GB", number: "", ticketEmails: true });
    expect(await row(me)).toMatchObject({ email: "u1@example.com", onboardedAt, phoneAnswered: true });
    const [workspace] = await db.select({ teamSize: organization.teamSize }).from(organization);
    expect(workspace.teamSize).toBe("2-5");
  });
});
