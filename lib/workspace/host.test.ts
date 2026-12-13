import assert from "node:assert/strict";
import { test } from "node:test";

import { NextRequest } from "next/server";

import {
  assertWorkspaceHost,
  getWorkspaceEntryHref,
  getWorkspaceOrigin,
  isWorkspacePath,
  routeByHost,
} from "@/lib/workspace/host";
import { safeWorkspaceCallbackUrl } from "@/lib/workspace/routes";
import { assertWorkspaceSameOrigin, isWorkspaceOrigin } from "@/lib/workspace/same-origin";
import { middleware } from "@/middleware";

const MAIN = "clevones.example";
const TEAM = "workspace.clevones.example";
const production = { NODE_ENV: "production", APP_ORIGIN: `https://${MAIN}`, WORKSPACE_HOST: TEAM } as const;
const ask = (host: string | null, pathname: string, env: Record<string, string>, method = "GET", search = "") =>
  routeByHost({ host, pathname, search, method }, env);

test("the workspace host serves the workspace and nothing else", () => {
  assert.deepEqual(ask(TEAM, "/workspace/reports", production), { action: "next" });
  assert.deepEqual(ask(TEAM.toUpperCase(), "/api/workspace/export", production, "POST"), { action: "next" });
  assert.deepEqual(ask(TEAM, "/health", production), { action: "next" });
  assert.deepEqual(ask(TEAM, "/", production), { action: "redirect", location: `https://${TEAM}/workspace` });
  for (const path of ["/contact", "/en", "/admin", "/admin/login", "/portal", "/sign-in", "/api/admin/contacts/export"]) {
    assert.deepEqual(ask(TEAM, path, production), { action: "not-found" }, path);
  }
});

test("the main host redirects page reads to the workspace host and refuses the rest", () => {
  assert.deepEqual(ask(MAIN, "/workspace/reports", production, "GET", "?page=2"), {
    action: "redirect",
    location: `https://${TEAM}/workspace/reports?page=2`,
  });
  assert.deepEqual(ask(MAIN, "/workspace/login", production, "POST"), { action: "not-found" });
  assert.deepEqual(ask(MAIN, "/api/workspace/export", production, "POST"), { action: "not-found" });
  assert.deepEqual(ask(MAIN, "/contact", production), { action: "next" });
  // A forged Host is never copied into the location.
  assert.deepEqual(ask("evil.example", "/workspace", production), {
    action: "redirect",
    location: `https://${TEAM}/workspace`,
  });
  assert.deepEqual(ask(null, "/workspace", production), { action: "redirect", location: `https://${TEAM}/workspace` });
});

test("without WORKSPACE_HOST: served in development, 404 in production", () => {
  assert.deepEqual(ask("localhost:3000", "/workspace", { NODE_ENV: "development" }), { action: "next" });
  const unset = { NODE_ENV: "production", APP_ORIGIN: `https://${MAIN}` };
  assert.deepEqual(ask(MAIN, "/workspace", unset), { action: "not-found" });
  assert.deepEqual(ask(MAIN, "/contact", unset), { action: "next" });
  // The e2e switch has no effect outside a loopback origin.
  assert.deepEqual(ask(MAIN, "/workspace", { ...unset, X200_E2E: "1" }), { action: "not-found" });
  assert.equal(getWorkspaceEntryHref(unset), null);
  assert.equal(getWorkspaceEntryHref({ NODE_ENV: "development" }), "/workspace");
  assert.equal(getWorkspaceEntryHref(production), `https://${TEAM}/workspace`);
});

test("WORKSPACE_HOST is validated at start-up", () => {
  assert.doesNotThrow(() => assertWorkspaceHost({}));
  assert.doesNotThrow(() => assertWorkspaceHost(production));
  for (const value of [`https://${TEAM}`, `${TEAM}/workspace`, "a b", "user@host"]) {
    assert.throws(() => assertWorkspaceHost({ ...production, WORKSPACE_HOST: value }), /host name/, value);
  }
  assert.throws(() => assertWorkspaceHost({ ...production, WORKSPACE_HOST: MAIN }), /differ/);
  assert.equal(getWorkspaceOrigin({ WORKSPACE_HOST: "workspace.localhost:3100" }), "http://workspace.localhost:3100");
});

test("path and callback guards", () => {
  assert.equal(isWorkspacePath("/workspace-old"), false);
  assert.equal(isWorkspacePath("/api/workspace/export"), true);
  assert.equal(safeWorkspaceCallbackUrl("/workspace/reports?page=2"), "/workspace/reports?page=2");
  for (const value of [null, "", "//evil.example", "https://evil.example", "/admin", "/workspace/login", "/workspace/../admin", "/workspace\\evil", "/workspace/%0d\n"]) {
    assert.equal(safeWorkspaceCallbackUrl(value), "/workspace", String(value));
  }
});

test("mutations: once WORKSPACE_HOST is set, the public site is a foreign origin", () => {
  const request = (origin: string) =>
    new Request(`https://${TEAM}/api/workspace/export`, { method: "POST", headers: { origin } });
  assert.equal(assertWorkspaceSameOrigin(request(`https://${TEAM}`), production).ok, true);
  assert.equal(assertWorkspaceSameOrigin(request(`https://${MAIN}`), production).ok, false);
  assert.equal(isWorkspaceOrigin(`https://${TEAM}`, production), true);
  assert.equal(isWorkspaceOrigin(`https://${MAIN}`, production), false);
  assert.equal(isWorkspaceOrigin("null", production), false);
  assert.equal(isWorkspaceOrigin(null, production), false);
  assert.equal(isWorkspaceOrigin(`https://${MAIN}`, { ...production, WORKSPACE_HOST: "" }), true);
});

test("middleware applies the host rules with the security headers", async () => {
  const saved = { ...process.env };
  Object.assign(process.env, production, { AUTH_SECRET: "unit-test-auth-secret-with-at-least-32-chars" });
  try {
    const run = (host: string, path: string) =>
      middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }));
    const publicPage = await run(TEAM, "/contact");
    assert.equal(publicPage.status, 404);
    assert.match(publicPage.headers.get("content-security-policy") ?? "", /nonce-/);
    const redirected = await run(MAIN, "/workspace");
    assert.equal(redirected.headers.get("location"), `https://${TEAM}/workspace`);
    const anonymous = await run(TEAM, "/workspace/reports");
    assert.equal(anonymous.headers.get("location"), `https://${TEAM}/workspace/login?callbackUrl=%2Fworkspace%2Freports`);
    const login = await run(TEAM, "/workspace/login");
    assert.equal(login.status, 200);
    assert.match(login.headers.get("cache-control") ?? "", /no-store/);
  } finally {
    process.env = saved;
  }
});
