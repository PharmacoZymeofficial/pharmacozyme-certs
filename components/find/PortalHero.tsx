"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import Icon from "@/components/ui/Icon";
import ProofStrip from "@/components/ui/ProofStrip";
import TiltCertificate from "@/components/ui/TiltCertificate";
import VerifiedMark from "@/components/ui/VerifiedMark";
import { initFlow } from "@/lib/findFlow";

/**
 * The stage. On step 1 it shows a certificate being checked: it rises in, one
 * line of light passes over it, the seal lands. Once someone is on their way it
 * shrinks to the title, so the step they are on stays at the top of the screen.
 */
export default function PortalHero({ title }: { title: string }) {
  const params = useSearchParams();
  const { step } = initFlow(new URLSearchParams(params.toString()));
  return <HeroView title={title} full={step === "program"} />;
}

export function HeroView({ title, full }: { title: string; full: boolean }) {
  // A tap on the certificate runs the check again.
  const [checks, setChecks] = useState(0);
  if (!full) {
    return (
      <section className="bg-pz-solid-stage text-pz-stage-ink">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-5 sm:py-7">
          <h1 className="text-2xl leading-[30px] sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em]">{title}</h1>
        </div>
      </section>
    );
  }

  return (
    <section className="pz-stage-light relative overflow-hidden bg-pz-solid-stage text-pz-stage-ink">
      <div className="relative mx-auto grid max-w-[1320px] gap-x-12 px-4 sm:px-6 lg:grid-cols-12 lg:grid-rows-[auto_auto] lg:content-center">
        <div className="pt-7 sm:pt-14 lg:col-span-6 lg:col-start-1 lg:row-start-1 lg:pt-12">
          <h1 className="pz-rise text-[36px] leading-10 sm:text-[60px] sm:leading-[68px] font-black tracking-[-0.03em] max-w-[14ch]">
            {title}
          </h1>
          <p className="pz-rise mt-3 sm:mt-4 text-[17px] leading-7 sm:text-[19px] sm:leading-[31px] text-pz-stage-muted max-w-[46ch]" style={{ animationDelay: "80ms" }}>
            Pick your program, type your name, and open your verified certificate.
          </p>
        </div>

        {/* The whole certificate on every screen; on PC it stands at the side. */}
        <div className="relative mt-7 sm:mt-10 lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-center lg:py-10">
          <TiltCertificate className="mx-auto w-full max-w-[540px]">
            <div className="pz-float">
              <div className="pz-cert-in relative">
                <button
                  type="button"
                  onClick={() => setChecks((n) => n + 1)}
                  aria-label="Run the certificate check again"
                  className="relative block w-full cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl shadow-[0_26px_60px_-26px_rgba(0,0,0,.7)]
                    focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pz-lime"
                >
                  <Image
                    src="/certificate-sample-course-v2.jpg"
                    alt="Sample PharmacoZyme certificate with a seal, signatures and a QR code"
                    width={1400} height={990} priority sizes="(min-width: 640px) 540px, 100vw"
                    draggable={false}
                    className="block h-auto w-full"
                  />
                  <span key={`scan-${checks}`} aria-hidden className="pz-scan" />
                  <span aria-hidden className="pz-sheen" />
                </button>
                <VerifiedMark key={`pc-${checks}`} size={84} delay={1500} className="pointer-events-none absolute -bottom-5 -left-5 hidden lg:block" />
                <VerifiedMark key={`phone-${checks}`} size={56} delay={1300} className="pointer-events-none absolute -right-2 -top-4 lg:hidden" />
              </div>
            </div>
          </TiltCertificate>
          <p className="mt-4 text-center text-[14px] text-pz-stage-muted lg:hidden">Sample. Slide or tap it.</p>
          <p className="mx-auto mt-5 hidden max-w-[540px] text-right text-[15px] text-pz-stage-muted lg:block">Sample certificate</p>
        </div>

        <div className="pz-rise pb-8 lg:col-span-6 lg:col-start-1 lg:row-start-2 lg:self-start lg:pb-12" style={{ animationDelay: "160ms" }}>
          <a
            href="#find"
            className="mt-5 flex min-h-[52px] items-center justify-center gap-1 rounded-full bg-pz-lime font-[family-name:var(--font-display)] text-[17px] font-bold text-pz-solid-deep
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime active:scale-[.98] sm:hidden"
          >
            Find my certificate <Icon name="chevron-right" size={20} />
          </a>
          <ProofStrip onStage className="mt-6 sm:mt-8 max-w-[600px] border-t border-pz-solid-stage-line pt-6" />
          <Link
            href="/why"
            className="mt-3 sm:mt-4 inline-flex min-h-[44px] items-center gap-1 font-[family-name:var(--font-display)] text-[15px] font-bold text-pz-stage-ink underline-offset-4 hover:underline
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime"
          >
            Why our certificates matter <Icon name="chevron-right" size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
}
