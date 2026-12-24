import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersScreen } from "../customers-screen";

export const metadata: Metadata = { title: "Customers · ChatNow" };

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

// A customer's page (#82), beside the Customers list. An ID this workspace hasn't got shows the not-found page.
export default function CustomerPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading this customer…</p>}>
      <Customer params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Customer({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ id }, { page, q }] = await Promise.all([params, searchParams]);
  return <CustomersScreen id={id} page={typeof page === "string" ? page : undefined} q={typeof q === "string" ? q : undefined} />;
}
