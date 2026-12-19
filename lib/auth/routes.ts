/** Route constants for future authentication and platform access. */
export const authRoutes = {
  signIn: "/sign-in",
  signOut: "/sign-out",
  sessionExpired: "/sign-in/expired",
  portalMfaVerify: "/sign-in/mfa",
} as const;

export const platformRoutes = {
  portal: "/portal",
  dashboard: "/portal/dashboard",
  security: "/portal/security",
  passwordChange: "/portal/password",
} as const;

export const adminRoutes = {
  root: "/admin",
  login: "/admin/login",
  sessionExpired: "/admin/login/expired",
  mfaVerify: "/admin/login/mfa",
  mfaSetup: "/admin/login/mfa/setup",
  dashboard: "/admin/dashboard",
  securityMfa: "/admin/security/mfa",
  passwordChange: "/admin/security/password",
  stepUp: "/admin/security/step-up",
  cms: "/admin/cms",
  analytics: "/admin/analytics",
  payments: "/admin/payments",
  users: "/admin/users",
  contacts: "/admin/contacts",
  x200: "/admin/x200",
} as const;

/** Paths that will require a session once auth is integrated. */
export const protectedPaths = [
  platformRoutes.portal,
  platformRoutes.dashboard,
] as const;

export function isProtectedPath(pathname: string): boolean {
  return protectedPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export function isAdminPath(pathname: string): boolean {
  return pathname === adminRoutes.root || pathname.startsWith(`${adminRoutes.root}/`);
}

export function isAdminPublicPath(pathname: string): boolean {
  return (
    pathname === adminRoutes.login || pathname.startsWith(`${adminRoutes.login}/`)
  );
}

export function isAdminProtectedPath(pathname: string): boolean {
  return isAdminPath(pathname) && !isAdminPublicPath(pathname);
}

export function safeAdminCallbackUrl(value: string | null | undefined): string {
  if (!value) {
    return adminRoutes.dashboard;
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://")) {
    return adminRoutes.dashboard;
  }

  const [pathname] = value.split("?");
  if (!pathname) {
    return adminRoutes.dashboard;
  }

  if (isAdminProtectedPath(pathname) || isProtectedPath(pathname)) {
    return value;
  }

  return adminRoutes.dashboard;
}

/** Portal post-login redirects: only /portal* (never /admin*). */
export function safePortalCallbackUrl(value: string | null | undefined): string {
  if (!value) {
    return platformRoutes.portal;
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://")) {
    return platformRoutes.portal;
  }

  const [pathname] = value.split("?");
  if (!pathname) {
    return platformRoutes.portal;
  }

  if (isProtectedPath(pathname) && !isAdminPath(pathname)) {
    return value;
  }

  return platformRoutes.portal;
}
