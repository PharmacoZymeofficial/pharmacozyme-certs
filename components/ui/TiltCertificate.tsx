"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/**
 * A certificate that leans toward the mouse, with light sliding across it like
 * foil. A finger sliding sideways does the same on phones (up and down still
 * scrolls the page). Off with "reduce motion".
 */
export default function TiltCertificate({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
    el.style.setProperty("--sheen", `${(x * 60).toFixed(1)}%`);
    el.style.setProperty("--sheen-on", "1");
  };
  const onLeave = () => {
    for (const v of ["--rx", "--ry", "--sheen", "--sheen-on"]) ref.current?.style.removeProperty(v);
  };

  return (
    <div
      className={"touch-pan-y [perspective:1200px] " + (className || "")}
      onPointerMove={onMove} onPointerLeave={onLeave} onPointerUp={onLeave} onPointerCancel={onLeave}
    >
      <div ref={ref} className="pz-tilt relative">
        {children}
      </div>
    </div>
  );
}
