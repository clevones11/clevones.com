import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const DIR = ".github/workflows";

test("every GitHub action is pinned to a full commit SHA", () => {
  for (const file of readdirSync(DIR)) {
    const text = readFileSync(join(DIR, file), "utf8");
    for (const [, ref] of text.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
      assert.match(ref, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${file}: ${ref}`);
    }
  }
});

test("only CodeQL may write security events", () => {
  for (const file of readdirSync(DIR)) {
    const text = readFileSync(join(DIR, file), "utf8");
    assert.equal(/security-events: write/.test(text), file === "codeql.yml", file);
  }
});
