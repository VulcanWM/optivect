import type { ProjectRow } from "./loadProjects";

export const stages = {
	draft: { label: "Draft", action: "Continue draft" },
	collecting: { label: "Collecting", action: "Open project" },
	closed: { label: "Closed", action: "Run allocation" },
	allocated: { label: "Allocated", action: "Review results" },
	published: { label: "Published", action: "View results" },
} satisfies Record<ProjectRow["status"], { label: string; action: string }>;

export const stageOrder = Object.keys(stages) as ProjectRow["status"][];
export type Filter = "all" | ProjectRow["status"];
export const sorts = ["Last activity", "Name A–Z", "Most submissions", "Stage"] as const;
export type Sort = (typeof sorts)[number];

const collator = new Intl.Collator("en-GB", { numeric: true, sensitivity: "base" });

export function filterProjects(projects: ProjectRow[], query: string, stage: Filter, sort: Sort) {
	const term = query.trim().toLowerCase();

	return projects
		.filter(
			(p) => (stage === "all" || p.status === stage) && p.name.toLowerCase().includes(term),
		)
		.sort((a, b) => {
			let order = 0;
			switch (sort) {
				case "Name A–Z":
					order = collator.compare(a.name, b.name);
					break;
				case "Most submissions":
					order = b.count - a.count;
					break;
				case "Stage":
					order = stageOrder.indexOf(a.status) - stageOrder.indexOf(b.status);
					break;
			}

			return order || b.timestamp - a.timestamp || a.id.localeCompare(b.id);
		});
}
