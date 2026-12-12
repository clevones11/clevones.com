import { PageTitle, TextLink } from "@/components/workspace/ui";
import { getWorkspacePage } from "@/lib/workspace/page";
import { workspaceRoutes } from "@/lib/workspace/routes";

export default async function WorkspaceForbidden() {
  const { t } = await getWorkspacePage();
  return (
    <>
      <PageTitle>{t.forbidden.title}</PageTitle>
      <p className="text-sm text-muted">{t.forbidden.body}</p>
      <TextLink href={workspaceRoutes.home}>{t.forbidden.back}</TextLink>
    </>
  );
}
