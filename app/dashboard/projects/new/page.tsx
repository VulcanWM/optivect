import { randomUUID } from "node:crypto";
import { requireOrganiser } from "../../../../lib/access";
import Wizard from "../_wizard/Wizard";
import { emptyDraft } from "../_wizard/model";

export const metadata = { title: "New project · Optivect" };
export default async function NewProject() {
	await requireOrganiser();
	return <Wizard id={randomUUID()} initial={emptyDraft()} revision={null} start={1} />;
}
