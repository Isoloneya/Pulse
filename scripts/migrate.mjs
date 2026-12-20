import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
const c = new pg.Client({
  connectionString:
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await c.connect();
try {
  await c.query("begin");
  await c.query(
    "create table if not exists public.pulse_migrations(version text primary key)",
  );
  await c.query("lock table public.pulse_migrations in exclusive mode");
  for (const version of (await readdir("db/migrations")).sort()) {
    if (
      (
        await c.query(
          "select 1 from public.pulse_migrations where version=$1",
          [version],
        )
      ).rowCount
    )
      continue;
    await c.query(await readFile("db/migrations/" + version, "utf8"));
    await c.query("insert into public.pulse_migrations values($1)", [version]);
    console.log(version);
  }
  await c.query("commit");
  console.log(
    (
      await c.query(
        "select count(*) as tables from pg_tables where schemaname='pulse'",
      )
    ).rows,
  );
} finally {
  await c.end();
}
