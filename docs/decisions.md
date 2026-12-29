# Decision log

Choices Claude made while building, where no rule existed and the choice is easy to undo (what counts: `CLAUDE.md`,
"Decisions"). The owner reads a batch's entries on its batch PR and replies "change 14 to …"; merging the batch accepts
the rest. An accepted entry that is really a product rule is moved into its file in `docs/requirements/`, and its line
here then says where.

Newest last. Numbers are never reused.

| No. | Date | Ticket | Chosen | Instead of | Looked in |
| --- | --- | --- | --- | --- | --- |
| 1 | 28 Dec 2026 | #198 | A file on an email whose name has no ending gets one from its type: "My lid" becomes "My lid.jpg" | Leaving it out as a type that isn't allowed | `files.md`, `DESIGN.md`, #198 |
| 2 | 28 Dec 2026 | ADR 0013 | A closed batch's failed jobs run once more before anything is done about them | Asking Claude for a fix, and perhaps taking a ticket out, over a test that failed by chance | ADR 0011, 0013 |
| 3 | 28 Dec 2026 | ADR 0013 | Once a batch is closed, only its own repairs merge into it by themselves; other low-risk PRs wait for the next one | Merging them, which starts the suite again and changes what you are testing | ADR 0013 |
| 4 | 28 Dec 2026 | ADR 0013 | A ticket that was taken out comes back as high risk | Going by its files, so that a low-risk one could merge and fail the next batch the same way | ADR 0013 |
| 5 | 28 Dec 2026 | ADR 0012 | When CI fails on `main`, the smoke test's workflow opens the issue, with the same `production-smoke` label | A workflow and label of its own, so two places to look | ADR 0012 |
| 6 | 28 Dec 2026 | #199 | A file that can't be sent stays in the list with its error under the button until it is removed; the error shows as soon as it is chosen | Leaving it out by itself, as the staff's reply box does | `files.md`, `DESIGN.md`, #199 |
| 7 | 28 Dec 2026 | #199 | When the files can't be uploaded, or what arrived is refused, the bot check starts again, as after any refusal on the server | Keeping its tick, which would need a second way past the bot check | `web-form-and-held.md`, `files.md`, #199 |
| 8 | 28 Dec 2026 | #199 | A reload of the web form keeps what was typed but not the chosen files, which a browser can't give back | Uploading them before the bot check, or keeping them in the browser's storage | `web-form-and-held.md`, `files.md`, #199 |
| 9 | 28 Dec 2026 | #274 | The open "Check your email" page asks every 10 seconds, for 3 minutes, whether its email bounced | Showing it only after a reload, which nobody would think of | `sign-in.md`, `DESIGN.md`, #274 |
| 10 | 28 Dec 2026 | #274 | After a bounce, the "We've sent 3 emails … look in your spam" line is left out | Keeping it, though it contradicts the bounce | `sign-in.md`, #274 |
| 11 | 28 Dec 2026 | ADR 0012 | A PR change reaches the batch automation through a small workflow with no permissions, "PR changed" | Allowing `pull_request_target` again in the repository's Actions policies, or waiting for the half-hourly look | ADR 0012, 0013, GitHub's docs |
| 12 | 28 Dec 2026 | #203 | When the mail service won't take the test email: "We couldn't send the test email. Try again in a moment.", and the status goes back to what it was | Two minutes of waiting, then "The test email didn't arrive", which blames the forwarding | `email-setup.md`, `DESIGN.md`, #203 |
| 13 | 28 Dec 2026 | #203 | "Send test email" is grey while a test is being watched for; busy labels "Sending test email", "Adding address" and "Removing" | A button that does nothing when pressed again | `email-setup.md`, `DESIGN.md`, #203 |
| 14 | 28 Dec 2026 | #203 | After a failed test the page looks again every 15 seconds, for as long as it is open | Stopping, so that a late test shows only after a reload | `email-setup.md`, `DESIGN.md`, #203 |
| 15 | 28 Dec 2026 | #203 | With two support addresses, an email written to neither says "By email to" the helpdesk's built-in address | Just "By email", which reads as if it weren't known | `email-setup.md`, `DESIGN.md`, #203 |
| 16 | 29 Dec 2026 | ADR 0013 | When GitHub can't assign a new batch PR to the owner, the automation notes it in its log and carries on | Stopping, which would leave the PRs that missed the last batch behind | ADR 0013, `batches.md` |
| 17 | 28 Dec 2026 | #203 | Any address at our own mail domains that isn't this helpdesk's, such as `nobody-yet@uk.mail.chatnow.help`, says "Another helpdesk already uses that address" | Only one that a workspace has today, so that the next one to sign up finds its address listed elsewhere | `email-setup.md`, `DESIGN.md`, #203 |
| 18 | 29 Dec 2026 | ADR 0013 | `src/features/files/files.ts` counts as "who can open a file", so most tickets about files stay high risk | Only the pages that open files, which leaves out the check on a shared link | ADR 0013, `scripts/batch/risk.mts` |
| 19 | 29 Dec 2026 | #200 | "IMG_1234.HEIC" becomes "IMG_1234.jpg", with a small "jpg", on the chip too as soon as its upload finishes | Keeping the capitals ("IMG_1234.JPG"), or the old name on the chip until the message is saved | `files.md`, `DESIGN.md`, #200 |
| 20 | 29 Dec 2026 | #200 | The JPEG is made at quality 85 of 100, which looks the same and is about 1.7 times the HEIC's size | A higher quality with much bigger files, or a lower one that shows | `files.md`, #200 |
| 21 | 29 Dec 2026 | #200 | A HEIC that was cut off on its way counts as broken and is kept as a file | Making a JPEG of the part that arrived, which would lose the rest of it for good | `files.md`, #200 |
| 22 | 29 Dec 2026 | #204 | The gaps in Google's code, "482 913 075", are only drawn: copied, it is "482913075" | Real spaces, which Gmail's field might refuse | `email-setup.md`, `DESIGN.md`, #204 |
| 23 | 29 Dec 2026 | #204 | The Email page looks again each time its tab comes back, so the code is there when the owner returns from Gmail | Showing it only after a reload | `email-setup.md`, `DESIGN.md`, #204 |
| 24 | 29 Dec 2026 | #204 | An email from Google's address without a code or a link to Gmail, as when Google changes its wording, is handled like any email | Dropping it, so the owner would never see the code | `email-setup.md`, #204 |
| 25 | 29 Dec 2026 | #201 | With less than 1 MB left, Settings says storage is full | Only at 1 GB exactly, which files that must fit hardly ever add up to | `files.md`, `DESIGN.md`, #201 |
| 26 | 29 Dec 2026 | #201 | Under 10 MB the line has one decimal, "0.3 MB", and never rounds up to more than is used above that | Whole MB, so that a small file changes nothing | `files.md`, `DESIGN.md`, #201 |
| 27 | 29 Dec 2026 | #201 | When a message's files turn out not to fit together as it is saved, none is attached, all stay listed, and staff choose which to remove | Attaching the first ones and sending the message without the rest | `files.md`, `DESIGN.md`, #201 |
| 28 | 29 Dec 2026 | #201 | The web form's sender isn't told that a file was left out; staff see it on the message | A sentence for customers about the business's storage | `files.md`, `web-form-and-held.md`, #201 |
| 29 | 29 Dec 2026 | #200 | A HEIC that takes over 20 seconds to read, or can't be done within 2 minutes, its wait for others included, is kept as a file | No limit, so that one bad picture could hold up every other one, or stop the email it came on. On Vercel an ordinary photo takes 2 seconds and the largest 5 | `files.md`, #200 |
| 30 | 29 Dec 2026 | Review before the PR | The review against the ticket runs before the PR is opened, and code smells are only suggestions | After the PR is opened, when a low-risk one could already have merged | ADR 0013, `batches.md` |
| 31 | 29 Dec 2026 | #287 | A support address's forwarding test has a count of its own, "forwarding_test", which is part of sent | Counting it as an account email, which couldn't be taken apart later, or not at all, though Amazon bills it | `email.md`, `email-setup.md`, #287 |
| 32 | 29 Dec 2026 | #287 | A forwarding test that comes back, and Google's confirmation code, count as received when they change something in Settings; one that is dropped, such as for an address taken off since, doesn't | Counting dropped ones too, which nothing can tell from the same email delivered twice | `email.md`, `email-setup.md`, #287 |
| 33 | 29 Dec 2026 | #287 | What matches a bounced email to staff with its workspace, the mail service's ID for it, is kept for 30 days, as forwarding tests are | Keeping it for good, or for less time than a mail server may take to refuse an email | `email.md`, #287 (the owner, 29 Dec 2026: bounced counts emails to staff too) |
