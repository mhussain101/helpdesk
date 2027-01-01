// The bot check of the web form (#145, WEB-01, baseline §1k) and of a customer's sign-up (#479): Cloudflare Turnstile, behind this one small adapter. The page
// shows a box (botCheckBox), which gives a token once ticked; the server then checks that token (createBotCheck).
// Cloudflare's box is for the live site, where its two keys are set. Everywhere else a stand-in box is shown, so no test
// and no preview calls Cloudflare. The live site without its keys lets nothing through (owner, 25 Dec 2026).

/** The stand-in box's token, once ticked. */
export const STAND_IN_PASS = "stand-in-ticked";
/** What the form sends in place of a token when Cloudflare's box couldn't be shown. */
export const BOX_UNREACHABLE = "box-unreachable";

/** What a form says when the check refused, and when it couldn't be made. */
export const NOT_TICKED = "Tick the box to show you're not a robot";
export const NOT_CHECKED = "We couldn't check you're not a robot. Try again in a moment.";

/** The box the form shows; none: the live site without its keys. */
export type BotCheckKind = { kind: "turnstile"; siteKey: string } | { kind: "stand-in" } | { kind: "none" };

/** refused: the box wasn't ticked, or its token is old, used or made up. unreachable: it couldn't be checked. */
export type BotCheckResult = "passed" | "refused" | "unreachable";
export type BotCheck = (token: string, ip: string | null) => Promise<BotCheckResult>;

type Env = Record<string, string | undefined>;

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5_000;
/** Cloudflare's own limit. */
const MAX_TOKEN_LENGTH = 2048;
/** Cloudflare's codes for a problem with the token itself; any other is ours or Cloudflare's. */
const TOKEN_ERRORS = ["missing-input-response", "invalid-input-response", "timeout-or-duplicate"];

/** Which box the form shows. */
export function botCheckBox(env: Env = process.env): BotCheckKind {
  if (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY) return { kind: "turnstile", siteKey: env.TURNSTILE_SITE_KEY };
  return env.VERCEL_ENV === "production" ? { kind: "none" } : { kind: "stand-in" };
}

/** The server's check of a box's token. Never throws. */
export function createBotCheck(env: Env = process.env, doFetch: typeof fetch = fetch): BotCheck {
  const box = botCheckBox(env);
  return async (token, ip) => {
    if (box.kind === "none") {
      console.error("Web form request refused: TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must both be set. Add them in Vercel > Settings > Environment Variables.");
      return "unreachable";
    }
    if (token === BOX_UNREACHABLE) return "unreachable";
    if (box.kind === "stand-in") return token === STAND_IN_PASS ? "passed" : "refused";
    if (token.length > MAX_TOKEN_LENGTH) return "refused";
    try {
      const response = await doFetch(VERIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip ?? undefined }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const answer = (await response.json()) as { success?: boolean; "error-codes"?: string[] };
      if (answer.success === true) return "passed";
      const codes = answer["error-codes"] ?? [];
      if (codes.length > 0 && codes.every((code) => TOKEN_ERRORS.includes(code))) return "refused";
      console.error("Bot check not made. Cloudflare answered:", response.status, codes.join(", "));
    } catch (error) {
      console.error("Bot check not made. Cloudflare can't be reached:", String(error));
    }
    return "unreachable";
  };
}
