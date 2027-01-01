// Who may do what (#312), and who the owner is (#461): one answer for each permission and role. What each one guards is tested where it is asked.
import { expect, it } from "vitest";
import { may, ownersAmong, type Permission } from "./permissions";

// Every permission: one that is missing here, or not on the list, doesn't compile.
const owners: Record<Permission, true> = { settings: true, "the workspace": true, "delete tickets": true, "the held list": true };

it.each(Object.keys(owners) as Permission[])("%s: the owner may, and nobody else", (permission) => {
  expect(may({ role: "owner" }, permission)).toBe(true);
  for (const role of ["admin", "agent", "Owner", ""]) expect(may({ role }, permission)).toBe(false);
});

it("says who the owner is", () => {
  const staff = ["admin", "owner", "agent", "Owner", "", "owner"].map((role, id) => ({ id, role }));
  expect(ownersAmong(staff).map(({ id }) => id)).toEqual([1, 5]);
});
