// Cover: اسانسير كبار السن — a stairlift chair riding a rail up a staircase,
// next to a small accessible lift car with a wheelchair symbol inside.
const wheelchair = (x, y, s, c) => `
  <g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="22" cy="-58" r="9" fill="${c}" stroke="none"/>
    <path d="M22 -44 V0 H58 L72 36"/>
    <path d="M22 -20 H52"/>
    <circle cx="22" cy="30" r="30"/>
  </g>`;

export default {
  kicker: "دليل الاختيار",
  lines: ["اسانسير كبار السن", "وذوي الاحتياجات"],
  art: `
  <g transform="translate(40 110)">
    <!-- staircase -->
    <path d="M0 700 H90 V630 H170 V560 H250 V490 H330 V420 H410 V350 H470 V720 H0 Z" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <!-- rail -->
    <line x1="20" y1="660" x2="450" y2="300" stroke="#f5b544" stroke-width="12" stroke-linecap="round"/>
    <g fill="#c9d4e3"><circle cx="70" cy="618" r="7"/><circle cx="200" cy="509" r="7"/><circle cx="330" cy="400" r="7"/></g>
    <!-- stairlift chair on rail -->
    <g transform="translate(205 395)">
      <rect x="-6" y="70" width="46" height="36" rx="8" fill="#8fa3bf"/>
      <rect x="0" y="-20" width="26" height="110" rx="10" fill="#c9d4e3"/>
      <rect x="0" y="70" width="110" height="24" rx="10" fill="#c9d4e3"/>
      <rect x="28" y="46" width="72" height="12" rx="6" fill="#f5b544"/>
      <rect x="70" y="94" width="12" height="54" fill="#8fa3bf"/>
      <rect x="60" y="146" width="56" height="12" rx="6" fill="#c9d4e3"/>
      <!-- seated person -->
      <circle cx="46" cy="-30" r="22" fill="#f5b544"/>
      <path d="M40 -6 Q30 40 44 70 H96 Q110 72 106 100 L104 140" fill="none" stroke="#ffffff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <!-- accessible lift car -->
    <g transform="translate(500 120)">
      <rect x="0" y="0" width="210" height="600" rx="10" fill="#13213b" stroke="#8fa3bf" stroke-width="4"/>
      <line x1="30" y1="0" x2="30" y2="600" stroke="#8fa3bf" stroke-opacity="0.4" stroke-width="3"/>
      <line x1="180" y1="0" x2="180" y2="600" stroke="#8fa3bf" stroke-opacity="0.4" stroke-width="3"/>
      <line x1="105" y1="0" x2="105" y2="300" stroke="#c9d4e3" stroke-width="3"/>
      <rect x="40" y="300" width="130" height="200" rx="8" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
      <line x1="48" y1="375" x2="162" y2="375" stroke="#f5b544" stroke-width="5"/>
      ${wheelchair(80, 448, 0.72, "#ffffff")}
      <!-- floor indicator -->
      <rect x="70" y="40" width="70" height="44" rx="8" fill="#0b1426" stroke="#f5b544" stroke-width="3"/>
      <path d="M105 50 L120 72 H90 Z" fill="#3ecf8e"/>
    </g>
  </g>`,
};
