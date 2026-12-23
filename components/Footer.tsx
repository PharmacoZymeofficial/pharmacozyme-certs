import Image from "next/image";
import Link from "next/link";
import Icon, { type IconName } from "@/components/ui/Icon";
import { SUPPORT_WHATSAPP } from "@/components/find/support";

const LINK =
  "inline-flex min-h-[44px] items-center gap-2 text-[15px] text-pz-stage-muted underline-offset-4 hover:text-pz-stage-ink hover:underline " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime";

type Item = { label: string; href: string; icon?: IconName };
const COLUMNS: { title: string; items: Item[] }[] = [
  {
    title: "Certificates",
    items: [
      { label: "Find your certificate", href: "/verify" },
      { label: "Official certificates", href: "/official" },
      { label: "Why our certificates matter", href: "/why" },
    ],
  },
  {
    title: "Help",
    items: [
      { label: "WhatsApp +92 370 0199429", href: SUPPORT_WHATSAPP, icon: "message-circle" },
      { label: "Privacy Policy", href: "https://pz-academy.pharmacozyme.com/privacy" },
      { label: "Terms of Service", href: "https://pz-academy.pharmacozyme.com/terms" },
    ],
  },
];

/** Deep-green footer (PZ design system §7). Every link goes somewhere real. */
export default function Footer() {
  return (
    <footer className="w-full bg-pz-solid-deep text-pz-stage-ink">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-10 sm:py-14">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-6">
            <a
              href="https://pharmacozyme.com" target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime"
            >
              <span className="relative h-9 w-9 rounded-full bg-white">
                <Image src="/pharmacozyme-logo.png" alt="PharmacoZyme Logo" fill sizes="36px" className="object-contain p-0.5" />
              </span>
              <span className="font-[family-name:var(--font-display)] text-xl font-black tracking-[-0.02em]">PharmacoZyme</span>
            </a>
            <p className="mt-1 font-[family-name:var(--font-label)] text-base text-pz-stage-muted">Educating with Innovation</p>
          </div>
          {COLUMNS.map((c) => (
            <nav key={c.title} aria-label={c.title} className="lg:col-span-3">
              <p className="font-[family-name:var(--font-display)] text-[17px] font-extrabold">{c.title}</p>
              <ul className="mt-1">
                {c.items.map(({ label, href, icon }) => (
                  <li key={label}>
                    {href.startsWith("/") ? (
                      <Link href={href} className={LINK}>{label}</Link>
                    ) : (
                      <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
                        {icon && <Icon name={icon} size={18} />} {label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-8 border-t border-pz-solid-stage-line pt-6 text-[15px] text-pz-stage-muted">
          © {new Date().getFullYear()} PharmacoZyme
        </p>
      </div>
    </footer>
  );
}
