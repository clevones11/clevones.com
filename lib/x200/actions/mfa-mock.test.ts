import assert from "node:assert/strict";
import test from "node:test";

import { acceptMockMfaProof } from "@/lib/x200/actions/mfa-challenge";

const env = (values: Record<string, string | undefined>) => values as unknown as NodeJS.ProcessEnv;

test("X200_PRIVILEGED_MFA_MOCK is refused in production", () => {
  for (const code of ["123456", "MOCK-MFA-OK"]) {
    for (const extra of [{}, { X200_E2E: "1" }, { CI: "true" }]) {
      assert.equal(
        acceptMockMfaProof(code, env({ NODE_ENV: "production", X200_PRIVILEGED_MFA_MOCK: "true", ...extra })),
        false,
      );
    }
  }
});

test("the mock is off unless explicitly enabled outside production", () => {
  assert.equal(acceptMockMfaProof("123456", env({ NODE_ENV: "test" })), false);
  assert.equal(
    acceptMockMfaProof("123456", env({ NODE_ENV: "test", X200_PRIVILEGED_MFA_MOCK: "true" })),
    true,
  );
});
