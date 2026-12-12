import { confirmStaffStepUp } from "@/app/workspace/step-up/actions";
import { MfaCodeForm } from "@/components/auth/mfa-code-form";
import { PageTitle, Panel } from "@/components/workspace/ui";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { safeWorkspaceCallbackUrl } from "@/lib/workspace/routes";
import { requireStaff } from "@/lib/workspace/session";

export default async function WorkspaceStepUpPage({ searchParams }: PageQuery) {
  await requireStaff();
  const { t } = await getWorkspacePage();
  return (
    <Panel className="mx-auto max-w-md">
      <PageTitle>{t.stepUp.title}</PageTitle>
      <p className="mb-6 text-sm text-muted">{t.stepUp.intro}</p>
      <MfaCodeForm
        action={confirmStaffStepUp}
        submitLabel={t.stepUp.submit}
        next={safeWorkspaceCallbackUrl((await readQuery(searchParams))("next"))}
        labels={t.mfa}
      />
    </Panel>
  );
}
