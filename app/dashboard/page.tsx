import { loadProjects } from "./loadProjects";
import Register from "./RegisterView";

export const metadata = { title: "Projects · Optivect" };

export default async function Dashboard() {
	const projects = await loadProjects();

	return <Register projects={projects} />;
}
