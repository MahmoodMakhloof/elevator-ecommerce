/**
 * Customer illustrations (S-Customer, ق٧): flat, identity colours, 1.5
 * strokes, no faces. Colours are tokens so dark mode follows.
 */
const ink = "hsl(var(--ink))";
const ink2 = "hsl(var(--ink-2))";
const action = "hsl(var(--action))";
const actionSoft = "hsl(var(--action-soft))";
const signal = "hsl(var(--signal))";
const signalStrong = "hsl(var(--signal-strong))";
const line = "hsl(var(--border-strong))";
const card = "#FFFFFF";

/** The cabin with its light on, floor display «▲ 3», call buttons. */
export function CabinArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 150" aria-hidden className={className}>
      <rect x="22" y="10" width="106" height="140" rx="4" fill={ink2} />
      <rect x="54" y="18" width="42" height="14" rx="3" fill={ink} />
      <path d="M66 28l4-6 4 6z" fill={signal} />
      <text x="82" y="29" textAnchor="middle" fontSize="11" fontWeight="700" fill={signal} fontFamily="inherit">
        3
      </text>
      <rect x="32" y="40" width="86" height="110" fill={signal} opacity=".18" />
      <rect x="32" y="40" width="30" height="110" fill={line} />
      <rect x="88" y="40" width="30" height="110" fill={line} />
      <rect x="60" y="40" width="2" height="110" fill="hsl(var(--radio-ring))" />
      <rect x="88" y="40" width="2" height="110" fill="hsl(var(--radio-ring))" />
      <rect x="132" y="74" width="12" height="30" rx="6" fill={ink2} />
      <circle cx="138" cy="83" r="3" fill={signal} />
      <circle cx="138" cy="95" r="3" fill="hsl(var(--text-subtle))" />
    </svg>
  );
}

export function BrokenArt() {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden>
      <rect x="14" y="10" width="32" height="44" rx="2" fill={card} />
      <rect x="17" y="14" width="12" height="40" fill={line} />
      <rect x="31" y="14" width="12" height="40" fill={line} transform="rotate(4 31 14)" />
      <path d="M42 30l10 18H32z" fill={signal} stroke={signalStrong} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M42 37v5M42 45v.5" stroke={ink} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PartArt() {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden>
      <circle cx="26" cy="32" r="16" fill={action} />
      <circle cx="26" cy="32" r="6" fill={actionSoft} />
      <path d="M26 12v6M26 46v6M6 32h6M40 32h6M12 18l4 4M36 42l4 4M12 46l4-4M36 22l4-4" stroke={action} strokeWidth="4" strokeLinecap="round" />
      <rect x="38" y="8" width="16" height="12" rx="2" fill={card} stroke={ink} strokeWidth="1.5" />
      <circle cx="46" cy="14" r="3" fill={ink} />
    </svg>
  );
}

export function BuildArt() {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden>
      <path d="M16 18l14-7 14 7v26l-14 7-14-7z" fill={card} stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M16 18l14 7 14-7M30 25v26" stroke={ink} strokeWidth="1.5" fill="none" />
      <path d="M30 25l14-7v26l-14 7z" fill={line} />
      <path d="M48 8l1.5 3.5L53 13l-3.5 1.5L48 18l-1.5-3.5L43 13l3.5-1.5z" fill={signal} />
    </svg>
  );
}
