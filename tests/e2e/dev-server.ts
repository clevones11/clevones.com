import { execFileSync } from "node:child_process";
import { spawn } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  E2E_PORT,
  E2E_SPLIT_MAIN_ORIGIN,
  E2E_SPLIT_PORT,
  E2E_SPLIT_WORKSPACE_HOST,
  e2eAppEnv,
  generateE2eSecrets,
  resolveProvidedE2eDatabaseUrl,
} from "./env";
import { createFreshE2eDatabase, dropFreshE2eDatabase } from "./fresh-database";
import { startEphemeralE2ePostgres, stopEphemeralE2ePostgres } from "./postgres";
import { seedE2ePortalUser } from "./seed";

const STATE_FILE = join(process.cwd(), "tests/e2e/.runtime-state.json");
const FALLBACK_DATABASE_URL =
  "postgresql://e2e:e2e@127.0.0.1:5432/clevones_e2e?schema=public";
const PRISMA_BIN = join(process.cwd(), "node_modules/.bin/prisma");
const NEXT_BIN = join(process.cwd(), "node_modules/.bin/next");

function migrateWithRetry(env: NodeJS.ProcessEnv) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      execFileSync(PRISMA_BIN, ["migrate", "deploy"], {
        env,
        stdio: "inherit",
        encoding: "utf8",
      });
      return;
    } catch (error) {
      lastError = error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("prisma migrate deploy failed for e2e database");
}

async function resolveDatabase(): Promise<{
  databaseUrl: string;
  startedDocker: boolean;
  dbReady: boolean;
}> {
  const provided = resolveProvidedE2eDatabaseUrl();
  if (provided) {
    return { databaseUrl: provided, startedDocker: false, dbReady: true };
  }

  try {
    const ephemeral = await startEphemeralE2ePostgres();
    return {
      databaseUrl: ephemeral.url,
      startedDocker: ephemeral.started,
      dbReady: true,
    };
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).replace(
      /postgresql:\/\/\S+/gi,
      "[redacted-db-url]",
    );
    process.stderr.write(
      `e2e PostgreSQL unavailable (${message}); login/MFA screens still run, fixture login skipped unless CI.\n`,
    );
    stopEphemeralE2ePostgres();
    return {
      databaseUrl: FALLBACK_DATABASE_URL,
      startedDocker: false,
      dbReady: false,
    };
  }
}

async function main() {
  const { databaseUrl: serverUrl, startedDocker, dbReady } = await resolveDatabase();
  const databaseUrl = dbReady ? await createFreshE2eDatabase(serverUrl) : serverUrl;
  const secrets = generateE2eSecrets();
  const env = e2eAppEnv(databaseUrl, secrets);

  if (dbReady) {
    migrateWithRetry(env);
    await seedE2ePortalUser(databaseUrl);
  }

  writeFileSync(
    STATE_FILE,
    `${JSON.stringify({ authSecret: secrets.authSecret, databaseUrl, serverUrl, startedDocker, dbReady }, null, 2)}\n`,
    { mode: 0o600 },
  );

  // Production build on purpose: `next dev` rewrites its manifests while pages
  // are being rendered ("clientReferenceManifest", "Unexpected end of JSON
  // input"), which broke login redirects at random. It also means the suite
  // runs with the real production CSP, HSTS and cookie attributes.
  rmSync(join(process.cwd(), ".next"), { recursive: true, force: true });
  try {
    execFileSync(NEXT_BIN, ["build"], { env, stdio: "inherit" });
  } catch (error) {
    // Playwright skips globalTeardown when the web server never starts.
    if (dbReady) {
      await dropFreshE2eDatabase(serverUrl, databaseUrl);
    }
    throw error;
  }

  const child = spawn(
    NEXT_BIN,
    ["start", "--hostname", "localhost", "--port", String(E2E_PORT)],
    {
      env,
      stdio: "inherit",
    },
  );
  const split = spawn(NEXT_BIN, ["start", "--hostname", "localhost", "--port", String(E2E_SPLIT_PORT)], {
    env: { ...env, APP_ORIGIN: E2E_SPLIT_MAIN_ORIGIN, WORKSPACE_HOST: E2E_SPLIT_WORKSPACE_HOST },
    stdio: "inherit",
  });
  process.stderr.write("e2e webServer mode=next start (X200_E2E remote skip enabled)\n");

  child.on("exit", (code) => {
    split.kill();
    process.exit(code ?? 1);
  });
}

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.stack : String(error)}\n`,
  );
  process.exit(1);
});
