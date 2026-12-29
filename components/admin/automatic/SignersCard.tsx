"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/ConfirmModal";
import SignerForm from "./SignerForm";
import { cardClass, type SignerSummary } from "./types";

/** PZ Academy's "Add signature" button opens this page with ?add=<name>. Only rendered in the browser. */
const askedName = () => (new URLSearchParams(window.location.search).get("add") ?? "").trim().slice(0, 120);

export default function SignersCard({ signers, canEdit, reload }: { signers: SignerSummary[]; canEdit: boolean; reload: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<SignerSummary | null>(null);
  const [asked, setAsked] = useState(askedName);
  const [version, setVersion] = useState(0); // a new picture must replace the shown one, and a saved form starts empty

  const saved = () => {
    setEditing(null);
    setAsked("");
    window.history.replaceState(null, "", window.location.pathname); // done: do not ask for it again
    setVersion((v) => v + 1);
    void reload();
  };

  const hide = async (s: SignerSummary) => {
    const ok = await confirm({
      title: `Remove ${s.name}?`,
      message: "New certificates can no longer use this signature. Certificates already made stay as they are.",
      confirmText: "Remove", danger: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/auto/signers?id=${encodeURIComponent(s.id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return toast.error("The signature was not removed.");
    if (editing?.id === s.id) setEditing(null);
    await reload();
  };

  return (
    <section className={cardClass}>
      <div className="p-4 sm:p-6 border-b border-green-50">
        <h3 className="text-lg font-headline font-bold text-brand-dark-green">Signatures</h3>
        <p className="text-sm text-on-surface-variant mt-1">Add each mentor once. Their signature is then used on every certificate they sign.</p>
      </div>

      {signers.length === 0 && <p className="p-4 sm:p-6 text-sm text-on-surface-variant">No signatures yet.</p>}
      <ul className="divide-y divide-green-50">
        {signers.map((s) => (
          <li key={s.id} className="p-4 sm:px-6 flex flex-wrap items-center gap-4">
            <div className="w-32 h-14 rounded-lg border border-green-100 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {s.hasSignature ? (
                // Private, uncached admin route: next/image would copy it into a public cache.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/admin/auto/signers?id=${encodeURIComponent(s.id)}&v=${version}`} alt={`Signature of ${s.name}`} className="max-w-full max-h-full object-contain" />
              ) : (
                <span className="text-xs text-red-600">No signature</span>
              )}
            </div>
            <div className="flex-1 min-w-40">
              <p className="font-bold text-sm text-brand-dark-green">{s.name}</p>
              <p className="text-xs text-on-surface-variant">{s.title || "No title"}</p>
            </div>
            {canEdit && (
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(s)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-green-200 text-brand-grass-green hover:bg-green-50">Change</button>
                <button type="button" onClick={() => hide(s)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50">Remove</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <SignerForm key={`${editing?.id ?? "new"}-${version}`} editing={editing} askedName={asked} onSaved={saved} onCancel={() => setEditing(null)} />
    </section>
  );
}
