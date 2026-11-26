import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import Icon, { type IconName } from "./Icon";

/**
 * Labelled text field (§6 Fields): label above, 52px tall, 16px corners,
 * 16px text so iPhones don't zoom, 1px #707A68 border, error below with an icon.
 */
interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  icon?: IconName;
  /** Rendered inside the field on the right (e.g. a clear button). */
  trailing?: ReactNode;
}

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, icon, trailing, id, className, ...input },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="block mb-2 text-[15px] font-medium text-pz-ink">
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pz-muted">
            <Icon name={icon} />
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className={
            "block w-full h-[52px] rounded-2xl bg-pz-surface text-pz-ink text-base " +
            "border placeholder:text-pz-muted/80 outline-none transition-colors " +
            (icon ? "pl-12 " : "pl-4 ") +
            (trailing ? "pr-12 " : "pr-4 ") +
            (error
              ? "border-2 border-pz-error"
              : "border-pz-outline focus:border-2 focus:border-pz-mid")
          }
          {...input}
        />
        {trailing && <span className="absolute right-1 top-1/2 -translate-y-1/2">{trailing}</span>}
      </div>
      {hint && !error && (
        <p id={hintId} className="mt-2 text-[15px] text-pz-muted font-[family-name:var(--font-label)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-2 flex items-start gap-2 text-[15px] text-pz-error">
          <Icon name="alert-circle" size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});

export default Field;
