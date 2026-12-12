import { ButtonLink } from "@/components/ui/button";
import { whatsAppDiagnosticUrl } from "@/lib/constants/company";
import { buttonFullMobile } from "@/lib/ui-classes";
import { cn } from "@/lib/utils";

type WhatsAppDiagnosticButtonProps = {
  locale: "fr" | "en";
  label: string;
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
  variant = "primary",
  size = "md",
  className,
}: WhatsAppDiagnosticButtonProps) {
  return (
    <ButtonLink
      href={whatsAppDiagnosticUrl(locale)}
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
