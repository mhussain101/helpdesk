import { getRegionDb } from "@/db/client";
import { recordSignUpBounce } from "@/features/auth/bounced-email";
import { receiveBounceNow, receiveDeliveryNow, receiveNow, receiveStaffBounceNow } from "@/features/receiving/receive-now";
import { readWebhook } from "@/lib/mail-service";

// Where the mail service hands us each email sent to a built-in address (#148), and tells us of each email of ours that
// couldn't be delivered (#151) or was (#250). Refuses a call it didn't sign. Any
// answer but a 2xx makes it call again later, for hours: so an email we drop is a 200, and one we couldn't fetch or
// save, or news of one of ours that came too early, is a 500.
export async function POST(request: Request) {
  try {
    const call = await readWebhook(request);
    if (call.state === "refused") return new Response("Unauthorized", { status: 401 });
    if (call.state === "received") await receiveNow(call.email);
    if (call.state === "undelivered") {
      // One that wasn't to a customer may be to staff (#287), or a sign-up's (#274).
      const known = (await receiveBounceNow(call.email)) ?? (await receiveStaffBounceNow(call.email));
      if (!known) await recordSignUpBounce(getRegionDb, call.email);
    }
    if (call.state === "undelivered-now") await recordSignUpBounce(getRegionDb, call.email);
    if (call.state === "delivered") await receiveDeliveryNow(call.email);
    return new Response("OK");
  } catch (error) {
    console.error("An email that came in, or news of one of ours, wasn't received; the mail service will try again:", String(error));
    return new Response("Failed", { status: 500 });
  }
}
