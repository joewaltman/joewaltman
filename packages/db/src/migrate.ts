import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { retryingSocket } from "./socket";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

// The site runs this on every start, including when Railway wakes it from sleep, so it waits for
// a sleeping Postgres to boot (up to two minutes) instead of failing the start.
const client = postgres(url, { max: 1, ...retryingSocket({ deadlineMs: 120_000 }) } as postgres.Options<{}>);
await migrate(drizzle(client), {
  migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
});
await client.end();
console.log("Migrations applied");
