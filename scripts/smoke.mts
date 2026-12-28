// The production smoke test: opens a few public pages of the live site and says whether each is right. It only ever sends
// GET requests and never signs in or submits a form, so it changes nothing. Run by .github/workflows/production-smoke.yml.
//
//   SMOKE_URL        the site, e.g. https://chatnow.help
//   SMOKE_COMMIT     wait until this commit is live, then test (left out: test whatever is live)
//   SMOKE_WORKSPACE  a workspace's subdomain, whose public pages are opened too
//   SMOKE_WAIT_SECONDS, SMOKE_RETRY_SECONDS  for its own tests
//
// Prints a Markdown list of what it found. Exits with 1 if anything was wrong.
import { pathToFileURL } from "node:url";

/** A page to open, and words it must show. `source` is the file they come from: smoke.test.mts fails if they change there. */
export type Page = { path: string; shows: string; source: string };

export const ROOT_PAGES: Page[] = [
  { path: "/", shows: "One shared inbox for every email", source: "src/app/page.tsx" },
  { path: "/sign-in", shows: "Forgot your subdomain?", source: "src/app/sign-in/subdomain-form.tsx" },
  { path: "/sign-up", shows: "set up your helpdesk", source: "src/app/sign-up/page.tsx" },
];
export const WORKSPACE_PAGES: Page[] = [
  { path: "/", shows: "How can we help?", source: "src/app/page.tsx" },
  { path: "/contact", shows: "Send request", source: "src/app/contact/contact-form.tsx" },
  { path: "/sign-in", shows: "Forgot password?", source: "src/app/sign-in/sign-in-form.tsx" },
];

const sleep = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
type Fetch = (url: string, options: RequestInit) => Promise<Response>;
const reader = (fetch: Fetch) => (url: string) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "helpdesk-smoke-test" } });

type Get = ReturnType<typeof reader>;

/** Null when it is right, else what is wrong. */
type Check = () => Promise<string | null>;

async function openPage(get: Get, url: string, shows: string): Promise<string | null> {
  const response = await get(url);
  if (response.status !== 200) return `answered ${response.status}`;
  const html = await response.text();
  if (!html.includes(shows)) return `opened, but without "${shows.trim()}"`;
  // One stylesheet and one script: a page whose files are missing opens, but doesn't work.
  for (const kind of ["css", "js"]) {
    const file = html.match(new RegExp(`/_next/static/[^"'\\\\ ]+\\.${kind}[^"'\\\\ ]*`))?.[0];
    if (!file) return `names no .${kind} file`;
    const { status } = await get(new URL(file.replaceAll("&amp;", "&"), url).href);
    if (status !== 200) return `its file ${file} answered ${status}`;
  }
  return null;
}

async function liveStatus(get: Get, url: string): Promise<{ code: number; commit: string | null; failed: string[] }> {
  const response = await get(new URL("/api/status", url).href);
  const body = await response.json().catch(() => ({}));
  return { code: response.status, commit: body.commit ?? null, failed: body.failed ?? [] };
}

/** Three tries, so that one lost connection isn't an outage. */
async function tried(check: Check, retrySeconds: number): Promise<string | null> {
  let wrong: string | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(retrySeconds);
    wrong = await check().catch((error: Error) => `didn't answer (${error.message})`);
    if (wrong === null) return null;
  }
  return wrong;
}

export async function smoke(input: { url: string; commit?: string; workspace?: string; waitSeconds?: number; retrySeconds?: number; fetch?: Fetch }) {
  const { url, commit, workspace, waitSeconds = 900, retrySeconds = 10 } = input;
  const get = reader(input.fetch ?? fetch);
  const lines: string[] = [];
  let ok = true;
  const note = (name: string, wrong: string | null) => {
    if (wrong) ok = false;
    lines.push(`- ${wrong ? "❌" : "✅"} ${name}${wrong ? `: ${wrong}` : ""}`);
  };

  if (commit) {
    const until = Date.now() + waitSeconds * 1000;
    let live = await liveStatus(get, url).catch(() => null);
    while (live?.commit !== commit && Date.now() < until) {
      await sleep(retrySeconds);
      live = await liveStatus(get, url).catch(() => null);
    }
    const isLive = live?.commit === commit;
    note(`Version ${commit.slice(0, 7)} is live`, isLive ? null : `not after ${Math.round(waitSeconds / 60)} minutes. Live now: ${live?.commit?.slice(0, 7) ?? "unknown"}`);
  }

  note(
    "Databases answer",
    await tried(async () => {
      const { code, failed } = await liveStatus(get, url);
      return code === 200 ? null : failed.length > 0 ? `no answer from ${failed.join(", ")}` : `/api/status answered ${code}`;
    }, retrySeconds),
  );

  const sites = [{ site: url, pages: ROOT_PAGES }];
  if (workspace) {
    const own = new URL(url);
    own.hostname = `${workspace}.${own.hostname}`;
    sites.push({ site: own.href, pages: WORKSPACE_PAGES });
  }
  for (const { site, pages } of sites) {
    for (const { path, shows } of pages) {
      const page = new URL(path, site).href;
      note(page, await tried(() => openPage(get, page, shows), retrySeconds));
    }
  }
  return { ok, report: lines.join("\n") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SMOKE_URL, SMOKE_COMMIT, SMOKE_WORKSPACE, SMOKE_WAIT_SECONDS, SMOKE_RETRY_SECONDS } = process.env;
  if (!SMOKE_URL) throw new Error("SMOKE_URL is not set.");
  const seconds = (value?: string) => (value ? Number(value) : undefined);
  const { ok, report } = await smoke({
    url: SMOKE_URL,
    commit: SMOKE_COMMIT || undefined,
    workspace: SMOKE_WORKSPACE || undefined,
    waitSeconds: seconds(SMOKE_WAIT_SECONDS),
    retrySeconds: seconds(SMOKE_RETRY_SECONDS),
  });
  console.log(report);
  process.exitCode = ok ? 0 : 1;
}
