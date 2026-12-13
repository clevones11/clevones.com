"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export function WorkspaceNav({ items, label }: { items: readonly { href: string; label: string }[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mx-auto w-full max-w-5xl overflow-x-auto px-4 sm:px-6">
      <ul className="flex gap-5">
        {items.map((item, index) => {
          const active = index === 0 ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                  active ? "border-gold text-foreground" : "border-transparent text-muted hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
