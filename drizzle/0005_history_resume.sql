ALTER TABLE "riders" ADD COLUMN "history_resume_at" integer DEFAULT 0;--> statement-breakpoint
-- Riders imported before this had their whole history fetched in one go by the server.
UPDATE "riders" SET "history_resume_at" = NULL WHERE "last_import_at" IS NOT NULL;
