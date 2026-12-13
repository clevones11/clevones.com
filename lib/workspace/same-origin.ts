import { assertSameOriginMutation, parseLocalAllowedOrigins, type SameOriginResult } from "@/lib/http/same-origin";
import { getWorkspaceOrigin } from "@/lib/workspace/host";

/**
 * Same-origin rule of the site, with the workspace origin as the trusted one:
 * once `WORKSPACE_HOST` is set, clevones.com itself is a foreign origin.
 */
export function assertWorkspaceSameOrigin(request: Request, env: NodeJS.ProcessEnv = process.env): SameOriginResult {
  return assertSameOriginMutation(request, { ...env, APP_ORIGIN: getWorkspaceOrigin(env) ?? env.APP_ORIGIN });
}

/** Server actions: the `Origin` header is mandatory and must be ours. */
export function isWorkspaceOrigin(origin: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!origin) {
    return false;
  }
  const trusted = getWorkspaceOrigin(env) ?? env.APP_ORIGIN?.trim();
  if (!trusted) {
    // Development without APP_ORIGIN: Next.js still compares Origin and Host.
    return env.NODE_ENV !== "production";
  }
  return origin === new URL(trusted).origin || parseLocalAllowedOrigins(env).includes(origin);
}
