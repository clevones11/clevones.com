import { switchWorkspaceLocale } from "@/app/workspace/actions";
import type { Locale } from "@/lib/i18n/locales";
import { getWorkspaceContent } from "@/lib/workspace/content";

export function LanguageSwitch({ locale }: { locale: Locale }) {
  const target = locale === "fr" ? "en" : "fr";
  return (
    <form action={switchWorkspaceLocale}>
      <input type="hidden" name="locale" value={target} />
      <button
        type="submit"
        lang={target}
        className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        {getWorkspaceContent(locale).switchLanguage}
      </button>
    </form>
  );
}
