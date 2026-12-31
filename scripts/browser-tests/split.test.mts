// Sharing the Playwright tests out between CI's machines by how long each takes (docs/adr/0011-ci-in-parallel.md).
import { describe, expect, it } from "vitest";
import { listedTests, share, timesFrom } from "./split.mts";

const machines = (tests: string[], times: Record<string, number>, count: number) =>
  Array.from({ length: count }, (_, i) => share(tests, times, i + 1, count));

describe("sharing tests out", () => {
  it("gives the long ones a machine each, and puts the short ones together", () => {
    const shares = machines(["long", "a", "b", "c", "middling"], { long: 200, middling: 70, a: 20, b: 20, c: 20 }, 3);
    expect(shares.map((one) => one.tests)).toEqual([["long"], ["middling"], ["a", "b", "c"]]);
    expect(shares.map((one) => one.seconds)).toEqual([200, 70, 60]);
  });

  it.each([1, 3, 8, 12, 40])("runs every test once, on %i machines", (count) => {
    const tests = Array.from({ length: 30 }, (_, i) => `test ${i}`);
    const times = Object.fromEntries(tests.slice(5).map((name, i) => [name, (i * 7) % 11]));
    const shared = machines(tests, times, count).flatMap((one) => one.tests);
    expect(shared.sort()).toEqual([...tests].sort());
  });

  it("is the same whichever order the tests are listed in, as each machine works it out for itself", () => {
    const tests = Array.from({ length: 20 }, (_, i) => `test ${i}`);
    const shares = (list: string[]) => machines(list, {}, 4).map((one) => one.tests);
    expect(shares([...tests].reverse())).toEqual(shares(tests));
  });

  it("counts a test with no saved time as an average one, and says how many there are", () => {
    const { seconds, untimed } = share(["old", "older", "new"], { old: 10, older: 30, gone: 500 }, 1, 1);
    expect(seconds).toBe(60);
    expect(untimed).toBe(1);
  });
});

it("reads the tests from Playwright's list, in groups too", () => {
  const list = {
    suites: [{ title: "sign-in.spec.ts", specs: [{ title: "signs in" }], suites: [{ title: "locked out", specs: [{ title: "waits" }] }] }],
  };
  expect(listedTests(list)).toEqual(["sign-in.spec.ts › signs in", "sign-in.spec.ts › locked out › waits"]);
});

it("reads how long each test took from the logs of a run, by the name it has in the list", () => {
  const log = [
    "2026-12-31T02:22:14.8369386Z Running 21 tests using 1 worker",
    "2026-12-31T02:22:15.9494327Z   \u001b[32m✓\u001b[39m   1 [chromium] › e2e/sign-in.spec.ts:228:1 › asks which helpdesk @TC-510 (717ms)",
    "2026-12-31T02:22:30.4690158Z   ✓   2 [chromium] › e2e/sign-in.spec.ts:237:1 › a (short) one @TC-507 @TC-10-02 (14.5s)",
    "2026-12-31T02:23:30.4690158Z   ✘   3 [chromium] › e2e/sign-in.spec.ts:300:1 › locked out › waits @TC-511 (30.0s)",
    "2026-12-31T02:25:30.4690158Z   ✓   4 [chromium] › e2e/sign-in.spec.ts:300:1 › locked out › waits @TC-511 (retry #1) (3.4m)",
  ].join("\n");
  expect(timesFrom(log)).toEqual({
    "sign-in.spec.ts › asks which helpdesk": 1,
    "sign-in.spec.ts › a (short) one": 15,
    "sign-in.spec.ts › locked out › waits": 204,
  });
});
