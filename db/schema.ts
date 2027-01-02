import { sql } from "drizzle-orm";
import {
	pgTable,
	boolean,
	pgEnum,
	uuid,
	text,
	timestamp,
	integer,
	jsonb,
	bigint,
	index,
	uniqueIndex,
	unique,
	check,
	foreignKey,
	type AnyPgColumn,
} from "drizzle-orm/pg-core";

import type { AllocationStatistics, Objective } from "@/lib/optimisation";
import type {
	Activity,
	CustomField,
	Styling,
	CustomAnswers,
	Assignments,
	InputSnapshot,
} from "./validation";

export const projectStatus = pgEnum("project_status", [
	"draft",
	"collecting",
	"closed",
	"allocated",
	"published",
]);

export const projectPaymentStatus = pgEnum("project_payment_status", [
	"unpaid",
	"paid",
	"refunded",
]);

export const paymentType = pgEnum("payment_type", [
	"purchase",
	"upgrade",
	"refund",
]);

export const paymentStatus = pgEnum("payment_status", [
	"pending",
	"completed",
	"failed",
]);

export const objective = pgEnum("objective", [
	"maximise_first_choice",
	"maximise_top_two",
	"maximise_top_three",
	"minimise_average_rank",
	"minimise_squared_rank",
] as const satisfies readonly Objective[]);


const id = () => uuid("id").primaryKey().defaultRandom();
const time = (column: string) => timestamp(column, { withTimezone: true });
const created = () => time("created_at").notNull().defaultNow();

const updated = () =>
	time("updated_at")
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date());

export const users = pgTable("users", {
	id: id(),
	googleSubject: text("google_subject").unique(),
	name: text("name"),
	email: text("email").notNull().unique(),
	image: text("image"),

	createdAt: created(),
	updatedAt: updated(),
}, (t) => [uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`)]);

export const projects = pgTable(
	"projects",
	{
		id: id(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id),

		name: text("name").notNull(),
		description: text("description"),

		activities: jsonb("activities").$type<Activity[]>().notNull().default([]),
		customFields: jsonb("custom_fields")
			.$type<CustomField[]>()
			.notNull()
			.default([]),
		styling: jsonb("styling").$type<Styling>().notNull().default({}),

		minimumPreferences: integer("minimum_preferences").notNull().default(1),
		maximumPreferences: integer("maximum_preferences"),
		status: projectStatus("status").notNull().default("draft"),

		tierType: text("tier_type"),
		participantLimit: integer("participant_limit"),
		expectedParticipants: integer("expected_participants"),
		draftRevision: uuid("draft_revision").notNull().defaultRandom(),
		draftStep: integer("draft_step").notNull().default(1),
		automaticPreferences: boolean("automatic_preferences").notNull().default(false),
		paymentStatus: projectPaymentStatus("payment_status")
			.notNull()
			.default("unpaid"),

		selectedAllocationId: uuid("selected_allocation_id"),

		createdAt: created(),
		updatedAt: updated(),
		publishedAt: time("published_at"),
		deletedAt: time("deleted_at"),
	},
	(t) => [
		index("projects_user_idx").on(t.userId),

		check("projects_min_positive", sql`${t.minimumPreferences} > 0`),
		check(
			"projects_max_valid",
			sql`${t.maximumPreferences} >= ${t.minimumPreferences}`,
		),
		check("projects_expected_positive", sql`${t.expectedParticipants} > 0`),
		check("projects_step_valid", sql`${t.draftStep} BETWEEN 1 AND 6`),
		check("projects_limit_positive", sql`${t.participantLimit} > 0`),

		foreignKey({
			name: "projects_selected_allocation_fk",
			columns: [t.id, t.selectedAllocationId],
			foreignColumns: [allocations.projectId, allocations.id],
		}),
	],
);

export const formSubmissions = pgTable(
	"form_submissions",
	{
		id: id(),
		projectId: uuid("project_id")
			.notNull()
			.references(() => projects.id),

		preferences: uuid("preferences").array().notNull(),
		customAnswers: jsonb("custom_answers")
			.$type<CustomAnswers>()
			.notNull()
			.default({}),

		resultsTokenHash: text("results_token_hash").notNull().unique(),
		createdAt: created(),
	},
	(t) => [index("submissions_project_idx").on(t.projectId)],
);

export const allocations = pgTable(
	"allocations",
	{
		id: id(),
		projectId: uuid("project_id")
			.notNull()
			.references((): AnyPgColumn => projects.id),

		objective: objective("objective").$type<Objective>().notNull(),
		totalCost: bigint("total_cost", { mode: "bigint" }).notNull(),

		assignments: jsonb("assignments").$type<Assignments>().notNull(),
		statistics: jsonb("statistics").$type<AllocationStatistics>().notNull(),
		inputSnapshot: jsonb("input_snapshot").$type<InputSnapshot>().notNull(),

		createdAt: created(),
	},
	(t) => [
		index("allocations_project_idx").on(t.projectId),
		unique("allocations_project_id_pair").on(t.projectId, t.id),
		check("allocations_cost_nonnegative", sql`${t.totalCost} >= 0`),
	],
);

export const payments = pgTable(
	"payments",
	{
		id: id(),
		projectId: uuid("project_id")
			.notNull()
			.references(() => projects.id),

		type: paymentType("type").notNull(),
		tierType: text("tier_type").notNull(),
		participantLimit: integer("participant_limit").notNull(),

		amount: integer("amount").notNull(),
		currency: text("currency").notNull(),
		status: paymentStatus("status").notNull(),
		paymentReference: text("payment_reference").unique(),

		createdAt: created(),
		completedAt: time("completed_at"),
	},
	(t) => [
		index("payments_project_idx").on(t.projectId),

		check("payments_limit_positive", sql`${t.participantLimit} > 0`),
		check("payments_amount_nonnegative", sql`${t.amount} >= 0`),
		check("payments_currency_code", sql`${t.currency} ~ '^[A-Za-z]{3}$'`),
	],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

export type FormSubmission = typeof formSubmissions.$inferSelect;
export type NewFormSubmission = typeof formSubmissions.$inferInsert;

export type Allocation = typeof allocations.$inferSelect;
export type NewAllocation = typeof allocations.$inferInsert;

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
