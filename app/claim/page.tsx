"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageSpinner from "@/components/ui/PageSpinner";
import { ClaimContent } from "./ClaimContent";

function ClaimWithSearchParams() {
  const searchParams = useSearchParams();
  const certId = searchParams.get("id") || searchParams.get("certId") || "";
  return <ClaimContent certId={certId} />;
}

export default function ClaimPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <ClaimWithSearchParams />
    </Suspense>
  );
}
