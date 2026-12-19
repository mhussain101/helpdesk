-- Accounts created before email verification existed are treated as verified.
UPDATE "user" SET "email_verified" = true;
