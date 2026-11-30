import { confirmAdminStepUp } from "@/app/admin/security/step-up/actions";
import { MfaCodeForm } from "@/components/auth/mfa-code-form";
import { requireAdmin } from "@/lib/auth/require-admin";
import { safeAdminCallbackUrl } from "@/lib/auth/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Confirmer mon identité",
  description: "Confirmation MFA avant une action sensible.",
  path: "/admin/security/step-up",
  robots: { index: false, follow: false },
});

export default async function AdminStepUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  await requireAdmin();
  const { next } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="font-heading text-2xl font-semibold text-white">Confirmer mon identité</h1>
      <p className="mt-2 mb-6 text-sm text-gray-muted">
        Saisissez un code pour autoriser les actions sensibles pendant 10 minutes.
      </p>
      <MfaCodeForm
        action={confirmAdminStepUp}
        submitLabel="Confirmer"
        next={safeAdminCallbackUrl(typeof next === "string" ? next : undefined)}
      />
    </div>
  );
}
