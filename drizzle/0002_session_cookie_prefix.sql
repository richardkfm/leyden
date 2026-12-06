ALTER TABLE "sessions" ADD COLUMN "legacy_cookie" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Every session so far was issued under the cookie name without the __Host- prefix.
UPDATE "sessions" SET "legacy_cookie" = true;
