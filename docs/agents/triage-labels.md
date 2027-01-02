# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Pull requests have two labels of their own, `risk: high` and `risk: low`, set by the "Batch" GitHub Action (`batches.md`). It also puts
`batch-closed` on a batch PR once the batch has closed.

An open issue has exactly one state: a label from the table, or `merged-into-batch`. Only a spec (`Spec: …`), the issues of `/wayfinder` and
a ticket that was taken out of its batch (`batches.md`, "The batch PR") have none.

The same Action swaps an issue's `ready-for-agent`, `ready-for-human` or `needs-triage` for `merged-into-batch` once its PR has merged into the open
batch: nothing is left to triage, build or decide. It takes `merged-into-batch` off once the batch merges and closes the issue. After a batch merges, it may file one issue labelled `admin` and `ready-for-human`, about mistakes
made more than once (`docs/workflow.md`, "Ship").

It also puts `blocked` on a ticket while another one that it waits for is still to be built, and takes it off by itself
(`issue-tracker.md`, "Relationships"). That isn't a state: it stands beside one, as in `ready-for-agent` and `blocked`.

Edit the right-hand column to match whatever vocabulary you actually use.
