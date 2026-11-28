/**
 * The twin's mark: PubliBike stacks "PubliBike / velospot" next to a white tile with a
 * bike. We stack "publi / maxxing" next to a magenta tile with rank chevrons.
 */
export function Logo({ className, wordmarkClassName }: { className?: string; wordmarkClassName?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="var(--accent)" />
        <path
          d="M8 21l8-7 8 7M8 14.5l8-7 8 7"
          fill="none"
          stroke="var(--accent-ink)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`flex flex-col text-[15px] leading-[0.95] font-bold text-white ${wordmarkClassName ?? ''}`}>
        <span>publi</span>
        <span className="text-accent">maxxing</span>
      </span>
    </span>
  );
}
