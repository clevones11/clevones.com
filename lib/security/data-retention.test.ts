import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PurgeArgsError, parsePurgeArgs, retentionCutoff } from "@/lib/security/data-retention";

describe("contact submission retention", () => {
  it("is a dry run unless --apply is given", () => {
    assert.deepEqual(parsePurgeArgs(["--older-than=24", "--dry-run"]), { olderThanMonths: 24, apply: false });
    assert.deepEqual(parsePurgeArgs([]), { olderThanMonths: 24, apply: false });
    assert.deepEqual(parsePurgeArgs(["--older-than=24"]), { olderThanMonths: 24, apply: false });
    assert.deepEqual(parsePurgeArgs(["--older-than=6", "--apply"]), { olderThanMonths: 6, apply: true });
  });

  it("rejects out-of-range, unknown or contradictory arguments", () => {
    for (const argv of [["--older-than=0"], ["--older-than=121"], ["--older-than=abc"], ["--older-than=12", "--all"], ["--older-than=12", "--apply", "--dry-run"]]) {
      assert.throws(() => parsePurgeArgs(argv), PurgeArgsError, argv.join(" "));
    }
  });

  it("computes calendar-month cutoffs in UTC", () => {
    assert.equal(retentionCutoff(new Date("2026-11-26T10:00:00Z"), 24).toISOString(), "2024-11-26T10:00:00.000Z");
    assert.equal(retentionCutoff(new Date("2026-03-31T00:00:00Z"), 1).toISOString(), "2026-02-28T00:00:00.000Z");
  });
});

it("without a decided retention period, --older-than is mandatory", () => {
  assert.throws(() => parsePurgeArgs(["--apply"], null), PurgeArgsError);
  assert.deepEqual(parsePurgeArgs(["--older-than=36"], null), { olderThanMonths: 36, apply: false });
});
