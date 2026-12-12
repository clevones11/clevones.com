import { verifyStaffMfa } from "@/app/workspace/login/actions";
import { MfaCodeForm } from "@/components/auth/mfa-code-form";
import { PageTitle, Panel, TextLink } from "@/components/workspace/ui";
import { getWorkspacePage } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";

export default async function WorkspaceMfaPage() {
  const { t } = await getWorkspacePage();
  return (
    <Panel className="mx-auto max-w-md">
      <PageTitle>{t.login.mfaTitle}</PageTitle>
      <p className="mb-6 text-sm text-muted">{t.login.mfaIntro}</p>
      <MfaCodeForm action={verifyStaffMfa} submitLabel={t.login.verify} labels={t.mfa} />
      <TextLink href={workspaceRoutes.login} prefetch={false} className="mt-4">
        {t.login.back}
      </TextLink>
    </Panel>
  );
}
