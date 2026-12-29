"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/Toast";
import { useAdminUser } from "@/lib/auth-context";
import SignersCard from "@/components/admin/automatic/SignersCard";
import KindsCard from "@/components/admin/automatic/KindsCard";
import CertificateWizard from "@/components/admin/automatic/CertificateWizard";
import type { AutoKind } from "@/lib/auto/kinds";
import TemplatesCard from "@/components/admin/automatic/TemplatesCard";
import SendingCard from "@/components/admin/automatic/SendingCard";
import type { AutoSettings, SaveSettings, SenderOption, SignerSummary, TemplateOption } from "@/components/admin/automatic/types";

interface Loaded { settings: AutoSettings; senders: SenderOption[]; signers: SignerSummary[]; templates: TemplateOption[] }

const getJson = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
};

export default function AutomaticPage() {
  const toast = useToast();
  const { adminUser } = useAdminUser();
  const canEdit = adminUser?.role === "super_admin";
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [setup, setSetup] = useState<AutoKind | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, p, t] = await Promise.all([getJson("/api/admin/auto/settings"), getJson("/api/admin/auto/signers"), getJson("/api/templates")]);
      setData({ settings: s.settings, senders: s.senders, signers: p.signers, templates: t.templates });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Coming back to this tab shows what is true now, such as a switch to Off made elsewhere.
  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);

  const save: SaveSettings = async (patch) => {
    if (!data) return false;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/auto/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch), // only the change: this page may be showing old settings
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(out.error || "Not saved. Try again.");
        return false;
      }
      setData((d) => d && { ...d, settings: out.settings });
      toast.success("Saved");
      return true;
    } catch {
      toast.error("Not saved. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 xl:p-12">
      <header className="mb-6 lg:mb-8">
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-headline font-bold text-brand-dark-green tracking-tight mb-2">Automatic certificates</h2>
        <p className="text-on-surface-variant font-body text-sm sm:text-base">Set this up once. PZ Academy then tells this app who has finished.</p>
      </header>

      {failed && (
        <div className="max-w-3xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between gap-4">
          This page could not load.
          <button type="button" onClick={() => void load()} className="font-bold underline">Try again</button>
        </div>
      )}
      {!data && !failed && <p className="text-sm text-on-surface-variant" role="status">Loading…</p>}
      {data && setup && (
        <CertificateWizard key={setup} kind={setup} settings={data.settings} templates={data.templates} signers={data.signers} canEdit={canEdit}
          reload={load} onClose={() => setSetup(null)} />
      )}
      {data && !setup && (
        <div className="max-w-3xl space-y-6">
          {!canEdit && <p className="rounded-xl bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">You can add a mentor and their signature. Only the main admin can change the rest.</p>}
          <SignersCard signers={data.signers} canEdit={canEdit} reload={load} />
          <KindsCard settings={data.settings} templates={data.templates} onOpen={setSetup} />
          <SendingCard settings={data.settings} senders={data.senders} canEdit={canEdit} saving={saving} save={save} />
          <TemplatesCard settings={data.settings} templates={data.templates} canEdit={canEdit} saving={saving} save={save} />
        </div>
      )}
    </div>
  );
}
