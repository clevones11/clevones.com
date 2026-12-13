/**
 * Host routing of the Team workspace (decision W1).
 *
 * `WORKSPACE_HOST` (host name, optional port) activates the workspace on its
 * own host: cookies are host-only, so nothing is shared with clevones.com.
 * Without it, `/workspace` is served in development and test only; production
 * answers 404. The received Host is only ever compared with the configured
 * value, never copied into a URL.
 */
export const WORKSPACE_ROOT = "/workspace";
export const WORKSPACE_API_ROOT = "/api/workspace";

type Env = Record<string, string | undefined>;

const under = (pathname: string, root: string) => pathname === root || pathname.startsWith(`${root}/`);

export function isWorkspacePath(pathname: string): boolean {
  return under(pathname, WORKSPACE_ROOT) || under(pathname, WORKSPACE_API_ROOT);
}

function isLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
}

const isProduction = (env: Env) => env.NODE_ENV === "production";

function parseAppOrigin(env: Env): URL | null {
  try {
    return new URL(env.APP_ORIGIN?.trim() ?? "");
  } catch {
    return null;
  }
}

/** Configured host in lower case, or null when unset. Throws when malformed. */
export function getWorkspaceHost(env: Env = process.env): string | null {
  const raw = env.WORKSPACE_HOST?.trim().toLowerCase();
  if (!raw) {
    return null;
  }
  if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/.test(raw)) {
    throw new Error("WORKSPACE_HOST must be a host name, without scheme or path.");
  }
  if (parseAppOrigin(env)?.host === raw) {
    throw new Error("WORKSPACE_HOST must differ from the APP_ORIGIN host.");
  }
  return raw;
}

/** Called once at start-up: a bad value must not be discovered by a visitor. */
export function assertWorkspaceHost(env: Env = process.env): void {
  getWorkspaceHost(env);
}

/** Absolute origin of the workspace; null when it shares the site's origin. */
export function getWorkspaceOrigin(env: Env = process.env): string | null {
  const host = getWorkspaceHost(env);
  if (!host) {
    return null;
  }
  return `${isLoopback(host.split(":")[0]!) ? "http" : "https"}://${host}`;
}

/** `/workspace` on the main origin: development, tests and loopback e2e only. */
function isSharedOriginAllowed(env: Env): boolean {
  if (!isProduction(env)) {
    return true;
  }
  const origin = parseAppOrigin(env);
  return env.X200_E2E === "1" && origin !== null && isLoopback(origin.hostname);
}

/** Is the workspace served on the host that received this request? */
export function isWorkspaceServedOn(requestHost: string | null, env: Env = process.env): boolean {
  const host = getWorkspaceHost(env);
  return host ? requestHost?.toLowerCase() === host : isSharedOriginAllowed(env);
}

/** Footer link target, or null when the workspace is not active. */
export function getWorkspaceEntryHref(env: Env = process.env): string | null {
  const origin = getWorkspaceOrigin(env);
  if (origin) {
    return `${origin}${WORKSPACE_ROOT}`;
  }
  return isSharedOriginAllowed(env) ? WORKSPACE_ROOT : null;
}

export type HostDecision =
  | { action: "next" }
  | { action: "not-found" }
  | { action: "redirect"; location: string };

export function routeByHost(
  request: { host: string | null; pathname: string; search: string; method: string },
  env: Env = process.env,
): HostDecision {
  const { pathname, search, method } = request;
  const origin = getWorkspaceOrigin(env);
  const isWorkspace = isWorkspacePath(pathname);

  if (!origin) {
    return isWorkspace && !isSharedOriginAllowed(env) ? { action: "not-found" } : { action: "next" };
  }
  if (isWorkspaceServedOn(request.host, env)) {
    if (pathname === "/") {
      return { action: "redirect", location: `${origin}${WORKSPACE_ROOT}` };
    }
    return isWorkspace || pathname === "/health" ? { action: "next" } : { action: "not-found" };
  }
  if (!isWorkspace) {
    return { action: "next" };
  }
  // Only page reads follow the redirect: a form is never replayed elsewhere.
  return under(pathname, WORKSPACE_ROOT) && (method === "GET" || method === "HEAD")
    ? { action: "redirect", location: `${origin}${pathname}${search}` }
    : { action: "not-found" };
}
