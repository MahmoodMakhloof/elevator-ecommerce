// Cover: شفرة وريموت الأسانسير — a landing call station with an access reader
// beside it, an RFID key card with read waves, a remote fob and a keypad.
export default {
  kicker: "دليل الأكسس كنترول",
  lines: ["شفرة الأسانسير", "وريموت الأسانسير"],
  art: `
  <g transform="translate(60 110)">
    <!-- landing wall + door frame -->
    <rect x="360" y="0" width="300" height="640" rx="10" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="390" y="30" width="240" height="610" fill="#1c2f52" stroke="#8fa3bf" stroke-opacity="0.5" stroke-width="3"/>
    <line x1="510" y1="30" x2="510" y2="640" stroke="#8fa3bf" stroke-opacity="0.6" stroke-width="3"/>
    <!-- call station -->
    <rect x="240" y="230" width="90" height="170" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <circle cx="285" cy="315" r="28" fill="#0b1426" stroke="#3ecf8e" stroke-width="5"/>
    <path d="M285 300 L299 324 H271 Z" fill="#3ecf8e"/>
    <!-- access reader -->
    <rect x="240" y="60" width="90" height="140" rx="14" fill="#0b1426" stroke="#f5b544" stroke-width="4"/>
    <circle cx="285" cy="110" r="22" fill="none" stroke="#f5b544" stroke-width="4"/>
    <circle cx="285" cy="110" r="8" fill="#f5b544"/>
    <circle cx="270" cy="170" r="7" fill="#3ecf8e"/><circle cx="300" cy="170" r="7" fill="#ff6b6b" fill-opacity="0.35"/>
    <!-- key card with waves -->
    <g transform="translate(40 40) rotate(-12)">
      <rect x="0" y="0" width="150" height="96" rx="12" fill="#c9d4e3"/>
      <rect x="18" y="22" width="36" height="28" rx="5" fill="#f5b544"/>
      <rect x="18" y="66" width="100" height="8" rx="4" fill="#8fa3bf"/>
    </g>
    <g fill="none" stroke="#f5b544" stroke-width="5" stroke-linecap="round">
      <path d="M200 70 q16 30 0 60"/><path d="M220 55 q26 45 0 90" stroke-opacity="0.6"/>
    </g>
    <!-- remote fob -->
    <g transform="translate(40 300) rotate(-8)">
      <rect x="0" y="0" width="110" height="170" rx="40" fill="#c9d4e3"/>
      <circle cx="55" cy="60" r="20" fill="#1c2f52"/>
      <circle cx="55" cy="115" r="14" fill="#1c2f52"/>
      <rect x="45" y="-40" width="20" height="44" rx="8" fill="#8fa3bf"/>
    </g>
    <g fill="none" stroke="#3ecf8e" stroke-width="5" stroke-linecap="round">
      <path d="M170 300 q20 -20 40 0"/><path d="M160 280 q30 -32 60 0" stroke-opacity="0.6"/>
    </g>
    <!-- keypad -->
    <g transform="translate(60 520)">
      <rect x="0" y="0" width="220" height="160" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
      <g fill="#0b1426" stroke="#c9d4e3" stroke-width="2">
        <rect x="20" y="16" width="50" height="34" rx="6"/><rect x="85" y="16" width="50" height="34" rx="6"/><rect x="150" y="16" width="50" height="34" rx="6"/>
        <rect x="20" y="62" width="50" height="34" rx="6"/><rect x="85" y="62" width="50" height="34" rx="6"/><rect x="150" y="62" width="50" height="34" rx="6"/>
        <rect x="20" y="108" width="50" height="34" rx="6"/><rect x="85" y="108" width="50" height="34" rx="6"/><rect x="150" y="108" width="50" height="34" rx="6"/>
      </g>
      <g font-family="Menlo, monospace" font-weight="700" font-size="22" fill="#f5b544" text-anchor="middle">
        <text x="45" y="41">1</text><text x="110" y="41">2</text><text x="175" y="41">3</text>
        <text x="45" y="87">4</text><text x="110" y="87">5</text><text x="175" y="87">6</text>
        <text x="45" y="133">7</text><text x="110" y="133">8</text><text x="175" y="133">9</text>
      </g>
    </g>
  </g>`,
};
