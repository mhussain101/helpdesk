// The web form's limit per IP (#145, baseline §1k): one internet address may send at most 10 requests a minute, to all
// the forms of one data region's workspaces together. The minute starts at its first. Only sends whose fields are all right
// count, and each of those does. Counted in that region's database (#219).
import { webFormSendByIp } from "@/db/schema";
import { ipLimit } from "@/lib/ip-limit";

const SENDS_PER_IP = 10;

/** Counts one send from this IP, and says whether it is within the limit. */
export const { count: countSend } = ipLimit(webFormSendByIp, { countColumn: "sends", atMost: SENDS_PER_IP, withinMs: 60_000 });
