ALTER TABLE "sanity_flow_runs" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "sanity_flow_runs" ADD COLUMN "share_token" text;--> statement-breakpoint
ALTER TABLE "sanity_flow_runs" ADD CONSTRAINT "sanity_flow_runs_share_token_unique" UNIQUE("share_token");