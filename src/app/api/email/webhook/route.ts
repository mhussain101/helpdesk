import { receiveNow } from "@/features/receiving/receive-now";
import { readWebhook } from "@/lib/mail-service";

// Where the mail service hands us each email sent to a built-in address (#148). Refuses a call it didn't sign. Any
// answer but a 2xx makes it call again later, for hours: so an email we drop is a 200, and one we couldn't fetch or
// save is a 500.
export async function POST(request: Request) {
  try {
    const call = await readWebhook(request);
    if (call.state === "refused") return new Response("Unauthorized", { status: 401 });
    if (call.state === "received") await receiveNow(call.email);
    return new Response("OK");
  } catch (error) {
    console.error("An email that came in wasn't received; the mail service will try again:", String(error));
    return new Response("Failed", { status: 500 });
  }
}
