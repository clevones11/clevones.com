import { redirect } from "next/navigation";

import { changePortalPassword } from "@/app/(dashboard)/portal/password/actions";
import { PasswordChangeForm } from "@/components/auth/password-change-form";
import { passwordChangeLabelsFr } from "@/lib/auth/password-change-labels";
import { getOptionalPortalActor, getPortalActorAwaitingPasswordChange } from "@/lib/auth/require-portal";
import { authRoutes, platformRoutes } from "@/lib/auth/routes";
import { createPageMetadata } from "@/lib/metadata";

export const metadata = createPageMetadata({
  title: "Choisir votre mot de passe",
  description: "Changement du mot de passe initial.",
  path: platformRoutes.passwordChange,
  robots: { index: false, follow: false },
});

export default async function PortalPasswordChangePage() {
  const actor = await getPortalActorAwaitingPasswordChange();
  if (!actor) {
    redirect((await getOptionalPortalActor()) ? platformRoutes.portal : authRoutes.sessionExpired);
  }
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold text-white">Choisir votre mot de passe</h1>
        <p className="mt-2 text-sm text-gray-muted">
          Votre compte a été créé par CLEVONE, qui connaît donc le mot de passe actuel. Choisissez le vôtre avant
          d&apos;accéder au portail.
        </p>
      </div>
      <PasswordChangeForm action={changePortalPassword} labels={passwordChangeLabelsFr} />
    </div>
  );
}
