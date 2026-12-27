/** What a customer's page says once their suspension is lifted (baseline §1l), with how many held messages that made tickets of (#186). */
export function suspensionLifted(name: string, tickets: number): string {
  if (tickets === 0) return "Suspension lifted.";
  return `Suspension lifted. ${tickets === 1 ? `1 held message from ${name} is now a ticket.` : `${tickets} held messages from ${name} are now tickets.`}`;
}
