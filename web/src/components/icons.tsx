/** A drop of blood holding a coin's shine: the ThraCoin mark. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 2S5 14 5 20.5a11 11 0 0 0 22 0C27 14 16 2 16 2Z" fill="var(--color-blood-600)" />
      <path d="M16 2S5 14 5 20.5A11 11 0 0 0 16 31.500Z" fill="var(--color-blood-700)" />
      <circle cx="16" cy="20.500" r="6" fill="var(--color-coin)" />
      <path d="M13 18.500h6M16 18.500v5" stroke="var(--color-blood-800)" strokeWidth="1.800" strokeLinecap="round" />
    </svg>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

const PATHS = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  bag: "M9 5V3h6v2M12 19v3M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 7h14",
  building: "M4 21V6l8-3 8 3v15M4 21h16M9 21v-4h6v4M12 8v5m-2.500-2.500h5",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6",
  chevron: "m6 9 6 6 6-6",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-3 6h6m-3 0v7",
  drop: "M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z",
  eyeOff: "M3 3l18 18M10 6.200A9 9 0 0 1 12 6c6 0 9 6 9 6a16 16 0 0 1-3 3.600M6.500 7.500A16 16 0 0 0 3 12s3 6 9 6a9 9 0 0 0 4-1",
  flask: "M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.500 15h9",
  heart: "M12 21s-8-5-8-11a4.500 4.500 0 0 1 8-3 4.500 4.500 0 0 1 8 3c0 6-8 11-8 11Z",
  ministry: "M3 9l9-6 9 6H3Zm2 0v9m5-9v9m4-9v9m5-9v9M3 21h18M4 18h16",
  shop: "M4 9h16l-1 11H5L4 9Zm4 0a4 4 0 0 1 8 0m-4 3v5m-2.500-2.500h5",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-4 3-6 7-6s7 2 7 6M16 3.500a4 4 0 0 1 0 7M18 14.500c2.500.700 4 2.500 4 5.500",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
