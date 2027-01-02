// The open ticket (#84).
import { describe, expect, it } from "vitest";
import { getTicket } from "./open-ticket";
import { acme, bolt, cleanAcmeEachTest } from "@/test/acme";
import { AISHA_BEN_AND_BOLT, create } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

describe("the open ticket", () => {
  it("isn't found for another workspace's ticket ID, or something that isn't an ID", async () => {
    const { id } = await create(acme);
    expect(await getTicket(bolt, id)).toBeNull();
    expect(await getTicket(acme, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await getTicket(acme, "1")).toBeNull();
  });
});
