import assert from "node:assert/strict";
import { test } from "node:test";

import type { ReportDetail } from "@/lib/workspace/access";
import { buildWeeklyDashboard, progress, type DashboardReport } from "@/lib/workspace/dashboard";
import { isDay, periodBounds, today, weekStart } from "@/lib/workspace/dates";
import { metricsToCsv, reportsToCsv } from "@/lib/workspace/export";
import { parseFilterValues } from "@/lib/workspace/filters";
import { parseMetricValues } from "@/lib/workspace/reports";
import { metricCode } from "@/lib/workspace/settings";
import { isCommentable, isEditable, nextStatus, reportStatuses, type ReportTransition } from "@/lib/workspace/status";

test("status transitions: everything not listed is refused", () => {
  const allowed: Record<ReportTransition, Partial<Record<string, string>>> = {
    submit: { DRAFT: "SUBMITTED", CHANGES_REQUESTED: "SUBMITTED" },
    requestChanges: { SUBMITTED: "CHANGES_REQUESTED" },
    review: { SUBMITTED: "REVIEWED" },
  };
  for (const transition of Object.keys(allowed) as ReportTransition[]) {
    for (const status of reportStatuses) {
      assert.equal(nextStatus(status, transition), allowed[transition][status] ?? null, `${status} ${transition}`);
    }
  }
  assert.deepEqual(reportStatuses.filter(isEditable), ["DRAFT", "CHANGES_REQUESTED"]);
  assert.equal(isCommentable("DRAFT"), false);
});

test("calendar days in Kisangani, weeks from Monday", () => {
  assert.equal(today(new Date("2026-12-12T21:59:00Z")), "2026-12-12");
  assert.equal(today(new Date("2026-12-12T22:01:00Z")), "2026-12-13");
  assert.equal(weekStart("2026-12-13"), "2026-12-07");
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  assert.deepEqual(periodBounds("WEEKLY", "2027-01-01"), { start: "2026-12-28", end: "2027-01-03" });
  assert.deepEqual(periodBounds("DAILY", "2026-12-12"), { start: "2026-12-12", end: "2026-12-12" });
  assert.equal(isDay("2026-02-30"), false);
  assert.equal(isDay("2026-2-3"), false);
});

const week = "2026-12-07";
const report = (over: Partial<DashboardReport>): DashboardReport => ({
  authorId: "a",
  period: "DAILY",
  startDate: week,
  status: "SUBMITTED",
  metrics: [],
  ...over,
});
const dashboard = (reports: DashboardReport[], targets: Parameters<typeof buildWeeklyDashboard>[0]["targets"] = []) =>
  buildWeeklyDashboard({ weekStart: week, memberIds: ["a", "b"], metricIds: ["m", "n"], reports, targets });

test("dashboard: daily figures add up, drafts and returned reports do not count", () => {
  const result = dashboard([
    report({ metrics: [{ metricId: "m", value: 3 }] }),
    report({ startDate: "2026-12-08", status: "REVIEWED", metrics: [{ metricId: "m", value: 4 }] }),
    report({ startDate: "2026-12-09", status: "DRAFT", metrics: [{ metricId: "m", value: 100 }] }),
    report({ startDate: "2026-12-10", status: "CHANGES_REQUESTED", metrics: [{ metricId: "m", value: 100 }] }),
    report({ authorId: "b", metrics: [{ metricId: "m", value: 5 }] }),
  ]);
  assert.equal(result.members[0]!.cells.m!.value, 7);
  assert.equal(result.team.m!.value, 12);
  assert.equal(result.team.n!.value, 0);
});

test("dashboard: a weekly figure replaces the daily sum of the same metric only", () => {
  const result = dashboard([
    report({ metrics: [{ metricId: "m", value: 3 }, { metricId: "n", value: 2 }] }),
    report({ period: "WEEKLY", metrics: [{ metricId: "m", value: 10 }] }),
  ]);
  assert.equal(result.members[0]!.cells.m!.value, 10);
  assert.equal(result.members[0]!.cells.n!.value, 2);
});

test("dashboard: missing reports", () => {
  const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
  const all = dashboard(days.map((startDate) => report({ startDate })));
  assert.deepEqual(all.missing, ["b"]);
  assert.equal(all.members[0]!.state, "SENT");
  // Saturday does not replace a missing working day.
  const saturday = dashboard([...days.slice(0, 4), "2026-12-12"].map((startDate) => report({ startDate })));
  assert.deepEqual([saturday.members[0]!.state, saturday.members[0]!.days], ["PARTIAL", 4]);
  assert.equal(dashboard([report({ period: "WEEKLY" })]).members[0]!.state, "SENT");
  assert.equal(dashboard([report({ period: "WEEKLY", status: "DRAFT" })]).members[0]!.state, "MISSING");
  assert.equal(dashboard([report({ period: "WEEKLY", status: "CHANGES_REQUESTED" })]).members[0]!.state, "CHANGES_REQUESTED");
});

test("dashboard: the team target wins over the sum of personal targets", () => {
  const personal = [
    { metricId: "m", memberId: "a", value: 10 },
    { metricId: "m", memberId: "b", value: 5 },
  ];
  assert.equal(dashboard([], personal).team.m!.target, 15);
  assert.equal(dashboard([], [...personal, { metricId: "m", memberId: null, value: 40 }]).team.m!.target, 40);
  assert.equal(dashboard([], personal).team.n!.target, null);
  assert.equal(progress({ value: 5, target: 20 }), 25);
  assert.equal(progress({ value: 5, target: 0 }), null);
  assert.equal(progress({ value: 5, target: null }), null);
});

test("figures: blank is not zero, and only whole numbers in range pass", () => {
  assert.deepEqual([...parseMetricValues([["metric.a", "0"], ["metric.b", " "], ["other", "3"]])], [["a", 0]]);
  for (const value of ["-1", "1.5", "1e3", "abc", "1000001"]) {
    assert.throws(() => parseMetricValues([["metric.a", value]]), /metric_value/, value);
  }
});

test("filters drop anything unknown; metric codes are stable slugs", () => {
  const values: Record<string, unknown> = { author: "x' OR 1=1", period: "YEARLY", status: "REVIEWED", from: "2026-13-01", to: week };
  assert.deepEqual(parseFilterValues((name) => values[name]), { status: "REVIEWED", to: week });
  assert.equal(metricCode("Tâches de développement terminées"), "taches_de_developpement_terminees");
  assert.equal(metricCode("!!!"), "");
});

test("CSV export neutralises formulas", () => {
  const detail = {
    id: "r1",
    author: { id: "a", firstName: "Ana", lastName: "K" },
    period: "DAILY",
    startDate: new Date(`${week}T00:00:00Z`),
    endDate: new Date(`${week}T00:00:00Z`),
    status: "SUBMITTED",
    createdAt: new Date(0),
    submittedAt: null,
    reviewedAt: null,
    activities: '=HYPERLINK("http://evil.example")',
    results: "",
    blockers: "",
    nextSteps: "",
    metrics: [{ value: 4, metric: { code: "quotes_sent", labelFr: "Devis envoyés", unit: "" } }],
  } as unknown as ReportDetail;
  const csv = reportsToCsv([detail]);
  assert.ok(csv.startsWith("﻿"));
  assert.match(csv, /"'=HYPERLINK\(""http/);
  assert.match(metricsToCsv([detail]), /"r1","Ana K","DAILY","2026-12-07","2026-12-07","SUBMITTED","quotes_sent","Devis envoyés","","4"/);
});
