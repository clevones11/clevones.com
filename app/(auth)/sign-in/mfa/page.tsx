import Link from "next/link";

import { verifyPortalMfa } from "@/app/(auth)/sign-in/mfa/actions";
import { MfaCodeForm } from "@/components/auth/mfa-code-form";
import { Card } from "@/components/ui/card";
import { authRoutes } from "@/lib/auth/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Portal MFA",
  description: "Vérification MFA du portail client.",
  path: "/sign-in/mfa",
  robots: { index: false, follow: false },
});

export default function PortalMfaPage() {
  return (
    <Card variant="elevated" padding="md" className="w-full max-w-md sm:p-8">
      <h1 className="font-heading text-2xl font-semibold text-white">Vérification MFA</h1>
      <p className="mt-2 mb-6 text-sm text-gray-muted">
        Entrez le code de votre application ou un code de récupération.
      </p>
      <MfaCodeForm action={verifyPortalMfa} submitLabel="Vérifier" />
      <p className="mt-6 text-xs text-gray-muted">
        <Link href={authRoutes.signIn} prefetch={false} className="underline underline-offset-2">
          Revenir à la connexion
        </Link>
      </p>
    </Card>
  );
}
