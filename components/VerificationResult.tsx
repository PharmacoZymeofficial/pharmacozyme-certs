"use client";

import { useState } from "react";
import { Certificate } from "@/lib/types";
import { sfx } from "@/lib/sfx";
import Icon from "@/components/ui/Icon";
import { Button, LinkButton } from "@/components/ui/Button";

interface VerificationResultProps {
  certificate: Certificate | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
}

/**
 * Result of a certificate lookup (PZ design system). Label/value rows with thin
 * lines, one lime button ("View certificate"). No confetti: a lookup is not a
 * finish (§6 Celebration).
 */
export default function VerificationResult({ certificate, isLoading, error, onClose }: VerificationResultProps) {
  const [copied, setCopied] = useState(false);

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-pz-border bg-pz-surface p-5 sm:p-7 space-y-4" aria-busy="true" aria-label="Checking certificate">
        <div className="h-7 w-28 rounded-full bg-pz-soft animate-pulse" />
        <div className="h-9 w-3/4 rounded-2xl bg-pz-soft animate-pulse" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-12 rounded-2xl bg-pz-soft animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-pz-border bg-pz-surface p-5 sm:p-7" role="alert">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pz-error-bg text-pz-error-ink">
            <Icon name="alert-circle" />
          </span>
          <div>
            <p className="font-[family-name:var(--font-display)] font-extrabold text-lg text-pz-deep">Verification Failed</p>
            <p className="mt-1 text-pz-ink">{error}</p>
          </div>
        </div>
        <p className="mt-4 text-[15px] text-pz-muted">
          If you believe this is an error, please contact our support team.
        </p>
        <div className="mt-5">
          <Button variant="second" icon="arrow-left" onClick={onClose}>Try Again</Button>
        </div>
      </div>
    );
  }

  if (!certificate) return null;

  const isValid = certificate.status === "generated" || certificate.status === "sent";
  const downloadUrl = certificate?.driveLink || certificate?.pdfUrl || "";
  const displayTitle = certificate.certType || certificate.topic || certificate.subCategory || "Certificate";
  const displaySubtitle = [certificate.category, certificate.subCategory].filter(Boolean).join(" — ");
  const certPage = `/certificate?certId=${encodeURIComponent(certificate.uniqueCertId)}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${certPage}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the link is still on the button above */
    }
  };

  const rows: [string, string, boolean?][] = [
    ["Issue Date", certificate.issueDate || "—"],
    ["Category", certificate.category || "—"],
    ["Sub-Category", certificate.subCategory || "—"],
    ["Certificate ID", certificate.uniqueCertId, true],
  ];

  return (
    <article className="rounded-3xl border border-pz-border bg-pz-surface shadow-[var(--shadow-pz-card)] overflow-hidden">
      <div className="p-5 sm:p-7">
        <span
          className={
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-[family-name:var(--font-label)] text-[15px] font-medium " +
            (isValid ? "bg-pz-pale text-pz-deep" : "bg-pz-error-bg text-pz-error-ink")
          }
        >
          <Icon name={isValid ? "badge-check" : "x"} size={18} />
          {isValid ? "Verified" : "Invalid"}
        </span>
        <span className="ml-2 font-[family-name:var(--font-label)] text-[15px] text-pz-muted">
          {isValid ? "Valid ID" : ""}
        </span>

        <p className="mt-5 font-[family-name:var(--font-label)] text-[15px] text-pz-muted">Holder Name</p>
        <h3 className="font-[family-name:var(--font-display)] text-[28px] leading-[34px] sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep break-words">
          {certificate.recipientName}
        </h3>
        <p className="mt-2 text-[17px] font-semibold text-pz-mid">{displayTitle}</p>
        <p className="text-[15px] text-pz-muted">{displaySubtitle || "PharmacoZyme Certificate"}</p>

        <dl className="mt-6 divide-y divide-pz-border border-y border-pz-border">
          {rows.map(([label, value, mono]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <dt className="text-[15px] text-pz-muted">{label}</dt>
              <dd className={"text-pz-ink font-medium break-all " + (mono ? "font-mono text-[15px]" : "")}>{value}</dd>
            </div>
          ))}
          {certificate.blockchainHash && (
            <div className="py-3">
              <dt className="text-[15px] text-pz-muted">Blockchain Hash</dt>
              <dd className="mt-1 font-mono text-[15px] text-pz-muted break-all">{certificate.blockchainHash}</dd>
            </div>
          )}
        </dl>

        {isValid && (
          <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <LinkButton href={certPage} icon="badge-check" fullWidth className="sm:w-auto">
              View certificate
            </LinkButton>
            {downloadUrl && (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => sfx.send()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-pz-solid-forest px-6
                  font-[family-name:var(--font-display)] text-[15px] font-bold text-white transition-colors hover:bg-pz-solid-mid
                  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid"
              >
                <Icon name="download" /> Download PDF
              </a>
            )}
            <Button variant="text" icon={copied ? "check" : "link"} onClick={copyLink}>
              {copied ? "Link copied" : "Copy link"}
            </Button>
          </div>
        )}
      </div>

      <p className="border-t border-pz-border bg-pz-soft px-5 sm:px-7 py-4 text-[15px] leading-relaxed text-pz-muted">
        &quot;This verification record is linked to our secure blockchain hash. Any unauthorized duplication or alteration is detectable by our system.&quot;
      </p>
    </article>
  );
}
