# Decision log

Choices Claude made while building, where no rule existed and the choice is easy to undo (what counts: `CLAUDE.md`,
"Decisions"). The owner reads a batch's entries on its batch PR and replies "change 14 to …"; merging the batch accepts
the rest. An accepted entry that is really a product rule is moved into its file in `docs/requirements/`, and its line
here then says where.

Newest last. Numbers are never reused.

| No. | Date | Ticket | Chosen | Instead of | Looked in |
| --- | --- | --- | --- | --- | --- |
| 1 | 28 Dec 2026 | #198 | A file on an email whose name has no ending gets one from its type: "My lid" becomes "My lid.jpg" | Leaving it out as a type that isn't allowed | `files.md`, `DESIGN.md`, #198 |
