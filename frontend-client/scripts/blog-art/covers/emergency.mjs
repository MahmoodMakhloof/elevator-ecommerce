// Cover: طوارئ الأسانسير — a car stopped between floors in a shaft, emergency
// light on, alarm bell, and a battery with a charge indicator.
export default {
  kicker: "دليل الطوارئ",
  lines: ["طوارئ الأسانسير", "لو اتحبست تعمل إيه؟", "وجهاز وبطارية الطوارئ"],
  art: `
  <g transform="translate(60 60)">
    <!-- shaft -->
    <rect x="170" y="0" width="360" height="780" fill="#0b1426" stroke="#8fa3bf" stroke-width="5"/>
    <line x1="200" y1="0" x2="200" y2="780" stroke="#8fa3bf" stroke-width="6"/>
    <line x1="500" y1="0" x2="500" y2="780" stroke="#8fa3bf" stroke-width="6"/>
    <!-- floor slabs -->
    <rect x="80" y="170" width="90" height="26" fill="#1c2f52"/>
    <rect x="80" y="520" width="90" height="26" fill="#1c2f52"/>
    <rect x="80" y="196" width="90" height="324" fill="#13213b"/>
    <!-- ropes -->
    <line x1="320" y1="0" x2="320" y2="300" stroke="#c9d4e3" stroke-width="4"/>
    <line x1="350" y1="0" x2="350" y2="300" stroke="#c9d4e3" stroke-width="4"/>
    <line x1="380" y1="0" x2="380" y2="300" stroke="#c9d4e3" stroke-width="4"/>
    <!-- car between floors -->
    <rect x="215" y="300" width="270" height="330" rx="10" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="215" y="300" width="270" height="30" fill="#13213b"/>
    <!-- emergency light glow -->
    <circle cx="350" cy="352" r="110" fill="#f5b544" fill-opacity="0.10"/><circle cx="350" cy="350" r="60" fill="#f5b544" fill-opacity="0.16"/>
    <rect x="320" y="338" width="60" height="16" rx="6" fill="#f5b544"/>
    <!-- passenger silhouette -->
    <circle cx="300" cy="440" r="26" fill="#8fa3bf"/>
    <path d="M262 600 Q262 480 300 476 Q338 480 338 600 Z" fill="#8fa3bf"/>
    <!-- COP with alarm -->
    <rect x="420" y="420" width="42" height="120" rx="6" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="441" cy="445" r="9" fill="#c9d4e3"/>
    <circle cx="441" cy="475" r="9" fill="#c9d4e3"/>
    <circle cx="441" cy="515" r="12" fill="#ff6b6b"/>
    <!-- sound waves -->
    <path d="M490 490 q18 25 0 50 M510 475 q30 40 0 80" stroke="#ff6b6b" stroke-width="5" fill="none" stroke-linecap="round"/>
    <!-- battery -->
    <g transform="translate(540 560)">
      <rect x="0" y="20" width="150" height="190" rx="14" fill="#13213b" stroke="#c9d4e3" stroke-width="6"/>
      <rect x="30" y="0" width="30" height="24" rx="4" fill="#c9d4e3"/>
      <rect x="90" y="0" width="30" height="24" rx="4" fill="#c9d4e3"/>
      <rect x="20" y="130" width="110" height="60" rx="6" fill="#3ecf8e"/>
      <rect x="20" y="64" width="110" height="58" rx="6" fill="#3ecf8e" fill-opacity="0.35"/>
      <path d="M80 70 l-22 44 h22 l-10 36 l32 -50 h-22 l12 -30 Z" fill="#f5b544"/>
    </g>
  </g>`,
};
