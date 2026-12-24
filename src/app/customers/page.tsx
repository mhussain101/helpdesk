import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersScreen } from "./customers-screen";

export const metadata: Metadata = { title: "Customers · ChatNow" };

type Search = Promise<Record<string, string | string[] | undefined>>;

// The Customers list (#82), with no customer open.
export default function CustomersPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your customers…</p>}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({ searchParams }: { searchParams: Search }) {
  const { page, q } = await searchParams;
  return <CustomersScreen page={typeof page === "string" ? page : undefined} q={typeof q === "string" ? q : undefined} />;
}
