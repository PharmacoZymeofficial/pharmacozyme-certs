"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/ui/Icon";

const PAGES: { href: string; label: string; icon: IconName }[] = [
  { href: "/verify", label: "Verification", icon: "badge-check" },
  { href: "/official", label: "Official", icon: "award" },
];

/**
 * Public top menu (PZ design system §7): off-white, sticky, logo left, page
 * pills with the current one in forest + white, Support as a text button.
 * Phone: icon-only 44px pills (labels kept for screen readers).
 */
export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="sticky top-0 z-30 w-full border-b border-pz-border bg-pz-offwhite" aria-label="Main">
      <div className="mx-auto flex h-16 sm:h-20 max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href="https://pharmacozyme.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center gap-2 sm:gap-3 rounded-full
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid"
        >
          <span className="relative h-8 w-8 sm:h-10 sm:w-10">
            <Image src="/pharmacozyme-logo.png" alt="PharmacoZyme Logo" fill sizes="40px" className="object-contain" priority />
          </span>
          <span className="font-[family-name:var(--font-display)] text-lg sm:text-2xl font-black tracking-[-0.02em] text-pz-deep">
            PharmacoZyme
          </span>
        </a>

        <div className="flex items-center gap-1 sm:gap-2">
          {PAGES.map((p) => {
            const current = pathname === p.href;
            return (
              <Link
                key={p.href}
                href={p.href}
                aria-current={current ? "page" : undefined}
                className={
                  "inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 md:px-4 " +
                  "font-[family-name:var(--font-display)] text-[15px] font-bold transition-colors duration-150 " +
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid " +
                  (current ? "bg-pz-solid-forest text-white" : "text-pz-ink hover:bg-pz-soft")
                }
              >
                <Icon name={p.icon} />
                <span className="sr-only md:not-sr-only">{p.label}</span>
              </Link>
            );
          })}
          <a
            href="https://wa.me/923700199429"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3
              font-[family-name:var(--font-display)] text-[15px] font-bold text-pz-mid hover:underline underline-offset-4
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid"
          >
            <Icon name="message-circle" />
            <span className="sr-only md:not-sr-only">Support</span>
          </a>
        </div>
      </div>
    </nav>
  );
}
