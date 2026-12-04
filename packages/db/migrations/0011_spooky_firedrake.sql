ALTER TABLE "auth_profiles" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "auth_profiles" ADD COLUMN "session_cipher" text;--> statement-breakpoint
ALTER TABLE "auth_profiles" ADD COLUMN "captured_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "archived_at" timestamp with time zone;