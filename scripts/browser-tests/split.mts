// Shares the Playwright tests out between CI's machines so that they finish at about the same time. Playwright's own --shard
// goes by the number of tests, and ours take from under 1 second to over 3 minutes (docs/adr/0011-ci-in-parallel.md).

// A test goes by its file and titles, "sign-in.spec.ts › the title", as in a Playwright test list. Never by its line: Playwright can
// get that wrong when it lists the tests, and skips a line with no test on it without a word.

/** Whole seconds, by test. */
export type Times = Record<string, number>;

/**
 * The tests for one machine (`machine` counts from 1). The longest go first, each to the machine with the least to do. Every
 * machine works this out for itself, so the answer depends only on the tests and the times.
 */
export function share(tests: string[], times: Times, machine: number, machines: number) {
  const known = tests.flatMap((test) => times[test] ?? []);
  const average = known.length > 0 ? known.reduce((sum, time) => sum + time, 0) / known.length : 1;
  const timed = tests.map((test) => ({ test, seconds: times[test] ?? average }));
  timed.sort((a, b) => b.seconds - a.seconds || (a.test < b.test ? -1 : 1));

  const shares = Array.from({ length: machines }, () => ({ tests: [] as string[], seconds: 0 }));
  for (const { test, seconds } of timed) {
    const least = shares.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    least.tests.push(test);
    least.seconds += seconds;
  }
  return { ...shares[machine - 1], untimed: tests.length - known.length };
}

type Suite = { title: string; specs?: { title: string }[]; suites?: Suite[] };

/** The tests in what `playwright test --list --reporter=json` prints. */
export function listedTests({ suites }: { suites: Suite[] }): string[] {
  const inside = (suite: Suite, path: string[]): string[] => [
    ...(suite.specs ?? []).map(({ title }) => [...path, title].join(" › ")),
    ...(suite.suites ?? []).flatMap((group) => inside(group, [...path, group.title])),
  ];
  return suites.flatMap((file) => inside(file, [file.title]));
}

/** How long each test that passed took, from the logs of CI's browser test jobs. */
export function timesFrom(logs: string): Times {
  const seconds = { ms: 0.001, s: 1, m: 60 };
  const passed = /✓ +\d+ \[[^\]]+\] › e2e\/(\S+?):\d+:\d+ › (.*?)(?: @TC-[\d-]+)*(?: \(retry #\d+\))? \(([\d.]+)(ms|s|m)\)$/gm;
  return Object.fromEntries(
    [...logs.replace(/\u001b\[[\d;]*m/g, "").matchAll(passed)].map(([, file, title, time, unit]) => [
      `${file} › ${title}`,
      Math.max(1, Math.round(Number(time) * seconds[unit as keyof typeof seconds])),
    ]),
  );
}
