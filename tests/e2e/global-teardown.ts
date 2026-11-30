import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { dropFreshE2eDatabase } from "./fresh-database";
import { stopEphemeralE2ePostgres } from "./postgres";

const STATE_FILE = join(process.cwd(), "tests/e2e/.runtime-state.json");

export default async function globalTeardown(): Promise<void> {
  try {
    const state = JSON.parse(readFileSync(STATE_FILE, "utf8")) as {
      startedDocker?: boolean;
      dbReady?: boolean;
      serverUrl?: string;
      databaseUrl?: string;
    };
    if (state.dbReady && state.serverUrl && state.databaseUrl) {
      await dropFreshE2eDatabase(state.serverUrl, state.databaseUrl);
    }
    rmSync(STATE_FILE, { force: true });
    if (state.startedDocker) {
      stopEphemeralE2ePostgres();
    }
  } catch {
    // No runtime state, or the server is already gone — nothing to stop.
  }
}
