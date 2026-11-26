/**
 * The PZ "finish" signature (§6 Celebration): a flask that fills with lime.
 * `filling` animates the liquid up over 1.4s; reduced motion shows it full.
 */
export default function Flask({ filling, size = 160 }: { filling: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden className="mx-auto block">
      <defs>
        <clipPath id="pz-flask-body">
          <path d="M48 14h24v30l28 52a10 10 0 0 1-9 14H29a10 10 0 0 1-9-14l28-52Z" />
        </clipPath>
        <linearGradient id="pz-flask-liquid" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#A6EE83" />
          <stop offset="55%" stopColor="#7ED957" />
          <stop offset="100%" stopColor="#5FBF3A" />
        </linearGradient>
      </defs>
      <g clipPath="url(#pz-flask-body)">
        <rect x="0" y="0" width="120" height="120" fill="var(--color-pz-soft)" />
        <rect
          x="0"
          width="120"
          height="120"
          fill="url(#pz-flask-liquid)"
          style={{
            transform: `translateY(${filling ? 52 : 112}px)`,
            transition: "transform 1.4s cubic-bezier(.2,.8,.2,1)",
          }}
        />
        <circle cx="52" cy="88" r="3" fill="#fff" opacity={filling ? 0.7 : 0} style={{ transition: "opacity .4s 1s" }} />
        <circle cx="66" cy="96" r="2" fill="#fff" opacity={filling ? 0.6 : 0} style={{ transition: "opacity .4s 1.1s" }} />
      </g>
      <path
        d="M48 14h24v30l28 52a10 10 0 0 1-9 14H29a10 10 0 0 1-9-14l28-52Z"
        fill="none"
        stroke="var(--color-pz-deep)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M44 14h32" stroke="var(--color-pz-deep)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
