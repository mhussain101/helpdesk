import { getAuth } from "@/lib/auth";

// Better Auth's own endpoints (/api/auth/*). The pages use server actions; this is for the library.
async function handler(request: Request) {
  const auth = await getAuth();
  return auth.handler(request);
}

export { handler as GET, handler as POST };
