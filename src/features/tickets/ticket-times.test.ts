// Times on tickets.
import { describe, expect, it } from "vitest";
import { ticketDate, ticketTime } from "./ticket-times";

describe("times on a ticket, in the workspace's time zone", () => {
  const now = new Date("2026-12-23T15:00:00Z");

  it("in a row and in the thread show the day, month, year and time, as Your recent sign-ins does", () => {
    expect(ticketTime(new Date("2026-12-23T09:31:00Z"), "Europe/London")).toBe("23 Dec 2026, 09:31");
    expect(ticketTime(new Date("2026-12-23T09:31:00Z"), "Asia/Kolkata")).toBe("23 Dec 2026, 15:01");
    expect(ticketTime(new Date("2025-06-21T09:31:00Z"), "Europe/London")).toBe("21 Jun 2025, 10:31");
  });

  it("give the day a ticket was created in its header", () => {
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Europe/London", now)).toBe("21 Dec");
    expect(ticketDate(new Date("2026-12-21T23:30:00Z"), "Asia/Tokyo", now)).toBe("22 Dec");
    expect(ticketDate(new Date("2025-12-21T09:31:00Z"), "Europe/London", now)).toBe("21 Dec 2025");
  });
});
