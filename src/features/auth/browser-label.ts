// The browser named on "Your recent sign-ins" (#43, baseline §1b): "Chrome on macOS", or "Unknown browser" when it
// isn't recognised. Hand-written on purpose (no dependency): only the common browsers and systems.

// Order matters: Edge, Opera and Samsung Internet also say "Chrome", Chrome also says "Safari".
const BROWSERS: [name: string, pattern: RegExp][] = [
  ["Edge", /\bEdg(e|A|iOS)?\//],
  ["Opera", /\bOPR\/|\bOPiOS\//],
  ["Samsung Internet", /\bSamsungBrowser\//],
  ["Firefox", /\bFirefox\/|\bFxiOS\//],
  ["Chrome", /Chrome\/|\bCriOS\//],
  ["Safari", /\bVersion\/[\d.]+.*\bSafari\//],
];

// iOS before macOS (iPhones say "like Mac OS X"); Android and ChromeOS before Linux.
const SYSTEMS: [name: string, pattern: RegExp][] = [
  ["iOS", /\b(iPhone|iPad|iPod)\b/],
  ["Android", /\bAndroid\b/],
  ["ChromeOS", /\bCrOS\b/],
  ["Windows", /\bWindows\b/],
  ["macOS", /\bMacintosh\b|\bMac OS X\b/],
  ["Linux", /\bLinux\b/],
];

const find = (list: [string, RegExp][], userAgent: string) => list.find(([, pattern]) => pattern.test(userAgent))?.[0];

export function browserLabel(userAgent: string | null | undefined): string {
  const browser = userAgent ? find(BROWSERS, userAgent) : undefined;
  if (!browser) return "Unknown browser";
  const system = find(SYSTEMS, userAgent!);
  return system ? `${browser} on ${system}` : browser;
}
