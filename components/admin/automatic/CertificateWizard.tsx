"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/ConfirmModal";
import { KIND_NAMES, missingTemplateFields, type AutoKind } from "@/lib/auto/kinds";
import { ENDINGS, ENDING_ID, MAX_LINE, READY_LINES, checkLine, readWording, type Wording } from "@/lib/auto/wording";
import SamplePicture from "./SamplePicture";
import SignerForm from "./SignerForm";
import { buttonClass, cardClass, inputClass, labelClass, type AutoSettings, type SignerSummary, type TemplateOption } from "./types";

const STEPS = ["Design", "Wording", "Signature", "Check and save"];
const choiceClass = (on: boolean) =>
  `block rounded-xl border p-4 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-vivid-green ${on ? "border-brand-vivid-green bg-green-50" : "border-green-100 hover:bg-green-50/50"}`;

interface Props {
  kind: AutoKind; settings: AutoSettings; templates: TemplateOption[]; signers: SignerSummary[]; canEdit: boolean;
  reload: () => Promise<void>; onClose: () => void;
}

/** Design, wording, signature, check. Nothing is saved before the last button, and nothing is ever sent. */
export default function CertificateWizard({ kind, settings, templates, signers, canEdit, reload, onClose }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  // As they were on opening: the server compares, so another admin's newer change is never overwritten.
  const [designs] = useState(() => templates.flatMap((t) => {
    const was = readWording(t.positions);
    return t.forKind === kind && was && missingTemplateFields(kind, t.positions).length === 0
      ? [{ id: t.id, name: t.name, was, hasEnding: !!ENDINGS[kind] && !!t.positions?.customElements?.some((e) => e.id === ENDING_ID) }] : [];
  }));
  const inUse = settings.slots[kind];
  const first = designs.find((d) => d.id === inUse) ?? designs[0];
  const [step, setStep] = useState(0);
  const [designId, setDesignId] = useState(first?.id ?? "");
  const isReady = (line: string) => READY_LINES[kind].includes(line);
  const [own, setOwn] = useState(first && !isReady(first.was.line) ? first.was.line : "");
  const [picked, setPicked] = useState(first ? (isReady(first.was.line) ? first.was.line : "own") : READY_LINES[kind][0]);
  const [ending, setEnding] = useState(first?.was.ending ?? true);
  const [signerId, setSignerId] = useState("");
  const [adding, setAdding] = useState(false);
  const [drawn, setDrawn] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => { title.current?.focus(); window.scrollTo({ top: 0 }); }, [step]);
  useEffect(() => {
    if (!touched) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [touched]);

  const design = designs.find((d) => d.id === designId);
  const checked = checkLine(picked === "own" ? own : picked);
  // While own text is not usable yet, the picture keeps showing the wording in use.
  const wording: Wording | null = design ? { line: checked.ok ? checked.line : design.was.line, ending: design.hasEnding && ending } : null;
  const choice = useMemo(
    () => (design && wording ? { kind, templateId: design.id, wording: { line: wording.line, ending: wording.ending }, signerId } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by value: a new object must not draw again
    [kind, design?.id, wording?.line, wording?.ending, signerId],
  );
  const samples = choice ? (["short", "long"] as const).map((size) => ({ ...choice, size })) : [];
  const allDrawn = samples.length > 0 && samples.every((s) => drawn[JSON.stringify(s)]);
  const report = (key: string, ok: boolean) => setDrawn((d) => ({ ...d, [key]: ok }));

  const change = (fn: () => void) => { setTouched(true); fn(); };
  const chooseDesign = (id: string) => change(() => {
    const d = designs.find((x) => x.id === id)!;
    setDesignId(id);
    setPicked(isReady(d.was.line) ? d.was.line : "own");
    setOwn(isReady(d.was.line) ? "" : d.was.line);
    setEnding(d.was.ending);
  });
  const close = async () => {
    if (touched && !(await confirm({ title: "Close without saving?", message: "Your choices will be lost. Nothing has been changed.", confirmText: "Close", cancelText: "Keep going" }))) return;
    onClose();
  };
  const save = async () => {
    if (!choice || !design || !checked.ok) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/auto/designs", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, templateId: choice.templateId, wording: choice.wording, was: design.was }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) return toast.error(res.status === 401 ? "Please sign in again." : out.error || "Not saved. Try again.");
      toast.success(`${KIND_NAMES[kind]} is ready`);
      await reload();
      onClose();
    } catch {
      toast.error("Not saved. Check your internet and try again.");
    } finally {
      setSaving(false);
    }
  };

  const last = step === STEPS.length - 1;
  const stuck = step === 0 ? !design : step === 1 ? !checked.ok : false;

  return (
    <section className={`${cardClass} max-w-6xl`} aria-label={`Set up: ${KIND_NAMES[kind]}`}>
      <div className="p-4 sm:p-6 border-b border-green-50 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-brand-grass-green">{KIND_NAMES[kind]} certificate</p>
          <h3 ref={title} tabIndex={-1} className="text-xl font-headline font-bold text-brand-dark-green outline-none">Step {step + 1} of {STEPS.length}: {STEPS[step]}</h3>
        </div>
        <button type="button" onClick={() => void close()} className="px-3 py-2 text-sm font-medium text-on-surface-variant hover:underline">Close</button>
      </div>
      <ol className="flex gap-2 px-4 sm:px-6 pt-4" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <span className={`block h-1.5 rounded-full ${i <= step ? "bg-brand-vivid-green" : "bg-green-100"}`} />
            <span className={`hidden sm:block mt-1 text-xs ${i === step ? "font-bold text-brand-dark-green" : "text-on-surface-variant"}`}>{s}</span>
          </li>
        ))}
      </ol>

      <div className="p-4 sm:p-6">
        {step === 0 && (design && choice ? (
          <fieldset>
            <legend className="text-sm text-on-surface-variant mb-4">{designs.length === 1 ? "This is the design for this certificate. Press Next." : "Click the design you like."}</legend>
            <div className={`grid gap-4 ${designs.length > 1 ? "lg:grid-cols-2" : "max-w-3xl"}`}>
              {designs.map((d) => (
                <label key={d.id} className={choiceClass(d.id === designId)}>
                  <input type="radio" name="design" className="sr-only" checked={d.id === designId} onChange={() => chooseDesign(d.id)} />
                  <span className="block mb-3 font-bold text-sm text-brand-dark-green">{d.name}{d.id === inUse ? " (in use)" : ""}</span>
                  <SamplePicture choice={{ kind, templateId: d.id, wording: d.was, signerId: "", size: "short" }} label={`Sample of ${d.name}`} />
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="rounded-xl bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">There is no design with changeable wording for this certificate yet. Close this and look under “Advanced” to choose another template.</p>
        ))}

        {step === 1 && design && choice && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <div className="space-y-4 order-2 lg:order-1">
              <fieldset className="space-y-3">
                <legend className={labelClass}>What should it say?</legend>
                {READY_LINES[kind].map((line) => (
                  <label key={line} className={choiceClass(picked === line)}>
                    <input type="radio" name="line" className="sr-only" checked={picked === line} onChange={() => change(() => setPicked(line))} />
                    <span className="text-sm text-brand-dark-green">{line}</span>
                  </label>
                ))}
                <label className={choiceClass(picked === "own")}>
                  <input type="radio" name="line" className="sr-only" checked={picked === "own"} onChange={() => change(() => setPicked("own"))} />
                  <span className="text-sm font-bold text-brand-dark-green">Write my own</span>
                </label>
              </fieldset>
              {picked === "own" && (
                <div>
                  <label htmlFor="own-line" className={labelClass}>Your wording</label>
                  <input id="own-line" autoFocus value={own} maxLength={MAX_LINE + 30} aria-describedby="own-line-help" aria-invalid={!checked.ok}
                    onChange={(e) => change(() => setOwn(e.target.value))} className={inputClass} placeholder={READY_LINES[kind][0]} />
                  <p id="own-line-help" className={`text-xs mt-1 ${!checked.ok && own ? "text-red-700" : "text-on-surface-variant"}`}>
                    {!checked.ok && own ? checked.reason : "The course or event name is printed under it."} {own.trim().length} of {MAX_LINE}
                  </p>
                </div>
              )}
              {design.hasEnding && (
                <label className="flex items-start gap-3 text-sm text-brand-dark-green cursor-pointer py-1">
                  <input type="checkbox" checked={ending} onChange={(e) => change(() => setEnding(e.target.checked))} className="mt-0.5 size-5 accent-brand-vivid-green" />
                  <span>End with “{ENDINGS[kind]}”</span>
                </label>
              )}
            </div>
            <div className="order-1 lg:order-2"><SamplePicture choice={{ ...choice, size: "short" }} label="The certificate with this wording" /></div>
          </div>
        )}

        {step === 2 && choice && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <div className="space-y-4 order-2 lg:order-1">
              <p className="rounded-xl bg-green-50 border border-green-100 p-4 text-sm text-brand-dark-green">This is only for the sample. The real signature is chosen for each course in PZ Academy.</p>
              <fieldset className="space-y-3">
                <legend className={labelClass}>Whose signature to show</legend>
                {[{ id: "", name: "A made-up signature" }, ...signers.filter((s) => s.hasSignature)].map((s) => (
                  <label key={s.id} className={choiceClass(signerId === s.id)}>
                    <input type="radio" name="signer" className="sr-only" checked={signerId === s.id} onChange={() => setSignerId(s.id)} />
                    <span className="text-sm text-brand-dark-green">{s.name}</span>
                  </label>
                ))}
              </fieldset>
              {!adding && <button type="button" onClick={() => setAdding(true)} className="py-2 text-sm font-bold text-brand-grass-green underline">Add a signature</button>}
            </div>
            <div className="order-1 lg:order-2"><SamplePicture choice={{ ...choice, size: "short" }} label="The certificate with this signature" /></div>
            {adding && (
              <div className="order-3 lg:col-span-2 rounded-xl border border-green-100 overflow-hidden">
                <SignerForm editing={null} askedName="" onSaved={() => { setAdding(false); void reload(); }} onCancel={() => setAdding(false)} />
              </div>
            )}
          </div>
        )}

        {last && samples.length > 0 && (
          <div className="space-y-6">
            <p className="text-sm text-on-surface-variant">Look at both. The names are made up. Nothing is sent to students, and certificates already made stay the same.</p>
            <div className="grid gap-6 lg:grid-cols-2">
              {samples.map((s) => (
                <div key={s.size}>
                  <p className={labelClass}>{s.size === "short" ? "With short text" : "With very long text"}</p>
                  <SamplePicture choice={s} label={`Sample with ${s.size} text`} onReady={report} />
                </div>
              ))}
            </div>
            {!canEdit && <p className="rounded-xl bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-800">Only the main admin can save this.</p>}
          </div>
        )}
      </div>

      <div className="p-4 sm:p-6 border-t border-green-50 flex items-center justify-between gap-4">
        {step > 0 ? <button type="button" disabled={saving} onClick={() => setStep(step - 1)} className="px-5 py-3 text-sm font-bold rounded-xl border border-green-200 text-brand-grass-green hover:bg-green-50">Back</button> : <span />}
        {!last
          ? <button type="button" disabled={stuck} onClick={() => setStep(step + 1)} className={buttonClass}>Next</button>
          : canEdit && <button type="button" disabled={saving || !allDrawn} onClick={() => void save()} className={buttonClass}>{saving ? "Saving…" : allDrawn ? "Save" : "Making the samples…"}</button>}
      </div>
    </section>
  );
}
