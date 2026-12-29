"use client";

import { AUTO_KINDS, KIND_NAMES, missingTemplateFields, type AutoKind } from "@/lib/auto/kinds";
import { HINTS } from "./KindsCard";
import { cardClass, inputClass, type AutoSettings, type SaveSettings, type TemplateOption } from "./types";

/** Programs the academy cannot judge: made by hand, but on a fixed template too. */
const BY_HAND = ["MED-Q", "Ambassadors", "Affiliates", "Mentors", "Central Team", "Sub Team"];

export default function TemplatesCard({ settings, templates, canEdit, saving, save }: {
  settings: AutoSettings; templates: TemplateOption[]; canEdit: boolean; saving: boolean; save: SaveSettings;
}) {
  // One entry at a time; "" clears it.
  const choose = (kind: AutoKind, id: string) => save({ slots: { [kind]: id } });
  const chooseByHand = (sub: string, id: string) => save({ bySubCategory: { [sub]: id } });

  return (
    <details className={cardClass}>
      <summary className="p-4 sm:p-6 cursor-pointer">
        <span className="text-lg font-headline font-bold text-brand-dark-green">Advanced</span>
        <span className="block text-sm text-on-surface-variant mt-1">Use any other template, such as an older design. Most people never need this.</span>
      </summary>
      <ul className="divide-y divide-green-50 border-t border-green-50">
        {AUTO_KINDS.map((kind) => {
          const id = settings.slots[kind] ?? "";
          const chosen = templates.find((t) => t.id === id);
          const missing = chosen ? missingTemplateFields(kind, chosen.positions) : [];
          return (
            <li key={kind} className="p-4 sm:px-6 grid gap-3 sm:grid-cols-[1fr_1.2fr] sm:items-center">
              <div>
                <label htmlFor={`slot-${kind}`} className="font-bold text-sm text-brand-dark-green">{KIND_NAMES[kind]}</label>
                <p className="text-xs text-on-surface-variant">{HINTS[kind]}</p>
              </div>
              <div>
                <select id={`slot-${kind}`} value={id} disabled={!canEdit || saving} onChange={(e) => choose(kind, e.target.value)} className={inputClass}>
                  <option value="">No template yet</option>
                  {id && !chosen && <option value={id}>Deleted template</option>}
                  {templates.map((t) => {
                    const lacks = missingTemplateFields(kind, t.positions);
                    return <option key={t.id} value={t.id} disabled={lacks.length > 0 && t.id !== id}>{t.name}{lacks.length > 0 ? ` (needs ${lacks.join(", ")})` : ""}</option>;
                  })}
                </select>
                {id && (chosen && missing.length === 0
                  ? <p className="text-xs text-brand-grass-green mt-1">Ready</p>
                  : <p className="text-xs text-red-600 mt-1">{chosen ? `Missing: ${missing.join(", ")}` : "This template was deleted. Pick another."}</p>)}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="p-4 sm:px-6 text-xs text-on-surface-variant border-t border-green-50">
        A template that needs something can be finished in <a href="/admin/templates" className="text-brand-grass-green underline">Templates</a>: open it, then use “Certificate detail” and “Add signature box”.
      </p>

      <details className="border-t border-green-50">
        <summary className="p-4 sm:px-6 cursor-pointer text-sm font-bold text-brand-dark-green">Other programs (you still choose the names)</summary>
        <ul className="px-4 sm:px-6 pb-6 grid gap-4 sm:grid-cols-2">
          {BY_HAND.map((sub) => (
            <li key={sub}>
              <label htmlFor={`sub-${sub}`} className="text-xs font-medium text-on-surface-variant block mb-1">{sub}</label>
              <select id={`sub-${sub}`} value={settings.bySubCategory[sub] ?? ""} disabled={!canEdit || saving} onChange={(e) => chooseByHand(sub, e.target.value)} className={inputClass}>
                <option value="">No fixed template</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </li>
          ))}
        </ul>
      </details>
    </details>
  );
}
