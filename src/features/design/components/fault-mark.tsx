// The logo: a contour ring broken by a fault, with one side slipped.
export function FaultMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none">
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M13 2.6A8.6 8.6 0 1 0 9.4 19.4" />
        <path d="M12.2 7.1A4.3 4.3 0 1 0 10.6 15.2" />
      </g>
      <g
        stroke="var(--fault)"
        strokeWidth="2.2"
        strokeLinecap="round"
        transform="translate(0.6 2.6)">
        <path d="M16.6 3.6A8.6 8.6 0 0 1 13 19.4" />
        <path d="M15.2 8.1A4.3 4.3 0 0 1 13.6 15" />
      </g>
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <FaultMark />
      <span className="title text-base">Faultscape</span>
    </span>
  );
}
