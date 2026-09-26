// Cover: قطع غيار مصاعد أصلية — a part nameplate under a magnifier, with a
// verified shield: the purchase is decided by matching data, not looks.
export default {
  kicker: "دليل الشراء",
  lines: ["كيف تختار", "قطع غيار مصاعد أصلية؟"],
  art: `
  <g transform="translate(70 150)">
    <!-- motor / part body -->
    <rect x="40" y="120" width="440" height="300" rx="28" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6"/>
    <g stroke="#8fa3bf" stroke-opacity="0.6" stroke-width="6">
      <line x1="80" y1="140" x2="80" y2="400"/><line x1="110" y1="140" x2="110" y2="400"/>
      <line x1="410" y1="140" x2="410" y2="400"/><line x1="440" y1="140" x2="440" y2="400"/>
    </g>
    <rect x="480" y="230" width="90" height="80" rx="10" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="570" y="252" width="60" height="36" rx="6" fill="#c9d4e3"/>
    <rect x="70" y="420" width="380" height="36" rx="8" fill="#13213b" stroke="#8fa3bf" stroke-width="4"/>
    <!-- nameplate -->
    <rect x="150" y="180" width="220" height="180" rx="10" fill="#c9d4e3"/>
    <rect x="166" y="198" width="120" height="16" rx="4" fill="#0b1426"/>
    <g fill="#8fa3bf">
      <rect x="166" y="232" width="188" height="10" rx="4"/>
      <rect x="166" y="258" width="150" height="10" rx="4"/>
      <rect x="166" y="284" width="170" height="10" rx="4"/>
      <rect x="166" y="310" width="120" height="10" rx="4"/>
    </g>
    <text x="360" y="344" text-anchor="end" font-family="Geeza Pro" font-weight="700" font-size="26" fill="#0b1426">CE</text>
    <!-- magnifier -->
    <circle cx="300" cy="270" r="110" fill="#f5b544" fill-opacity="0.12" stroke="#f5b544" stroke-width="14"/>
    <line x1="380" y1="350" x2="480" y2="470" stroke="#f5b544" stroke-width="30" stroke-linecap="round"/>
    <!-- verified shield -->
    <g transform="translate(470 480)">
      <path d="M90 0 L180 34 V100 C180 160 140 196 90 214 C40 196 0 160 0 100 V34 Z" fill="#13213b" stroke="#3ecf8e" stroke-width="8"/>
      <path d="M50 108 l30 30 l54 -62" stroke="#3ecf8e" stroke-width="16" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>`,
};
