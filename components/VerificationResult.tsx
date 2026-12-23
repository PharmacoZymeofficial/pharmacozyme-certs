"use client";

import { useState } from "react";
import Link from "next/link";
import { sfx } from "@/lib/sfx";
import Icon from "@/components/ui/Icon";
import ProofStrip from "@/components/ui/ProofStrip";
import VerifiedMark from "@/components/ui/VerifiedMark";
import CertificatePicture from "@/components/CertificatePicture";
import { Button, LinkButton } from "@/components/ui/Button";
import { isIssued, type PublicCertificate } from "@/lib/publicResult";
import { programLabel } from "@/lib/programLabel";

interface VerificationResultProps {
  certificate: PublicCertificate | null;
  /** When the answer came back from the register. */
  checkedAt: Date | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
}

const FRAME = "rounded-3xl border border-pz-border bg-pz-surface";

/**
 * The record someone checks a certificate against: the real document beside
 * what the register says about it. No confetti: a lookup is not a finish (§6).
 */
export default function VerificationResult({ certificate, checkedAt, isLoading, error, onClose }: VerificationResultProps) {
  const [copied, setCopied] = useState(false);

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-12 lg:gap-10" aria-busy="true" aria-label="Checking certificate">
        <div className="aspect-[1.414] rounded-3xl bg-pz-soft animate-pulse lg:col-span-7" />
        <div className="space-y-4 lg:col-span-5">
          <div className="h-20 rounded-3xl bg-pz-soft animate-pulse" />
          <div className="h-10 w-3/4 rounded-2xl bg-pz-soft animate-pulse" />
          {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-2xl bg-pz-soft animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={FRAME + " max-w-[720px] p-5 sm:p-7"} role="alert">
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

  const valid = isIssued(certificate.status);
  const downloadUrl = certificate.driveLink || certificate.pdfUrl;
  const label = programLabel({
    name: certificate.program || certificate.topic,
    topic: certificate.topic || certificate.certType,
    subCategory: certificate.subCategory,
  });
  const certPage = `/certificate?certId=${encodeURIComponent(certificate.uniqueCertId)}`;
  // The document prints its own title, so the record never adds a second name for it.
  const part = label.facts.filter((f) => /^(Module|Batch|Webinar) /.test(f)).join(", ");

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
    ["Program", label.title || "PharmacoZyme Certificate"],
    ...(part ? ([["Part", part]] as [string, string][]) : []),
    ["Type", [certificate.category, certificate.subCategory].filter(Boolean).join(", ") || "—"],
    ["Issue Date", certificate.issueDate || "—"],
    ["Certificate ID", certificate.uniqueCertId, true],
  ];

  return (
    <article>
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-10">
        {valid && (
          <Link
            href={certPage}
            aria-label={`Open the certificate of ${certificate.recipientName}`}
            className="pz-cert-in block overflow-hidden rounded-2xl border-2 border-pz-gold shadow-[var(--shadow-pz-raised)] lg:col-span-7
              focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pz-mid"
          >
            <CertificatePicture certificate={certificate} scan />
          </Link>
        )}

        <div className={FRAME + " overflow-hidden shadow-[var(--shadow-pz-card)] lg:col-span-5"}>
          <div className={"flex items-center gap-4 px-5 py-4 sm:px-6 " + (valid ? "bg-pz-solid-deep text-pz-stage-ink" : "bg-pz-error-bg text-pz-error-ink")}>
            {valid ? <VerifiedMark size={52} delay={700} className="shrink-0" /> : <Icon name="alert-circle" size={36} className="shrink-0" />}
            <div>
              <p className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-6">
                {valid ? "Verified by PharmacoZyme" : "This certificate is not valid"}
              </p>
              {checkedAt && (
                <p className={"text-[15px] " + (valid ? "text-pz-stage-muted" : "")}>
                  Checked {checkedAt.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                </p>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <p className="font-[family-name:var(--font-label)] text-[15px] text-pz-muted">Awarded to</p>
            <h3 className="text-[28px] leading-[34px] font-black tracking-[-0.02em] text-pz-deep break-words">
              {certificate.recipientName}
            </h3>

            <dl className="mt-4 divide-y divide-pz-border border-t border-pz-border">
              {rows.map(([name, value, mono]) => (
                <div key={name} className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 py-3">
                  <dt className="text-[15px] leading-6 text-pz-muted">{name}</dt>
                  <dd className={"font-medium leading-6 text-pz-ink break-words " + (mono ? "font-mono text-[15px]" : "")}>{value}</dd>
                </div>
              ))}
            </dl>

            {valid && (
              <div className="mt-5 grid gap-2">
                <LinkButton href={certPage} icon="badge-check" fullWidth>View certificate</LinkButton>
                <div className="flex flex-wrap items-center justify-center gap-x-2">
                  {downloadUrl && (
                    <a
                      href={downloadUrl} target="_blank" rel="noopener noreferrer" onClick={() => sfx.send()}
                      className="inline-flex min-h-[44px] items-center gap-2 px-3 font-[family-name:var(--font-display)] text-[15px] font-bold text-pz-mid underline-offset-4 hover:underline
                        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid"
                    >
                      <Icon name="download" /> Download PDF
                    </a>
                  )}
                  <Button variant="text" icon={copied ? "check" : "link"} onClick={copyLink}>
                    {copied ? "Link copied" : "Copy link"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 border-t border-pz-border pt-8 lg:grid-cols-12 lg:gap-10">
        <p className="text-pz-muted lg:col-span-5">
          Checking someone else&apos;s certificate? The name, program and ID here should match the paper or PDF you were given.
        </p>
        <ProofStrip className="hidden sm:grid lg:col-span-7" />
      </div>
    </article>
  );
}
