"use client";

import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Icon from "@/components/ui/Icon";
import Flask from "@/components/ui/Flask";
import { Button, LinkButton } from "@/components/ui/Button";
import { Certificate } from "@/lib/types";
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
 * and links as before, on the PZ design system: the "finish" is a filling flask
 * with green confetti, shown once after the recipient taps to open.
 */
export function ClaimContent({ certId }: { certId: string }) {
  // A missing ID is known up front, so it starts in "error" instead of being set in the effect.
  const [stage, setStage] = useState<ClaimStage>(certId ? "loading" : "error");
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [error, setError] = useState<string | null>(certId ? null : "No certificate ID provided.");
  const [particles, setParticles] = useState<Particle[]>([]);
  const [filling, setFilling] = useState(false);
  const hasOpened = useRef(false);

  useEffect(() => {
    if (!certId) return;

    fetch(`/api/verify?certId=${encodeURIComponent(certId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.certificate) {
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
    requestAnimationFrame(() => requestAnimationFrame(() => setFilling(true)));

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

    setTimeout(() => setStage("revealed"), 1800);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  };

  return (
    <div className="pz-root min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="relative flex-1 px-4 sm:px-6 py-10 sm:py-16">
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

        <div className="mx-auto w-full max-w-[720px]">
          {/* ── LOADING ── */}
          {stage === "loading" && (
            <div className="py-10 text-center" aria-busy="true">
              <Icon name="loader" size={40} className="mx-auto animate-spin text-pz-mid" />
              <p className="mt-6 font-[family-name:var(--font-display)] text-lg font-extrabold text-pz-deep">
                Retrieving your certificate...
              </p>
              <p className="mt-1 text-pz-muted">Checking our secure database</p>
            </div>
          )}

          {/* ── ERROR ── */}
          {stage === "error" && (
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
          )}

          {/* ── READY ── */}
          {stage === "ready" && (
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pz-pale px-3 py-1 font-[family-name:var(--font-label)] text-[15px] font-medium text-pz-deep">
                <Icon name="badge-check" size={18} /> Certificate Ready
              </span>
              <h1 className="mt-4 text-[32px] leading-[38px] sm:text-[40px] sm:leading-[48px] font-black tracking-[-0.025em] text-pz-deep break-words">
                {certificate?.recipientName}
              </h1>
              <p className="mt-2 text-pz-muted">Your certificate is waiting inside. Tap to reveal.</p>
              <div className="mt-8">
                <Flask filling={false} />
              </div>
              <div className="mt-8">
                <Button onClick={handleOpen} icon="award">
                  Tap to Open
                </Button>
              </div>
            </div>
          )}

          {/* ── OPENING ── */}
          {stage === "opening" && (
            <div className="text-center" aria-live="polite">
              <Flask filling={filling} />
              <p className="mt-6 font-[family-name:var(--font-display)] text-[28px] font-black tracking-[-0.02em] text-pz-deep">
                Congratulations!
              </p>
              <p className="mt-1 font-[family-name:var(--font-label)] text-base text-pz-muted">Preparing your certificate...</p>
            </div>
          )}

          {/* ── REVEALED ── */}
          {stage === "revealed" && certificate && (() => {
            const rawUrl = certificate.driveLink || certificate.pdfUrl || "";
            const fileIdMatch = rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
            const embedUrl = fileIdMatch ? `https://drive.google.com/file/d/${fileIdMatch[1]}/preview` : rawUrl;

            return (
              <div>
                <div className="text-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-pz-pale px-3 py-1 font-[family-name:var(--font-label)] text-[15px] font-medium text-pz-deep">
                    <Icon name="badge-check" size={18} /> Certificate Verified
                  </span>
                  <h1 className="mt-3 text-[28px] leading-[34px] sm:text-[36px] sm:leading-[44px] font-black tracking-[-0.025em] text-pz-deep break-words">
                    Congratulations, {displayFirstName(certificate.recipientName)}!
                  </h1>
                  <p className="mt-2 text-pz-muted">Your certificate is verified and ready to download.</p>
                </div>

                {/* Certificate: thin gold edge + gold seal are the only gold on the page. */}
                <div className="mt-8 overflow-hidden rounded-3xl border-2 border-pz-gold bg-pz-surface">
                  <div className="flex items-center justify-between gap-3 bg-pz-solid-deep px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pz-gold text-pz-solid-deep">
                        <Icon name="award" size={18} />
                      </span>
                      <div className="min-w-0">
                        <p className="break-words font-[family-name:var(--font-display)] text-[15px] font-bold text-pz-stage-ink">
                          Certificate of Achievement
                        </p>
                        <p className="break-words text-[15px] text-pz-stage-muted">
                          PharmacoZyme · {certificate.subCategory || certificate.category}
                        </p>
                      </div>
                    </div>
                    {rawUrl && (
                      <a
                        href={rawUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => sfx.click()}
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-white px-4
                          font-[family-name:var(--font-display)] text-[15px] font-bold text-white hover:bg-white/10
                          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-lime"
                      >
                        <Icon name="download" size={18} /> Download
                      </a>
                    )}
                  </div>

                  {rawUrl ? (
                    <div style={{ aspectRatio: "1.414 / 1", width: "100%" }}>
                      <iframe src={embedUrl} className="block h-full w-full border-0" title="Certificate PDF" allow="autoplay" />
                    </div>
                  ) : (
                    <div className="p-10 text-center">
                      <Icon name="award" size={40} className="mx-auto text-pz-gold-ink" />
                      <p className="mt-3 text-[15px] text-pz-muted">Certificate for</p>
                      <p className="text-2xl font-black text-pz-deep">{certificate.recipientName}</p>
                      <p className="mt-2 text-[15px] text-pz-muted">PDF will be available after generation is complete.</p>
                    </div>
                  )}
                </div>

                <dl className="mt-6 divide-y divide-pz-border border-y border-pz-border">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                    <dt className="text-[15px] text-pz-muted">Certificate ID</dt>
                    <dd className="font-mono text-[15px] font-medium text-pz-ink break-all">{certificate.uniqueCertId}</dd>
                  </div>
                  {certificate.issueDate && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                      <dt className="text-[15px] text-pz-muted">Issue Date</dt>
                      <dd className="font-medium text-pz-ink">{formatDate(String(certificate.issueDate))}</dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[15px] text-pz-muted">Status</dt>
                    <dd className="inline-flex items-center gap-1.5 rounded-full bg-pz-pale px-3 py-1 font-[family-name:var(--font-label)] text-[15px] font-medium text-pz-deep">
                      <Icon name="check" size={16} /> Verified
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-col sm:flex-row gap-3">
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
              </div>
            );
          })()}
        </div>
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
