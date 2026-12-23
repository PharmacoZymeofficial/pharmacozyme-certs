"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import TestTube from "@/components/ui/TestTube";
import Icon from "@/components/ui/Icon";
import VerificationResult from "@/components/VerificationResult";
import CrossCategoryHint from "@/components/verify/shared/CrossCategoryHint";
import { findReducer, initFlow, stepNumber, toParams, verifyQuery, type FindAction } from "@/lib/findFlow";
import type { PublicCertificate } from "@/lib/publicResult";
import { programLabel } from "@/lib/programLabel";
import { sfx } from "@/lib/sfx";
import ProgramPicker from "./ProgramPicker";
import NameStep from "./NameStep";
import IdStep from "./IdStep";
import { usePrograms } from "./usePrograms";

interface Props {
  category: "General" | "Official";
}

/**
 * The guided flow: 1 pick program, 2 type name (or ID), 3 open certificate.
 * The URL is the single source of truth (lib/findFlow), so the browser Back
 * button walks the steps and a link to any step can be shared.
 */
export default function FindCertificate({ category }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const state = useMemo(() => initFlow(new URLSearchParams(searchParams.toString())), [searchParams]);
  const { load, retry } = usePrograms(category);
  const topRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (action: FindAction, mode: "push" | "replace" = "push") => {
      const next = findReducer(state, action);
      const qs = toParams(next).toString();
      const href = qs ? `${pathname}?${qs}` : pathname;
      if (mode === "replace") router.replace(href, { scroll: false });
      else {
        router.push(href, { scroll: false });
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [state, pathname, router]
  );

  let programName: string | undefined;
  if (state.programId && load.state === "ready") {
    const db = load.dbs.find((d) => d.id === state.programId);
    const label = db && programLabel(db);
    programName = label ? [label.title, ...label.facts].join(", ") : "Selected program";
  }

  const n = stepNumber(state);

  return (
    <div ref={topRef} className="scroll-mt-24">
      <div className="flex items-center gap-3">
        {state.step !== "program" && (
          <button type="button" onClick={() => go({ type: "back" })}
            className="inline-flex min-h-[44px] items-center gap-1.5 pr-2 font-bold text-pz-mid hover:underline underline-offset-4">
            <Icon name="arrow-left" /> Back
          </button>
        )}
        <TestTube step={n} total={3} label={`Step ${n} of 3`} className="flex-1 max-w-[420px] ml-auto" />
      </div>

      {/* Keyed: each step rises in once when you arrive at it. */}
      <div key={state.step} className="pz-rise mt-8">
        {state.step === "program" && (
          <ProgramPicker load={load} retry={retry} onPick={(id) => go({ type: "pickProgram", id })}
            onUseId={() => go({ type: "useId" })} />
        )}

        {state.step === "name" && (
          <NameStep
            key={state.programId ?? "all"}
            category={category}
            programId={state.programId}
            programName={programName}
            query={state.query}
            onQueryChange={(q) => go({ type: "setQuery", q }, "replace")}
            onChangeProgram={() => go({ type: "back" })}
            onSearchAll={() => go({ type: "pickProgram", id: null })}
            onUseId={() => go({ type: "useId" })}
          />
        )}

        {state.step === "id" && <IdStep onSubmit={(certId) => go({ type: "submitId", certId })} />}

        {state.step === "result" && (
          <ResultStep key={state.certId} certId={state.certId} category={category} onBack={() => go({ type: "back" })} />
        )}
      </div>
    </div>
  );
}

type Verify =
  | { state: "loading" }
  | { state: "found"; certificate: PublicCertificate; checkedAt: Date }
  | { state: "mismatch"; actualCategory: "General" | "Official"; certId: string }
  | { state: "error"; message: string };

function ResultStep({ certId, category, onBack }: { certId: string; category: "General" | "Official"; onBack: () => void }) {
  const [v, setV] = useState<Verify>({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    const params = verifyQuery(certId);
    fetch(`/api/verify?${params}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (r.ok && data.certificate) {
          setV({ state: "found", certificate: data.certificate, checkedAt: new Date() });
          sfx.success();
          return;
        }
        if (data.mismatch && (data.actualCategory === "General" || data.actualCategory === "Official")) {
          setV({ state: "mismatch", actualCategory: data.actualCategory, certId: data.certId || certId });
          return;
        }
        setV({ state: "error", message: data.error || "Certificate not found. Please check the ID and try again." });
        sfx.error();
      })
      .catch(() => !cancelled && setV({ state: "error", message: "Couldn't reach the server. Check your connection and try again." }));
    return () => {
      cancelled = true;
    };
  }, [certId, category]);

  return (
    <section aria-labelledby="result-step-title" aria-live="polite">
      <h2 id="result-step-title" className="text-2xl sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep">
        Certificate record
      </h2>
      <div className="mt-6">
        {v.state === "mismatch" ? (
          <div className="max-w-[720px]">
            <CrossCategoryHint actualCategory={v.actualCategory} certId={v.certId} currentCategory={category} />
          </div>
        ) : (
          <VerificationResult
            certificate={v.state === "found" ? v.certificate : null}
            checkedAt={v.state === "found" ? v.checkedAt : null}
            isLoading={v.state === "loading"}
            error={v.state === "error" ? v.message : null}
            onClose={onBack}
          />
        )}
      </div>
    </section>
  );
}
