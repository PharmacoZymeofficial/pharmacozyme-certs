import Link from "next/link";
import type { ReactNode, ButtonHTMLAttributes } from "react";
import Icon, { type IconName } from "./Icon";

/**
 * PZ design system buttons (§6). One `main` (lime) button in view per screen.
 * - main: lime, deep-green text, Montserrat 800, glow, 52px
 * - second: forest with white text (on light)
 * - second-dark: white outline (on the dark stage)
 * - quiet: thin border, white
 * - text: mid-green text, 44px tap area
 */
export type ButtonVariant = "main" | "second" | "second-dark" | "quiet" | "text";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-[family-name:var(--font-display)] text-[15px] " +
  "transition-[background-color,color,box-shadow,transform] duration-150 select-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pz-mid " +
  "disabled:opacity-50 disabled:cursor-not-allowed aria-disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  main:
    "min-h-[52px] px-7 bg-pz-lime text-pz-solid-deep font-extrabold shadow-[var(--shadow-pz-glow)] " +
    "hover:bg-pz-lime-hover active:scale-[.98]",
  second: "min-h-[48px] px-6 bg-pz-solid-forest text-white font-bold hover:bg-pz-solid-mid active:scale-[.98]",
  "second-dark":
    "min-h-[48px] px-6 border-[1.5px] border-white text-white font-bold hover:bg-white/10 " +
    "focus-visible:outline-pz-lime active:scale-[.98]",
  quiet:
    "min-h-[44px] px-5 border border-pz-border bg-pz-surface text-pz-ink font-bold hover:bg-pz-soft",
  text: "min-h-[44px] px-2 text-pz-mid font-bold hover:underline underline-offset-4",
};

interface CommonProps {
  variant?: ButtonVariant;
  icon?: IconName;
  /** Icon after the label instead of before it. */
  iconEnd?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

function Inner({ icon, iconEnd, loading, children }: Pick<CommonProps, "icon" | "iconEnd" | "loading" | "children">) {
  // While loading, the spinner takes the icon's place so the width doesn't jump.
  const shown: IconName | undefined = loading ? "loader" : icon;
  const iconEl = shown ? <Icon name={shown} className={loading ? "animate-spin" : undefined} /> : null;
  return (
    <>
      {!iconEnd && iconEl}
      <span>{children}</span>
      {iconEnd && iconEl}
    </>
  );
}

function classes({ variant = "main", fullWidth, className }: CommonProps) {
  return [BASE, VARIANTS[variant], fullWidth ? "w-full" : "", className || ""].join(" ");
}

type ButtonProps = CommonProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className">;

export function Button(props: ButtonProps) {
  const { variant, icon, iconEnd, loading, fullWidth, className, children, disabled, type, ...rest } = props;
  return (
    <button
      type={type || "button"}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes({ variant, fullWidth, className, children })}
      {...rest}
    >
      <Inner icon={icon} iconEnd={iconEnd} loading={loading}>{children}</Inner>
    </button>
  );
}

type LinkButtonProps = CommonProps & { href: string; external?: boolean };

/** A link styled as a button. External links open in a new tab. */
export function LinkButton({ href, external, variant, icon, iconEnd, fullWidth, className, children }: LinkButtonProps) {
  const cls = classes({ variant, fullWidth, className, children });
  const inner = <Inner icon={icon} iconEnd={iconEnd}>{children}</Inner>;
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {inner}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  );
}
