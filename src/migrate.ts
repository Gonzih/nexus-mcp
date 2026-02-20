import fs from "fs";
import path from "path";
import type postgres from "postgres";

const SCHEMA = "mcp";

export async function runMigrations(sql: postgres.Sql): Promise<void> {
  // Ensure migration tracking table exists
  await sql.unsafe(`
    CREATE SCHEMA IF NOT EXISTS ${SCHEMA};
    CREATE TABLE IF NOT EXISTS ${SCHEMA}._migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  // Read migration files
  const migrationsDir = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    "../migrations",
  );

  if (!fs.existsSync(migrationsDir)) return;

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const version = parseInt(file.split("_")[0], 10);
    if (isNaN(version)) continue;

    // Check if already applied
    const [existing] =
      await sql`SELECT version FROM ${sql(SCHEMA)}._migrations WHERE version = ${version}`;
    if (existing) continue;

    const content = fs.readFileSync(path.join(migrationsDir, file), "utf-8");

    await sql.begin(async (tx) => {
      await tx.unsafe(content);
      await tx.unsafe(`INSERT INTO ${SCHEMA}._migrations (version, name) VALUES ($1, $2)`, [version, file]);
    });

    console.log(`[migrate] Applied ${SCHEMA}/${file}`);
  }
}
