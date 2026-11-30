import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { assertProductionSecrets, findWeakSecrets } from "@/lib/security/startup-checks";

const good = {
  NODE_ENV: "production",
  AUTH_SECRET: randomBytes(48).toString("base64"),
  MFA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  DATABASE_URL: "postgresql://app:s3cure@localhost:5432/app",
};
const env = (values: Record<string, string | undefined>) => ({ ...good, ...values }) as unknown as NodeJS.ProcessEnv;

test("strong production secrets are accepted", () => {
  assert.doesNotThrow(() => assertProductionSecrets(env({})));
});

test("short, default, low-entropy or missing secrets stop a production start", () => {
  const ciKey = Buffer.alloc(32, "x").toString("base64");
  for (const [name, value] of [
    ["AUTH_SECRET", undefined],
    ["AUTH_SECRET", "short"],
    ["AUTH_SECRET", "a".repeat(64)],
    ["AUTH_SECRET", "ci-only-auth-secret-not-for-production-use"],
    ["MFA_ENCRYPTION_KEY", undefined],
    ["MFA_ENCRYPTION_KEY", randomBytes(16).toString("base64")],
    ["MFA_ENCRYPTION_KEY", ciKey],
    ["DATABASE_URL", ""],
    ["DATABASE_URL", "postgresql://USER:PASSWORD@localhost:5432/x"],
  ] as const) {
    for (const flags of [{}, { X200_E2E: "1", CI: "true" }]) {
      const candidate = env({ ...flags, [name]: value });
      assert.deepEqual(findWeakSecrets(candidate), [name]);
      assert.throws(() => assertProductionSecrets(candidate), (error: Error) => {
        assert.ok(error.message.includes(name));
        assert.ok(!value || !error.message.includes(value));
        return true;
      });
    }
  }
});

test("development is not blocked", () => {
  assert.doesNotThrow(() => assertProductionSecrets(env({ NODE_ENV: "development", AUTH_SECRET: "" })));
});
