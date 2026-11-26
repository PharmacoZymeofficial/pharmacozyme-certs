"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageSpinner from "@/components/ui/PageSpinner";
import { ClaimContent } from "../claim/ClaimContent";

function CertificateWithParams() {
  const searchParams = useSearchParams();
  const certId = searchParams.get("certId") || searchParams.get("id") || "";
  return <ClaimContent certId={certId} />;
}

export default function CertificatePage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <CertificateWithParams />
    </Suspense>
  );
}
