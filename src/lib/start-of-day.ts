/**
 * When a daily limit's day began: at midnight UTC, not the workspace's, so that a change of timezone in Settings can't start
 * the count again, and the same day as the mail service's own daily quota (owner, 25 Dec 2026).
 */
export function startOfDay(now: Date): Date {
  const midnight = new Date(now);
  midnight.setUTCHours(0, 0, 0, 0);
  return midnight;
}
