ALTER TABLE "projects" ADD COLUMN "expected_participants" integer;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "draft_revision" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "draft_step" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "automatic_preferences" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_expected_positive" CHECK ("projects"."expected_participants" > 0);--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_step_valid" CHECK ("projects"."draft_step" BETWEEN 1 AND 6);