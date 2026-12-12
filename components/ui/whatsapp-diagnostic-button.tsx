import { ButtonLink } from "@/components/ui/button";
import { whatsAppDiagnosticUrl, type WhatsAppTopic } from "@/lib/constants/company";
import { buttonFullMobile } from "@/lib/ui-classes";
import { cn } from "@/lib/utils";

type WhatsAppDiagnosticButtonProps = {
  locale: "fr" | "en";
  label: string;
  /** Adapts the pre-filled message to one area of expertise. */
  topic?: WhatsAppTopic;
  variant?: "primary" | "secondary" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  className?: string;
};

/**
 * Free 30-minute diagnostic on WhatsApp. Plain outbound link to wa.me with a
 * pre-filled message (lib/constants/company.ts) — no third-party script.
 */
export function WhatsAppDiagnosticButton({
  locale,
  label,
  topic,
  variant = "primary",
  size = "md",
  className,
}: WhatsAppDiagnosticButtonProps) {
  return (
    <ButtonLink
      href={whatsAppDiagnosticUrl(locale, topic)}
      target="_blank"
      rel="noopener noreferrer"
      prefetch={false}
      variant={variant}
      size={size}
      className={cn(buttonFullMobile, className)}
      data-testid="whatsapp-diagnostic"
    >
      {label}
    </ButtonLink>
  );
}
