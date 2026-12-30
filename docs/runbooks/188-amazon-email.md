# Send email through Amazon (#188)

For the owner, once, as the first step of #191. About five minutes. Why Amazon:
[ADR 0008](../adr/0008-amazon-for-email-and-files.md). The second half is [receiving](189-amazon-receiving.md).

**The live site keeps sending through Resend** until go-live. Don't set `MAIL_SERVICE` for Production.

## Already done (27 Dec 2026)

- **The account**, on the paid plan.
- **The domains**, verified: `uk.mail.chatnow.help` and `chatnow.help` in London (`eu-west-2`), `eu.mail.chatnow.help` and
  `chatnow.help` in Frankfurt (`eu-central-1`).
- **Approval to email anyone**, in both regions.
- **The access key**, of the user `chatnow-app`. Its policy `chatnow-send-email` allows `ses:SendEmail` from `accounts@chatnow.help` and
  from any address at the two mail domains, and from nowhere else (a condition on `ses:FromAddress`).
- **Vercel**: `AMAZON_ACCESS_KEY_ID` and `AMAZON_SECRET_ACCESS_KEY`, for Production and all of Preview. No email goes through them
  until `MAIL_SERVICE` is `amazon`; files on tickets use them on the live site too ([#195's guide](195-amazon-files.md)).

## 1. Vercel, for the preview of #191's PR only

1. The `helpdesk` project → Settings → Environment Variables. Add these two for **Preview**, and pick the branch
   `feat/191-amazon-on-previews`:

   | Name | Value |
   | --- | --- |
   | `MAIL_SERVICE` | `amazon` |
   | `AMAZON_ACCOUNT_ID` | the 12 digits under your name at the top right of Amazon's console, without the dashes |

2. Check that `EMAIL_FROM` exists for Preview, and that its address is `accounts@chatnow.help`.
3. Redeploy the PR's preview, then follow TC-188-02.

## 2. Once #191 is merged into its batch

1. Change both settings from the one branch to **all of Preview**, so that every preview sends through Amazon.
2. Leave `MAIL_SERVICE` out of Production. The live site moves at go-live (`docs/ROADMAP.md`, "Go-live").

Amazon calls one preview only ([which, and how to change it](189-amazon-receiving.md#have-amazon-call-another-preview)). On every other, `/test-email` stands in for a customer's email.

If an email isn't sent, its reply says "Not sent" and Vercel's log has Amazon's reason.
