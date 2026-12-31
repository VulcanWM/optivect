import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL_UNPOOLED;

if (
	process.argv.includes("migrate") &&
	(!url || new URL(url).hostname.includes("-pooler."))
) {
	throw new Error(
		"Set DATABASE_URL_UNPOOLED to the direct Neon connection string before migrating.",
	);
}

export default defineConfig({
	dialect: "postgresql",
	schema: "./db/schema.ts",
	out: "./drizzle",
	...(url ? { dbCredentials: { url } } : {}),
});
