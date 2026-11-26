"use client";

import { useEffect, useMemo, useState } from "react";
import Field from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { coverUrl } from "@/lib/coverImage";
import { groupPrograms, type PublicDatabase } from "@/lib/programGroups";
import { SUPPORT_WHATSAPP } from "./support";

interface Props {
  category: "General" | "Official";
  onPick: (id: string | null) => void;
}

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; dbs: PublicDatabase[] };

/** Step 1: "Which program was your certificate for?" */
export default function ProgramPicker({ category, onPick }: Props) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [filter, setFilter] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/databases/public?category=${category}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => !cancelled && setLoad({ state: "ready", dbs: d.databases || [] }))
      .catch(() => !cancelled && setLoad({ state: "error" }));
    return () => {
      cancelled = true;
    };
  }, [category, attempt]);

  const retry = () => {
    setLoad({ state: "loading" });
    setAttempt((n) => n + 1);
  };

  const grouped = useMemo(
    () => (load.state === "ready" ? groupPrograms(load.dbs, filter) : { featured: null, groups: [] }),
    [load, filter]
  );
  const total = load.state === "ready" ? load.dbs.length : 0;

  return (
    <section aria-labelledby="pick-program-title">
      <p className="font-[family-name:var(--font-label)] text-base text-pz-mid">Step 1 of 3</p>
      <h2 id="pick-program-title" className="mt-1 text-2xl sm:text-[32px] sm:leading-[38px] font-black tracking-[-0.02em] text-pz-deep">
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
              placeholder="e.g. PPC, COP, workshop"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              autoComplete="off"
            />
          )}

          {grouped.featured && <FeaturedProgram db={grouped.featured} onPick={onPick} />}

          {grouped.groups.map((g) => (
            <div key={g.label} className="mt-8">
              <h3 className="font-[family-name:var(--font-label)] font-medium text-base text-pz-muted">
                {g.label} <span className="text-pz-muted/80">· {g.items.length}</span>
              </h3>
              <ul className="mt-3 divide-y divide-pz-border rounded-3xl border border-pz-border bg-pz-surface overflow-hidden">
                {g.items.map((d) => (
                  <li key={d.id}>
                    <ProgramRow db={d} onPick={onPick} />
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {filter && grouped.groups.length === 0 && !grouped.featured && (
            <p className="mt-6 text-pz-muted">No program matches “{filter}”. Try a shorter word, or search all programs.</p>
          )}

          <div className="mt-8">
            <Button variant="quiet" icon="search" onClick={() => onPick(null)}>
              I&apos;m not sure which program
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function Cover({ db, className }: { db: PublicDatabase; className: string }) {
  const src = coverUrl(db);
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div aria-hidden className={`${className} flex items-center justify-center bg-pz-pale text-pz-solid-deep`}>
        <Icon name="folder" size={24} />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- proxied cover, already sized server-side
  return <img src={src} alt="" loading="lazy" className={`${className} object-cover`} onError={() => setFailed(true)} />;
}

function certificateCount(n: number) {
  return `${n} ${n === 1 ? "certificate" : "certificates"}`;
}

function FeaturedProgram({ db, onPick }: { db: PublicDatabase; onPick: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(db.id)}
      className="group mt-6 block w-full text-left rounded-3xl border border-pz-border bg-pz-surface overflow-hidden
        shadow-[var(--shadow-pz-card)] transition-[border-color,box-shadow] duration-200
        hover:border-pz-mid hover:shadow-[var(--shadow-pz-raised)]
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid
        sm:grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
    >
      <Cover db={db} className="aspect-video w-full" />
      <div className="p-5 sm:p-6 flex flex-col justify-center">
        <p className="font-[family-name:var(--font-label)] text-base text-pz-mid">Newest program</p>
        <p className="mt-1 font-[family-name:var(--font-display)] text-lg font-extrabold text-pz-deep">{db.name}</p>
        {(db.subCategory || db.topic) && (
          <p className="mt-1 text-[15px] text-pz-muted">
            {[db.subCategory, db.topic !== db.subCategory ? db.topic : ""].filter(Boolean).join(" · ")}
          </p>
        )}
        <p className="mt-4 inline-flex items-center gap-1 font-bold text-pz-mid">
          {certificateCount(db.participantCount)} <Icon name="chevron-right" />
        </p>
      </div>
    </button>
  );
}

function ProgramRow({ db, onPick }: { db: PublicDatabase; onPick: (id: string) => void }) {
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
          {db.name}
        </span>
        <span className="block font-[family-name:var(--font-label)] text-[15px] text-pz-muted">
          {certificateCount(db.participantCount)}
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
