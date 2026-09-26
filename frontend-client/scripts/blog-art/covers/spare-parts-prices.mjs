// Cover: أسعار قطع غيار المصاعد — why the same part carries different prices:
// a balance weighing two versions of the same contactor, with a question tag.
export default {
  kicker: "دليل المقارنة",
  lines: ["أسعار قطع غيار المصاعد", "لماذا تختلف؟", "وكيف تقارن العروض"],
  art: `
  <g transform="translate(60 120)">
    <!-- balance post and beam -->
    <rect x="310" y="170" width="20" height="470" rx="6" fill="#8fa3bf"/>
    <path d="M220 660 H420 L390 620 H250 Z" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <circle cx="320" cy="160" r="26" fill="#13213b" stroke="#f5b544" stroke-width="7"/>
    <g transform="rotate(-8 320 160)">
      <rect x="60" y="150" width="520" height="16" rx="8" fill="#c9d4e3"/>
      <!-- left pan -->
      <line x1="90" y1="166" x2="40" y2="330" stroke="#8fa3bf" stroke-width="4"/>
      <line x1="90" y1="166" x2="140" y2="330" stroke="#8fa3bf" stroke-width="4"/>
      <path d="M20 330 H160 Q150 370 90 372 Q30 370 20 330 Z" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
      <!-- right pan -->
      <line x1="550" y1="166" x2="500" y2="330" stroke="#8fa3bf" stroke-width="4"/>
      <line x1="550" y1="166" x2="600" y2="330" stroke="#8fa3bf" stroke-width="4"/>
      <path d="M480 330 H620 Q610 370 550 372 Q490 370 480 330 Z" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    </g>
    <!-- contactor on left pan -->
    <g transform="translate(46 238) rotate(-8 44 50)">
      <rect x="0" y="0" width="92" height="104" rx="10" fill="#c9d4e3"/>
      <rect x="10" y="12" width="72" height="20" rx="4" fill="#1c2f52"/>
      <g fill="#8fa3bf"><circle cx="22" cy="22" r="5"/><circle cx="46" cy="22" r="5"/><circle cx="70" cy="22" r="5"/></g>
      <rect x="28" y="48" width="36" height="30" rx="4" fill="#f5b544"/>
    </g>
    <!-- bigger contactor on right pan -->
    <g transform="translate(494 210) rotate(-8 56 60)">
      <rect x="0" y="0" width="116" height="124" rx="12" fill="#c9d4e3"/>
      <rect x="12" y="14" width="92" height="24" rx="4" fill="#1c2f52"/>
      <g fill="#8fa3bf"><circle cx="28" cy="26" r="6"/><circle cx="58" cy="26" r="6"/><circle cx="88" cy="26" r="6"/></g>
      <rect x="36" y="56" width="44" height="36" rx="4" fill="#f5b544"/>
    </g>
    <!-- question tag -->
    <g transform="translate(250 420) rotate(-10)">
      <path d="M0 0 H150 L200 55 L150 110 H0 Z" fill="#f5b544"/>
      <circle cx="160" cy="55" r="11" fill="#0b1426"/>
      <text x="75" y="80" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="72" fill="#0b1426">؟</text>
    </g>
    <!-- checklist sheet -->
    <g transform="translate(470 470)">
      <rect x="0" y="0" width="170" height="210" rx="12" fill="#13213b" stroke="#8fa3bf" stroke-width="4"/>
      <g stroke-linecap="round">
        <path d="M22 44 l10 10 l18 -20" stroke="#3ecf8e" stroke-width="6" fill="none"/>
        <line x1="66" y1="46" x2="148" y2="46" stroke="#c9d4e3" stroke-width="6"/>
        <path d="M22 100 l10 10 l18 -20" stroke="#3ecf8e" stroke-width="6" fill="none"/>
        <line x1="66" y1="102" x2="148" y2="102" stroke="#c9d4e3" stroke-width="6"/>
        <path d="M22 156 l10 10 l18 -20" stroke="#3ecf8e" stroke-width="6" fill="none"/>
        <line x1="66" y1="158" x2="130" y2="158" stroke="#c9d4e3" stroke-width="6"/>
      </g>
    </g>
  </g>`,
};
