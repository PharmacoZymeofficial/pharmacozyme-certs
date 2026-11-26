import Image from "next/image";

/** Deep-green footer (PZ design system §7). Same links and words as before. */
export default function Footer() {
  return (
    <footer className="w-full bg-pz-solid-deep text-pz-stage-ink">
      <div className="mx-auto flex max-w-[1320px] flex-col items-center gap-4 px-4 sm:px-6 py-10 sm:py-12 text-center">
        <a
          href="https://pharmacozyme.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center gap-2 rounded-full
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime"
        >
          <span className="relative h-9 w-9 rounded-full bg-white">
            <Image src="/pharmacozyme-logo.png" alt="PharmacoZyme Logo" fill sizes="36px" className="object-contain p-0.5" />
          </span>
          <span className="font-[family-name:var(--font-display)] text-xl font-black tracking-[-0.02em]">PharmacoZyme</span>
        </a>
        <p className="font-[family-name:var(--font-label)] text-base text-pz-stage-muted">Educating with Innovation</p>

        <a
          href="https://wa.me/923700199429"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold text-pz-lime hover:underline underline-offset-4"
        >
          WhatsApp +92 370 0199429
        </a>

        <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
          {["Privacy Policy", "Terms of Service", "API Documentation", "Contact Compliance"].map((label) => (
            <a key={label} href="#" className="inline-flex min-h-[44px] items-center text-[15px] text-pz-stage-muted hover:text-pz-stage-ink">
              {label}
            </a>
          ))}
        </div>
        <p className="text-[15px] text-pz-stage-muted">© 2024 PharmacoZyme. Advanced Clinical Verification Systems.</p>
      </div>
    </footer>
  );
}
