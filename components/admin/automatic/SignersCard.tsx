"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/ConfirmModal";
import { buttonClass, cardClass, inputClass, labelClass, type SignerSummary } from "./types";

const readBase64 = (file: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(file);
  });

const EMPTY = { id: "", name: "", title: "" };

export default function SignersCard({ signers, canEdit, reload }: { signers: SignerSummary[]; canEdit: boolean; reload: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [version, setVersion] = useState(0); // a new picture must replace the shown one
  const [busy, setBusy] = useState(false);

  const reset = () => { setForm(EMPTY); setFile(null); setFileKey((k) => k + 1); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/auto/signers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(form.id ? { id: form.id } : {}), name: form.name, title: form.title, ...(file ? { png: await readBase64(file) } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast.error(data.error || "The signature was not saved.");
      toast.success("Signature saved");
      reset();
      setVersion((v) => v + 1);
      await reload();
    } catch {
      toast.error("The signature was not saved. Try again.");
    } finally {
      setBusy(false);
    }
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
    if (form.id === s.id) reset();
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
                <button type="button" onClick={() => { setForm({ id: s.id, name: s.name, title: s.title }); setFile(null); setFileKey((k) => k + 1); }}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-green-200 text-brand-grass-green hover:bg-green-50">Change</button>
                <button type="button" onClick={() => hide(s)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50">Remove</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {canEdit && (
        <form onSubmit={save} className="p-4 sm:p-6 border-t border-green-50 space-y-4 bg-green-50/30">
          <p className="font-bold text-sm text-brand-dark-green">{form.id ? "Change this mentor" : "Add a mentor"}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="signer-name" className={labelClass}>Name on the certificate</label>
              <input id="signer-name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder="Dr. Name" />
            </div>
            <div>
              <label htmlFor="signer-title" className={labelClass}>Title (optional)</label>
              <input id="signer-title" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} placeholder="Lead Mentor" />
            </div>
          </div>
          <div>
            <label htmlFor="signer-file" className={labelClass}>Signature picture</label>
            <input key={fileKey} id="signer-file" type="file" accept="image/png" required={!form.id} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={inputClass} />
            <p className="text-xs text-on-surface-variant mt-1">
              PNG with a see-through background, under 300 KB.{form.id ? " Leave empty to keep the current one." : ""}
            </p>
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className={buttonClass}>{busy ? "Saving…" : "Save"}</button>
            {form.id && <button type="button" onClick={reset} className="px-4 text-sm text-on-surface-variant hover:underline">Cancel</button>}
          </div>
        </form>
      )}
    </section>
  );
}
