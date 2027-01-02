// Moves a ticket to In progress on the board: `node scripts/claude-hooks/move-ticket.mts <issue number>`.
// .github/workflows/ticket-in-progress.yml runs it, for the cloud sessions that can't.
import { moveToInProgress } from "./board.mts";

const number = Number(process.argv[2]);
if (!Number.isInteger(number) || number < 1) throw new Error("Give the issue's number");
await moveToInProgress(number);
console.log(`#${number} is In progress.`);
