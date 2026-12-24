ALTER TABLE "topologies" ADD COLUMN "run_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "topologies" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;