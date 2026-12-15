CREATE TABLE "sanity_flow_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flow_id" uuid NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"viewports" jsonb DEFAULT '["desktop","mobile"]'::jsonb NOT NULL,
	"results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" jsonb,
	"progress" jsonb,
	"error" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sanity_flow_runs" ADD CONSTRAINT "sanity_flow_runs_flow_id_sanity_flows_id_fk" FOREIGN KEY ("flow_id") REFERENCES "public"."sanity_flows"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sanity_flow_runs_flow_idx" ON "sanity_flow_runs" USING btree ("flow_id","created_at");