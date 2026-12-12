"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { LocalizedNavItem } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type NavDropdownProps = {
  id: string;
  label: string;
  /** Accessible name of the menu. */
  menuLabel: string;
  items: readonly LocalizedNavItem[];
  isActive: (item: LocalizedNavItem) => boolean;
};

/** Desktop menu entry that opens a list of pages ("Expertises", "More"). */
export function NavDropdown({ id, label, menuLabel, items, isActive }: NavDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className={cn(
          "inline-flex items-center gap-1 text-sm font-medium transition-colors focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40",
          isOpen || items.some(isActive)
            ? "text-foreground"
            : "text-gray-muted hover:text-foreground",
        )}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-controls={id}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        {label}
        <svg
          className="h-3.5 w-3.5 opacity-70"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {isOpen ? (
        <div
          id={id}
          role="menu"
          aria-label={menuLabel}
          className="absolute top-full left-0 z-50 mt-2 min-w-[12rem] rounded-sm border border-border-subtle/60 bg-surface-elevated py-2 whitespace-nowrap shadow-lg"
        >
          {items.map((item) => (
            <Link
              key={item.pageKey ?? item.href}
              role="menuitem"
              href={item.href}
              aria-current={isActive(item) ? "page" : undefined}
              className={cn(
                "block px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold/40",
                isActive(item)
                  ? "bg-foreground/5 text-foreground"
                  : "text-gray-muted hover:bg-foreground/5 hover:text-foreground",
              )}
              onClick={() => setIsOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
