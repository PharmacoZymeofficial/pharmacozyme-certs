"use client";

import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/ui/Icon";
import ProofStrip from "@/components/ui/ProofStrip";
import VerifiedMark from "@/components/ui/VerifiedMark";
import CertificatePicture from "@/components/CertificatePicture";
import { Button, LinkButton } from "@/components/ui/Button";
import { isIssued, type PublicCertificate } from "@/lib/publicResult";
import { programLabel } from "@/lib/programLabel";
import { sfx } from "@/lib/sfx";
import { displayFirstName } from "@/lib/nameMatch";
import { verifyPagePath } from "@/lib/urls";

type ClaimStage = "loading" | "ready" | "opening" | "revealed" | "error";

interface Particle {
  id: number;
  x: number;
  color: string;
  delay: number;
  size: number;
  round: boolean;
  duration: number;
  rotate: number;
}

// Green and white only (§6 Celebration).
const CONFETTI = ["#7ED957", "#A6EE83", "#196432", "#C8F0A0", "#FFFFFF", "#5FBF3A"];

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * The recipient's certificate page (/certificate, /claim). Same stages, words
 * and links as before. The certificate waits inside a sealed diploma folder; the
 * recipient opens it once, with green confetti. The picture loads behind the
 * closed cover, so it is ready when the cover lifts.
 */
export function ClaimContent({ certId }: { certId: string }) {
  // A missing ID is known up front, so it starts in "error" instead of being set in the effect.
  const [stage, setStage] = useState<ClaimStage>(certId ? "loading" : "error");
  const [certificate, setCertificate] = useState<PublicCertificate | null>(null);
  const [error, setError] = useState<string | null>(certId ? null : "No certificate ID provided.");
  const [particles, setParticles] = useState<Particle[]>([]);
  const hasOpened = useRef(false);

  useEffect(() => {
    if (!certId) return;

    fetch(`/api/verify?certId=${encodeURIComponent(certId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.certificate && !isIssued(data.certificate.status)) {
          setError("This certificate is not valid. Please contact our support team.");
          setStage("error");
          sfx.error();
        } else if (data.certificate) {
          setCertificate(data.certificate);
          setStage("ready");
          sfx.notify();
        } else {
          setError(data.error || "Certificate not found.");
          setStage("error");
          sfx.error();
        }
      })
      .catch(() => {
        setError("Failed to load certificate. Please try again.");
        setStage("error");
        sfx.error();
      });
  }, [certId]);

  const handleOpen = () => {
    if (hasOpened.current) return;
    hasOpened.current = true;

    if (prefersReducedMotion()) {
      setStage("revealed");
      return;
    }

    setStage("opening");
    sfx.unwrap();
    setTimeout(() => sfx.sparkle(), 280);
    setTimeout(() => sfx.fanfare(), 850);

    setParticles(
      Array.from({ length: 48 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        color: CONFETTI[i % CONFETTI.length],
        delay: 0.6 + Math.random() * 0.8,
        size: Math.random() * 8 + 5,
        round: Math.random() > 0.5,
        duration: 2 + Math.random() * 1.5,
        rotate: Math.random() * 360,
      }))
    );

    setTimeout(() => setStage("revealed"), 1500);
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
  const sealed = stage === "ready" || stage === "opening";

  return (
    <div className="pz-root min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="relative flex-1">
        {(stage === "opening" || stage === "revealed") && particles.length > 0 && (
          <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
            {particles.map((p) => (
              <span
                key={p.id}
                className="absolute"
                style={{
                  left: `${p.x}%`,
                  top: "-20px",
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  border: p.color === "#FFFFFF" ? "1px solid #C8F0A0" : undefined,
                  borderRadius: p.round ? "50%" : "2px",
                  transform: `rotate(${p.rotate}deg)`,
                  animation: `pzConfettiFall ${p.duration}s ease-in ${p.delay}s forwards`,
                }}
              />
            ))}
          </div>
        )}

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

        {/* ── The stage: folder, then certificate ── */}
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
                {sealed && (
                  <>
                    <h1 className="text-[32px] leading-[38px] sm:text-[44px] sm:leading-[50px] font-black tracking-[-0.03em] break-words">
                      {stage === "opening" ? "Congratulations!" : certificate?.recipientName}
                    </h1>
                    <p className="mt-2 text-pz-stage-muted">
                      {stage === "opening" ? "Preparing your certificate..." : "Your certificate is waiting inside. Tap to reveal."}
                    </p>
                  </>
                )}
                {stage === "revealed" && certificate && (
                  <>
                    <h1 className="text-[32px] leading-[38px] sm:text-[44px] sm:leading-[50px] font-black tracking-[-0.03em] break-words">
                      Congratulations, {displayFirstName(certificate.recipientName)}!
                    </h1>
                    <p className="mt-2 text-pz-stage-muted">Your certificate is verified and ready to download.</p>
                  </>
                )}
              </div>

              <div className="relative mt-7 [perspective:1600px]">
                {certificate ? (
                  <div className={"relative " + (sealed ? "aspect-[1.414]" : "")}>
                    <div
                      className={
                        "relative overflow-hidden rounded-2xl border-2 border-pz-gold shadow-[0_26px_60px_-26px_rgba(0,0,0,.7)] " +
                        "transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)] " +
                        (sealed ? "h-full " : "") + (stage === "ready" ? "scale-[.96]" : "scale-100")
                      }
                      inert={stage === "ready"}
                      aria-hidden={stage === "ready"}
                    >
                      <CertificatePicture certificate={certificate} />
                      {stage === "revealed" && <span aria-hidden className="pz-scan" />}
                    </div>

                    {sealed && (
                      <button
                        type="button"
                        onClick={handleOpen}
                        aria-label="Open your certificate"
                        tabIndex={-1}
                        className={"pz-cover absolute inset-0 rounded-2xl " + (stage === "opening" ? "pz-cover-open" : "")}
                      >
                        <span className="absolute inset-3 rounded-xl border border-pz-gold/70 sm:inset-5" aria-hidden />
                        <span className="flex h-full flex-col items-center justify-center gap-4">
                          <span className="flex h-20 w-20 items-center justify-center rounded-full pz-foil text-pz-solid-deep shadow-[0_10px_30px_-8px_rgba(0,0,0,.6)] sm:h-28 sm:w-28">
                            <Icon name="award" size={48} />
                          </span>
                          <span className="font-[family-name:var(--font-display)] text-xl font-black tracking-[-0.02em] text-pz-stage-ink sm:text-3xl">
                            PharmacoZyme
                          </span>
                        </span>
                      </button>
                    )}
                    {stage === "revealed" && (
                      <>
                        {/* Phones: top corner, so it never covers the QR code. */}
                        <VerifiedMark size={44} delay={500} className="absolute -right-2 -top-4 sm:hidden" />
                        <VerifiedMark size={72} delay={500} className="absolute -bottom-6 -right-6 hidden sm:block" />
                      </>
                    )}
                  </div>
                ) : (
                  <div className="aspect-[1.414] rounded-2xl bg-pz-solid-stage-card animate-pulse" aria-busy="true" />
                )}
              </div>

              {stage === "ready" && (
                <div className="mt-8 text-center">
                  <Button onClick={handleOpen} icon="award" className="w-full sm:w-auto">
                    Tap to Open
                  </Button>
                </div>
              )}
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

      <style>{`
        @keyframes pzConfettiFall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          80% { opacity: 1; }
          100% { transform: translateY(110vh) rotate(540deg); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
