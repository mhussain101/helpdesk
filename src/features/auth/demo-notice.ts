/**
 * Whether the sign-up page warns "Demo environment, do not enter real customer data" (PRIV-03).
 * On unless DEMO_NOTICE says off ("off", "false", "0" or "no"), so go-live needs only a Vercel setting.
 */
export function demoNoticeOn(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.DEMO_NOTICE?.trim().toLowerCase();
  return !(value === "off" || value === "false" || value === "0" || value === "no");
}
