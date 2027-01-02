"use client";
// The search box and the status menu of a customer's My requests (#520, docs/DESIGN.md "The portal"). Either can be used before the page has
// answered the other, so both start from what was last asked for, and not from the address, which shows it only once the page has come.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { REQUEST_STATUS_LABELS } from "@/features/portal/request-status";
import { AT_A_TIME, REQUEST_STATUSES, requestsHref, type RequestsView } from "@/features/portal/requests-view";
import { ListMenu } from "./list-menu";
import { SearchBox } from "./search-box";

const CHOICES: RequestsView["status"][] = [null, ...REQUEST_STATUSES];
const nameOf = (status: RequestsView["status"]) => (status ? REQUEST_STATUS_LABELS[status] : "All");

/** view: what the page shows. Each change starts at the first 20 again. */
export function RequestFilters({ view }: { view: RequestsView }) {
  const router = useRouter();
  const asked = useRef(view);
  useEffect(() => {
    asked.current = view;
  }, [view]);

  const ask = (change: Partial<RequestsView>, how: "push" | "replace" = "push") => {
    asked.current = { ...asked.current, ...change, show: AT_A_TIME };
    router[how](requestsHref(asked.current), { scroll: false });
  };

  return (
    <div className="mt-6 flex w-full max-w-115 flex-col gap-3 md:mt-7">
      <SearchBox by="customer" value={view.q} onSearch={(q, how) => ask({ q }, how)} />
      <ListMenu
        label="Status"
        size="page"
        current={nameOf(view.status)}
        items={CHOICES.map((status) => ({
          label: nameOf(status),
          href: requestsHref({ ...view, status, show: AT_A_TIME }),
          chosen: status === view.status,
        }))}
        onChoose={(index) => ask({ status: CHOICES[index] })}
      />
    </div>
  );
}
