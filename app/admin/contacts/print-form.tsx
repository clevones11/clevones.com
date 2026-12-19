import type { parseContactFilters } from "@/lib/contact/admin";

const button = "rounded-sm border border-gold/40 px-3 py-2 text-xs text-gold";

/**
 * « Version imprimable » (T103): a plain form post, like the CSV export, so
 * the route checks same-origin and step-up. Opens in a new tab; e-mail and
 * phone are masked unless the box is unticked.
 */
export function PrintForm(
  props: { id: string } | { filters: ReturnType<typeof parseContactFilters> },
) {
  return (
    <form
      method="post"
      action="/api/admin/contacts/print"
      target="_blank"
      className="flex flex-wrap items-center gap-3"
    >
      {"id" in props ? (
        <input type="hidden" name="id" value={props.id} />
      ) : (
        <>
          <input type="hidden" name="intent" value={props.filters.intent ?? ""} />
          <input type="hidden" name="status" value={props.filters.status ?? ""} />
          <input type="hidden" name="offer" value={props.filters.offer ?? ""} />
        </>
      )}
      <label className="flex items-center gap-2 text-xs text-gray-muted">
        <input type="checkbox" name="masquer" value="1" defaultChecked />
        Masquer l&apos;e-mail et le téléphone
      </label>
      <button type="submit" className={button}>
        Version imprimable
      </button>
    </form>
  );
}
