# Optivect database

The five tables follow [the V1 specification](../docs/optivect-database-specification.docx). The landing page works without database access.

## Local configuration

1. From the repository root, run `pnpm install --frozen-lockfile` on a fresh checkout. The repository uses pnpm for its lockfile and npm scripts for commands.
2. In the Neon console select the development branch, open Connect and choose the database and role. Copy the connection string with pooling enabled to `DATABASE_URL` and the direct connection string with pooling disabled to `DATABASE_URL_UNPOOLED`. Keep the supplied SSL parameters. Use the same branch, database and role for both.
3. Put those keys in the project root's ignored `.env.local`. If this file is missing, copy `.env.example` first. Preserve existing values when already configured. Never expose either key to browser code. Shell variables can override file values. Restart Next.js after editing the environment.
4. Review the target and [initial SQL](../drizzle/0000_initial.sql). When ready to change that database, run `npm run db:migrate` once from the repository root. This applies pending migrations to the direct URL. Use a development branch first. No application startup hook migrates the database.
5. Run `npm run dev`. The first server query opens a connection. The homepage has no database query.

## Files and commands

- `db/index.ts` provides a server-only Drizzle client using a pooled Neon PostgreSQL connection through pg. Use the Next.js Node runtime for transactions.
- `db/schema.ts` defines tables, enums and inferred select and insert types. `db/validation.ts` defines JSON shapes and runtime schemas.
- `db/submissions.ts` contains the atomic submission insert. `db/optimiser.ts` handles snapshot conversion and confirmed result validation.
- `drizzle.config.ts` loads the Next.js environment for Drizzle Kit. `drizzle/` contains SQL and the migration journal and snapshots. Keep these together in version control.
- After editing the schema, run `npm run db:generate -- --name=describe_change`. Generation compares local schema metadata and writes SQL. Review the SQL before applying it. The initial migration already exists.
- Run `npm test`, `pnpm exec tsc --noEmit` and `npm run lint`. Tests use a fresh in-memory PGlite instance and never import the live client.

## Server imports

```ts
import { db } from "@/db";
import { projects, type Project, type NewProject } from "@/db/schema";
import { and, eq } from "drizzle-orm";

async function readProject(ownerId: string, projectId: string) {
  return db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, ownerId)));
}
```

Supply ownerId from a trusted session once authentication is implemented. Keep project configuration and entitlement updates separate. Never accept the owner or entitlement from a public request.

## Integrity boundaries

PostgreSQL enforces generated identifiers, column nullability, defaults, enums, unique emails, result hashes and non-null payment references, amount and cost checks, limits, currency format and preference bounds. Nullable limits remain unset for drafts. A composite foreign key pairs project ID and selected allocation ID. No cascades assume a deletion policy. Drizzle updates updated_at on ordinary updates. Raw SQL writers must set updated_at explicitly.

Drizzle JSON types provide compile-time checking only. Parse JSON with the exported schemas before writing. Use lowercase UUIDs generated once for activities and fields. Preserve array order and IDs across renames. Names are unique by exact string. Styling accepts six-digit hex colours and a trusted font list and radius bound. Missing keys inherit application defaults. Supply trusted short and long answer limits in Unicode code points. Test fixtures do not define product settings.

- Validate drafts with projectSchema. Use openProjectSchema for a nonblank title and attainable preference counts. Before opening, the future server must also verify owner identity, profile name, entitlement and limits in a transaction.
- Use insertSubmission for every live insert. Supply a hash of a newly generated secret, never the private token. This helper locks the project, checks collection state, paid status, participant count and answers, then returns only the new ID. Direct inserts bypass these application checks. Token generation and link delivery are outside this infrastructure.
- Freeze the inputs at closing. Use a snapshot of ordered activities (id, name, capacity) and preferences keyed by submission ID. Exclude answers and tokens. Use optimiserInput and pass its choices, capacities and preferences into allocate. Choice strings are stable UUIDs. Compare the five objectives in memory and persist only the confirmed result.
- Under a project lock, recheck ownership, paid and closed state and read the current inputs. Pass the original and current snapshots and the trusted solver result to confirmedAllocation. This validates the result and converts the safe integer cost to bigint. Write the returned allocation and update the project pointer together. Convert bigint explicitly before any JSON transport. Publish only that selection. Input changes must invalidate it. Serve only individual results through verified tokens.
- Lifecycle transitions, authorisation, private result delivery and payments are future application responsibilities. No pricing, refund policy, reopening policy or retention schedule is built into this schema.
