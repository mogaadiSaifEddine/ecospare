export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8">
        <rect width="32" height="32" rx="8" fill="#059669" />
        <path d="M9 21c0-7 5-11 14-11-1 8-5 13-11 13-1.2 0-2.2-.3-3-.8L7 25" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>
        eco<span className="text-brand-600">spare</span>
      </span>
    </span>
  );
}
