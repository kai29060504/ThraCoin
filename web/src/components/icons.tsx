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
