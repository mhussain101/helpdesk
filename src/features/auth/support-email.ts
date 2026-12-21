/**
 * The address the holding page offers for help: "Need help? Email support@chatnow.help" (D82).
 * From SUPPORT_EMAIL, so a new mailbox needs only a Vercel setting.
 */
export function supportEmail(env: Record<string, string | undefined> = process.env): string {
  return env.SUPPORT_EMAIL?.trim() || "support@chatnow.help";
}
