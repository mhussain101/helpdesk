import { describe, expect, it } from "vitest";
import { initials, staffName } from "./staff-name";

describe("the avatar's initials", () => {
  it("are the first letters of the first name and surname", () => {
    expect(initials({ firstName: "Aisha", surname: "Khan", email: "aisha@example.com" })).toBe("AK");
  });

  it("are capitals, whatever was typed", () => {
    expect(initials({ firstName: "élodie", surname: "de la Cruz", email: "e@example.com" })).toBe("ÉD");
  });

  it("take a whole letter that is more than one code unit", () => {
    expect(initials({ firstName: "𝒜da", surname: "Ng", email: "ada@example.com" })).toBe("𝒜N");
  });

  it("fall back to the email's first letter for a name never given", () => {
    expect(initials({ firstName: null, surname: null, email: "priya@example.com" })).toBe("P");
  });
});

describe("the name in the avatar menu", () => {
  it("is the first name and surname", () => {
    expect(staffName({ firstName: "Mary Ann", surname: "Smith", email: "m@example.com" })).toBe("Mary Ann Smith");
  });

  it("is the email for a name never given", () => {
    expect(staffName({ firstName: null, surname: null, email: "priya@example.com" })).toBe("priya@example.com");
  });
});
