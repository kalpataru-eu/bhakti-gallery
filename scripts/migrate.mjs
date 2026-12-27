// Applies db/migrations/*.sql. Runs in the Vercel production build, and by hand (`npm run db:migrate`)
// against the development database in .env.local. See docs/METADATA.md.
import { pathToFileURL } from "node:url";
import { runner } from "node-pg-migrate";

/** The database to migrate, or null when this run must not touch one. */
export function migrationTarget(env) {
  // Preview builds come from unmerged code: they never change a database.
  if (env.VERCEL && env.VERCEL_ENV !== "production") return null;
  const url = env.DATABASE_URL_UNPOOLED;
  if (url) return url;
  if (env.VERCEL) throw new Error("DATABASE_URL_UNPOOLED is missing in the production build");
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const databaseUrl = migrationTarget(process.env);
  if (!databaseUrl) {
    console.log("migrate: skipped (no database for this run)");
  } else {
    await runner({
      databaseUrl,
      dir: "db/migrations",
      direction: "up",
      migrationsTable: "pgmigrations",
    });
  }
}
