export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="#151927" />
      <g fill="none" strokeWidth="3" stroke="url(#lg)">
        <circle cx="10" cy="10" r="4" />
        <circle cx="22" cy="10" r="4" />
        <circle cx="10" cy="22" r="4" />
        <circle cx="22" cy="22" r="4" />
      </g>
    </svg>
  );
}
