import { describe, expect, it } from "vitest";
import { correctEmail, predictEmail } from "./email-suggestion";

describe("predictEmail (the grey rest of a provider's domain while it is typed)", () => {
  it("finishes a provider from the third letter after the @", () => {
    expect(predictEmail("priya@gma")).toBe("il.com");
  });

  it("stops before the ending when the provider has two (hotmail.com, hotmail.co.uk)", () => {
    expect(predictEmail("priya@hot")).toBe("mail");
    expect(predictEmail("priya@yah")).toBe("oo");
    expect(predictEmail("priya@hotmail")).toBeNull();
    expect(predictEmail("priya@hotmail.co")).toBeNull();
  });

  it("finishes the ending once only one is left", () => {
    expect(predictEmail("priya@hotmail.co.")).toBe("uk");
    expect(predictEmail("priya@hotmail.com")).toBeNull();
  });

  it("finishes only as far as providers agree (proton.me, protonmail.com)", () => {
    expect(predictEmail("priya@pro")).toBe("ton");
    expect(predictEmail("priya@proton.")).toBe("me");
    expect(predictEmail("priya@protonm")).toBe("ail.com");
  });

  it("ignores capitals in what was typed", () => {
    expect(predictEmail("Priya@GMA")).toBe("il.com");
  });

  it("offers nothing for a company's own domain or a finished provider", () => {
    expect(predictEmail("priya@acme")).toBeNull();
    expect(predictEmail("priya@acme.com")).toBeNull();
    expect(predictEmail("priya@gmail.com")).toBeNull();
  });

  it("waits for three letters after the @", () => {
    expect(predictEmail("priya@gm")).toBeNull();
    expect(predictEmail("priya@")).toBeNull();
    expect(predictEmail("priya")).toBeNull();
  });
});

describe("correctEmail (\"Did you mean gmail.com?\" for a typo in a finished domain)", () => {
  it("corrects a domain one letter off a provider", () => {
    expect(correctEmail("priya@gmail.con")).toBe("priya@gmail.com");
    expect(correctEmail("priya@gmal.com")).toBe("priya@gmail.com");
  });

  it("counts two swapped letters as one", () => {
    expect(correctEmail("priya@gmial.com")).toBe("priya@gmail.com");
  });

  it("corrects two letters off only for a provider whose name is six letters or more", () => {
    expect(correctEmail("priya@hotmal.co.u")).toBe("priya@hotmail.co.uk");
    expect(correctEmail("priya@outlok.con")).toBe("priya@outlook.com");
    expect(correctEmail("priya@gmal.con")).toBeNull();
  });

  it("leaves company domains two letters off a short provider alone", () => {
    for (const email of ["priya@acme.com", "priya@hey.com", "priya@msn.com", "priya@mac.com", "priya@skype.com", "priya@aws.com"]) {
      expect(correctEmail(email)).toBeNull();
    }
  });

  it("offers nothing for a provider on the list, or a domain far from all of them", () => {
    expect(correctEmail("priya@gmail.com")).toBeNull();
    expect(correctEmail("priya@hotmail.co.uk")).toBeNull();
    expect(correctEmail("priya@northwind.example")).toBeNull();
  });

  it("never changes the part before the @, and ignores capitals after it", () => {
    expect(correctEmail("Priya.Shah+Work@GMIAL.COM")).toBe("Priya.Shah+Work@gmail.com");
  });

  it("offers nothing while the domain is still the start of a provider", () => {
    expect(correctEmail("priya@hotmail.co")).toBeNull();
    expect(correctEmail("priya@gmail.c")).toBeNull();
  });

  it("offers nothing without an @", () => {
    expect(correctEmail("gmial.com")).toBeNull();
  });
});
