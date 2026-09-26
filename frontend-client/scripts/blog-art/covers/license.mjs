// Cover: رخصة الأسانسير — an elevator landing door with a licence certificate and an approval stamp.
export default {
  kicker: "دليل الترخيص",
  lines: ["رخصة الأسانسير", "التركيب والتشغيل"],
  art: `
  <g transform="translate(90 130)">
    <!-- landing door frame -->
    <rect x="0" y="40" width="330" height="560" rx="8" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <rect x="30" y="70" width="270" height="500" fill="#1c2f52"/>
    <line x1="165" y1="70" x2="165" y2="570" stroke="#8fa3bf" stroke-width="4"/>
    <rect x="30" y="70" width="270" height="500" fill="none" stroke="#c9d4e3" stroke-opacity="0.35" stroke-width="2"/>
    <!-- hall indicator + call button -->
    <rect x="115" y="0" width="100" height="30" rx="6" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <path d="M150 22 L160 8 L170 22 Z" fill="#f5b544"/>
    <path d="M180 8 L190 22 L200 8 Z" fill="#8fa3bf"/>
    <rect x="350" y="280" width="36" height="80" rx="8" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="368" cy="305" r="9" fill="#f5b544"/>
    <circle cx="368" cy="335" r="9" fill="#8fa3bf"/>

    <!-- licence certificate -->
    <g transform="translate(230 170) rotate(-6)">
      <rect x="0" y="0" width="380" height="470" rx="14" fill="#c9d4e3"/>
      <rect x="18" y="18" width="344" height="434" rx="8" fill="none" stroke="#1c2f52" stroke-width="3" stroke-dasharray="2 0"/>
      <text x="338" y="78" direction="rtl" text-anchor="start" font-family="Geeza Pro" font-weight="700" font-size="40" fill="#0b1426">رخصة تشغيل</text>
      <rect x="50" y="100" width="290" height="6" rx="3" fill="#f5b544"/>
      <g fill="#1c2f52" fill-opacity="0.55">
        <rect x="120" y="140" width="220" height="14" rx="7"/>
        <rect x="60" y="176" width="280" height="14" rx="7"/>
        <rect x="160" y="212" width="180" height="14" rx="7"/>
        <rect x="90" y="248" width="250" height="14" rx="7"/>
        <rect x="140" y="284" width="200" height="14" rx="7"/>
      </g>
      <!-- signature -->
      <path d="M200 390 C 220 360, 240 410, 262 380 S 300 370, 330 392" fill="none" stroke="#0b1426" stroke-width="4" stroke-linecap="round"/>
      <!-- stamp -->
      <g transform="translate(105 385)">
        <circle r="62" fill="none" stroke="#3ecf8e" stroke-width="7"/>
        <circle r="46" fill="none" stroke="#3ecf8e" stroke-width="3"/>
        <path d="M-24 2 L-6 20 L26 -16" fill="none" stroke="#3ecf8e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>
  </g>`,
};
