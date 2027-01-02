// A workspace's staff by name.
import { describe, expect, it } from "vitest";
import { cleanAcmeEachTest, staff } from "@/test/acme";
import { AISHA_BEN_AND_BOLT } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

describe("the workspace's staff", () => {
  it("are its members, by name, and no one from another workspace", async () => {
    expect(staff).toEqual([
      { id: "u-aisha", name: "Aisha Khan" },
      { id: "u-ben", name: "Ben Ode" },
    ]);
  });
});
