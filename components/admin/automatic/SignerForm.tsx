"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { readSignature } from "./readSignature";
import { buttonClass, inputClass, labelClass, type SignerSummary } from "./types";

interface Props {
  /** The mentor being changed; null adds a new one. */
  editing: SignerSummary | null;
  /** Name sent along by PZ Academy's "Add signature" button. */
  askedName: string;
  onSaved: () => void;
  onCancel: () => void;
}
type Picture = { base64: string; blurry: boolean };

const send = (url: string, body: object) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Photo, then a sample certificate, then Save. Any edit asks for a new sample. */
export default function SignerForm({ editing, askedName, onSaved, onCancel }: Props) {
  const toast = useToast();
  const [name, setName] = useState(editing?.name ?? askedName);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [picture, setPicture] = useState<Picture | null>(null);
  const [photoProblem, setPhotoProblem] = useState("");
  const [sample, setSample] = useState<{ url: string } | { problem: string } | null>(null);
  const [busy, setBusy] = useState<"" | "photo" | "sample" | "save">("");
  const form = useRef<HTMLFormElement>(null);
  const latestPhoto = useRef(0);

  useEffect(() => {
    if (editing || askedName) form.current?.scrollIntoView({ block: "center" });
  }, [editing, askedName]);

  const sampleUrl = sample && "url" in sample ? sample.url : "";
  useEffect(() => () => { if (sampleUrl) URL.revokeObjectURL(sampleUrl); }, [sampleUrl]);

  const choosePhoto = async (file: File | undefined) => {
    const mine = ++latestPhoto.current;
    setSample(null);
    setPicture(null);
    setPhotoProblem("");
    if (!file) return setBusy("");
    setBusy("photo");
    const read = await readSignature(file);
    if (mine !== latestPhoto.current) return; // another photo was chosen meanwhile
    if (read.ok) setPicture(read);
    else setPhotoProblem(read.reason);
    setBusy("");
  };

  const details = () => ({ ...(editing ? { id: editing.id } : {}), name, title, ...(picture ? { png: picture.base64 } : {}) });

  const showSample = async () => {
    setBusy("sample");
    try {
      const res = await send("/api/admin/auto/signers/sample", details());
      if (res.ok) setSample({ url: URL.createObjectURL(await res.blob()) });
      else {
        const problem = (await res.json().catch(() => ({}))).error || "The sample could not be made.";
        if (res.status === 400 || res.status === 401) toast.error(res.status === 401 ? "Please sign in again." : problem);
        else setSample({ problem });
      }
    } catch {
      toast.error("The sample could not be made. Check your internet and try again.");
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    setBusy("save");
    try {
      const res = await send("/api/admin/auto/signers", details());
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast.error(data.error || "The signature was not saved.");
      toast.success("Signature saved");
      onSaved();
    } catch {
      toast.error("The signature was not saved. Try again.");
    } finally {
      setBusy("");
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !picture) return setPhotoProblem((p) => p || "Choose a photo of the signature.");
    void (sample ? save() : showSample());
  };

  const label = { "": sample ? "Save" : "See the sample", photo: "Cleaning the photo…", sample: "Making the sample…", save: "Saving…" }[busy];

  return (
    <form ref={form} onSubmit={submit} className="p-4 sm:p-6 border-t border-green-50 space-y-4 bg-green-50/30">
      <p className="font-bold text-sm text-brand-dark-green">{editing ? `Change ${editing.name}` : "Add a mentor"}</p>
      <fieldset disabled={busy === "sample" || busy === "save"} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="signer-name" className={labelClass}>Name on the certificate</label>
            <input id="signer-name" required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setSample(null); }} className={inputClass} placeholder="Dr. Name" />
          </div>
          <div>
            <label htmlFor="signer-title" className={labelClass}>Title (optional)</label>
            <input id="signer-title" maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setSample(null); }} className={inputClass} placeholder="Course Instructor" />
          </div>
        </div>
        <div>
          <label htmlFor="signer-file" className={labelClass}>Photo of the signature</label>
          <input id="signer-file" type="file" accept="image/png,image/jpeg" aria-describedby="signer-file-help"
            onChange={(e) => void choosePhoto(e.target.files?.[0])} className={inputClass} />
          <p id="signer-file-help" className="text-xs text-on-surface-variant mt-1">
            Dark ink on white paper. Only the signature: no name and no line under it.{editing ? " Leave empty to keep the current one." : ""}
          </p>
          {photoProblem && <p role="alert" className="text-sm text-red-700 mt-2">{photoProblem}</p>}
        </div>
      </fieldset>

      {picture && (
        <div>
          <p className={labelClass}>Cleaned signature</p>
          <div className="inline-flex max-w-full rounded-lg border border-green-100 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- made in this browser, not a file on the site */}
            <img src={`data:image/png;base64,${picture.base64}`} alt="The signature after cleaning" className="max-h-28 max-w-full object-contain" />
          </div>
          {picture.blurry && (
            <p className="text-sm text-yellow-800 mt-2">This signature is small and may look blurry when printed. A closer photo is better.</p>
          )}
        </div>
      )}

      {sample && ("url" in sample ? (
        <div>
          <p className={labelClass}>Sample certificate</p>
          <iframe src={`${sample.url}#toolbar=0&navpanes=0&view=Fit`} title="Sample certificate" className="hidden sm:block w-full aspect-[1.38] rounded-lg border border-green-100 bg-white" />
          <a href={sample.url} target="_blank" rel="noopener" className="inline-block py-2 text-sm font-bold text-brand-grass-green underline">Open the sample</a>
          <p className="text-sm text-on-surface-variant">Check the name and the signature, then save. Nothing is sent to students.</p>
        </div>
      ) : (
        <p role="status" className="rounded-xl bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">No sample: {sample.problem} You can still save.</p>
      ))}

      <div className="flex gap-3">
        <button type="submit" disabled={busy !== ""} className={buttonClass}>{label}</button>
        {editing && <button type="button" onClick={onCancel} className="px-4 text-sm text-on-surface-variant hover:underline">Cancel</button>}
      </div>
    </form>
  );
}
