import { randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";

/**
 * One brand-new database per Playwright run, on the already validated e2e
 * server. Nothing existing is reset: only a database created here, matching
 * this exact pattern, can ever be dropped.
 */
const RUN_DATABASE = /^clevones_e2e_run_[0-9]{14}_[0-9a-f]{8}$/;

function withDatabase(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

async function execute(url: string, sql: string): Promise<void> {
  const client = new PrismaClient({ datasources: { db: { url } } });
  try {
    await client.$executeRawUnsafe(sql);
  } finally {
    await client.$disconnect();
  }
}

export async function createFreshE2eDatabase(serverUrl: string): Promise<string> {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const name = `clevones_e2e_run_${stamp}_${randomBytes(4).toString("hex")}`;
  let lastError: unknown;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await execute(serverUrl, `CREATE DATABASE "${name}"`);
      return withDatabase(serverUrl, name);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw lastError;
}

export async function dropFreshE2eDatabase(serverUrl: string, databaseUrl: string): Promise<void> {
  const name = new URL(databaseUrl).pathname.slice(1);
  if (!RUN_DATABASE.test(name)) {
    return;
  }
  await execute(serverUrl, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
}
