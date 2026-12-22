/** A signed-in staff member as the app frame shows them. Onboarding (#77) gives every one a first name and surname. */
export type StaffNames = { firstName: string | null; surname: string | null; email: string };

const firstLetter = (text: string) => (Array.from(text.trim())[0] ?? "").toLocaleUpperCase();

/** The avatar's letters (#80): the first letters of the first name and surname. */
export function initials({ firstName, surname, email }: StaffNames): string {
  if (!firstName || !surname) return firstLetter(email);
  return firstLetter(firstName) + firstLetter(surname);
}

/** The name at the top of the avatar menu. */
export function staffName({ firstName, surname, email }: StaffNames): string {
  return firstName && surname ? `${firstName} ${surname}` : email;
}
