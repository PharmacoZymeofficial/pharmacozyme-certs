"use client";

import { useEffect, useState } from "react";
import type { AutoKind } from "@/lib/auto/kinds";
import type { Wording } from "@/lib/auto/wording";
import PdfPicture from "./PdfPicture";

export interface SampleChoice { kind: AutoKind; templateId: string; wording: Wording; signerId: string; size: "short" | "long" }
type Result = { key: string; pdf: Blob; url: string } | { key: string; problem: string };

/** The real certificate for this choice, drawn by the server. A newer choice always wins over a slow older one. */
export default function SamplePicture({ choice, label, onReady }: { choice: SampleChoice; label: string; onReady?: (key: string, ok: boolean) => void }) {
  const key = JSON.stringify(choice);
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      let next: Result;
      try {
        const res = await fetch("/api/admin/auto/designs/sample", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal: stop.signal });
        if (res.ok) {
          const pdf = await res.blob();
          next = { key, pdf, url: URL.createObjectURL(pdf) };
        } else {
          next = { key, problem: res.status === 401 ? "Please sign in again." : (await res.json().catch(() => ({}))).error || "The sample could not be made." };
        }
      } catch {
        next = { key, problem: "The sample could not be made. Check your internet and try again." };
      }
      if (stop.signal.aborted) return "url" in next ? URL.revokeObjectURL(next.url) : undefined;
      setResult(next);
      onReady?.(key, "url" in next);
    }, 400);
    return () => { clearTimeout(timer); stop.abort(); };
    // onReady only reports; a new function must not draw again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const url = result && "url" in result ? result.url : "";
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const waiting = result?.key !== key;
  return (
    <figure className="space-y-2">
      <div className="relative rounded-xl border border-green-100 bg-surface-container-low overflow-hidden min-h-40 flex items-center justify-center" aria-busy={waiting}>
        {result && "pdf" in result && <PdfPicture pdf={result.pdf} label={label} />}
        {result && "problem" in result && !waiting && (
          <div role="alert" className="p-6 text-center text-sm text-red-700">
            <p>{result.problem}</p>
            <button type="button" onClick={() => { setResult(null); setAttempt((n) => n + 1); }} className="mt-2 font-bold underline">Try again</button>
          </div>
        )}
        {waiting && <p role="status" className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-brand-dark-green text-white text-xs font-medium px-4 py-2">Making the sample…</p>}
      </div>
      {url && <a href={url} target="_blank" rel="noopener" className="inline-block py-1 text-sm font-bold text-brand-grass-green underline">Open full size</a>}
    </figure>
  );
}
