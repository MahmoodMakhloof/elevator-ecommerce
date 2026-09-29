// Cover: مصعد بضائع ومصعد سيارات — a wide goods car with telescopic doors
// sliding open, a loaded pallet truck inside, and a car-lift badge.
export default {
  kicker: "دليل الشراء",
  lines: ["مصعد بضائع", "ومصعد سيارات"],
  art: `
  <g transform="translate(60 110)">
    <!-- landing frame -->
    <rect x="20" y="40" width="620" height="600" rx="10" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <!-- car interior -->
    <rect x="50" y="70" width="560" height="540" fill="#1c2f52"/>
    <g stroke="#8fa3bf" stroke-opacity="0.35" stroke-width="4">
      <line x1="50" y1="200" x2="610" y2="200"/><line x1="50" y1="330" x2="610" y2="330"/><line x1="50" y1="460" x2="610" y2="460"/>
    </g>
    <!-- floor + threshold -->
    <rect x="50" y="580" width="560" height="30" fill="#8fa3bf"/>
    <rect x="20" y="610" width="620" height="16" fill="#c9d4e3"/>
    <!-- telescopic door panels (open to the right) -->
    <rect x="470" y="70" width="70" height="510" fill="#8fa3bf"/>
    <rect x="540" y="70" width="70" height="510" fill="#c9d4e3"/>
    <line x1="505" y1="300" x2="505" y2="360" stroke="#1c2f52" stroke-width="6" stroke-linecap="round"/>
    <!-- pallet truck with boxes -->
    <rect x="110" y="540" width="300" height="18" fill="#c9d4e3"/>
    <rect x="110" y="558" width="300" height="12" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <g stroke="#0b1426" stroke-width="3" fill="#c9d4e3">
      <rect x="116" y="440" width="140" height="100" rx="4"/><rect x="262" y="440" width="140" height="100" rx="4"/>
      <rect x="186" y="340" width="150" height="100" rx="4"/>
    </g>
    <g stroke="#f5b544" stroke-width="6"><line x1="186" y1="440" x2="186" y2="466"/><line x1="332" y1="440" x2="332" y2="466"/><line x1="261" y1="340" x2="261" y2="366"/></g>
    <rect x="410" y="520" width="40" height="50" rx="6" fill="#f5b544"/>
    <circle cx="430" cy="572" r="9" fill="#0b1426" stroke="#f5b544" stroke-width="4"/>
    <line x1="436" y1="524" x2="470" y2="400" stroke="#f5b544" stroke-width="12" stroke-linecap="round"/>
    <rect x="452" y="382" width="44" height="20" rx="8" fill="#f5b544"/>
    <!-- up/down indicator -->
    <rect x="80" y="100" width="90" height="120" rx="12" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <path d="M125 118 L147 148 H103 Z" fill="#3ecf8e"/>
    <path d="M125 202 L147 172 H103 Z" fill="#8fa3bf"/>
    <!-- car badge -->
    <circle cx="560" cy="60" r="92" fill="#0b1426" stroke="#f5b544" stroke-width="6"/>
    <g transform="translate(490 26) scale(0.45)">
      <path d="M0 70 Q0 50 22 48 L72 42 L112 10 Q122 4 138 4 H212 Q230 4 243 16 L282 44 L302 48 Q320 52 320 70 V86 H0 Z" fill="#c9d4e3"/>
      <path d="M124 16 H170 V44 H92 Z" fill="#1c2f52"/><path d="M180 16 H226 Q234 16 240 24 L256 44 H180 Z" fill="#1c2f52"/>
      <circle cx="74" cy="88" r="22" fill="#0b1426" stroke="#8fa3bf" stroke-width="8"/><circle cx="250" cy="88" r="22" fill="#0b1426" stroke="#8fa3bf" stroke-width="8"/>
    </g>
    <path d="M510 118 H610" stroke="#8fa3bf" stroke-width="6" stroke-linecap="round"/>
  </g>`,
};
