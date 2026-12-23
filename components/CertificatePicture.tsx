"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import type { PublicCertificate } from "@/lib/publicResult";
import { fileIdFromLink } from "@/lib/driveIds";

/**
 * The real certificate, as a picture. Shows a quiet placeholder while it loads
 * and falls back to Google's own viewer if there is no picture.
 */
export default function CertificatePicture({ certificate, scan }: { certificate: PublicCertificate; scan?: boolean }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const fileId = fileIdFromLink(certificate.driveLink) || fileIdFromLink(certificate.pdfUrl);

  if (!fileId) {
    return (
      <div className="flex aspect-[1.414] w-full flex-col items-center justify-center gap-2 bg-pz-soft p-6 text-center">
        <Icon name="award" size={40} className="text-pz-gold-ink" />
        <p className="text-xl font-black text-pz-deep font-[family-name:var(--font-display)]">{certificate.recipientName}</p>
        <p className="text-[15px] text-pz-muted">PDF will be available after generation is complete.</p>
      </div>
    );
  }

  if (state === "failed") {
    return (
      <iframe
        src={`https://drive.google.com/file/d/${fileId}/preview`}
        className="block aspect-[1.414] w-full border-0"
        title={`Certificate of ${certificate.recipientName}`}
      />
    );
  }

  return (
    <div className={"relative overflow-hidden bg-pz-soft " + (state === "loading" ? "aspect-[1.414] animate-pulse" : "")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized by the picture route */}
      <img
        src={`/api/certificates/preview?certId=${encodeURIComponent(certificate.uniqueCertId)}&v=${fileId.slice(-8)}`}
        alt={`Certificate of ${certificate.recipientName}`}
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
        className={"block h-auto w-full transition-opacity duration-500 " + (state === "ready" ? "opacity-100" : "opacity-0")}
      />
      {scan && state === "ready" && <span aria-hidden className="pz-scan" style={{ animationDelay: "250ms" }} />}
    </div>
  );
}
