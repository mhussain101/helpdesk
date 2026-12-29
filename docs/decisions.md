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
| 16 | 29 Dec 2026 | ADR 0013 | When GitHub can't assign a new batch PR to the owner, the automation notes it in its log and carries on | Stopping, which would leave the PRs that missed the last batch behind | ADR 0013, `batches.md` |
