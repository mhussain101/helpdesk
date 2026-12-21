// Help with the email field on sign-up and change email (D67, #46): the rest of a provider's domain in grey while
// it is typed, and "Did you mean gmail.com?" for a typo in a finished domain. Only ever the part after the @.

const providers = [
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "hotmail.co.uk",
  "live.com",
  "yahoo.com",
  "yahoo.co.uk",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "btinternet.com",
  "sky.com",
];

/**
 * The text to show in grey after what was typed, or null. From the third letter after the @, as far as every
 * provider starting that way agrees, but never into an ending two of them disagree on: "@hot" gives "mail",
 * not "mail.co" (hotmail.com or hotmail.co.uk).
 */
export function predictEmail(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  const typed = email.slice(at + 1).toLowerCase();
  if (typed.length < 3) return null;
  const matches = providers.filter((domain) => domain.startsWith(typed));
  if (matches.length === 0) return null;
  let agreed = matches.reduce(commonStart);
  if (matches.length > 1 && agreed.includes(".")) agreed = agreed.slice(0, agreed.indexOf("."));
  return agreed.length > typed.length ? agreed.slice(typed.length) : null;
}

function commonStart(a: string, b: string) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(0, i);
}

/**
 * The whole email with its domain corrected to the nearest provider, or null when it doesn't look like a typo.
 * One letter off, or two for a provider whose name is six letters or more (hotmail, outlook): two off a short name
 * catches real company domains (acme.com is two off me.com). A swap of two letters counts as one.
 * Nothing while the domain is still the start of a provider ("hotmail.co" on its way to hotmail.co.uk).
 */
export function correctEmail(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  const typed = email.slice(at + 1).toLowerCase();
  // A provider, or the start of one, is not a typo: predictEmail helps with the rest.
  if (providers.some((domain) => domain.startsWith(typed))) return null;
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const domain of providers) {
    const distance = lettersOff(typed, domain);
    const allowed = domain.indexOf(".") >= 6 ? 2 : 1;
    if (distance <= allowed && distance < bestDistance) [best, bestDistance] = [domain, distance];
  }
  return best ? `${email.slice(0, at)}@${best}` : null;
}

/** How many letters to add, remove, change or swap with the next one to turn a into b. */
function lettersOff(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
