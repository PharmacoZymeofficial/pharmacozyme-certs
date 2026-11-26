import { tubeFill } from "./tubeFill";

/**
 * The PZ progress signature (§6): a test tube filling with lime, one mark per
 * step. 24px tall, flat left end, round right end. Label on the right in Fredoka.
 */
interface TestTubeProps {
  step: number;
  total: number;
  /** e.g. "Step 2 of 3" */
  label: string;
  className?: string;
}

export default function TestTube({ step, total, label, className }: TestTubeProps) {
  const pct = tubeFill(step, total);
  return (
    <div className={"flex items-center gap-3 " + (className || "")}>
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(Math.max(step, 0), total)}
        aria-valuetext={label}
        className="relative h-6 flex-1 overflow-hidden rounded-r-full rounded-l-[4px] border border-pz-border bg-pz-soft"
      >
        <div className="pz-tube-liquid absolute inset-0" style={{ transform: `translateX(${pct - 100}%)` }}>
          {pct > 0 && (
            <>
              <span className="absolute right-3 top-1.5 h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="absolute right-6 bottom-1.5 h-1 w-1 rounded-full bg-white/50" />
            </>
          )}
        </div>
        {/* One mark per step boundary (not at either end). */}
        {Array.from({ length: Math.max(total - 1, 0) }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="absolute inset-y-1 w-px bg-pz-solid-deep/25"
            style={{ left: `${((i + 1) / total) * 100}%` }}
          />
        ))}
      </div>
      <span className="shrink-0 text-[15px] font-medium text-pz-muted font-[family-name:var(--font-label)]">
        {label}
      </span>
    </div>
  );
}
