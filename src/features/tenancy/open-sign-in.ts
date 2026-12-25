import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { deployment, previewWorkspaceCookie, workspaceOrigin } from "./site";

/** From a server action: on to a subdomain's own sign-in page, with these values in its address. */
export async function openSignIn(subdomain: string, values: Record<string, string> = {}): Promise<never> {
  const query = new URLSearchParams(values).toString();
  const signIn = `/sign-in${query && `?${query}`}`;
  const here = deployment();
  // A preview has no subdomains: it remembers the choice, and the workspace opens on the preview's own address.
  if (here.preview) {
    (await cookies()).set(previewWorkspaceCookie(subdomain));
    redirect(signIn);
  }
  redirect(`${workspaceOrigin(subdomain, here)}${signIn}`);
}
