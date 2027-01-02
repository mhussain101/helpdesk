import { Notice } from "@/components/ui";

/** What says that a new request was sent (#522), on its own page, with its reference, or on My requests. */
export function RequestSent({ reference }: { reference?: number }) {
  return (
    <div className="mt-6 -mb-5 w-full max-w-115">
      <Notice tone="success" role="status">
        Request sent.
        {reference !== undefined && (
          <>
            {" "}
            Your reference is <strong>#{reference}</strong>.
          </>
        )}
      </Notice>
    </div>
  );
}
