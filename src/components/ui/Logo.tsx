export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="merkCep" fill="none">
      <path d="M4 6a2 2 0 0 1 2-2h9.2a2 2 0 0 1 1.4.6l10.8 10.8a2 2 0 0 1 0 2.8l-8.2 8.2a2 2 0 0 1-2.8 0L3.6 15.6A2 2 0 0 1 3 14.2V6Z" fill="#2347D9" />
      <circle cx="10" cy="10" r="2" fill="#fff" />
      <path d="M13 17.5h8m0 0-2.6-2.6M21 17.5l-2.6 2.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 12.5h-6m0 0 2.6-2.6M13 12.5l2.6 2.6" stroke="#FF7A1A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className={`font-display text-[22px] font-extrabold tracking-tight ${light ? "text-white" : "text-noite"}`}>
        merk<span className={light ? "text-[#8FA6FF]" : "text-cep"}>C</span>ep
      </span>
    </span>
  );
}
