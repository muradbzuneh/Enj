/**
 * Waits until the database accepts a connection.
 *
 * A freshly started Postgres container needs a moment, and a pooled connection
 * (Neon) can take a second to hand out a session. Running this before the
 * migrations avoids a crash-loop on the first start.
 *
 * Uses `pg` directly so it works in the runtime image, where the generated
 * Prisma client only exists as compiled JavaScript.
 */
import "dotenv/config";
import pg from "pg";

const { Client } = pg;

const MAX_ATTEMPTS = Number(process.env.DB_WAIT_ATTEMPTS || 30);
const DELAY_MS = Number(process.env.DB_WAIT_DELAY_MS || 2000);

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[wait-for-db] DATABASE_URL is not set");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ping() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } finally {
    await client.end().catch(() => undefined);
  }
}

for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
  try {
    await ping();
    console.log(`[wait-for-db] database is ready (attempt ${attempt})`);
    process.exit(0);
  } catch (error) {
    console.log(
      `[wait-for-db] not ready yet (attempt ${attempt}/${MAX_ATTEMPTS}): ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    if (attempt < MAX_ATTEMPTS) await sleep(DELAY_MS);
  }
}

console.error("[wait-for-db] gave up waiting for the database");
process.exit(1);
