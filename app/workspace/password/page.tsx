import { redirect } from "next/navigation";

import { changeStaffPassword } from "@/app/workspace/password/actions";
import { PasswordChangeForm } from "@/components/auth/password-change-form";
import { PageTitle, Panel } from "@/components/workspace/ui";
import { getWorkspacePage } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";
import { getOptionalStaffActor, getStaffActorAwaitingPasswordChange } from "@/lib/workspace/session";

export default async function WorkspacePasswordChangePage() {
  const actor = await getStaffActorAwaitingPasswordChange();
  if (!actor) {
    redirect((await getOptionalStaffActor()) ? workspaceRoutes.home : workspaceRoutes.sessionExpired);
  }
  const { t } = await getWorkspacePage();
  return (
    <Panel className="mx-auto max-w-md">
      <PageTitle>{t.password.title}</PageTitle>
      <p className="mb-6 text-sm text-muted">{t.password.intro}</p>
      <PasswordChangeForm action={changeStaffPassword} labels={t.password} />
    </Panel>
  );
}
