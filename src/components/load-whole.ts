/**
 * Loads a page whole once a form has signed this browser in (decision 120). Next keeps the pages this tab had open, hidden, and one that
 * was sent to "Sign in" because the session had ended would send the person there again as soon as it is shown (#420). Resolves when this
 * page is left, so that the form's button stays busy until then.
 */
export async function loadWhole(path: string): Promise<void> {
  const left = new Promise((resolve) => window.addEventListener("pagehide", resolve, { once: true }));
  window.location.assign(path);
  await left;
}
