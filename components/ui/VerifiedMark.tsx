/** Lime seal whose tick draws itself once. `delay` lines it up with what it follows. */
export default function VerifiedMark({ size = 56, delay = 0, className }: { size?: number; delay?: number; className?: string }) {
  return (
    <span aria-hidden className={"pz-stamp block " + (className || "")} style={{ width: size, height: size, animationDelay: `${delay}ms` }}>
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none">
        <path
          d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"
          fill="var(--color-pz-lime)" stroke="var(--color-pz-solid-deep)" strokeWidth=".6"
        />
        <path
          className="pz-draw" d="m8 12.2 2.6 2.6L16 9.4" pathLength={1}
          stroke="var(--color-pz-solid-deep)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
          style={{ animationDelay: `${delay + 260}ms` }}
        />
      </svg>
    </span>
  );
}
