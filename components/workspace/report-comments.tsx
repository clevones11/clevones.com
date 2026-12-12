import { Panel } from "@/components/workspace/ui";
import type { Locale } from "@/lib/i18n/locales";
import type { ReportDetail } from "@/lib/workspace/access";
import type { WorkspaceContent } from "@/lib/workspace/content";
import { formatDateTime } from "@/lib/workspace/dates";

export function ReportComments({
  comments,
  locale,
  t,
}: {
  comments: ReportDetail["comments"];
  locale: Locale;
  t: WorkspaceContent;
}) {
  return (
    <Panel title={t.report.comments} className="mb-4">
      {comments.length === 0 ? <p className="text-sm text-muted">{t.report.noComments}</p> : null}
      <ul className="space-y-4">
        {comments.map((comment) => (
          <li key={comment.id} className="border-l-2 border-gold pl-3">
            <p className="text-xs text-muted">
              {comment.author.firstName} {comment.author.lastName} · {formatDateTime(comment.createdAt, locale)}
            </p>
            <p className="mt-1 text-sm break-words whitespace-pre-wrap">{comment.body}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
