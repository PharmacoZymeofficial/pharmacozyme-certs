"use client";

import { useMemo, useState } from "react";
import Field from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { coverUrl } from "@/lib/coverImage";
import { groupPrograms, type PublicDatabase } from "@/lib/programGroups";
import { programLabel } from "@/lib/programLabel";
import { SUPPORT_WHATSAPP } from "./support";
import type { ProgramsLoad } from "./usePrograms";

interface Props {
  load: ProgramsLoad;
  retry: () => void;
  onPick: (id: string | null) => void;
  onUseId: () => void;
}

/** Rows shown per group before "Show all": the newest are the likeliest. */
const SHORT = 5;

/** Step 1: "Which program was your certificate for?" */
export default function ProgramPicker({ load, retry, onPick, onUseId }: Props) {
  const [filter, setFilter] = useState("");
  const [kind, setKind] = useState("");
  const [open, setOpen] = useState<string[]>([]);

  const grouped = useMemo(
    () => (load.state === "ready" ? groupPrograms(load.dbs, filter) : { featured: null, groups: [] }),
    [load, filter]
  );
  const kinds = grouped.groups.map((g) => g.label);
  // A search can empty the chosen kind: then show every match instead of nothing.
  const active = kinds.includes(kind) ? kind : "";
  const shownGroups = active ? grouped.groups.filter((g) => g.label === active) : grouped.groups;
  const featured = !active || grouped.featured?.subCategory.trim() === active ? grouped.featured : null;
  const total = load.state === "ready" ? load.dbs.length : 0;

  return (
    <section aria-labelledby="pick-program-title">
      <h2 id="pick-program-title" className="text-2xl sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep">
        Which program was your certificate for?
      </h2>
      <p className="mt-2 text-base text-pz-muted max-w-[60ch]">
        Choose your course, workshop or batch. Not sure? You can search all programs instead.
      </p>

      {load.state === "loading" && <PickerSkeleton />}

      {load.state === "error" && (
        <div className="mt-8 flex flex-col items-start gap-3">
          <p className="flex items-center gap-2 text-pz-error">
            <Icon name="alert-circle" /> Programs didn&apos;t load.
          </p>
          <Button variant="second" onClick={retry}>Try again</Button>
        </div>
      )}

      {load.state === "ready" && total === 0 && (
        <div className="mt-8 rounded-3xl border border-pz-border bg-pz-surface p-6">
          <p className="text-pz-ink">No programs are open for verification yet.</p>
          <a href={SUPPORT_WHATSAPP} target="_blank" rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 font-bold text-pz-mid hover:underline">
            <Icon name="message-circle" /> Ask us on WhatsApp
          </a>
        </div>
      )}

      {load.state === "ready" && total > 0 && (
        <>
          {total > 4 && (
            <Field
              className="mt-6 max-w-[560px]"
              label="Search programs"
              icon="search"
              type="search"
              placeholder="e.g. pharmacology, module 3, webinar"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              autoComplete="off"
            />
          )}

          {kinds.length > 1 && (
            <div role="group" aria-label="Kind of program" className="-mx-4 mt-5 flex gap-2 overflow-x-auto [scrollbar-width:none] px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {["", ...kinds].map((k) => (
                <button
                  key={k || "all"} type="button" aria-pressed={active === k} onClick={() => setKind(k)}
                  className={
                    "min-h-[44px] shrink-0 rounded-full border px-4 font-[family-name:var(--font-label)] text-[15px] transition-colors duration-150 " +
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid " +
                    (active === k ? "border-pz-solid-forest bg-pz-solid-forest text-white" : "border-pz-border bg-pz-surface text-pz-ink hover:bg-pz-soft")
                  }
                >
                  {k || "All"}
                </button>
              ))}
            </div>
          )}

          {featured && <FeaturedProgram db={featured} onPick={onPick} />}

          {shownGroups.map((g) => {
            const all = !!filter || active === g.label || open.includes(g.label) || g.items.length <= SHORT + 1;
            return (
              <div key={g.label} className="mt-8">
                <h3 className="text-xl font-extrabold tracking-[-0.02em] text-pz-deep">
                  {g.label} <span className="font-[family-name:var(--font-label)] text-base font-medium text-pz-muted">{g.items.length}</span>
                </h3>
                <ul className="mt-3 divide-y divide-pz-border rounded-3xl border border-pz-border bg-pz-surface overflow-hidden">
                  {(all ? g.items : g.items.slice(0, SHORT)).map((d) => (
                    <li key={d.id}>
                      <ProgramRow db={d} onPick={onPick} />
                    </li>
                  ))}
                </ul>
                {!all && (
                  <Button variant="text" className="mt-2" onClick={() => setOpen((o) => [...o, g.label])}>
                    Show all {g.items.length}
                  </Button>
                )}
              </div>
            );
          })}

          {filter && grouped.groups.length === 0 && !grouped.featured && (
            <p className="mt-6 text-pz-muted">No program matches “{filter}”. Try a shorter word, or search all programs.</p>
          )}
        </>
      )}

      {/* Always offered once loading is done, so an empty or failed program list
          is never a dead end: search everything, or go straight to the ID. */}
      {load.state !== "loading" && (
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="quiet" icon="search" onClick={() => onPick(null)}>
            I&apos;m not sure which program
          </Button>
          <button type="button" onClick={onUseId}
            className="inline-flex min-h-[44px] items-center gap-2 px-2 font-bold text-pz-mid hover:underline underline-offset-4">
            <Icon name="hash" /> Have a certificate ID? Enter it instead
          </button>
        </div>
      )}
    </section>
  );
}

function Cover({ db, className, onMissing }: { db: PublicDatabase; className: string; onMissing?: () => void }) {
  const src = coverUrl(db);
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    // The featured card drops its image area entirely instead of a big empty tile.
    if (onMissing) return null;
    return (
      <div aria-hidden className={`${className} flex items-center justify-center bg-pz-pale text-pz-solid-deep`}>
        <Icon name="folder" size={24} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- proxied cover, already sized server-side
    <img src={src} alt="" loading="lazy" className={`${className} object-cover`}
      onError={() => { setFailed(true); onMissing?.(); }} />
  );
}

function certificateCount(n: number) {
  return `${n} ${n === 1 ? "certificate" : "certificates"}`;
}

function FeaturedProgram({ db, onPick }: { db: PublicDatabase; onPick: (id: string) => void }) {
  const [hasCover, setHasCover] = useState(!!coverUrl(db));
  const label = programLabel(db);
  return (
    <button
      type="button"
      onClick={() => onPick(db.id)}
      className={
        "group mt-6 block w-full text-left rounded-3xl border border-pz-border bg-pz-surface overflow-hidden " +
        "shadow-[var(--shadow-pz-card)] transition-[border-color,box-shadow] duration-200 " +
        "hover:border-pz-mid hover:shadow-[var(--shadow-pz-raised)] " +
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid " +
        (hasCover ? "sm:grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" : "")
      }
    >
      {hasCover && <Cover db={db} className="aspect-video w-full" onMissing={() => setHasCover(false)} />}
      <div className="p-5 sm:p-6 flex flex-col justify-center">
        <p className="font-[family-name:var(--font-label)] text-base text-pz-mid">Newest program</p>
        <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-extrabold text-pz-deep">{label.title}</p>
        <p className="mt-1 text-[15px] text-pz-muted">{[db.subCategory, ...label.facts].filter(Boolean).join(" · ")}</p>
        <p className="mt-4 inline-flex items-center gap-1 font-bold text-pz-mid">
          {certificateCount(db.participantCount)} <Icon name="chevron-right" />
        </p>
      </div>
    </button>
  );
}

function ProgramRow({ db, onPick }: { db: PublicDatabase; onPick: (id: string) => void }) {
  const label = programLabel(db);
  return (
    <button
      type="button"
      onClick={() => onPick(db.id)}
      className="flex w-full min-h-[64px] items-center gap-4 px-4 py-3 text-left transition-colors duration-150
        hover:bg-pz-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pz-mid"
    >
      <Cover db={db} className="h-12 w-[72px] shrink-0 rounded-2xl" />
      <span className="min-w-0 flex-1">
        <span className="block font-[family-name:var(--font-display)] font-extrabold text-[17px] leading-snug text-pz-deep break-words">
          {label.title}
        </span>
        <span className="block font-[family-name:var(--font-label)] text-[15px] text-pz-muted">
          {[...label.facts, certificateCount(db.participantCount)].join(" · ")}
        </span>
      </span>
      <Icon name="chevron-right" className="shrink-0 text-pz-muted" />
    </button>
  );
}

function PickerSkeleton() {
  return (
    <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading programs">
      <div className="aspect-video sm:aspect-[3/1] rounded-3xl bg-pz-soft animate-pulse" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 rounded-2xl bg-pz-soft animate-pulse" />
      ))}
    </div>
  );
}
