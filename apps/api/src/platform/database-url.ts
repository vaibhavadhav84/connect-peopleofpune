export function databaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const { PGHOST, PGUSER, PGPASSWORD, PGDATABASE, PGPORT } = process.env;
  if (!PGHOST && !PGUSER && !PGPASSWORD && !PGDATABASE) return undefined;
  if (!PGHOST || !PGUSER || !PGPASSWORD || !PGDATABASE) throw new Error("Incomplete PostgreSQL configuration");
  const url = new URL("postgresql://localhost");
  url.hostname = PGHOST;
  url.port = PGPORT ?? "5432";
  url.username = PGUSER;
  url.password = PGPASSWORD;
  url.pathname = PGDATABASE;
  url.searchParams.set("schema", "pune");
  return url.toString();
}
