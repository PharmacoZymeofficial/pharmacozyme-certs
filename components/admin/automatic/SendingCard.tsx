"use client";

import { useState } from "react";
import { useConfirm } from "@/components/ConfirmModal";
import type { AutoMode } from "@/lib/auto/settings";
import { buttonClass, cardClass, inputClass, labelClass, type AutoSettings, type SaveSettings, type SenderOption } from "./types";

const MODES: { mode: AutoMode; name: string; what: string }[] = [
  { mode: "off", name: "Off", what: "Nothing is made or sent." },
  { mode: "test", name: "Test", what: "Only the test emails below can get a certificate." },
  { mode: "live", name: "Live", what: "Real students get certificates and emails." },
];
const split = (s: string) => s.split(/[\s,;]+/).filter(Boolean);

export default function SendingCard({ settings, senders, canEdit, saving, save }: {
  settings: AutoSettings; senders: SenderOption[]; canEdit: boolean; saving: boolean; save: SaveSettings;
}) {
  const confirm = useConfirm();
  const [tests, setTests] = useState(settings.testEmails.join("\n"));
  const [editors, setEditors] = useState(settings.sheetEditors.join("\n"));

  const setMode = async (mode: AutoMode) => {
    if (mode === settings.mode) return;
    if (mode === "live") {
      const ok = await confirm({ title: "Go live?", message: "Real students will get emails.", confirmText: "Go live", danger: true });
      if (!ok) return;
    }
    await save({ mode });
  };

  return (
    <section className={cardClass}>
      <div className="p-4 sm:p-6 border-b border-green-50">
        <h3 className="text-lg font-headline font-bold text-brand-dark-green">Sending</h3>
      </div>
      <div className="p-4 sm:p-6 space-y-6">
        <fieldset disabled={!canEdit || saving} className="grid gap-3 sm:grid-cols-3">
          <legend className={labelClass}>Automatic certificates are</legend>
          {MODES.map((m) => (
            <label key={m.mode} className={`rounded-xl border p-4 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-vivid-green ${settings.mode === m.mode ? "border-brand-vivid-green bg-green-50" : "border-green-100 hover:bg-green-50/50"}`}>
              <input type="radio" name="auto-mode" className="sr-only" checked={settings.mode === m.mode} onChange={() => setMode(m.mode)} />
              <span className="font-bold text-sm text-brand-dark-green">{m.name}</span>
              <span className="block text-xs text-on-surface-variant mt-1">{m.what}</span>
            </label>
          ))}
        </fieldset>

        <div>
          <label htmlFor="auto-sender" className={labelClass}>Emails come from</label>
          <select id="auto-sender" value={settings.sender} disabled={!canEdit || saving} onChange={(e) => save({ sender: e.target.value })} className={inputClass}>
            <option value="">Choose a sender</option>
            {senders.map((s) => <option key={s.email} value={s.email}>{s.name} ({s.email}){s.ready ? "" : " - not set up"}</option>)}
          </select>
        </div>

        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save({ testEmails: split(tests), sheetEditors: split(editors) }); }}>
          <div>
            <label htmlFor="auto-tests" className={labelClass}>Test emails</label>
            <textarea id="auto-tests" rows={3} value={tests} disabled={!canEdit} onChange={(e) => setTests(e.target.value)} className={inputClass} placeholder="One per line" />
          </div>
          <div>
            <label htmlFor="auto-editors" className={labelClass}>Who can edit the new Sheets</label>
            <textarea id="auto-editors" rows={3} value={editors} disabled={!canEdit} onChange={(e) => setEditors(e.target.value)} className={inputClass} placeholder="One Google email per line" />
          </div>
          {canEdit && <button type="submit" disabled={saving} className={`${buttonClass} justify-self-start`}>{saving ? "Saving…" : "Save emails"}</button>}
        </form>
      </div>
    </section>
  );
}
