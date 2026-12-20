// The one password rule, for sign-up and password reset alike. #9 tightens it here, for both.
import { z } from "zod";

export const PASSWORD_HINT = "At least 8 characters";

export const newPassword = z.string().min(8, { error: "Use at least 8 characters" }).max(128);
