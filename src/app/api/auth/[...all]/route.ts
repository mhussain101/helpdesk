import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import { getStaffAuth } from "@/lib/auth";

// Better Auth's own endpoints (/api/auth/*), for the staff logins of the workspace at this subdomain (#215). There are
// none on the root site, nor at an unfinished sign-up's subdomain. The pages use server actions; this is for the library.
async function handler(request: Request) {
  const here = await staffWorkspaceHere();
  if (!here) return new Response("Not found", { status: 404 });
  return (await getStaffAuth(here)).handler(request);
}

export { handler as GET, handler as POST };
