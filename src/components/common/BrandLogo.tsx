interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Original geometric QUEUE THEORY wordmark with sequential line motif.
 * Last figure in the queue is highlighted in Signal Lime (#C8E66B).
 */
export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  return (
    <div className={`flex items-center gap-3.5 select-none ${className}`}>
      <svg
        width={compact ? 34 : 46}
        height={compact ? 34 : 46}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="2" width="44" height="44" rx="4" fill="#242C36" stroke="#F1EEE5" strokeOpacity="0.16" strokeWidth="1.5" />
        {/* Sequential double-line queue motif */}
        <line x1="8" y1="36" x2="40" y2="36" stroke="#8C929B" strokeWidth="1.5" strokeOpacity="0.5" />
        <line x1="8" y1="40" x2="40" y2="40" stroke="#779EBB" strokeWidth="1.5" strokeOpacity="0.55" />
        {/* Four abstract figures in line */}
        <rect x="10" y="21" width="5" height="12" rx="1.5" fill="#F1EEE5" fillOpacity="0.35" />
        <circle cx="12.5" cy="15.5" r="2.6" fill="#F1EEE5" fillOpacity="0.35" />

        <rect x="18" y="19" width="5" height="14" rx="1.5" fill="#F1EEE5" fillOpacity="0.6" />
        <circle cx="20.5" cy="13.5" r="2.6" fill="#F1EEE5" fillOpacity="0.6" />

        <rect x="26" y="17" width="5" height="16" rx="1.5" fill="#F1EEE5" fillOpacity="0.9" />
        <circle cx="28.5" cy="11.5" r="2.6" fill="#F1EEE5" fillOpacity="0.9" />

        {/* Player: Last in line */}
        <rect x="34" y="15" width="5.5" height="18" rx="1.5" fill="#C8E66B" />
        <circle cx="36.75" cy="9.5" r="2.8" fill="#C8E66B" />
      </svg>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display font-bold tracking-tight text-[#F1EEE5] text-2xl sm:text-3xl whitespace-nowrap">
            QUEUE THEORY
          </span>
          <span className="font-mono-stat text-[11px] font-medium tracking-[0.22em] text-[#C8E66B] mt-1.5 whitespace-nowrap">
            THE LAST IN LINE.
          </span>
        </div>
      )}
    </div>
  );
}
