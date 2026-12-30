import { drizzle } from "drizzle-orm/node-postgres";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { sql } from "drizzle-orm";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run migrations");
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });

try {
  const db = drizzle({ client: pool });
  const migrations = readMigrationFiles({ migrationsFolder: "./drizzle" });
  const migrationsSchema = "drizzle";
  const migrationsTable = "__drizzle_migrations";

  await db.execute(sql`CREATE SCHEMA IF NOT EXISTS ${sql.identifier(migrationsSchema)}`);
  await db.execute(
    sql`
      CREATE TABLE IF NOT EXISTS ${sql.identifier(migrationsSchema)}.${sql.identifier(migrationsTable)} (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )
    `,
  );

  const applied = await db.execute<{ created_at: string | number }>(
    sql`select id, hash, created_at from ${sql.identifier(migrationsSchema)}.${sql.identifier(migrationsTable)} order by created_at desc limit 1`,
  );
  const lastApplied = applied.rows[0];

  // Apply each migration in its own transaction so a follow-up migration can
  // rely on the previous one having committed (e.g. ADD CONSTRAINT ... NOT VALID
  // in one migration, VALIDATE CONSTRAINT in the next).
  for (const migration of migrations) {
    if (lastApplied && Number(lastApplied.created_at) >= migration.folderMillis) {
      continue;
    }

    await db.transaction(async (tx) => {
      for (const stmt of migration.sql) {
        await tx.execute(sql.raw(stmt));
      }
      await tx.execute(
        sql`insert into ${sql.identifier(migrationsSchema)}.${sql.identifier(migrationsTable)} ("hash", "created_at") values(${migration.hash}, ${migration.folderMillis})`,
      );
    });
  }

  console.log("Migrations applied successfully.");
} finally {
  await pool.end();
}
