import { WORKSPACE_API_ROOT, WORKSPACE_ROOT } from "@/lib/workspace/host";

export const workspaceRoutes = {
  home: WORKSPACE_ROOT,
  login: `${WORKSPACE_ROOT}/login`,
  mfaVerify: `${WORKSPACE_ROOT}/login/mfa`,
  mfaSetup: `${WORKSPACE_ROOT}/login/mfa/setup`,
  sessionExpired: `${WORKSPACE_ROOT}/login/expired`,
  reports: `${WORKSPACE_ROOT}/reports`,
  newReport: `${WORKSPACE_ROOT}/reports/new`,
  dashboard: `${WORKSPACE_ROOT}/dashboard`,
  settings: `${WORKSPACE_ROOT}/settings`,
  stepUp: `${WORKSPACE_ROOT}/step-up`,
  passwordChange: `${WORKSPACE_ROOT}/password`,
  exportApi: `${WORKSPACE_API_ROOT}/export`,
} as const;

export function isWorkspacePublicPath(pathname: string): boolean {
  return pathname === workspaceRoutes.login || pathname.startsWith(`${workspaceRoutes.login}/`);
}

/** Workspace pages that need a session (API routes answer for themselves). */
export function isWorkspaceProtectedPath(pathname: string): boolean {
  return (
    (pathname === WORKSPACE_ROOT || pathname.startsWith(`${WORKSPACE_ROOT}/`)) &&
    !isWorkspacePublicPath(pathname)
  );
}

/** Post-login target: a protected workspace page, nothing else. */
export function safeWorkspaceCallbackUrl(value: string | null | undefined): string {
  if (!value || !/^\/[a-zA-Z0-9/_?=&%.-]*$/.test(value) || value.startsWith("//") || value.includes("..")) {
    return workspaceRoutes.home;
  }
  return isWorkspaceProtectedPath(value.split("?")[0]!) ? value : workspaceRoutes.home;
}
