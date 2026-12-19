import { redirect } from "next/navigation";

import { changeAdminPassword } from "@/app/admin/security/password/actions";
import { PasswordChangeForm } from "@/components/auth/password-change-form";
import { passwordChangeLabelsFr } from "@/lib/auth/password-change-labels";
import { getAdminActorAwaitingPasswordChange, getOptionalAdminActor } from "@/lib/auth/require-admin";
import { adminRoutes } from "@/lib/auth/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Choisir votre mot de passe",
  description: "Changement du mot de passe initial.",
  path: adminRoutes.passwordChange,
  robots: { index: false, follow: false },
});

export default async function AdminPasswordChangePage() {
  const actor = await getAdminActorAwaitingPasswordChange();
  if (!actor) {
    redirect((await getOptionalAdminActor()) ? adminRoutes.dashboard : adminRoutes.sessionExpired);
  }
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-white">Choisir votre mot de passe</h1>
        <p className="mt-2 text-sm text-gray-muted">
          Votre compte a été créé par un administrateur, qui connaît donc le mot de passe actuel. Choisissez le vôtre
          avant de continuer : rien d&apos;autre n&apos;est accessible d&apos;ici là.
        </p>
      </div>
      <PasswordChangeForm action={changeAdminPassword} labels={passwordChangeLabelsFr} />
    </div>
  );
}
