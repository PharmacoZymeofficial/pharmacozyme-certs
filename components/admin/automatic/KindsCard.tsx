"use client";

import { AUTO_KINDS, KIND_NAMES, missingTemplateFields, type AutoKind } from "@/lib/auto/kinds";
import { readWording } from "@/lib/auto/wording";
import { cardClass, type AutoSettings, type TemplateOption } from "./types";

export const HINTS: Record<AutoKind, string> = {
  course_completion: "Finished every module of a course",
  module_completion: "Finished one module",
  workshop: "Finished a workshop",
  webinar: "Finished a webinar and paid for the certificate",
  excellence: "Top places in a live batch's quizzes",
  master: "First place in a live batch's quizzes",
};

/** One row per kind of certificate: is it ready, what does it say, and one button into the wizard. */
export default function KindsCard({ settings, templates, onOpen }: { settings: AutoSettings; templates: TemplateOption[]; onOpen: (kind: AutoKind) => void }) {
  return (
    <section className={cardClass}>
      <div className="p-4 sm:p-6 border-b border-green-50">
        <h3 className="text-lg font-headline font-bold text-brand-dark-green">Certificates</h3>
        <p className="text-sm text-on-surface-variant mt-1">Set up each kind once. You can change it any time: certificates already made stay the same.</p>
      </div>
      <ul className="divide-y divide-green-50">
        {AUTO_KINDS.map((kind) => {
          const id = settings.slots[kind];
          const chosen = templates.find((t) => t.id === id);
          const ready = !!chosen && missingTemplateFields(kind, chosen.positions).length === 0;
          const wording = ready ? readWording(chosen.positions) : null;
          return (
            <li key={kind} className="p-4 sm:px-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="flex-1 min-w-56">
                <p className="font-bold text-sm text-brand-dark-green">
                  {KIND_NAMES[kind]}
                  <span className={`ml-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${ready ? "bg-green-50 text-brand-grass-green" : "bg-yellow-50 text-yellow-800"}`}>{ready ? "Ready" : id ? "Needs attention" : "Not set up"}</span>
                </p>
                <p className="text-xs text-on-surface-variant mt-0.5">{HINTS[kind]}</p>
                {ready && <p className="text-sm text-on-surface mt-1">{wording ? `“${wording.line}”` : "This design has its own wording"}</p>}
              </div>
              <button type="button" onClick={() => onOpen(kind)} aria-label={`${ready ? "Change" : "Set up"} ${KIND_NAMES[kind]}`}
                className="px-4 py-2.5 text-sm font-bold rounded-xl border border-green-200 text-brand-grass-green hover:bg-green-50">{ready ? "Change" : "Set up"}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
