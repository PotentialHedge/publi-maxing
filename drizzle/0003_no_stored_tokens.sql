ALTER TABLE "pb_tokens" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "pb_tokens" CASCADE;--> statement-breakpoint
ALTER TABLE "consents" ALTER COLUMN "resync" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "riders" DROP COLUMN "phone_hash";