#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { buildAutoplanPrompt, hashFileIfExists } from "./lib/x200-autoplan.mjs";
import { decideAfterAutoplan, decideSupervisorAction } from "./lib/x200-autopilot-cycle.mjs";
import {
  autopilotDisabledReason,
  buildAgentArgs,
  buildAgentEnv,
  filterTrustedComments,
  findSecretFiles,
  isSecretFileName,
  ownerPushCommand,
  workBranchProblem,
} from "./lib/x200-autopilot-guard.mjs";
import { buildFastLanePrompt } from "./lib/x200-autopilot-prompts.mjs";
import {
  acquireLock,
  releaseLock,
  resolveAutopilotLockPath,
} from "./lib/x200-autopilot-lock.mjs";
import { buildTelemetryPayload, writeTelemetryFile } from "./lib/x200-telemetry.mjs";

const ROOT = process.cwd();
const STATE_DIR = resolve(ROOT, ".x200");
const LOCK = resolveAutopilotLockPath(ROOT);
const GATE = resolve(STATE_DIR, "HUMAN_GATE.json");
const COMPLETE = resolve(STATE_DIR, "PRODUCT_COMPLETE.json");
const BACKLOG = resolve(ROOT, "backlog.json");
const PRODUCT_GOAL = resolve(ROOT, "PRODUCT_GOAL.md");
const DEFAULT_SLEEP_MS = Number(process.env.X200_AUTOPILOT_POLL_MS || 60000);
const DEFAULT_AGENT_TIMEOUT_MS = Number(process.env.X200_AGENT_TIMEOUT_MS || 3300000);
const MAX_STALLS = 3;

let lockOwned = false;
let shuttingDown = false;

function parseArgs(argv) {
  const flags = new Set(argv.filter((arg) => arg.startsWith("--") && !arg.includes("=")));
  const value = (name, fallback = null) => {
    const prefix = `${name}=`;
    const inline = argv.find((arg) => arg.startsWith(prefix));
    if (inline) return inline.slice(prefix.length);
    const index = argv.indexOf(name);
    if (index >= 0 && argv[index + 1] && !argv[index + 1].startsWith("--")) return argv[index + 1];
    return fallback;
  };
  return {
    daemon: flags.has("--daemon"),
    once: flags.has("--once"),
    dryRun: flags.has("--dry-run"),
    model: value("--model", process.env.X200_CURSOR_MODEL || null),
    maxCycles: Number(value("--max-cycles", process.env.X200_AUTOPILOT_MAX_CYCLES || 200)),
    sleepMs: Number(value("--poll-ms", DEFAULT_SLEEP_MS)),
    agentTimeoutMs: Number(value("--agent-timeout-ms", DEFAULT_AGENT_TIMEOUT_MS)),
  };
}

function run(command, args = [], options = {}) {
  return spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    env: options.env || process.env,
    stdio: options.inherit ? "inherit" : "pipe",
    timeout: options.timeout,
  });
}

function commandExists(command) {
  const result = run("bash", ["-lc", `command -v ${command}`]);
  return result.status === 0;
}

function detectAgent() {
  if (process.env.X200_AGENT_BIN) return process.env.X200_AGENT_BIN;
  if (commandExists("cursor-agent")) return "cursor-agent";
  if (commandExists("agent")) return "agent";
  return null;
}

function readBacklog() {
  return JSON.parse(readFileSync(BACKLOG, "utf8"));
}

function readCompletionMarker() {
  if (!existsSync(COMPLETE)) return null;
  try {
    return JSON.parse(readFileSync(COMPLETE, "utf8"));
  } catch {
    return null;
  }
}

function statusSnapshot() {
  const head = run("git", ["rev-parse", "HEAD"]);
  const branch = run("git", ["branch", "--show-current"]);
  const backlog = existsSync(BACKLOG) ? readFileSync(BACKLOG) : Buffer.from("");
  const hash = createHash("sha256").update(backlog).digest("hex");
  return {
    head: head.status === 0 ? head.stdout.trim() : "unknown",
    branch: branch.status === 0 ? branch.stdout.trim() : "unknown",
    backlogHash: hash,
  };
}

function gitDirty() {
  const result = run("git", ["status", "--porcelain"]);
  return result.status !== 0 || Boolean(result.stdout.trim());
}

function validate() {
  const result = run("npm", ["run", "--silent", "x200:validate"]);
  if (result.status !== 0) {
    process.stderr.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    return false;
  }
  return true;
}

function selectedReadyTask(backlog) {
  const result = run("node", ["scripts/next-task.mjs", "--json"]);
  if (result.status === 0) {
    try {
      const payload = JSON.parse(result.stdout);
      if (payload.nextTaskId) {
        return backlog.tasks.find((task) => task.id === payload.nextTaskId) || null;
      }
    } catch {
      // Fall through to a deterministic safe fallback.
    }
  }
  return backlog.tasks.find((task) => task.status === "PRÊTE" && !task.requiresHuman) || null;
}

function writeGate(reason, tasks = [], details = null) {
  mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    host: hostname(),
    reason,
    tasks: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      requiresHuman: task.requiresHuman,
      nextAction: task.nextAction || null,
    })),
    ...(details ? { details } : {}),
  };
  writeFileSync(GATE, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(`HUMAN_GATE ${reason}: ${tasks.map((task) => task.id).join(", ") || "none"}\n`);
}

function clearGate() {
  if (existsSync(GATE)) rmSync(GATE, { force: true });
}

function promptFor(backlog) {
  const busy = backlog.tasks.some((task) => task.status === "EN_COURS" || task.status === "EN_CONTRÔLE");
  const inControl = backlog.tasks.some((task) => task.status === "EN_CONTRÔLE");
  return buildFastLanePrompt(backlog, {
    selectedTask: busy ? null : selectedReadyTask(backlog),
    githubContext: inControl ? collectGithubContext() : null,
  });
}

/**
 * CI state and trusted comments of the current branch's PR, read by the
 * supervisor (the agent has no GitHub access). Comments from anyone but the
 * owner or a collaborator are dropped before the agent sees anything.
 */
function collectGithubContext() {
  const branch = statusSnapshot().branch;
  const pr = run("gh", ["pr", "view", branch, "--json", "number,state,headRefOid,statusCheckRollup"], { timeout: 30000 });
  if (pr.status !== 0) return null;
  let view;
  try {
    view = JSON.parse(pr.stdout);
  } catch {
    return null;
  }
  const repo = run("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], { timeout: 30000 });
  let comments = { kept: [], ignored: 0 };
  if (repo.status === 0 && /^[\w.-]+\/[\w.-]+$/.test(repo.stdout.trim()) && Number.isInteger(view.number)) {
    const raw = run("gh", ["api", `repos/${repo.stdout.trim()}/issues/${view.number}/comments?per_page=100`], { timeout: 30000 });
    if (raw.status === 0) {
      try {
        comments = filterTrustedComments(JSON.parse(raw.stdout));
      } catch {
        comments = { kept: [], ignored: 0 };
      }
    }
  }
  return {
    branch,
    pullRequest: { number: view.number, state: view.state, headSha: view.headRefOid },
    checks: (view.statusCheckRollup || []).map((check) => ({
      name: check.name || check.context || null,
      status: check.status || check.state || null,
      conclusion: check.conclusion || null,
    })),
    trustedComments: comments.kept,
    ignoredComments: comments.ignored,
  };
}

/** Secret files in the work tree or at the root of the main checkout. Names only. */
function secretFilesPresent() {
  const listing = run("git", [
    "ls-files", "-z", "--others",
    "-x", "node_modules", "-x", ".next", "-x", ".next-e2e",
    "-x", "tests/e2e/report", "-x", "tests/e2e/test-results",
  ]);
  const found = findSecretFiles(listing.stdout || "");
  const common = run("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (common.status === 0) {
    const mainRoot = dirname(common.stdout.trim());
    if (mainRoot !== ROOT) {
      for (const name of readdirSync(mainRoot)) {
        if (isSecretFileName(name)) found.push(join(mainRoot, name));
      }
    }
  }
  return found;
}

function localMainRef() {
  const result = run("git", ["rev-parse", "--verify", "--quiet", "refs/heads/main"]);
  return result.status === 0 ? result.stdout.trim() : null;
}

/** Local commits that origin does not have yet (after a read-only fetch). */
function unpushedCommitCount() {
  run("git", ["fetch", "--quiet", "origin"], { timeout: 60000 });
  const result = run("git", ["rev-list", "--count", "HEAD", "--not", "--remotes=origin"]);
  return result.status === 0 ? Number(result.stdout.trim()) : null;
}

let emptyGhConfigDir = null;
function agentEnv() {
  if (!emptyGhConfigDir) {
    // Empty gh configuration: no token, so gh and git credential lookups fail.
    emptyGhConfigDir = mkdtempSync(join(tmpdir(), "x200-agent-gh-"));
  }
  return buildAgentEnv(process.env, { emptyGhConfigDir });
}

/**
 * Hard checks before every agent run. Returns a gate reason or null.
 */
function preflight() {
  const disabled = autopilotDisabledReason({ env: process.env, root: ROOT });
  if (disabled) return { reason: "AUTOPILOT_DISABLED", details: { by: disabled }, code: 0 };
  const branchProblem = workBranchProblem(statusSnapshot().branch);
  if (branchProblem) return { reason: branchProblem, details: null, code: 7 };
  const secrets = secretFilesPresent();
  if (secrets.length) return { reason: "SECRET_FILES_PRESENT", details: { files: secrets }, code: 8 };
  const unpushed = unpushedCommitCount();
  if (unpushed === null) return { reason: "GIT_STATE_UNKNOWN", details: null, code: 3 };
  if (unpushed > 0) {
    return {
      reason: "PUSH_APPROVAL_REQUIRED",
      details: { commits: unpushed, command: ownerPushCommand(statusSnapshot().branch) },
      code: 11,
      wait: true,
    };
  }
  return null;
}

/** After an agent run: main must be untouched and the branch unchanged. */
function postflight(before) {
  const branch = statusSnapshot().branch;
  if (workBranchProblem(branch) || branch !== before.branch || localMainRef() !== before.main) {
    return { reason: "MAIN_OR_BRANCH_CHANGED_BY_AGENT", details: { before: before.branch, after: branch }, code: 9 };
  }
  return null;
}

function launchAgent(agentBin, prompt, options, label = "AUTOPILOT") {
  const args = buildAgentArgs({ model: options.model, prompt });
  process.stdout.write(`${label}_AGENT_START bin=${agentBin}\n`);
  const result = run(agentBin, args, { inherit: true, timeout: options.agentTimeoutMs, env: agentEnv() });
  if (result.error?.code === "ETIMEDOUT") {
    process.stderr.write(`${label}_AGENT_TIMEOUT — un nouvel agent reprendra au cycle suivant.\n`);
    return 124;
  }
  return result.status ?? 1;
}

function releaseOwnedLock() {
  if (!lockOwned) return;
  const result = releaseLock(LOCK);
  if (result.released) lockOwned = false;
}

function installSignalHandlers() {
  const onSignal = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(`AUTOPILOT_SIGNAL signal=${signal} pid=${process.pid}\n`);
    releaseOwnedLock();
    process.exit(143);
  };
  process.on("SIGTERM", () => onSignal("SIGTERM"));
  process.on("SIGINT", () => onSignal("SIGINT"));
}

function writeBootLine(options, snapshot) {
  const mode = options.daemon ? "daemon" : options.once ? "once" : "single";
  process.stdout.write(
    `AUTOPILOT_BOOT timestamp=${new Date().toISOString()} pid=${process.pid} host=${hostname()} `
    + `mode=${mode} HEAD=${snapshot.head} branch=${snapshot.branch}\n`,
  );
}

function telemetryMode(options) {
  return options.daemon ? "daemon" : options.once ? "once" : "single";
}

function currentTaskId(backlog) {
  const active = backlog?.tasks?.find((task) => task.status === "EN_COURS" || task.status === "EN_CONTRÔLE");
  return active?.id || null;
}

function publishTelemetry(options, {
  lastEvent,
  cycle = 0,
  agentRunning = false,
  taskId = null,
  snapshot = null,
} = {}) {
  const snap = snapshot || statusSnapshot();
  const payload = buildTelemetryPayload({
    mode: telemetryMode(options),
    head: snap.head === "unknown" ? null : snap.head,
    branch: snap.branch === "unknown" ? null : snap.branch,
    lastEvent,
    cycle,
    agentRunning,
    taskId,
  });
  writeTelemetryFile(payload, { root: ROOT });
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const disabled = autopilotDisabledReason({ env: process.env, root: ROOT });
  if (disabled) {
    process.stdout.write(`AUTOPILOT_DISABLED by=${disabled}\n`);
    return 0;
  }
  const agentBin = detectAgent();
  if (!agentBin && !options.dryRun) {
    process.stderr.write("Cursor CLI introuvable. Installer Cursor CLI puis lancer `cursor-agent login` (ou `agent login`).\n");
    return 2;
  }

  installSignalHandlers();

  const lockResult = acquireLock(LOCK);
  if (!lockResult.ok) {
    return lockResult.code === "AUTOPILOT_LOCK_INVALID" ? 2 : 2;
  }
  lockOwned = true;

  writeBootLine(options, statusSnapshot());
  publishTelemetry(options, { lastEvent: "BOOT", cycle: 0, agentRunning: false });

  let stalls = 0;
  let cycles = 0;
  try {
    while (!shuttingDown && cycles < options.maxCycles) {
      cycles += 1;
      if (!existsSync(BACKLOG)) {
        process.stderr.write("backlog.json introuvable.\n");
        return 2;
      }
      if (!existsSync(PRODUCT_GOAL)) {
        writeGate("PRODUCT_GOAL_MISSING", []);
        return 2;
      }
      if (gitDirty()) {
        writeGate("WORKTREE_DIRTY_BEFORE_AUTOPILOT", []);
        return 3;
      }
      if (!validate()) {
        writeGate("X200_VALIDATE_FAILED", []);
        return 4;
      }
      if (!options.dryRun) {
        const blocked = preflight();
        if (blocked) {
          if (blocked.reason === "AUTOPILOT_DISABLED") {
            process.stdout.write(`AUTOPILOT_DISABLED by=${blocked.details.by}\n`);
            return 0;
          }
          writeGate(blocked.reason, [], blocked.details);
          if (blocked.wait && options.daemon && !options.once) {
            process.stdout.write(`AUTOPILOT_WAIT reason=${blocked.reason} ms=${options.sleepMs}\n`);
            await sleep(options.sleepMs);
            cycles -= 1;
            continue;
          }
          return blocked.code;
        }
      }

      const backlog = readBacklog();
      const humanReady = backlog.tasks.filter((task) => task.status === "PRÊTE" && task.requiresHuman);
      const prompt = promptFor(backlog);
      const snapshot = statusSnapshot();
      const goalHash = hashFileIfExists(PRODUCT_GOAL);
      const completion = readCompletionMarker();
      const decision = decideSupervisorAction({
        backlog,
        hasFastLanePrompt: Boolean(prompt),
        head: snapshot.head,
        goalHash,
        completionMarker: completion,
      });
      const taskId = currentTaskId(backlog);

      if (decision.action === "FAST_LANE") {
        clearGate();
        publishTelemetry(options, {
          lastEvent: "FAST_LANE",
          cycle: cycles,
          agentRunning: true,
          taskId,
          snapshot,
        });
        const before = statusSnapshot();
        if (options.dryRun) {
          process.stdout.write(`${prompt}\n`);
          publishTelemetry(options, {
            lastEvent: "IDLE",
            cycle: cycles,
            agentRunning: false,
            taskId,
          });
          return 0;
        }

        const guard = { branch: before.branch, main: localMainRef() };
        const exitCode = launchAgent(agentBin, prompt, options, "AUTOPILOT");
        const changed = postflight(guard);
        if (changed) {
          writeGate(changed.reason, [], changed.details);
          return changed.code;
        }
        const after = statusSnapshot();
        const progressed = before.head !== after.head || before.backlogHash !== after.backlogHash;
        stalls = progressed ? 0 : stalls + 1;
        publishTelemetry(options, {
          lastEvent: "FAST_LANE",
          cycle: cycles,
          agentRunning: false,
          taskId: currentTaskId(readBacklog()),
          snapshot: after,
        });

        process.stdout.write(`AUTOPILOT_CYCLE cycle=${cycles} agentExit=${exitCode} progressed=${progressed} stalls=${stalls}\n`);
        if (stalls >= MAX_STALLS) {
          writeGate("THREE_CYCLES_WITHOUT_PROGRESS", []);
          return 5;
        }
        if (options.once) return exitCode === 0 || exitCode === 124 ? 0 : exitCode;
        continue;
      }

      if (decision.action === "AUTOPLAN_COMPLETE") {
        clearGate();
        publishTelemetry(options, {
          lastEvent: "AUTOPLAN_COMPLETE",
          cycle: cycles,
          agentRunning: false,
          taskId: null,
          snapshot,
        });
        process.stdout.write(`AUTOPLAN_COMPLETE head=${snapshot.head}\n`);
        if (!options.daemon || options.once) return 0;
        process.stdout.write(`AUTOPILOT_WAIT reason=PRODUCT_COMPLETE_POLL ms=${options.sleepMs}\n`);
        publishTelemetry(options, {
          lastEvent: "WAIT",
          cycle: cycles,
          agentRunning: false,
          taskId: null,
          snapshot,
        });
        await sleep(options.sleepMs);
        continue;
      }

      clearGate();
      const autoplanPrompt = buildAutoplanPrompt({
        head: snapshot.head,
        goalHash: goalHash || "missing",
        humanReadyTasks: humanReady,
      });

      publishTelemetry(options, {
        lastEvent: "AUTOPLAN",
        cycle: cycles,
        agentRunning: true,
        taskId: null,
        snapshot,
      });

      if (options.dryRun) {
        process.stdout.write(`${autoplanPrompt}\n`);
        publishTelemetry(options, {
          lastEvent: "IDLE",
          cycle: cycles,
          agentRunning: false,
          taskId: null,
        });
        return 0;
      }

      const beforePlan = statusSnapshot();
      const planGuard = { branch: beforePlan.branch, main: localMainRef() };
      const planExit = launchAgent(agentBin, autoplanPrompt, options, "AUTOPLAN");
      const planChanged = postflight(planGuard);
      if (planChanged) {
        writeGate(planChanged.reason, [], planChanged.details);
        return planChanged.code;
      }
      const afterPlan = statusSnapshot();
      const backlogAfterPlan = readBacklog();
      const planProgressed = beforePlan.head !== afterPlan.head || beforePlan.backlogHash !== afterPlan.backlogHash;
      const newPrompt = promptFor(backlogAfterPlan);
      const completionAfterPlan = readCompletionMarker();
      const goalHashAfterPlan = hashFileIfExists(PRODUCT_GOAL);
      const afterDecision = decideAfterAutoplan({
        backlogAfter: backlogAfterPlan,
        hasFastLanePrompt: Boolean(newPrompt),
        head: afterPlan.head,
        goalHash: goalHashAfterPlan,
        completionMarker: completionAfterPlan,
      });
      publishTelemetry(options, {
        lastEvent: afterDecision.action === "AUTOPLAN_COMPLETE" ? "AUTOPLAN_COMPLETE" : "AUTOPLAN",
        cycle: cycles,
        agentRunning: false,
        taskId: currentTaskId(backlogAfterPlan),
        snapshot: afterPlan,
      });

      if (afterDecision.action === "AUTOPLAN_COMPLETE") {
        stalls = 0;
        clearGate();
        process.stdout.write(`AUTOPLAN_COMPLETE head=${afterPlan.head}\n`);
        if (options.once) return 0;
        process.stdout.write(`AUTOPILOT_WAIT reason=PRODUCT_COMPLETE_POLL ms=${options.sleepMs}\n`);
        publishTelemetry(options, {
          lastEvent: "WAIT",
          cycle: cycles,
          agentRunning: false,
          taskId: null,
          snapshot: afterPlan,
        });
        await sleep(options.sleepMs);
        continue;
      }

      if (afterDecision.action === "AUTOPLAN_CREATED_WORK") {
        stalls = 0;
        process.stdout.write(`AUTOPLAN_CREATED_WORK cycle=${cycles} agentExit=${planExit}\n`);
        if (options.once) return planExit === 0 || planExit === 124 ? 0 : planExit;
        continue;
      }

      if (afterDecision.action === "HUMAN_GATE") {
        writeGate(afterDecision.reason, afterDecision.tasks);
        publishTelemetry(options, {
          lastEvent: "HUMAN_GATE",
          cycle: cycles,
          agentRunning: false,
          taskId: afterDecision.tasks?.[0]?.id || null,
          snapshot: afterPlan,
        });
        if (!options.daemon || options.once) return 10;
        process.stdout.write(`AUTOPILOT_WAIT reason=HUMAN_GATE_POLL ms=${options.sleepMs}\n`);
        await sleep(options.sleepMs);
        continue;
      }

      stalls = planProgressed ? 0 : stalls + 1;
      process.stdout.write(`AUTOPLAN_CYCLE cycle=${cycles} agentExit=${planExit} progressed=${planProgressed} stalls=${stalls}\n`);
      if (stalls >= MAX_STALLS) {
        writeGate("AUTOPLAN_THREE_CYCLES_WITHOUT_USEFUL_PROGRESS", []);
        return 5;
      }
      if (options.once) return planExit === 0 || planExit === 124 ? 0 : planExit;
      process.stdout.write(`AUTOPILOT_WAIT reason=AUTOPLAN_RETRY_POLL ms=${options.sleepMs}\n`);
      publishTelemetry(options, {
        lastEvent: "WAIT",
        cycle: cycles,
        agentRunning: false,
        taskId: null,
        snapshot: afterPlan,
      });
      await sleep(options.sleepMs);
    }
    writeGate("MAX_CYCLES_REACHED", []);
    return 6;
  } finally {
    try {
      publishTelemetry(options, { lastEvent: "SHUTDOWN", cycle: cycles, agentRunning: false });
    } catch {
      // best-effort heartbeat on exit
    }
    releaseOwnedLock();
    if (emptyGhConfigDir) rmSync(emptyGhConfigDir, { recursive: true, force: true });
  }
}

main().then((code) => process.exit(code), (error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
