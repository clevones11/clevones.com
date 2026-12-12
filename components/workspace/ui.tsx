import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { WorkspaceContent } from "@/lib/workspace/content";
import type { MemberState } from "@/lib/workspace/dashboard";
import type { ReportStatus } from "@/lib/workspace/status";

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{children}</h1>
      {aside}
    </div>
  );
}

export function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-sm border border-border-subtle bg-surface p-4 sm:p-6", className)}>
      {title ? <h2 className="mb-4 font-heading text-lg font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

const tones = {
  neutral: "border-border bg-surface-muted text-muted",
  info: "border-navy/30 bg-navy-subtle text-navy",
  warning: "border-gold/60 bg-gold-subtle text-gold-muted",
  success: "border-navy bg-navy text-white",
} as const;

const statusTones: Record<ReportStatus, keyof typeof tones> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  CHANGES_REQUESTED: "warning",
  REVIEWED: "success",
};
const stateTones: Record<MemberState, keyof typeof tones> = {
  SENT: "success",
  PARTIAL: "info",
  CHANGES_REQUESTED: "warning",
  MISSING: "neutral",
};

function Badge({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone])}>
      {children}
    </span>
  );
}

export function StatusBadge({ status, t }: { status: ReportStatus; t: WorkspaceContent }) {
  return <Badge tone={statusTones[status]}>{t.statuses[status]}</Badge>;
}

export function StateBadge({ state, t }: { state: MemberState; t: WorkspaceContent }) {
  return <Badge tone={stateTones[state]}>{t.states[state]}</Badge>;
}

export function ErrorText({ children }: { children?: ReactNode }) {
  return children ? (
    <p className="text-sm text-danger" role="alert">
      {children}
    </p>
  ) : null;
}

export function TextLink({ className, ...props }: ComponentPropsWithoutRef<typeof Link>) {
  return (
    <Link
      className={cn(
        "inline-flex min-h-11 items-center text-sm text-navy underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
        className,
      )}
      {...props}
    />
  );
}
