// Cover: أعطال الأسانسير — a controller display showing a generic fault, a warning sign and a wrench.
export default {
  kicker: "دليل الأعطال",
  lines: ["أعطال الأسانسير", "وأكواد الأعطال"],
  art: `
  <g transform="translate(110 150)">
    <!-- controller cabinet -->
    <rect x="0" y="0" width="380" height="560" rx="18" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6"/>
    <rect x="34" y="40" width="312" height="150" rx="10" fill="#0b1426" stroke="#c9d4e3" stroke-opacity="0.5" stroke-width="3"/>
    <text x="190" y="140" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="84" fill="#ff6b6b" letter-spacing="8">E--</text>
    <circle cx="70" cy="230" r="12" fill="#ff6b6b"/>
    <circle cx="110" cy="230" r="12" fill="#3ecf8e" fill-opacity="0.35"/>
    <circle cx="150" cy="230" r="12" fill="#f5b544" fill-opacity="0.35"/>
    <!-- contactor rows -->
    <g fill="#13213b" stroke="#8fa3bf" stroke-width="3">
      <rect x="40" y="280" width="80" height="110" rx="8"/><rect x="150" y="280" width="80" height="110" rx="8"/><rect x="260" y="280" width="80" height="110" rx="8"/>
    </g>
    <g fill="#c9d4e3" fill-opacity="0.6">
      <rect x="58" y="300" width="44" height="14" rx="3"/><rect x="168" y="300" width="44" height="14" rx="3"/><rect x="278" y="300" width="44" height="14" rx="3"/>
    </g>
    <!-- terminal strip -->
    <rect x="40" y="430" width="300" height="40" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <g stroke="#f5b544" stroke-width="4">
      <line x1="70" y1="440" x2="70" y2="460"/><line x1="110" y1="440" x2="110" y2="460"/><line x1="150" y1="440" x2="150" y2="460"/>
      <line x1="190" y1="440" x2="190" y2="460"/><line x1="230" y1="440" x2="230" y2="460"/><line x1="270" y1="440" x2="270" y2="460"/><line x1="310" y1="440" x2="310" y2="460"/>
    </g>
    <!-- warning triangle -->
    <g transform="translate(420 70)">
      <path d="M120 0 L240 210 H0 Z" fill="#f5b544" stroke="#0b1426" stroke-width="6" stroke-linejoin="round"/>
      <rect x="110" y="62" width="20" height="86" rx="8" fill="#0b1426"/>
      <circle cx="120" cy="178" r="13" fill="#0b1426"/>
    </g>
    <!-- open-end wrench -->
    <defs><mask id="jaw"><rect x="-100" y="-120" width="500" height="240" fill="#fff"/><rect x="232" y="-22" width="90" height="44" fill="#000"/><circle cx="232" cy="0" r="22" fill="#000"/></mask></defs>
    <g transform="translate(440 560) rotate(-28) scale(1.1)" mask="url(#jaw)">
      <rect x="0" y="-20" width="220" height="40" rx="20" fill="#c9d4e3"/>
      <circle cx="252" cy="0" r="58" fill="#c9d4e3"/>
      <circle cx="10" cy="0" r="10" fill="#1c2f52"/>
    </g>
  </g>`,
};
