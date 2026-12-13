import { confirmStaffEnrollment, startStaffEnrollment } from "@/app/workspace/login/actions";
import { MfaEnrollmentSteps } from "@/components/auth/mfa-enrollment-steps";
import { PageTitle, Panel, TextLink } from "@/components/workspace/ui";
import { getWorkspacePage } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";

/** No redirect when signed in: the recovery codes are shown once, on this page. */
export default async function WorkspaceMfaSetupPage() {
  const { t } = await getWorkspacePage();
  return (
    <Panel className="mx-auto max-w-md">
      <PageTitle>{t.login.setupTitle}</PageTitle>
      <p className="mb-6 text-sm text-muted">{t.login.setupIntro}</p>
      <MfaEnrollmentSteps start={startStaffEnrollment} confirm={confirmStaffEnrollment} labels={t.mfa} />
      <TextLink href={workspaceRoutes.login} prefetch={false} className="mt-4">
        {t.login.back}
      </TextLink>
    </Panel>
  );
}
