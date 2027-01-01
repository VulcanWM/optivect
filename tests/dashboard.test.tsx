import { afterAll, beforeAll, beforeEach, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";

import { users, projects, allocations, formSubmissions } from "../db/schema";
import { filterProjects, stageOrder } from "../app/dashboard/register";
import Register, { Rows } from "../app/dashboard/RegisterView";
import type { ProjectRow } from "../app/dashboard/loadProjects";

const { organiser } = vi.hoisted(() => ({ organiser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../lib/access", () => ({ requireOrganiser: organiser }));
vi.mock("../db", () => ({ db: local }));

const client = new PGlite();
const logQuery = vi.fn();
const local = drizzle(client, { logger: { logQuery } });
const owner = randomUUID(),
	other = randomUUID();
const start = new Date("2026-01-01T00:00:00Z");
const latest = new Date("2026-06-01T12:00:00Z");
let loadProjects: typeof import("../app/dashboard/loadProjects").loadProjects;

beforeAll(async () => {
	await migrate(local, { migrationsFolder: "./drizzle" });
	loadProjects = (await import("../app/dashboard/loadProjects")).loadProjects;

	await local.insert(users).values([
		{ id: owner, email: "owner@example.org" },
		{ id: other, email: "other@example.org" },
	]);

	const [draft, active, privateProject] = await local
		.insert(projects)
		.values([
			{ userId: owner, name: "Zoology", createdAt: start, updatedAt: start },
			{
				userId: owner,
				name: "Arts week",
				status: "collecting",
				participantLimit: 10,
				createdAt: start,
				updatedAt: start,
			},
			{ userId: other, name: "Secret" },
		])
		.returning();

	await local.insert(formSubmissions).values(
		[active, active, privateProject].map((p, i) => ({
			projectId: p.id,
			preferences: [randomUUID()],
			resultsTokenHash: randomUUID(),
			createdAt: i === 0 ? start : latest,
		})),
	);

	const [saved] = await local
		.insert(allocations)
		.values(
			[start, latest].map((createdAt) => ({
				projectId: active.id,
				objective: "maximise_first_choice" as const,
				totalCost: BigInt(0),
				assignments: {},
				statistics: {
					totalParticipants: 0,
					firstChoices: 0,
					topTwoChoices: 0,
					topThreeChoices: 0,
					averageRank: 0,
					worstRank: 0,
					rankDistribution: [],
				},
				inputSnapshot: { activities: [], preferences: {} },
				createdAt,
			})),
		)
		.returning();

	await local
		.update(projects)
		.set({ status: "allocated", selectedAllocationId: saved.id, updatedAt: start })
		.where(eq(projects.id, active.id));
	expect(draft.participantLimit).toBeNull();
}, 30000);

beforeEach(() => {
	organiser.mockResolvedValue({ id: owner });
	logQuery.mockClear();
});

afterAll(async () => {
	await client.close();
});

it("scopes one aggregate query to the session, even with retained allocations", async () => {
	const rows = await loadProjects();
	expect(logQuery).toHaveBeenCalledTimes(1);
	expect(rows).toHaveLength(2);
	expect(rows).toContainEqual(
		expect.objectContaining({ name: "Zoology", count: 0, limit: null }),
	);
	expect(rows).toContainEqual(
		expect.objectContaining({
			name: "Arts week",
			count: 2,
			limit: 10,
			activity: "Submission",
			timestamp: latest.getTime(),
		}),
	);

	organiser.mockResolvedValue({ id: other });
	expect(await loadProjects()).toEqual([expect.objectContaining({ name: "Secret", count: 1 })]);
});

it("does not query projects when authentication fails", async () => {
	organiser.mockRejectedValueOnce(new Error("Sign in"));
	await expect(loadProjects()).rejects.toThrow("Sign in");
	expect(logQuery).not.toHaveBeenCalled();
});

it("supports trimmed case-insensitive search, stage intersections and all sort modes", async () => {
	const rows = await loadProjects();
	expect(filterProjects(rows, " aRTs ", "allocated", "Last activity")).toHaveLength(1);
	expect(filterProjects(rows, "arts", "draft", "Last activity")).toHaveLength(0);

	const all: ProjectRow[] = stageOrder.map((status, i) => ({
		...rows[0],
		id: randomUUID(),
		status,
		name: "Group " + [3, 1, 4, 2, 10][i],
		count: [2, 3, 4, 5, 1][i],
		timestamp: i,
	}));
	for (const s of stageOrder)
		expect(filterProjects(all, "", s, "Stage").map((p) => p.status)).toEqual([s]);
	expect(filterProjects(all, "", "all", "Last activity")[0].status).toBe("published");
	expect(filterProjects(all, "", "all", "Most submissions")[0].status).toBe("allocated");
	expect(filterProjects(all, "", "all", "Name A–Z").map((p) => p.name)).toEqual([
		"Group 1",
		"Group 2",
		"Group 3",
		"Group 4",
		"Group 10",
	]);
	expect(filterProjects([...all].reverse(), "", "all", "Stage")).toEqual(all);
});

it("shows onboarding only when there are no owned projects", async () => {
	organiser.mockResolvedValue({ id: randomUUID() });
	const html = renderToStaticMarkup(<Register projects={await loadProjects()} />);
	expect(html).toContain("one project.");
	expect(html).toContain("/dashboard/projects/new");
	expect(html).not.toContain("Search projects");

	const none = renderToStaticMarkup(<Rows visible={[]} clear={() => {}} />);
	expect(none).toContain("Clear filters");
	expect(none).not.toContain("one project.");
});

it("renders one native link per project, including drafts with no limit set without a progress bar", async () => {
	const rows = await loadProjects();
	const html = renderToStaticMarkup(<Register projects={rows} />);
	for (const row of rows) expect(html).toContain("/dashboard/projects/" + row.id);
	expect(html).toContain("Continue draft");
	expect(html).toContain("Review results");
	expect(html).toContain("not set");
	expect(html.match(/<progress /g)).toHaveLength(1);
	expect(html).not.toContain("Secret");
});
