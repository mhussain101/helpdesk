// The email address of a staff login as a form sends it: trimmed before it is checked, as a copied address often brings a
// space with it (#343), and in small letters.
import { z } from "zod";

export const loginEmail = z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address" }));
