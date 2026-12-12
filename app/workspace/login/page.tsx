import { redirect } from "next/navigation";

import { loginStaff } from "@/app/workspace/login/actions";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form-field";
import { ActionForm } from "@/components/workspace/action-form";
import { PageTitle, Panel } from "@/components/workspace/ui";
import { getWorkspacePage, readQuery, type PageQuery } from "@/lib/workspace/page";
import { safeWorkspaceCallbackUrl } from "@/lib/workspace/routes";
import { getOptionalStaffActor } from "@/lib/workspace/session";

export default async function WorkspaceLoginPage({ searchParams }: PageQuery) {
  const callbackUrl = safeWorkspaceCallbackUrl((await readQuery(searchParams))("callbackUrl"));
  if (await getOptionalStaffActor()) {
    redirect(callbackUrl);
  }
  const { locale, t } = await getWorkspacePage();
  return (
    <div className="mx-auto max-w-md">
      <Panel>
        <PageTitle>{t.login.title}</PageTitle>
        <p className="mb-6 text-sm text-muted">{t.login.intro}</p>
        <ActionForm action={loginStaff} locale={locale}>
          <div className="space-y-4">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <FormField id="email" label={t.login.email} required>
              <Input id="email" name="email" type="email" autoComplete="username" required />
            </FormField>
            <FormField id="password" label={t.login.password} required>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </FormField>
            <Button type="submit" className="w-full">
              {t.login.submit}
            </Button>
          </div>
        </ActionForm>
      </Panel>
    </div>
  );
}
