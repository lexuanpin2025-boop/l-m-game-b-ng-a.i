export function TitleLockup() {
  return (
    <div className="select-none">
      <svg
        width="340"
        height="88"
        viewBox="0 0 340 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full max-w-[340px] h-auto"
        aria-label="PITCHLINE"
      >
        {/* Minimal geometric pitch-arc emblem */}
        <rect x="2" y="14" width="44" height="58" rx="4" stroke="#f59e0b" strokeWidth="3" />
        <line x1="2" y1="43" x2="46" y2="43" stroke="#f8fafc" strokeWidth="2.5" strokeOpacity="0.9" />
        <circle cx="24" cy="43" r="9" stroke="#f8fafc" strokeWidth="2.5" strokeOpacity="0.9" />
        <circle cx="24" cy="43" r="2.8" fill="#f59e0b" />
        <rect x="13" y="14" width="22" height="10" stroke="#f8fafc" strokeWidth="2" strokeOpacity="0.7" />
        <rect x="13" y="62" width="22" height="10" stroke="#f8fafc" strokeWidth="2" strokeOpacity="0.7" />

        {/* Wordmark */}
        <text
          x="60"
          y="58"
          fill="#f8fafc"
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="800"
          fontSize="60"
          letterSpacing="3"
        >
          PITCHLINE
        </text>
        <line x1="62" y1="68" x2="294" y2="68" stroke="#f59e0b" strokeWidth="3" />
      </svg>
    </div>
  );
}
