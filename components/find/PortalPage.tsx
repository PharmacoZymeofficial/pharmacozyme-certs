import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FontLoadGate from "@/components/FontLoadGate";
import FindCertificate from "./FindCertificate";

interface Props {
  category: "General" | "Official";
  title: string;
}

/**
 * Public verification page: one short dark "stage" with the title, then the
 * guided steps on the light "desk" directly below (PZ design system §2).
 */
export default function PortalPage({ category, title }: Props) {
  return (
    <FontLoadGate>
      <div className="pz-root min-h-screen flex flex-col">
        <Navbar />
        {/* pt-14: clears the fixed 56px navbar. */}
        <main className="flex-1 pt-14">
          <section className="bg-pz-solid-stage text-pz-stage-ink">
            <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-8 sm:py-14">
              <h1 className="text-[32px] leading-[38px] sm:text-[52px] sm:leading-[58px] font-black tracking-[-0.03em] max-w-[18ch]">
                {title}
              </h1>
              <p className="mt-3 text-[17px] leading-7 sm:text-[19px] sm:leading-[31px] text-pz-stage-muted max-w-[52ch]">
                Pick your program, type your name, and open your verified certificate.
              </p>
            </div>
          </section>

          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-6 sm:pt-10 pb-16 sm:pb-24">
            <Suspense fallback={<DeskSkeleton />}>
              <FindCertificate category={category} />
            </Suspense>
          </div>
        </main>
        <Footer />
      </div>
    </FontLoadGate>
  );
}

function DeskSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-6 max-w-[420px] ml-auto rounded-full bg-pz-soft animate-pulse" />
      <div className="h-10 w-2/3 rounded-2xl bg-pz-soft animate-pulse" />
      <div className="aspect-video sm:aspect-[3/1] rounded-3xl bg-pz-soft animate-pulse" />
    </div>
  );
}
