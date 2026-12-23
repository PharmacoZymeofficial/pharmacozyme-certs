import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ProofStrip from "@/components/ui/ProofStrip";
import FindCertificate from "./FindCertificate";
import PortalHero, { HeroView } from "./PortalHero";

interface Props {
  category: "General" | "Official";
  title: string;
}

/**
 * Public verification page: the dark "stage" with the title and a certificate,
 * then the guided steps on the light "desk" directly below (PZ design system §2).
 */
export default function PortalPage({ category, title }: Props) {
  return (
    <div className="pz-root min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<HeroView title={title} full={false} />}>
          <PortalHero title={title} />
        </Suspense>

        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-6 sm:pt-10 pb-16 sm:pb-24">
          <Suspense fallback={<DeskSkeleton />}>
            <FindCertificate category={category} />
          </Suspense>
          {/* Phones have no room for this in the hero. */}
          <ProofStrip className="mt-12 border-t border-pz-border pt-8 sm:hidden" />
        </div>
      </main>
      <Footer />
    </div>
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
