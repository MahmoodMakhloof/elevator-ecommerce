// Cover: استهلاك الاسانسير للكهرباء — a building services meter reading kWh,
// a three-phase feeder running to an elevator car with its light and fan,
// and a lightning bolt badge.
export default {
  kicker: "صيانة وتشغيل",
  lines: ["استهلاك الأسانسير", "للكهرباء"],
  art: `
  <g transform="translate(40 120)">
    <!-- services meter box -->
    <rect x="20" y="60" width="250" height="330" rx="22" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="50" y="100" width="190" height="80" rx="10" fill="#0b1426" stroke="#c9d4e3" stroke-width="3"/>
    <text x="145" y="155" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="40" fill="#3ecf8e">0270.4</text>
    <text x="145" y="215" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="30" fill="#f5b544">kWh</text>
    <circle cx="90" cy="275" r="14" fill="#f5b544"/>
    <rect x="125" y="262" width="110" height="26" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="2"/>
    <g fill="#c9d4e3"><rect x="70" y="330" width="22" height="40" rx="3"/><rect x="134" y="330" width="22" height="40" rx="3"/><rect x="198" y="330" width="22" height="40" rx="3"/></g>
    <!-- three-phase feeder -->
    <g fill="none" stroke-width="6" stroke-linecap="round">
      <path d="M81 390 V520 H430 V220" stroke="#f5b544"/>
      <path d="M145 390 V500 H450 V220" stroke="#c9d4e3"/>
      <path d="M209 390 V480 H470 V220" stroke="#8fa3bf"/>
    </g>
    <!-- earth symbol -->
    <g stroke="#3ecf8e" stroke-width="6" stroke-linecap="round">
      <line x1="300" y1="520" x2="300" y2="600"/>
      <line x1="265" y1="600" x2="335" y2="600"/><line x1="278" y1="620" x2="322" y2="620"/><line x1="290" y1="640" x2="310" y2="640"/>
    </g>
    <!-- elevator shaft + car -->
    <rect x="380" y="0" width="330" height="700" fill="#13213b" fill-opacity="0.6" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="420" y="170" width="250" height="50" rx="8" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <line x1="545" y1="0" x2="545" y2="250" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="430" y="250" width="230" height="330" rx="10" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
    <!-- car light -->
    <rect x="480" y="266" width="130" height="16" rx="8" fill="#f5b544"/>
    <path d="M480 282 L455 360 H635 L610 282 Z" fill="#f5b544" fill-opacity="0.18"/>
    <!-- doors -->
    <line x1="545" y1="300" x2="545" y2="580" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="450" y="380" width="80" height="12" rx="4" fill="#8fa3bf" fill-opacity="0.5"/>
    <rect x="560" y="380" width="80" height="12" rx="4" fill="#8fa3bf" fill-opacity="0.5"/>
    <!-- lightning badge -->
    <g transform="translate(560 560)">
      <circle cx="80" cy="80" r="80" fill="#f5b544"/>
      <path d="M92 22 L48 92 H78 L66 140 L114 66 H84 Z" fill="#0b1426"/>
    </g>
  </g>`,
};
