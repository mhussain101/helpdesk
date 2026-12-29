// Which site a request is for (#78, baseline §1g). The landing page, sign-up, the holding page and the "enter your
// subdomain" page are on the root site (chatnow.help; localhost locally). Each workspace works at its own
// subdomain (acme.chatnow.help; acme.localhost:3000 locally). Vercel previews have no subdomain per workspace: there,
// and only there, the workspace chosen on the "enter your subdomain" page is kept in a cookie and opens on the
// preview's own address.

export type Site = { kind: "root" } | { kind: "workspace"; subdomain: string };

/** Where the app runs: its root address (BETTER_AUTH_URL or Vercel's), and whether this is a Vercel preview. */
export type Deployment = { rootUrl: string; preview: boolean };

/** This deployment, from the environment. The root address is BETTER_AUTH_URL, else Vercel's address for it. */
export function deployment(env: NodeJS.ProcessEnv = process.env): Deployment {
  let rootUrl = env.BETTER_AUTH_URL;
  if (!rootUrl) {
    const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : (env.VERCEL_BRANCH_URL ?? env.VERCEL_URL);
    rootUrl = host ? `https://${host}` : "http://localhost:3000";
  }
  return { rootUrl, preview: env.VERCEL_ENV === "preview" };
}

/** The domain workspace addresses sit under: the production address (chatnow.help), on previews too; localhost in dev. */
export function addressDomain(): string {
  return process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "localhost";
}

/**
 * The address the browser asked for. x-forwarded-host first: Vercel sets it, and Next keeps it when it renders the
 * page a server action redirects to through its own fetch to the server's address, where host is lost.
 */
export function requestHost(headers: Headers): string | null {
  return headers.get("x-forwarded-host") ?? headers.get("host");
}

export const PREVIEW_WORKSPACE_COOKIE = "helpdesk_preview_workspace";

/** The cookie by which a preview remembers this workspace. */
export const previewWorkspaceCookie = (subdomain: string) =>
  ({ name: PREVIEW_WORKSPACE_COOKIE, value: subdomain, httpOnly: true, sameSite: "lax", secure: true, path: "/" }) as const;

export function siteFor(input: Deployment & { host: string | null; previewWorkspace?: string }): Site {
  const root = new URL(input.rootUrl).hostname;
  const name = (input.host ?? "").split(":")[0].toLowerCase();
  if (name.endsWith(`.${root}`)) {
    const label = name.slice(0, -(root.length + 1));
    if (label && label !== "www" && !label.includes(".")) return { kind: "workspace", subdomain: label };
  }
  if (input.preview && input.previewWorkspace) return { kind: "workspace", subdomain: input.previewWorkspace };
  return { kind: "root" };
}

/** Where a workspace's pages are: https://acme.chatnow.help, http://acme.localhost:3000, or the preview's address. */
export function workspaceOrigin(subdomain: string, deployment: Deployment): string {
  const root = new URL(deployment.rootUrl);
  if (deployment.preview) return root.origin;
  return `${root.protocol}//${subdomain}.${root.host}`;
}
