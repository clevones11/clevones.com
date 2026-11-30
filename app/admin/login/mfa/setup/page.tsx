import Link from "next/link";

import { confirmForcedEnrollment, startForcedEnrollment } from "@/app/admin/login/mfa/setup/actions";
import { MfaEnrollmentSteps } from "@/components/auth/mfa-enrollment-steps";
import { Card } from "@/components/ui/card";
import { adminRoutes } from "@/lib/auth";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Activation MFA",
  description: "Activation obligatoire de la double authentification administrateur.",
  path: "/admin/login/mfa/setup",
  robots: { index: false, follow: false },
});

/**
 * No redirect for an authenticated admin here: the recovery codes are shown
 * once on this page, right after the session cookie is set.
 */
export default function AdminMfaSetupPage() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12 sm:px-6">
      <Card variant="elevated" padding="md" className="w-full max-w-md sm:p-8">
        <h1 className="font-heading text-2xl font-semibold text-white">Activer la double authentification</h1>
        <p className="mt-2 mb-6 text-sm leading-relaxed text-gray-muted">
          Obligatoire pour accéder à la console. Utilisez une application d&apos;authentification
          (Google Authenticator, Microsoft Authenticator ou compatible).
        </p>
        <MfaEnrollmentSteps start={startForcedEnrollment} confirm={confirmForcedEnrollment} />
        <p className="mt-6 text-xs text-gray-muted">
          <Link href={adminRoutes.login} prefetch={false} className="underline underline-offset-2">
            Revenir à la connexion
          </Link>
        </p>
      </Card>
    </div>
  );
}
