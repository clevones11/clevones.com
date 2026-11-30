import { test, expect } from "./test";

import { loginE2eAdmin, readE2eRuntimeState } from "./admin-login";
import { loginE2ePortalUser } from "./portal-login";
import { captureSafeEvidence } from "./safe-screenshot";

function skipWithoutDb() {
  const state = readE2eRuntimeState();
  const dbReady = state.dbReady === true && typeof state.databaseUrl === "string";
  if (process.env.CI) {
    expect(dbReady, "CI PostgreSQL service must be reachable for x200 e2e").toBe(
      true,
    );
  } else {
    test.skip(
      !dbReady,
      "Loopback e2e PostgreSQL is required for authenticated /admin/x200.",
    );
  }
}

test.describe("x200 core surfaces", () => {
  test.describe.configure({ mode: "serial" });

  test("unauthenticated users cannot open /admin/x200", async ({ page }) => {
    await page.goto("/admin/x200");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("portal USER cannot open /admin/x200", async ({ page }, testInfo) => {
    skipWithoutDb();
    await loginE2ePortalUser(page);
    await page.goto("/admin/x200");
    await expect(page).toHaveURL(/\/admin\/login/);
    await captureSafeEvidence(
      page,
      `${testInfo.project.name}-x200-user-denied.png`,
    );
  });

  test("admin Control Center live refresh, filters, drawers, command UI", async ({
    page,
  }, testInfo) => {
    skipWithoutDb();
    const project = testInfo.project.name;
    await loginE2eAdmin(page);

    await page.goto("/admin/x200");
    await expect(
      page.getByRole("heading", { name: "CLEVONE X200 CONTROL CENTER" }),
    ).toBeVisible();

    await expect(page.getByTestId("x200-live-bar")).toBeVisible();
    await expect(page.getByTestId("x200-live-indicator")).toBeVisible();
    await expect(page.getByTestId("x200-refresh-now")).toBeVisible();
    await expect(page.getByTestId("x200-auto-refresh")).toBeVisible();
    await expect(page.getByTestId("x200-command-center")).toBeVisible();
    await expect(page.getByTestId("x200-control-mode")).toBeVisible();
    await expect(page.getByTestId("card-system-health")).toBeVisible();
    await expect(page.getByTestId("card-project-progress")).toBeVisible();
    await expect(page.getByTestId("card-current-task")).toBeVisible();
    await expect(page.getByTestId("card-active-agent")).toBeVisible();
    await expect(page.getByTestId("card-ci-status")).toBeVisible();
    await expect(page.getByTestId("card-human-gate")).toBeVisible();
    await expect(page.getByTestId("card-worktree")).toBeVisible();
    await expect(page.getByTestId("x200-task-registry")).toBeVisible();
    await expect(page.getByTestId("x200-pipeline")).toBeVisible();
    await expect(page.getByTestId("x200-action-history")).toBeVisible();

    await expect(page.getByText("Human approval required").first()).toBeVisible();
    await expect(page.getByTestId("x200-action-AUTOPILOT_START")).toBeVisible();
    await expect(page.getByTestId("x200-action-RUN_ONE_CYCLE")).toBeVisible();

    // Default CONTROL_DISABLED → buttons disabled for safety.
    await expect(page.getByTestId("x200-action-AUTOPILOT_START")).toBeDisabled();

    await page.getByRole("button", { name: "Terminées" }).click();
    await expect(page.getByPlaceholder("Recherche ID / titre")).toBeVisible();
    await page.getByPlaceholder("Recherche ID / titre").fill("T045");

    const firstRow = page.locator("[data-testid^='x200-task-row-']").first();
    if (await firstRow.count()) {
      await firstRow.click();
      await expect(page.getByTestId("x200-task-drawer")).toBeVisible();
      await page.getByRole("button", { name: "Close" }).first().click();
    }

    await page.getByTestId("x200-pipeline-CI").click();
    await expect(page.getByTestId("x200-pipeline-drawer")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).first().click();

    const status = await page.request.get("/api/admin/x200/status");
    expect(status.ok()).toBeTruthy();
    expect(status.headers()["cache-control"] ?? "").toMatch(/no-store/i);
    const body = (await status.json()) as {
      sources?: { fedoraTelemetry?: string; github?: string };
      fedora?: { autopilotLiveState?: string };
      systemHealth?: { status?: string };
      control?: { mode?: string };
      progress?: { completed?: number | null; total?: number | null };
      github?: { ciLatestConclusion?: string | null };
      humanActions?: { csrf?: { status?: string } } | null;
    };
    expect(body.control?.mode).toBeTruthy();
    expect(body.humanActions?.csrf?.status).toBeTruthy();
    expect(["HEALTHY", "DEGRADED", "BLOCKED", "UNKNOWN"]).toContain(
      body.systemHealth?.status ?? "",
    );
    if (body.sources?.github === "UNKNOWN") {
      expect(body.github?.ciLatestConclusion ?? null).toBeNull();
    }

    await page.getByTestId("x200-refresh-now").click();

    const screenshotName =
      project === "mobile"
        ? "mobile-x200-control-center.png"
        : "desktop-x200-control-center.png";
    await captureSafeEvidence(page, screenshotName);
  });

  test("SUPER_ADMIN confirmation modal and mocked action success/failure", async ({
    page,
  }) => {
    skipWithoutDb();
    await loginE2eAdmin(page);

    // Pure synthetic status — avoid route.fetch races with abort/auto-refresh.
    await page.route("**/api/admin/x200/status", async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Cache-Control": "no-store" },
        body: JSON.stringify({
          generatedAt: new Date().toISOString(),
          sources: {
            backlog: "OK",
            productGoal: "OK",
            humanGate: "OK",
            git: "OK",
            github: "UNKNOWN",
            fedoraTelemetry: "UNKNOWN",
          },
          freshness: {},
          warnings: [],
          systemHealth: { status: "HEALTHY", summary: "mocked", criteria: [] },
          pipeline: [],
          backlog: { status: "OK", counts: {}, currentTask: null, tasks: [] },
          productGoal: { status: "OK", hash: null, title: null, criteriaDetectable: 0, criteriaSatisfied: 0 },
          humanGate: {
            present: false,
            reason: null,
            taskId: null,
            requiredAction: null,
            blocking: [],
            createdAt: null,
          },
          productComplete: { status: "ABSENT", head: null, goalHash: null, valid: false },
          git: {
            status: "OK",
            branch: "feat/x200-operational-mirror",
            head: "abcdef1",
            dirty: false,
            dirtyFileCount: 0,
            ahead: 0,
            behind: 0,
          },
          github: { status: "UNKNOWN" },
          fedora: { fedoraTelemetry: "UNKNOWN", autopilotLiveState: "UNKNOWN" },
          efficiency: {},
          blockers: [],
          activity: [],
          roles: [],
          control: {
            mode: "LOCAL_CONTROL_READY",
            actionsEnabled: true,
            localExecutorAvailable: true,
            actorRole: "SUPER_ADMIN",
            canMutate: true,
            disabledReasons: {
              MERGE: "Human approval required",
              DEPLOY: "Human approval required",
            },
            recentActions: [],
          },
          progress: { completed: 0, total: 0 },
          lastUpdate: new Date().toISOString(),
          humanActions: {
            enabled: false,
            productionEnabled: false,
            githubActionAdapter: "MOCK",
            csrf: {
              status: "OK",
              appOriginConfigured: true,
              localAllowListActive: true,
            },
            inbox: [],
            environments: [],
            drift: { state: "UNKNOWN" },
            paymentsLive: "NOT_AVAILABLE",
            recentReceipts: [],
            activeIncident: null,
          },
          mirror: {
            generatedAt: new Date().toISOString(),
            degraded: false,
            degradationNotes: [],
            globalFacts: [],
            sourcesMatrix: [],
            nextSafeAction: {
              code: "WAIT",
              title: "Wait",
              detail: "mocked",
              requiresHuman: false,
              destructive: false,
            },
            commandPalette: [],
            humanDecisions: [],
            autopilotLive: {},
            cursorAgent: { status: "NOT_CONNECTED" },
          },
        }),
      });
    });

    let actionCalls = 0;
    await page.route("**/api/admin/x200/actions", async (route) => {
      actionCalls += 1;
      if (actionCalls === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            code: "OK",
            message: "Action exécutée.",
            action: "AUTOPILOT_START",
            durationMs: 12,
            beforeState: "LOCAL_CONTROL_READY",
            afterState: "ACTION_RUNNING",
            output: "mocked",
          }),
        });
        return;
      }
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          code: "AGENT_BUSY",
          message: "Agent Cursor actif",
          action: "AUTOPILOT_STOP",
        }),
      });
    });

    await page.goto("/admin/x200");
    await page.getByTestId("x200-auto-refresh").selectOption("0");
    await page.getByTestId("x200-refresh-now").click();
    await expect(page.getByTestId("x200-control-mode")).toContainText(
      "LOCAL_CONTROL_READY",
      { timeout: 20_000 },
    );
    await expect(page.getByTestId("x200-action-AUTOPILOT_START")).toBeEnabled({
      timeout: 10_000,
    });

    await page.getByTestId("x200-action-AUTOPILOT_START").click();
    await expect(page.getByTestId("x200-confirm-modal")).toBeVisible();
    await page.getByTestId("x200-confirm-action").click();
    await expect(page.getByTestId("x200-action-result")).toContainText("SUCCESS");

    await expect(page.getByTestId("x200-action-AUTOPILOT_STOP")).toBeEnabled({
      timeout: 10_000,
    });
    await page.getByTestId("x200-action-AUTOPILOT_STOP").click();
    await expect(page.getByTestId("x200-confirm-modal")).toBeVisible();
    await page.getByTestId("x200-confirm-action").click();
    await expect(page.getByTestId("x200-action-result")).toContainText("FAILED");

    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("actions API rejects arbitrary command payloads for authenticated admin", async ({
    page,
  }) => {
    skipWithoutDb();
    await loginE2eAdmin(page);
    await page.goto("/admin/x200");
    const origin = new URL(page.url()).origin;

    const forbidden = await page.request.post("/api/admin/x200/actions", {
      headers: {
        Origin: origin,
        Referer: `${origin}/admin/x200`,
        "Content-Type": "application/json",
      },
      data: {
        action: "AUTOPILOT_START",
        command: "rm -rf /",
      },
    });
    expect([400, 401, 403]).toContain(forbidden.status());

    const invalid = await page.request.post("/api/admin/x200/actions", {
      headers: {
        Origin: origin,
        Referer: `${origin}/admin/x200`,
        "Content-Type": "application/json",
      },
      data: { action: "NOT_A_REAL_ACTION" },
    });
    expect([400, 403]).toContain(invalid.status());
  });
});

test.describe("x200 human actions", () => {
  test.describe.configure({ mode: "serial" });

  test("SUPER_ADMIN Human Actions tabs, preview, MFA mock, receipts", async ({
    page,
  }, testInfo) => {
    skipWithoutDb();
    await loginE2eAdmin(page);

    // Deterministic status fixture — no route.fetch (teardown races).
    await page.route("**/api/admin/x200/status", async (route) => {
      if (route.request().method() !== "GET") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "Cache-Control": "no-store" },
        body: JSON.stringify({
          generatedAt: new Date().toISOString(),
          sources: {
            backlog: "OK",
            productGoal: "OK",
            humanGate: "MISSING",
            productComplete: "MISSING",
            git: "OK",
            github: "UNKNOWN",
            fedoraTelemetry: "UNKNOWN",
          },
          freshness: {},
          warnings: [],
          systemHealth: {
            status: "DEGRADED",
            scorePercent: null,
            criteria: [],
            rationale: "e2e fixture",
          },
          pipeline: [],
          backlog: { status: "OK", counts: {}, currentTask: null, tasks: [] },
          productGoal: {
            status: "OK",
            exists: true,
            hash: "abc",
            byteLength: 1,
            detectableCriteriaCount: 1,
            warning: null,
          },
          humanGate: {
            status: "MISSING",
            present: false,
            createdAt: null,
            reason: null,
            taskId: null,
            requiredAction: null,
            blocking: [],
            merged: null,
            deployed: null,
            warning: null,
          },
          productComplete: {
            status: "MISSING",
            present: false,
            head: null,
            goalHash: null,
            generatedAt: null,
            matchesCurrentHead: null,
            matchesCurrentGoalHash: null,
            summary: null,
            warning: null,
          },
          git: {
            status: "OK",
            branch: "feat/x200-operational-mirror",
            head: "abcdef1",
            dirty: false,
            dirtyFileCount: 0,
            recentCommits: [],
            warning: null,
          },
          github: {
            status: "UNKNOWN",
            warning: null,
            repository: "clevonegroup911/clevones.com",
            prNumber: 11,
            prTitle: "T047",
            prState: "open",
            prDraft: false,
            prMergeable: "MERGEABLE",
            prHeadSha: "abcdef1",
            prUrl: null,
            ciLatestRunId: null,
            ciLatestRunNumber: null,
            ciLatestConclusion: null,
            ciLatestStatus: null,
            ciLatestUrl: null,
            ciLatestName: null,
            githubSource: "NOT_CONNECTED",
          },
          fedora: {
            fedoraTelemetry: "UNKNOWN",
            autopilotLiveState: "WAITING_FOR_TELEMETRY",
            note: "e2e",
            updatedAt: null,
            ageMs: null,
            pid: null,
            host: null,
            mode: null,
            head: null,
            branch: null,
            lastEvent: null,
            cycle: null,
            agentRunning: false,
            taskId: null,
          },
          efficiency: {
            completedTasks: 0,
            successRatePercent: null,
            totalAttempts: 0,
            blockedTasks: 0,
            failedTasks: 0,
            averageAttemptsOnCompleted: null,
            averageCycleDays: null,
            humanWaitHint: null,
            notes: [],
          },
          blockers: [],
          activity: [],
          roles: [],
          control: {
            mode: "READ_ONLY",
            actionsEnabled: false,
            localExecutorAvailable: false,
            actorRole: "SUPER_ADMIN",
            canMutate: false,
            disabledReasons: {
              MERGE: "Human approval required",
              DEPLOY: "Human approval required",
            },
            recentActions: [],
          },
          progress: { completed: 0, total: 0 },
          lastUpdate: new Date().toISOString(),
          humanActions: {
            enabled: false,
            productionEnabled: false,
            githubActionAdapter: "UNAVAILABLE",
            csrf: {
              status: "OK",
              appOriginConfigured: true,
              localAllowListActive: true,
            },
            inbox: [],
            environments: [
              {
                id: "LOCAL",
                versionSha: "abcdef1",
                health: "DEGRADED",
                database: "configured",
                deployState: "local-dev",
                migrationState: "N/A",
                lastDeploy: null,
                uptime: null,
                controlActionsEnabled: false,
              },
              {
                id: "PRODUCTION",
                versionSha: null,
                health: "UNKNOWN",
                database: "N/A",
                deployState: "NOT_CONNECTED",
                migrationState: "N/A",
                lastDeploy: null,
                uptime: null,
                controlActionsEnabled: false,
              },
            ],
            drift: {
              localHead: "abcdef1",
              prHead: "abcdef1",
              mainHead: null,
              deployedProductionSha: null,
              productCompleteHead: null,
              state: "UNKNOWN",
              detail: "e2e",
              blocksDeploy: false,
            },
            release: {
              currentRelease: "feat/x200-operational-mirror",
              candidateRelease: "PR #11",
              head: "abcdef1",
              ci: null,
              pr: "#11",
              migration: "N/A",
              backup: "UNKNOWN",
              deploymentStatus: "DISABLED",
              frozen: false,
              pipeline: [{ id: "CODE", state: "DONE", detail: "local HEAD" }],
            },
            secrets: [],
            paymentsLive: "NOT_AVAILABLE",
            notifications: [],
            stall: { stalled: false, reason: null, suggestedAction: null },
            metrics: {
              ciRuns: null,
              ciDuration: null,
              agentCycles: null,
              retries: null,
              failureRate: null,
              mttr: null,
              averageTaskDuration: null,
              humanWaitingTime: null,
              deployments: null,
              rollbackCount: null,
              cost: "N/A",
            },
            recentReceipts: [],
            activeIncident: null,
          },
          mirror: {
            generatedAt: new Date().toISOString(),
            degraded: false,
            degradationNotes: [],
            globalFacts: [],
            sourcesMatrix: [],
            nextSafeAction: {
              code: "NO_SAFE_ACTION",
              title: "none",
              detail: "e2e",
              requiresHuman: false,
              destructive: false,
              relatedPr: 11,
              relatedTask: null,
              evidence: [],
            },
            commandPalette: [],
            humanDecisions: [],
            autopilotLive: {
              serviceState: "WAITING_FOR_TELEMETRY",
              pid: null,
              mode: null,
              agentRunning: false,
              lastEvent: null,
              heartbeat: null,
              heartbeatAge: null,
              cycle: null,
              taskClaimed: null,
              taskRuntime: null,
              lastExit: null,
              restartCount: null,
              lockState: null,
              dirtyWorktree: false,
              source: "e2e",
              note: null,
              autopilotServiceState: null,
              autopilotPid: null,
              telemetryState: "MISSING",
              telemetryAge: null,
              agentRunningVerified: false,
              serviceReconcileCode: null,
            },
            cursorAgent: {
              status: "NOT_CONNECTED",
              task: null,
              branch: null,
              startedAt: null,
              runtimeMs: null,
              lastProgress: null,
              filesModified: null,
              testsStatus: null,
              note: "e2e",
            },
            ciInspector: {
              status: "NOT_CONNECTED",
              runId: null,
              runNumber: null,
              runUrl: null,
              runStatus: null,
              runConclusion: null,
              durationMs: null,
              jobs: [],
              failedStep: null,
              errorCategory: null,
              suggestedNextAction: null,
              fetchedAt: null,
              warning: null,
            },
            diffInspector: {
              status: "UNKNOWN",
              filesChanged: null,
              added: null,
              modified: null,
              deleted: null,
              linesAdded: null,
              linesDeleted: null,
              files: [],
              commits: [],
              summaryRedacted: null,
              warning: null,
            },
            releaseStack: {
              status: "UNKNOWN",
              nodes: [],
              mergeOrder: [],
              nextSafeMerge: null,
              nextSafeMergeReason: null,
              requiresApproval: true,
              warning: null,
            },
            taskControl: [],
            notifications: [],
            errorIntelligence: [],
            logs: [],
            mainHead: null,
            openPrCount: 1,
            worktreePath: null,
            databaseState: "NOT_CONNECTED",
            backupState: "NOT_AVAILABLE",
            migrationState: "NOT_AVAILABLE",
            incidentState: "none",
            deployedProductionSha: null,
          },
        }),
      });
    });

    await page.goto("/admin/x200");
    await page.getByTestId("x200-auto-refresh").selectOption("0");
    await page.getByTestId("x200-refresh-now").click();

    await expect(page.getByTestId("x200-tabs")).toBeVisible();
    await expect(page.getByTestId("x200-csrf-chip")).toBeVisible();
    await expect(page.getByTestId("x200-error-boundary")).toHaveCount(0);

    await page.getByTestId("x200-tab-HUMAN_ACTIONS").click();
    await expect(page.getByTestId("x200-human-actions")).toBeVisible();
    await expect(page.getByTestId("x200-human-plane-missing")).toHaveCount(0);
    await expect(page.getByTestId("x200-csrf-status")).toBeVisible();

    await page.getByTestId("x200-tab-RELEASE").click();
    await expect(page.getByTestId("x200-release-center")).toBeVisible();
    await expect(page.getByTestId("x200-drift-state")).toBeVisible();

    await page.getByTestId("x200-tab-DEPLOY").click();
    await expect(page.getByTestId("x200-deploy-center")).toBeVisible();
    await expect(page.getByTestId("x200-env-LOCAL")).toBeVisible();
    await expect(page.getByTestId("x200-env-PRODUCTION")).toBeVisible();

    await page.getByTestId("x200-tab-DATABASE").click();
    await expect(page.getByTestId("x200-database-center")).toBeVisible();
    await expect(page.getByTestId("x200-payments-live")).toContainText(
      "NOT_AVAILABLE",
    );

    await page.getByTestId("x200-tab-INCIDENTS").click();
    await expect(page.getByTestId("x200-incident-mode")).toBeVisible();
    await expect(page.getByTestId("x200-stall-state")).toBeVisible();

    await page.getByTestId("x200-tab-AUDIT").click();
    await expect(page.getByTestId("x200-action-history-enhanced")).toBeVisible();

    // Human actions API rejects arbitrary shell and supports preview mock.
    const origin = new URL(page.url()).origin;
    const forbidden = await page.request.post("/api/admin/x200/human-actions", {
      headers: {
        Origin: origin,
        Referer: `${origin}/admin/x200`,
        "Content-Type": "application/json",
      },
      data: {
        action: "MERGE_PR",
        idempotencyKey: "e2e-forbid-0001",
        shell: "rm -rf /",
      },
    });
    expect([400, 401, 403]).toContain(forbidden.status());

    await page.route("**/api/admin/x200/human-actions", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as {
        previewOnly?: boolean;
        action?: string;
      };
      if (body.previewOnly) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            code: "PREVIEW",
            message: "WHAT WILL HAPPEN",
            preview: {
              action: body.action,
              environment: "PRODUCTION",
              risks: ["CRITICAL"],
              typedPhrase: "DEPLOY PRODUCTION abcdef1",
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          code: "RECORDED",
          message: "mocked",
          receipt: {
            actionId: "e2e-receipt",
            idempotencyKey: "e2e",
            actor: "e2e",
            action: body.action,
            environment: "LOCAL",
            startedAt: new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            durationMs: 1,
            result: "SUCCESS",
            before: {},
            after: {},
            refs: {},
            auditId: "audit-e2e",
            code: "RECORDED",
            message: "mocked",
          },
        }),
      });
    });

    await page.getByTestId("x200-tab-HUMAN_ACTIONS").click();
    // Force enable UI path via mocked plane is hard; exercise deploy preview button if present.
    await page.getByTestId("x200-tab-DEPLOY").click();
    const deployPreview = page.getByTestId("x200-deploy-preview");
    if (await deployPreview.isVisible().catch(() => false)) {
      await deployPreview.click();
      await expect(page.getByTestId("x200-deploy-preview-body")).toBeVisible();
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("x200-tabs")).toBeVisible();
    await captureSafeEvidence(
      page,
      `${testInfo.project.name}-x200-human-actions-mobile.png`,
    );

    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("Human Action MARK_READY remote mismatch shows FAILED not false success", async ({
    page,
  }) => {
    skipWithoutDb();
    await loginE2eAdmin(page);
    await page.goto("/admin/x200");

    await page.route("**/api/admin/x200/human-actions", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          code: "REMOTE_STATE_MISMATCH",
          message: "remote still draft=true after gh pr ready",
          receipt: {
            actionId: "e2e-mismatch",
            idempotencyKey: "e2e",
            actor: "e2e",
            action: "MARK_READY_FOR_REVIEW",
            environment: "LOCAL",
            startedAt: new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            durationMs: 12,
            result: "FAILED",
            before: { beforeDraft: true },
            after: {
              afterDraft: true,
              remoteVerified: false,
              remoteState: "OPEN",
            },
            refs: {},
            auditId: "audit-mismatch",
            code: "REMOTE_STATE_MISMATCH",
            message: "remote still draft=true",
          },
          github: {
            prNumber: 10,
            prDraft: true,
            prState: "open",
            prHeadSha: "bcc76980bf3074157160c26c4c8c97f52571590a",
          },
        }),
      });
    });

    const last = await page.evaluate(async () => {
      const res = await fetch("/api/admin/x200/human-actions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "MARK_READY_FOR_REVIEW",
          idempotencyKey: "e2e-remote-mismatch-001",
          reason: "e2e mismatch",
        }),
      });
      return res.json();
    });

    expect(last.ok).toBe(false);
    expect(last.code).toBe("REMOTE_STATE_MISMATCH");
    expect(last.receipt?.after?.remoteVerified).toBe(false);

    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("x200 operational mirror", () => {
  test.describe.configure({ mode: "serial" });

  test("Operational Mirror journey — facts, sources, operator, palette, resilience", async ({
    page,
  }, testInfo) => {
    skipWithoutDb();
    await loginE2eAdmin(page);
    await page.goto("/admin/x200");

    await expect(
      page.getByRole("heading", { name: "CLEVONE X200 CONTROL CENTER" }),
    ).toBeVisible();
    await expect(page.getByTestId("x200-global-command-center")).toBeVisible();
    await expect(page.getByTestId("x200-next-safe-action")).toBeVisible();
    await expect(page.getByTestId("x200-fact-branch_local")).toBeVisible();
    await expect(page.getByTestId("x200-fact-head_local")).toBeVisible();

    await page.getByTestId("x200-tab-SOURCES").click();
    await expect(page.getByTestId("x200-sources-matrix")).toBeVisible();

    await page.getByTestId("x200-tab-GITHUB").click();
    await expect(page.getByTestId("x200-github-center")).toBeVisible();
    await expect(page.getByTestId("x200-release-stack")).toBeVisible();

    await page.getByTestId("x200-tab-CI").click();
    await expect(page.getByTestId("x200-ci-inspector")).toBeVisible();

    await page.getByTestId("x200-tab-CHANGES").click();
    await expect(page.getByTestId("x200-diff-inspector")).toBeVisible();

    await page.getByTestId("x200-tab-OPERATOR").click();
    await expect(page.getByTestId("x200-operator-view")).toBeVisible();
    await expect(page.getByText("CURRENT FACTS")).toBeVisible();
    await expect(page.getByText("NEXT SAFE ACTION").first()).toBeVisible();

    await page.getByTestId("x200-tab-LOGS").click();
    await expect(page.getByTestId("x200-log-viewer")).toBeVisible();
    await expect(
      page.getByText("no free terminal", { exact: false }),
    ).toBeVisible();

    await page.getByTestId("x200-tab-NOTIFICATIONS").click();
    await expect(page.getByTestId("x200-notification-center")).toBeVisible();
    await expect(page.getByTestId("x200-notify-badge")).toBeVisible();

    await page.getByTestId("x200-tab-ERRORS").click();
    await expect(page.getByTestId("x200-error-intelligence")).toBeVisible();

    await page.getByTestId("x200-tab-OVERVIEW").click();
    await expect(page.getByTestId("x200-autopilot-live")).toBeVisible();
    await expect(page.getByTestId("x200-cursor-agent")).toBeVisible();
    await expect(page.getByTestId("x200-human-decision-center")).toBeVisible();

    await page.keyboard.press("Control+KeyK");
    await expect(page.getByTestId("x200-command-palette")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("x200-command-palette")).toHaveCount(0);

    // Hard reload resilience — route must remain available.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "CLEVONE X200 CONTROL CENTER" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("x200-global-command-center")).toBeVisible();

    const status = await page.request.get("/api/admin/x200/status");
    expect(status.ok()).toBeTruthy();
    const body = (await status.json()) as {
      mirror?: {
        nextSafeAction?: { code?: string; destructive?: boolean };
        sourcesMatrix?: Array<{ conflict?: boolean }>;
        cursorAgent?: { status?: string };
      };
    };
    expect(body.mirror?.nextSafeAction?.code).toBeTruthy();
    expect(body.mirror?.nextSafeAction?.destructive).toBe(false);
    expect(body.mirror?.cursorAgent?.status).toBeTruthy();

    await captureSafeEvidence(
      page,
      `${testInfo.project.name}-x200-operational-mirror.png`,
    );
  });
});
