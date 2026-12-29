import type { AutoSettings } from "@/lib/auto/settings";
import type { SignerSummary } from "@/lib/auto/signers";
import type { RenderPositions } from "@/lib/certificateRender";

export type { AutoSettings, SignerSummary };
export interface TemplateOption { id: string; name: string; positions?: RenderPositions; forKind?: string }
export interface SenderOption { email: string; name: string; ready: boolean }
/** Saves a change to the settings. Resolves to false when the server refused it. */
export type SaveSettings = (patch: Partial<AutoSettings>) => Promise<boolean>;

export const cardClass = "bg-white rounded-xl border border-green-100 shadow-sm overflow-hidden";
export const inputClass =
  "w-full bg-surface-container-low border border-green-100 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-brand-vivid-green/50 disabled:opacity-60";
export const labelClass = "block text-xs font-bold text-brand-grass-green uppercase mb-2";
export const buttonClass =
  "vivid-gradient-cta text-white font-bold rounded-xl px-5 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed";
