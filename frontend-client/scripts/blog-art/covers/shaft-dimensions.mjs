// Cover: مقاسات بئر المصعد — a hoistway section with the car, counterweight and dimension arrows.
export default {
  kicker: "دليل التصميم",
  lines: ["مقاسات بئر المصعد", "والحمولة والكابينة"],
  art: `
  <defs>
    <pattern id="cvHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="12" stroke="#8fa3bf" stroke-opacity="0.45" stroke-width="4"/>
    </pattern>
  </defs>
  <g transform="translate(150 90)">
    <!-- walls -->
    <rect x="0" y="60" width="34" height="680" fill="url(#cvHatch)"/>
    <rect x="364" y="60" width="34" height="680" fill="url(#cvHatch)"/>
    <rect x="0" y="740" width="398" height="30" fill="url(#cvHatch)"/>
    <rect x="-10" y="30" width="418" height="30" fill="#8fa3bf"/>
    <rect x="34" y="60" width="330" height="680" fill="#13213b"/>
    <!-- pit and headroom zones -->
    <rect x="34" y="650" width="330" height="90" fill="#f5b544" fill-opacity="0.14"/>
    <rect x="34" y="60" width="330" height="110" fill="#3ecf8e" fill-opacity="0.12"/>
    <!-- rails -->
    <rect x="70" y="60" width="8" height="680" fill="#c9d4e3" fill-opacity="0.7"/>
    <rect x="330" y="60" width="8" height="680" fill="#c9d4e3" fill-opacity="0.7"/>
    <!-- ropes, car, counterweight -->
    <line x1="210" y1="60" x2="210" y2="300" stroke="#c9d4e3" stroke-width="5"/>
    <line x1="110" y1="60" x2="110" y2="470" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="140" y="300" width="170" height="210" rx="6" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
    <line x1="225" y1="320" x2="225" y2="490" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="90" y="470" width="40" height="150" rx="4" fill="#8fa3bf"/>
    <rect x="200" y="705" width="50" height="35" fill="#f5b544"/>
    <!-- landings -->
    <g fill="#3ecf8e"><rect x="364" y="170" width="10" height="100"/><rect x="364" y="410" width="10" height="100"/><rect x="364" y="550" width="10" height="100"/></g>
    <g stroke="#c9d4e3" stroke-width="5"><line x1="398" y1="270" x2="470" y2="270"/><line x1="398" y1="510" x2="470" y2="510"/><line x1="398" y1="650" x2="470" y2="650"/></g>
    <!-- dimension arrows -->
    <g stroke="#f5b544" stroke-width="4" fill="#f5b544">
      <line x1="44" y1="0" x2="354" y2="0"/>
      <path d="M34 0 l18 -10 v20 z M364 0 l-18 -10 v20 z" stroke="none"/>
      <line x1="-50" y1="660" x2="-50" y2="730"/>
      <path d="M-50 650 l-10 18 h20 z M-50 740 l-10 -18 h20 z" stroke="none"/>
    </g>
    <g stroke="#3ecf8e" stroke-width="4" fill="#3ecf8e">
      <line x1="-50" y1="70" x2="-50" y2="160"/>
      <path d="M-50 60 l-10 18 h20 z M-50 170 l-10 -18 h20 z" stroke="none"/>
    </g>
    <!-- scale tag -->
    <g transform="translate(470 330)">
      <rect width="150" height="96" rx="14" fill="#f5b544"/>
      <text x="75" y="44" direction="rtl" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="34" fill="#0b1426">630 كجم</text>
      <text x="75" y="80" direction="rtl" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="26" fill="#0b1426">8 أفراد</text>
    </g>
  </g>`,
};
