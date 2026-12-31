// npm run test-scripts:sync [-- --dry-run]
// Writes the "Helpdesk — test scripts & results" Google Sheet from docs/test-scripts/: the whole Scripts tab, the
// generated columns of the Features tab (see sheet-sync.mts), and each area's cases in its "Run – <nn> …" tab, but never
// the owner's results there (see run-tabs.mts). Touches no other tab.
// CI runs it on every merge to main (.github/workflows/sync-test-sheet.yml).
//
// Needs GOOGLE_SERVICE_ACCOUNT_JSON: a Google Cloud service account's JSON key, the account shared on the sheet as
// Editor. Talks to Google with fetch and a JWT signed by node:crypto, so it needs no Google library.
import { createSign } from "node:crypto";
import { readTestScripts } from "./files.mts";
import { caseIds, originOf } from "./git.mts";
import { areaOfTab, planRunTabs } from "./run-tabs.mts";
import { planSheetSync, type ValueRange } from "./sheet-sync.mts";
import { toSheetRows } from "./test-scripts.mts";

const sheetId = process.env.TEST_SHEET_ID || "1Za-eDXhuwm02oghfJMzKMmDlW62F6yDaNFHctKKK7po";
const dryRun = process.argv.includes("--dry-run");
const tabs = ["Scripts", "Features"];

const scripts = readTestScripts();
const origins = new Map(caseIds(scripts).map((id) => [id, originOf(id)]));
const scriptRows = toSheetRows(scripts, Object.fromEntries([...origins].map(([id, o]) => [id, o.pr])));
const mergedOn = Object.fromEntries([...origins.values()].filter((o) => o.pr).map((o) => [o.pr, o.mergedOn]));

const token = await accessToken();
const api = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`;

const [current, grid] = await Promise.all([
  google<{ valueRanges: { values?: string[][] }[] }>(`${api}/values:batchGet?ranges=Scripts!A:M&ranges=Features!A:K`),
  google<{ sheets: { properties: { sheetId: number; title: string; gridProperties: { rowCount: number } } }[] }>(
    `${api}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`,
  ),
]);
const [scriptsNow, featuresNow] = current.valueRanges.map((r) => r.values ?? []);
const plan = planSheetSync({ scriptRows, mergedOn, scripts: scriptsNow, features: featuresNow });
const runTabs = grid.sheets.map((s) => s.properties).filter((p) => areaOfTab(p.title));
const runRanges = runTabs.map((p) => `ranges=${encodeURIComponent(`'${p.title.replaceAll("'", "''")}'!A:O`)}`);
const runNow = runTabs.length
  ? await google<{ valueRanges: { values?: string[][] }[] }>(`${api}/values:batchGet?${runRanges.join("&")}`)
  : { valueRanges: [] };
const runPlan = planRunTabs(
  scripts,
  runTabs.map((p, i) => ({ sheetId: p.sheetId, title: p.title, rows: runNow.valueRanges[i].values ?? [] })),
);

for (const range of [...plan.updates.map((u) => u.range), ...plan.clear]) {
  if (!tabs.includes(range.split("!")[0])) throw new Error(`Refusing to write ${range}: only ${tabs.join(" and ")}.`);
}
const featureCells = plan.updates.filter((u) => u.range.startsWith("Features!"));
console.log(`Scripts: ${scriptRows.length - 1} cases${plan.clear.length ? `, clearing ${plan.clear.join(", ")}` : ""}.`);
console.log(
  featureCells.length
    ? `Features: ${featureCells.map((u) => `${u.range.slice("Features!".length)} = ${u.values[0].join(" | ")}`).join("\n  ")}`
    : "Features: up to date.",
);
console.log(runPlan.log.length ? runPlan.log.join("\n") : "Run tabs: up to date.");
if (dryRun) {
  console.log("Dry run: nothing written.");
  process.exit(0);
}

// The values API won't write past a tab's last row, so add rows first where the export outgrew a tab.
const addRows = grid.sheets.flatMap(({ properties: p }) => {
  if (!tabs.includes(p.title)) return [];
  const needed = Math.max(...plan.updates.filter((u) => u.range.startsWith(`${p.title}!`)).map(lastRow), 0);
  return needed > p.gridProperties.rowCount
    ? [{ appendDimension: { sheetId: p.sheetId, dimension: "ROWS", length: needed - p.gridProperties.rowCount } }]
    : [];
});
if (addRows.length) await google(`${api}:batchUpdate`, { requests: addRows });
if (plan.clear.length) await google(`${api}/values:batchClear`, { ranges: plan.clear });
await google(`${api}/values:batchUpdate`, { valueInputOption: "RAW", data: plan.updates });
if (runPlan.requests.length) await google(`${api}:batchUpdate`, { requests: runPlan.requests });
console.log("Sheet updated.");

/** The last row a range such as "Scripts!A1:M25" or "Features!G3" covers. */
function lastRow({ range }: ValueRange): number {
  return Number(range.match(/(\d+)$/)?.[1] ?? 0);
}

async function google<T = unknown>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const hint =
      response.status === 403 || response.status === 404
        ? " Is the sheet shared with the service account's email as Editor, and the Sheets API enabled?"
        : "";
    throw new Error(`Google Sheets API ${response.status} for ${url.split("?")[0]}: ${await response.text()}${hint}`);
  }
  return (await response.json()) as T;
}

/** An OAuth access token for the service account (the JWT bearer flow), valid for an hour. */
async function accessToken(): Promise<string> {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!json) {
    throw new Error("Set GOOGLE_SERVICE_ACCOUNT_JSON to the service account's JSON key (a GitHub Actions secret in CI).");
  }
  const key = JSON.parse(json) as { client_email: string; private_key: string; token_uri?: string };
  const tokenUri = key.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const response = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!response.ok) throw new Error(`Google sign-in as ${key.client_email} failed: ${response.status} ${await response.text()}`);
  return ((await response.json()) as { access_token: string }).access_token;
}
