import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { getRegionDb } from "@/db/client";
import { HELD_REASON_LABELS } from "@/features/held-messages/held-messages";
import { handleNow, liveDatabases } from "@/features/receiving/receive-now";
import { bouncedReply, bouncedSignUps, deliveredReply, forwardedTest, googleSendsCode, lastEmailOf } from "@/features/receiving/test-notices";
import { builtInAddress } from "@/features/customer-email/built-in-address";
import type { Refusal } from "@/features/customer-email/customer-email";
import { escapeHtml } from "@/lib/email-body";
import { automaticKind } from "@/lib/automatic-mail";
import { parseSender } from "@/lib/email-address";
import type { Verdict } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";

// The test page (#148): stands in for the mail service, which calls neither a laptop nor an ordinary preview. Its forms send an email in, deliver a
// reply (#250), bounce one (#151) or a sign-up email (#274), forward a support address's test email in (#203), as the business's
// own email provider would, send Google's code to confirm forwarding (#204), and say whether a business's own domain is verified (#205). Locally and on previews only: "not found" on the
// live site. It is a tool for us, not a screen of the product, so it is one plain page of HTML.
//
// The rule (#313): it says what the mail service would say, the way the service says it. Each form builds the WebhookCall that the
// webhook would read (src/features/receiving/test-notices.ts looks up what goes in it) and gives it to handleNow, as the webhook
// does. So for a new thing the service can say, teach WebhookCall (src/lib/mail-service.ts) and its handler
// (src/features/receiving/handle-call.ts) about it, then add a form here that builds that call. Never give a feature a function for
// this page that does the handler's work another way: a preview could then pass where the live site fails.

/** Off unless this is surely not the live site. */
const isOn = (env = process.env) => !env.VERCEL || env.VERCEL_ENV === "preview";
const notFound = () => new Response("Not found", { status: 404 });

type Fields = { from: string; to: string; cc: string; subject: string; message: string; messageId: string; inReplyTo: string; kind: string };

/** The other forms': a workspace's address, the ticket whose last reply is delivered, or bounces, and who it bounces for (#192), or the support address whose test is forwarded (#203), or that Google is to forward (#204), or the own domain that is verified or not (#205). */
type OutcomeFields = { deliverAddress: string; deliverTicket: string; bounceAddress: string; bounceTicket: string; bounceFor: string; signUpEmail: string; forwardAddress: string; forwardFrom: string; googleAddress: string; googleFrom: string; ownDomain: string };

/** Why a new ticket's customer gets no receipt. A suspended one's email is held, so it makes no ticket. */
const NO_RECEIPT: Record<Refusal, string> = {
  limit: "No receipt: today's limit is used up.",
  sample: "No receipt: the sample customer is never emailed.",
  suspended: "No receipt: its customer is suspended.",
  nothing: "No receipt.",
};

/** The kinds of email it can send (#150), each with what marks a real one: a header, or the mail service's verdict (#189). */
const KINDS: { value: string; label: string; headers?: Record<string, string>; verdict?: Verdict }[] = [
  { value: "", label: "Ordinary email" },
  { value: "virus", label: HELD_REASON_LABELS.virus, verdict: "virus" },
  { value: "spam", label: HELD_REASON_LABELS.spam, verdict: "spam" },
  { value: "automatic_reply", label: HELD_REASON_LABELS.automatic_reply, headers: { "Auto-Submitted": "auto-replied" } },
  { value: "delivery_failure", label: HELD_REASON_LABELS.delivery_failure, headers: { "Content-Type": "multipart/report; report-type=delivery-status" } },
];

export async function GET() {
  // Per request, never at build time: each email has its own Message-ID.
  await connection();
  if (!isOn()) return notFound();
  return page(newEmail());
}

/** What the forms start with, and their help names. */
const exampleAddress = () => builtInAddress({ slug: "acme", region: REGIONS[0].code });

const noOutcome = (): OutcomeFields => ({ deliverAddress: exampleAddress(), deliverTicket: "", bounceAddress: exampleAddress(), bounceTicket: "", bounceFor: "", signUpEmail: "", forwardAddress: exampleAddress(), forwardFrom: "", googleAddress: exampleAddress(), googleFrom: "", ownDomain: "" });

const newEmail = (): Fields => ({
  from: "Tom Baker <tom@example.com>",
  to: exampleAddress(),
  cc: "",
  subject: "Where is my parcel",
  message: "It was due on Monday.",
  messageId: `<${randomUUID()}@example.com>`,
  inReplyTo: "",
  kind: "",
});

const isTicketNumber = (text: string) => /^\d{1,9}$/.test(text);

async function deliver(form: FormData): Promise<Response> {
  const [address, number] = ["deliverAddress", "deliverTicket"].map((name) => String(form.get(name) ?? "").trim());
  const call = isTicketNumber(number) ? await deliveredReply(await liveDatabases(), address, Number(number)) : null;
  const delivered = call && (await handleNow(call)).delivered;
  const outcome = delivered
    ? `The last reply on ticket #${number} in ${delivered.workspace.name} was delivered to ${delivered.to}.`
    : "Nothing delivered: that workspace has no such ticket, or no reply on it was emailed.";
  return page(newEmail(), [outcome], { ...noOutcome(), deliverAddress: address, deliverTicket: number });
}

async function bounce(form: FormData): Promise<Response> {
  const [address, number, failed] = ["bounceAddress", "bounceTicket", "bounceFor"].map((name) => String(form.get(name) ?? "").trim());
  const call = isTicketNumber(number) ? await bouncedReply(await liveDatabases(), address, Number(number), failed.toLowerCase()) : null;
  const bounced = call && (await handleNow(call)).bounced;
  const outcome = !bounced
    ? `Nothing bounced: that workspace has no such ticket, or no reply on it was emailed${failed && " to that address"}.`
    : bounced.again
      ? `The last reply on ticket #${number} in ${bounced.workspace.name} had already bounced. ${failed ? `Now ${failed} is among those it couldn't be delivered to; nothing else changed.` : "Nothing changed."}`
      : `The last reply on ticket #${number} in ${bounced.workspace.name} couldn't be delivered to ${bounced.failed.join(", ")}.`;
  return page(newEmail(), [outcome], { ...noOutcome(), bounceAddress: address, bounceTicket: number, bounceFor: failed });
}

async function bounceSignUp(form: FormData): Promise<Response> {
  const email = String(form.get("signUpEmail") ?? "").trim();
  let anyBounced = false;
  for (const call of await bouncedSignUps(getRegionDb, email)) {
    const { signUpBounced } = await handleNow(call);
    anyBounced ||= signUpBounced;
  }
  const outcome = anyBounced ? `The sign-up email to ${email} couldn't be delivered.` : "Nothing bounced: no sign-up waits on an email to that address.";
  return page(newEmail(), [outcome], { ...noOutcome(), signUpEmail: email });
}

async function forward(form: FormData): Promise<Response> {
  const [address, supportAddress] = ["forwardAddress", "forwardFrom"].map((name) => String(form.get(name) ?? "").trim());
  const forwarded = await forwardedTest(await liveDatabases(), address, supportAddress.toLowerCase());
  if (forwarded) await handleNow(forwarded.call);
  const outcome = forwarded
    ? `The test email to ${supportAddress} was forwarded to ${forwarded.workspace}.`
    : "Nothing forwarded: that workspace has sent no test email to that address.";
  return page(newEmail(), [outcome], { ...noOutcome(), forwardAddress: address, forwardFrom: supportAddress });
}

async function confirmGoogle(form: FormData): Promise<Response> {
  const [address, supportAddress] = ["googleAddress", "googleFrom"].map((name) => String(form.get(name) ?? "").trim());
  const confirmed = supportAddress ? await googleSendsCode(await liveDatabases(), address, supportAddress) : null;
  if (confirmed) await handleNow(confirmed.call);
  const outcome = confirmed
    ? `Google's code ${confirmed.code} for ${supportAddress} was sent to ${confirmed.workspace}.`
    : "Nothing sent: no workspace has that address, or no support address was typed.";
  return page(newEmail(), [outcome], { ...noOutcome(), googleAddress: address, googleFrom: supportAddress });
}

async function sayOfDomain(form: FormData): Promise<Response> {
  const domain = String(form.get("ownDomain") ?? "").trim().toLowerCase();
  const verified = form.get("domainState") === "verified";
  const { domain: found } = await handleNow({ state: "domain", domain, verified });
  const outcome = found ? `${domain} in ${found.workspace} is ${verified ? "" : "not "}verified now.` : "Nothing changed: no workspace has that domain.";
  return page(newEmail(), [outcome], { ...noOutcome(), ownDomain: domain });
}

export async function POST(request: Request) {
  if (!isOn()) return notFound();
  const form = await request.formData();
  if (form.has("deliverTicket")) return deliver(form);
  if (form.has("bounceTicket")) return bounce(form);
  if (form.has("signUpEmail")) return bounceSignUp(form);
  if (form.has("forwardFrom")) return forward(form);
  if (form.has("googleFrom")) return confirmGoogle(form);
  if (form.has("ownDomain")) return sayOfDomain(form);
  const field = (name: keyof Fields) => String(form.get(name) ?? "");
  const fields: Fields = {
    from: field("from"),
    to: field("to"),
    cc: field("cc"),
    subject: field("subject"),
    message: field("message"),
    messageId: field("messageId"),
    inReplyTo: field("inReplyTo").trim(),
    kind: field("kind"),
  };
  const [toList, ccList] = [fields.to, fields.cc].map((line) => line.split(",").filter((one) => one.trim()).map(parseSender));
  // A mail service delivers it for each of them.
  const to = [...toList, ...ccList].map(({ address }) => address);
  // As an email app's Reply does, it names the email it answers in its headers (#149).
  const answers = isTicketNumber(fields.inReplyTo) ? await lastEmailOf(await liveDatabases(), to, Number(fields.inReplyTo)) : [];
  if (fields.inReplyTo && answers.length === 0) {
    return page(fields, ["Not sent: that workspace has no such ticket, or it has no email to reply to."]);
  }
  const from = parseSender(fields.from);
  // With none chosen, a browser sends one empty file that has no name.
  const chosen = form.getAll("files").filter((file) => file instanceof File && file.name !== "") as File[];
  const files = await Promise.all(chosen.map(async (file) => ({ name: file.name, type: file.type, content: new Uint8Array(await file.arrayBuffer()), inline: false })));
  const { headers = {}, verdict = null } = KINDS.find(({ value }) => value === fields.kind) ?? {};
  const email = {
    messageId: fields.messageId,
    to,
    toList,
    ccList,
    from,
    subject: fields.subject,
    text: fields.message,
    html: "",
    files,
    answers,
    automatic: automaticKind({ headers, address: from.address, attachmentTypes: [] }),
    verdict,
  };
  const { received } = await handleNow({ state: "received", email });
  const outcomes = received.map((became) => {
    const { workspace, again, receipt } = became;
    if (became.held) {
      const reason = HELD_REASON_LABELS[became.held];
      return again
        ? `Already held in ${workspace.name} from this email: ${reason}. Nothing new was held or sent.`
        : `Held in ${workspace.name}: ${reason}. Nothing was sent.`;
    }
    const { number, joined } = became;
    return again
      ? `Ticket #${number} in ${workspace.name} was already made from this email. Nothing new was made or sent.`
      : joined
        ? `Reply added to ticket #${number} in ${workspace.name}. A reply gets no receipt.`
        : `Ticket #${number} made in ${workspace.name}. ${receipt?.refused ? NO_RECEIPT[receipt.refused] : "Its receipt is being sent."}`;
  });
  return page(fields, outcomes.length > 0 ? outcomes : ["Dropped: no workspace has that address, or From has no email address. Nothing was made or sent."]);
}

function page(fields: Fields, outcomes: string[] = [], outcomeFields = noOutcome()): Response {
  const values = { ...fields, ...outcomeFields };
  const input = (name: keyof typeof values, label: string, hint = "") =>
    `<p><label for="${name}">${label}</label><br><input id="${name}" name="${name}" value="${escapeHtml(values[name])}">${hint && `<br><small>${escapeHtml(hint)}</small>`}</p>`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex">
<title>Send a test email in</title>
<style>body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem } input, textarea, select { font: inherit; width: 100%; box-sizing: border-box }</style>
</head>
<body>
<h1>Send a test email in</h1>
<p>Handled exactly as a real email to a workspace's address. The receipt goes to the From address.</p>
${outcomes.length > 0 ? `<div role="status">${outcomes.map((outcome) => `<p><strong>${escapeHtml(outcome)}</strong></p>`).join("")}</div>` : ""}
<form method="post" enctype="multipart/form-data">
${input("from", "From")}
${input("to", "To", `A workspace's address, such as ${exampleAddress()}, and anyone else the email is to. Several: put commas between them.`)}
${input("cc", "Cc", "People copied in, such as Sam Lee <sam@example.com>. Several: put commas between them.")}
${input("subject", "Subject")}
<p><label for="message">Message</label><br><textarea id="message" name="message" rows="8">\n${escapeHtml(fields.message)}</textarea></p>
<p><label for="files">Files</label><br><input id="files" name="files" type="file" multiple><br><small>Attached to the email. At most 4 MB together on a preview.</small></p>
${input("inReplyTo", "In reply to ticket #", "A ticket's number, such as 2, to answer its last email. Empty for a new email.")}
<p><label for="kind">Kind of email</label><br><select id="kind" name="kind">${KINDS.map(
    ({ value, label }) => `<option value="${value}"${value === fields.kind ? " selected" : ""}>${label}</option>`,
  ).join("")}</select></p>
${input("messageId", "Message-ID", "Send again without changing it to deliver the same email twice.")}
<p><button>Send</button> <a href="/test-email">Start a new email</a></p>
</form>
<h2>Deliver a reply</h2>
<p>Does what the mail service does when a reply is delivered.</p>
<form method="post" enctype="multipart/form-data">
${input("deliverAddress", "Address of the workspace", `Such as ${exampleAddress()}.`)}
${input("deliverTicket", "Deliver the last reply on ticket #", "A ticket's number, such as 2.")}
<p><button>Deliver</button></p>
</form>
<h2>Bounce a reply</h2>
<p>Does what the mail service does when a reply can't be delivered.</p>
<form method="post" enctype="multipart/form-data">
${input("bounceAddress", "Workspace's address", `Such as ${exampleAddress()}.`)}
${input("bounceTicket", "Bounce the last reply on ticket #", "A ticket's number, such as 2.")}
${input("bounceFor", "Address it can't be delivered to", "The customer's or a CC's. Empty for the customer's.")}
<p><button>Bounce</button></p>
</form>
<h2>Bounce a sign-up email</h2>
<p>Does what the mail service does when "Confirm your email address" can't be delivered.</p>
<form method="post" enctype="multipart/form-data">
${input("signUpEmail", "Email address of the sign-up")}
<p><button>Bounce the sign-up email</button></p>
</form>
<h2>Forward a test email</h2>
<p>Does what the business's own email provider does with the test email from Settings, Email: forwards it to the workspace.</p>
<form method="post" enctype="multipart/form-data">
${input("forwardAddress", "Workspace it is forwarded to", `Such as ${exampleAddress()}.`)}
${input("forwardFrom", "Support address", "The one whose test email was sent, such as support@acme.com.")}
<p><button>Forward</button></p>
</form>
<h2>Send Google's code</h2>
<p>Does what Google does when Gmail is told to forward a support address to the workspace: emails a code to confirm it.</p>
<form method="post" enctype="multipart/form-data">
${input("googleAddress", "Workspace the code is sent to", `Such as ${exampleAddress()}.`)}
${input("googleFrom", "Address Gmail is to forward", "A support address, such as billing@acme.com.")}
<p><button>Send the code</button></p>
</form>
<h2>Verify a domain</h2>
<p>Says what the mail service would of an own domain added in Settings, Email. Where the real service is used, the next Check now asks that again.</p>
<form method="post" enctype="multipart/form-data">
${input("ownDomain", "Own domain", "Such as acme.com.")}
<p><button name="domainState" value="verified">Verified</button> <button name="domainState" value="not-verified">Not verified</button></p>
</form>
</body>
</html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
