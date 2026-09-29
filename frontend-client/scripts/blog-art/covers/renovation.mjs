// Cover: تجديد الاسانسير القديم — one lift car split down the middle: the old
// half (worn panels, relay clutter, hinged door) and the renewed half (clean
// panels, LED ceiling, light curtain), with a rising "upgrade" arrow and a
// wrench between them.
export default {
  kicker: "دليل التحديث",
  lines: ["تجديد الأسانسير", "القديم"],
  art: `
  <g transform="translate(70 110)">
    <!-- shaft rails -->
    <g stroke="#8fa3bf" stroke-opacity="0.5" stroke-width="8">
      <line x1="40" y1="0" x2="40" y2="700"/><line x1="560" y1="0" x2="560" y2="700"/>
    </g>
    <!-- ropes -->
    <g stroke="#c9d4e3" stroke-width="3">
      <line x1="285" y1="0" x2="285" y2="130"/><line x1="300" y1="0" x2="300" y2="130"/><line x1="315" y1="0" x2="315" y2="130"/>
    </g>
    <!-- car frame -->
    <rect x="70" y="130" width="460" height="520" rx="10" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <!-- OLD half (right side of the car) -->
    <rect x="300" y="160" width="210" height="470" fill="#1c2f52"/>
    <g stroke="#8fa3bf" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round">
      <line x1="330" y1="220" x2="380" y2="250"/><line x1="440" y1="330" x2="490" y2="350"/>
      <line x1="340" y1="470" x2="370" y2="500"/><line x1="420" y1="540" x2="470" y2="560"/>
    </g>
    <!-- dim old bulb -->
    <circle cx="405" cy="185" r="14" fill="#8fa3bf" fill-opacity="0.5"/>
    <!-- old mechanical buttons -->
    <g fill="#8fa3bf" fill-opacity="0.7">
      <circle cx="480" cy="380" r="9"/><circle cx="480" cy="408" r="9"/><circle cx="480" cy="436" r="9"/>
    </g>
    <!-- NEW half (left side of the car) -->
    <rect x="90" y="160" width="210" height="470" fill="#1c2f52"/>
    <rect x="90" y="160" width="210" height="16" fill="#f5b544"/>
    <rect x="90" y="176" width="210" height="60" fill="#f5b544" fill-opacity="0.12"/>
    <g stroke="#c9d4e3" stroke-opacity="0.7" stroke-width="2">
      <line x1="160" y1="190" x2="160" y2="630"/><line x1="230" y1="190" x2="230" y2="630"/>
    </g>
    <rect x="110" y="330" width="16" height="130" rx="4" fill="#c9d4e3"/>
    <rect x="112" y="344" width="12" height="40" rx="3" fill="#0b1426"/>
    <g fill="#3ecf8e"><circle cx="118" cy="400" r="5"/><circle cx="118" cy="420" r="5"/><circle cx="118" cy="440" r="5"/></g>
    <!-- light curtain beams -->
    <g stroke="#3ecf8e" stroke-opacity="0.8" stroke-width="2" stroke-dasharray="6 6">
      <line x1="92" y1="480" x2="298" y2="480"/><line x1="92" y1="520" x2="298" y2="520"/><line x1="92" y1="560" x2="298" y2="560"/><line x1="92" y1="600" x2="298" y2="600"/>
    </g>
    <!-- divider -->
    <line x1="300" y1="150" x2="300" y2="640" stroke="#f5b544" stroke-width="6" stroke-dasharray="18 12"/>
    <!-- upgrade arrow -->
    <path d="M620 560 C690 470 690 300 620 210" fill="none" stroke="#f5b544" stroke-width="16" stroke-linecap="round"/>
    <path d="M588 236 L620 190 L652 236 Z" fill="#f5b544"/>
    <!-- wrench -->
    <g transform="translate(640 600) rotate(-40)">
      <rect x="-12" y="0" width="24" height="120" rx="10" fill="#c9d4e3"/>
      <path d="M-34 -10 a36 36 0 1 0 68 0 l-18 0 l0 22 l-32 0 l0 -22 z" fill="#c9d4e3"/>
    </g>
    <!-- tags -->
    <rect x="330" y="660" width="170" height="44" rx="22" fill="#ff6b6b" fill-opacity="0.9"/>
    <text x="415" y="690" direction="rtl" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="22" fill="#0b1426">قبل</text>
    <rect x="100" y="660" width="170" height="44" rx="22" fill="#3ecf8e"/>
    <text x="185" y="690" direction="rtl" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="22" fill="#0b1426">بعد</text>
  </g>`,
};
