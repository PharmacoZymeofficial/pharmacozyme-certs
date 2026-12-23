import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import type { PublicSearchResult } from "@/lib/publicResult";
import { programLabel } from "@/lib/programLabel";
import { SUPPORT_WHATSAPP } from "./support";

export type SearchStatus =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; rateLimited: boolean }
  | { state: "done"; results: PublicSearchResult[] };

interface Props {
  status: SearchStatus;
  query: string;
  /** Shown only when a single program is selected. */
  onSearchAll?: () => void;
}

function formatDate(v: string): string {
  if (!v) return "";
  const t = new Date(v);
  return Number.isNaN(t.getTime()) ? v : t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** Program in plain words, so someone with several certificates can tell them apart. */
function describe(r: PublicSearchResult): string {
  if (!r.program) return r.certType || r.subCategory;
  const { title, facts } = programLabel({ name: r.program, topic: r.topic, subCategory: r.subCategory });
  return [title, ...facts].join(", ");
}

/** Search results under the name field: tap a row to open the certificate. */
export default function ResultRows({ status, query, onSearchAll }: Props) {
  if (status.state === "idle") return null;

  if (status.state === "loading") {
    return (
      <div className="mt-6 space-y-3" aria-busy="true" aria-label="Searching">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[72px] rounded-2xl bg-pz-soft animate-pulse" />
        ))}
      </div>
    );
  }

  if (status.state === "error") {
    return (
      <p role="alert" className="mt-6 flex items-center gap-2 text-pz-error">
        <Icon name="alert-circle" />
        {status.rateLimited
          ? "Too many searches. Wait a minute and try again."
          : "Search didn't work. Try again."}
      </p>
    );
  }

  const { results } = status;

  if (results.length === 0) {
    return (
      <div className="mt-6 rounded-3xl border border-pz-border bg-pz-surface p-5 sm:p-6" role="status">
        <p className="font-[family-name:var(--font-display)] font-extrabold text-lg text-pz-deep">
          No certificate found for “{query}”.
        </p>
        <ul className="mt-3 space-y-1.5 text-pz-muted list-disc pl-5">
          <li>Try only your first name.</li>
          <li>Check the spelling.</li>
          <li>Your certificate may be under a different program.</li>
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {onSearchAll && (
            <Button variant="quiet" icon="search" onClick={onSearchAll}>
              Search all programs
            </Button>
          )}
          <a href={SUPPORT_WHATSAPP} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 px-2 font-bold text-pz-mid hover:underline underline-offset-4">
            <Icon name="message-circle" /> Ask us on WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <p className="font-[family-name:var(--font-label)] text-base text-pz-muted" role="status">
        {results.length === 1 ? "1 match. Tap yours." : `${results.length} matches. Tap yours.`}
      </p>
      <ul className="mt-3 divide-y divide-pz-border rounded-3xl border border-pz-border bg-pz-surface overflow-hidden">
        {results.map((r) => (
          <li key={r.uniqueCertId}>
            <Link
              href={`/certificate?certId=${encodeURIComponent(r.uniqueCertId)}`}
              className="flex min-h-[72px] items-center gap-4 px-4 sm:px-5 py-3 transition-colors duration-150
                hover:bg-pz-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pz-mid"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pz-pale text-pz-solid-deep">
                <Icon name="user" size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-[family-name:var(--font-display)] font-extrabold text-[17px] text-pz-deep break-words">
                  {r.recipientName}
                </span>
                <span className="block text-[15px] text-pz-muted">
                  {[describe(r), formatDate(r.issueDate)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <Icon name="chevron-right" className="shrink-0 text-pz-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
