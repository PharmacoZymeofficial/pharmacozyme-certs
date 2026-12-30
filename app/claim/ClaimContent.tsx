"use client";

import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/ui/Icon";
import ProofStrip from "@/components/ui/ProofStrip";
import CertificatePicture from "@/components/CertificatePicture";
import { LinkButton } from "@/components/ui/Button";
import { isIssued, type PublicCertificate } from "@/lib/publicResult";
import { programLabel } from "@/lib/programLabel";
import { sfx } from "@/lib/sfx";
import { displayFirstName } from "@/lib/nameMatch";
import { verifyPagePath } from "@/lib/urls";

type ClaimStage = "loading" | "ready" | "revealed" | "error";

/**
 * The recipient's certificate page (/certificate, /claim). The certificate is
 * there from the start, out of focus. One tap brings it into focus: that is the
 * whole moment, so nothing else moves and nothing makes a sound.
 */
export function ClaimContent({ certId }: { certId: string }) {
  // A missing ID is known up front, so it starts in "error" instead of being set in the effect.
  const [stage, setStage] = useState<ClaimStage>(certId ? "loading" : "error");
  const [certificate, setCertificate] = useState<PublicCertificate | null>(null);
  const [error, setError] = useState<string | null>(certId ? null : "No certificate ID provided.");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!certId) return;

    fetch(`/api/verify?certId=${encodeURIComponent(certId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.certificate && !isIssued(data.certificate.status)) {
          setError("This certificate is not valid. Please contact our support team.");
          setStage("error");
        } else if (data.certificate) {
          setCertificate(data.certificate);
          setStage("ready");
        } else {
          setError(data.error || "Certificate not found.");
          setStage("error");
        }
      })
      .catch(() => {
        setError("Failed to load certificate. Please try again.");
        setStage("error");
      });
  }, [certId]);

  const handleOpen = () => {
    setStage("revealed");
    heading.current?.focus({ preventScroll: true }); // the button is gone: say who it is for next
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  };

  const rawUrl = certificate?.driveLink || certificate?.pdfUrl || "";
  const program = certificate
    ? programLabel({
        name: certificate.program || certificate.topic,
        topic: certificate.topic || certificate.certType,
        subCategory: certificate.subCategory,
      }).title
    : "";
  const open = stage === "revealed";

  return (
    <div className="pz-root min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="relative flex-1">
        {/* ── ERROR ── */}
        {stage === "error" && (
          <div className="mx-auto w-full max-w-[720px] px-4 py-10 sm:px-6 sm:py-16">
            <div className="rounded-3xl border border-pz-border bg-pz-surface p-6 sm:p-8 text-center" role="alert">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-pz-error-bg text-pz-error-ink">
                <Icon name="alert-circle" size={28} />
              </span>
              <h1 className="mt-4 text-2xl font-black tracking-[-0.02em] text-pz-deep">Certificate Not Found</h1>
              <p className="mt-2 text-pz-muted">{error}</p>
              <div className="mt-6">
                <LinkButton href="/verify" variant="second" icon="search">
                  Try Verifying Manually
                </LinkButton>
              </div>
            </div>
          </div>
        )}

        {/* ── The stage: the certificate, out of focus until it is opened ── */}
        {stage !== "error" && (
          <section className="pz-stage-light pz-stage-light-mid bg-pz-solid-stage px-4 pb-10 pt-6 text-pz-stage-ink sm:px-6 sm:pb-12 sm:pt-6">
            <div className="mx-auto w-full max-w-[max(320px,min(820px,calc((100svh-370px)*1.414)))]">
              <div className="flex min-h-[108px] flex-col items-center justify-end text-center" aria-live="polite">
                {stage === "loading" && (
                  <>
                    <p className="font-[family-name:var(--font-display)] text-2xl font-black tracking-[-0.02em]">
                      Retrieving your certificate...
                    </p>
                    <p className="mt-1 text-pz-stage-muted">Checking our secure database</p>
                  </>
                )}
                {certificate && (
                  <>
                    <h1
                      ref={heading}
                      tabIndex={-1}
                      className="text-[32px] leading-[38px] sm:text-[44px] sm:leading-[50px] font-black tracking-[-0.03em] text-balance break-words outline-none"
                    >
                      {open ? `Congratulations, ${displayFirstName(certificate.recipientName)}` : certificate.recipientName}
                    </h1>
                    <p className="mt-2 text-pz-stage-muted">
                      {open ? "Verified and ready to download." : "Your certificate is ready."}
                    </p>
                  </>
                )}
              </div>

              <div className="relative mt-7">
                {certificate ? (
                  <div className="relative overflow-hidden rounded-xl shadow-[0_26px_60px_-26px_rgba(0,0,0,.7)]">
                    <div className={"pz-focus " + (open ? "" : "pz-focus-off")} inert={!open} aria-hidden={!open}>
                      <CertificatePicture certificate={certificate} />
                    </div>
                    {/* Fades away after the tap, so it stays in the page but out of reach. */}
                    <button type="button" onClick={handleOpen} inert={open} className={"pz-open " + (open ? "pz-open-done" : "")}>
                      <span className="pz-open-label">Open certificate</span>
                    </button>
                  </div>
                ) : (
                  <div className="aspect-[1.414] rounded-xl bg-pz-solid-stage-card animate-pulse" aria-busy="true" />
                )}
              </div>
            </div>
          </section>
        )}

        {/* ── The desk: details and what to do next ── */}
        {stage === "revealed" && certificate && (
          <div className="pz-rise mx-auto w-full max-w-[820px] px-4 py-8 sm:px-6 sm:py-12">
            <div className="flex flex-col gap-3 sm:flex-row">
              {rawUrl && (
                <a
                  href={rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => sfx.send()}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-pz-lime px-7
                    font-[family-name:var(--font-display)] text-[15px] font-extrabold text-pz-solid-deep shadow-[var(--shadow-pz-glow)]
                    transition-colors hover:bg-pz-lime-hover active:scale-[.98]
                    focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid"
                >
                  <Icon name="download" /> Download PDF
                </a>
              )}
              <LinkButton
                href={verifyPagePath(certificate.uniqueCertId, certificate.category)}
                variant="quiet"
                icon="badge-check"
                className="flex-1"
              >
                Verify Authenticity
              </LinkButton>
            </div>

            <dl className="mt-8 divide-y divide-pz-border border-y border-pz-border">
              {(
                [
                  ["Program", program],
                  ["Certificate ID", certificate.uniqueCertId],
                  ["Issue Date", certificate.issueDate ? formatDate(certificate.issueDate) : ""],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                    <dt className="text-[15px] text-pz-muted">{k}</dt>
                    <dd className={"font-medium text-pz-ink break-words " + (k === "Certificate ID" ? "font-mono text-[15px]" : "")}>{v}</dd>
                  </div>
                ))}
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[15px] text-pz-muted">Status</dt>
                <dd className="inline-flex items-center gap-1.5 rounded-full bg-pz-pale px-3 py-1 font-[family-name:var(--font-label)] text-[15px] font-medium text-pz-deep">
                  <Icon name="check" size={16} /> Verified
                </dd>
              </div>
            </dl>

            <p className="mt-6 text-center text-[15px] text-pz-muted">
              Share this achievement with{" "}
              <button
                type="button"
                onClick={() => {
                  sfx.share();
                  navigator
                    .share?.({
                      title: "My PharmacoZyme Certificate",
                      text: `I earned a certificate from PharmacoZyme! ID: ${certificate.uniqueCertId}`,
                      url: window.location.href,
                    })
                    .catch(() => {});
                }}
                className="inline-flex min-h-[44px] items-center gap-1 font-bold text-pz-mid underline underline-offset-4"
              >
                <Icon name="share" size={18} /> Share Link
              </button>
            </p>
            <ProofStrip className="mt-8 border-t border-pz-border pt-8" />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
