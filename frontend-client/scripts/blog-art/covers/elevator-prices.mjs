// Cover: أسعار الأسانسيرات في مصر — an elevator car in its shaft, with the
// price built up from stacked component blocks and a price tag.
export default {
  kicker: "دليل الأسعار",
  lines: ["أسعار الأسانسيرات", "في مصر 2026"],
  art: `
  <g transform="translate(90 110)">
    <!-- shaft -->
    <rect x="40" y="0" width="330" height="700" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
    <g stroke="#8fa3bf" stroke-opacity="0.25" stroke-width="3">
      <line x1="40" y1="175" x2="370" y2="175"/><line x1="40" y1="350" x2="370" y2="350"/><line x1="40" y1="525" x2="370" y2="525"/>
    </g>
    <!-- rails -->
    <rect x="70" y="0" width="10" height="700" fill="#8fa3bf" fill-opacity="0.6"/>
    <rect x="330" y="0" width="10" height="700" fill="#8fa3bf" fill-opacity="0.6"/>
    <!-- ropes -->
    <g stroke="#c9d4e3" stroke-width="4"><line x1="190" y1="0" x2="190" y2="230"/><line x1="205" y1="0" x2="205" y2="230"/><line x1="220" y1="0" x2="220" y2="230"/></g>
    <!-- car -->
    <rect x="95" y="230" width="220" height="280" rx="10" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="115" y="260" width="85" height="230" rx="4" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="210" y="260" width="85" height="230" rx="4" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="150" y="240" width="110" height="10" rx="5" fill="#f5b544"/>

    <!-- stacked component blocks -->
    <g font-family="Geeza Pro" font-weight="700" font-size="26" text-anchor="middle">
      <rect x="420" y="560" width="220" height="62" rx="10" fill="#8fa3bf"/>
      <text x="530" y="601" fill="#0b1426">الماكينة</text>
      <rect x="420" y="486" width="220" height="62" rx="10" fill="#c9d4e3"/>
      <text x="530" y="527" fill="#0b1426">الكنترول</text>
      <rect x="420" y="412" width="220" height="62" rx="10" fill="#8fa3bf"/>
      <text x="530" y="453" fill="#0b1426">الأبواب</text>
      <rect x="420" y="338" width="220" height="62" rx="10" fill="#c9d4e3"/>
      <text x="530" y="379" fill="#0b1426">الكابينة</text>
      <rect x="420" y="264" width="220" height="62" rx="10" fill="#8fa3bf"/>
      <text x="530" y="305" fill="#0b1426">التركيب</text>
    </g>
    <!-- price tag on top -->
    <g transform="translate(430 120) rotate(-10)">
      <path d="M0 0 H150 L200 55 L150 110 H0 Z" fill="#f5b544"/>
      <circle cx="160" cy="55" r="11" fill="#0b1426"/>
      <text x="72" y="72" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="44" fill="#0b1426">ج.م</text>
    </g>
  </g>`,
};
