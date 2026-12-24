// Four slots of a machine, one of them running hot.
export function Logo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={className}>
      <rect x="1" y="1" width="8" height="8" rx="2.4" fill="currentColor" />
      <rect x="11" y="1" width="8" height="8" rx="2.4" fill="currentColor" opacity=".45" />
      <rect x="1" y="11" width="8" height="8" rx="2.4" fill="currentColor" opacity=".45" />
      <rect x="11" y="11" width="8" height="8" rx="2.4" fill="#ff5648" />
    </svg>
  );
}
