"use client";

import { useEffect, useRef, useState } from "react";
import Field from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import ResultRows, { type SearchStatus } from "./ResultRows";

interface Props {
  category: "General" | "Official";
  programId: string | null;
  /** Display name of the chosen program; undefined while programs load. */
  programName?: string;
  query: string;
  onQueryChange: (q: string) => void;
  onChangeProgram: () => void;
  onSearchAll: () => void;
  onUseId: () => void;
}

const DEBOUNCE_MS = 350;

/** Step 2: type your name; matching certificates appear below. */
export default function NameStep({
  category, programId, programName, query, onQueryChange, onChangeProgram, onSearchAll, onUseId,
}: Props) {
  const [text, setText] = useState(query);
  const [status, setStatus] = useState<SearchStatus>({ state: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  // Debounced search; a newer keystroke aborts the older request.
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setStatus({ state: "loading" });
      onQueryChange(q);
      const params = new URLSearchParams({ name: q, category });
      if (programId) params.set("databaseId", programId);
      fetch(`/api/search-name?${params}`, { signal: ctrl.signal })
        .then(async (r) => {
          if (r.status === 429) return setStatus({ state: "error", rateLimited: true });
          if (!r.ok) return setStatus({ state: "error", rateLimited: false });
          const d = await r.json();
          setStatus({ state: "done", results: d.results || [] });
        })
        .catch((e) => {
          if ((e as Error).name !== "AbortError") setStatus({ state: "error", rateLimited: false });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // onQueryChange is a new function each render; the search only depends on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, programId, category]);

  const shown: SearchStatus = text.trim().length < 2 ? { state: "idle" } : status;

  return (
    <section aria-labelledby="name-step-title">
      <h2 id="name-step-title" className="text-2xl sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep">
        Type your name
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-pz-muted">
        <Icon name="folder" size={18} />
        <span>
          {programId ? (
            <>Program: <span className="font-semibold text-pz-ink">{programName ?? "…"}</span></>
          ) : (
            <>Searching <span className="font-semibold text-pz-ink">all programs</span></>
          )}
        </span>
        <button type="button" onClick={onChangeProgram}
          className="min-h-[44px] px-2 font-bold text-pz-mid hover:underline underline-offset-4">
          Change
        </button>
      </div>

      <form className="mt-4 max-w-[560px]" role="search" onSubmit={(e) => e.preventDefault()}>
        <Field
          ref={inputRef}
          label="Your name"
          icon="user"
          type="search"
          autoComplete="name"
          enterKeyHint="search"
          placeholder="e.g. Ansa Saleem"
          hint="Type at least 2 letters. You can skip 'Dr'."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </form>

      <div className="max-w-[720px]">
        <ResultRows status={shown} query={text.trim()} onSearchAll={programId ? onSearchAll : undefined} />
      </div>

      <button type="button" onClick={onUseId}
        className="mt-6 inline-flex min-h-[44px] items-center gap-2 px-2 font-bold text-pz-mid hover:underline underline-offset-4">
        <Icon name="hash" /> Have a certificate ID? Enter it instead
      </button>
    </section>
  );
}
