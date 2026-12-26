// Where signing in leads (#154): on to the ticket whose link was opened while signed out, and nowhere else.
import { describe, expect, it } from "vitest";
import { afterSignIn, signInPath, ticketAsked } from "./after-sign-in";

const id = "0b8f6a3e-5c1d-4e2f-9a7b-1c2d3e4f5a6b";

describe("signing in from a ticket's link", () => {
  it("leads on to that ticket", () => {
    expect(signInPath(id)).toBe(`/sign-in?ticket=${id}`);
    expect(afterSignIn(ticketAsked(id))).toBe(`/inbox/${id}`);
  });

  it("leads to the inbox from any other page", () => {
    expect(signInPath()).toBe("/sign-in");
    expect(afterSignIn(null)).toBe("/inbox");
  });

  it.each(["//evil.example", "https://evil.example", "../settings", `${id}/../../x`, "", undefined, null, [id, id]])("never leads anywhere else: %s", (asked) => {
    expect(ticketAsked(asked)).toBeNull();
  });

  it("asks for no ticket when the address isn't a ticket's", () => {
    expect(signInPath("not-a-ticket")).toBe("/sign-in");
  });
});
