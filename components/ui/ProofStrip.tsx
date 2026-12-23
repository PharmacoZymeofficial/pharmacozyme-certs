import Image from "next/image";

// Exact approved wording (same as /why). Do not extend it.
export const RECOGNITION = [
  { logo: "/logos/cpd-group.png", alt: "The CPD Group logo", text: "PharmacoZyme is an accredited member of The CPD Group." },
  { logo: "/logos/secp.png", alt: "SECP logo", text: "PharmacoZyme is a registered company with SECP (Pakistan)." },
];

/** Who stands behind the certificates: two logos, two true sentences. */
export default function ProofStrip({ onStage, className }: { onStage?: boolean; className?: string }) {
  return (
    <ul className={"grid gap-x-8 gap-y-4 sm:grid-cols-2 " + (className || "")}>
      {RECOGNITION.map((r) => (
        <li key={r.logo} className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white">
            <Image src={r.logo} alt={r.alt} width={40} height={40} className="h-10 w-10 object-contain" />
          </span>
          <span className={"text-[15px] leading-[22px] " + (onStage ? "text-pz-stage-muted" : "text-pz-muted")}>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
