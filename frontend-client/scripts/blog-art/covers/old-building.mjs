// Cover: تركيب اسانسير في عمارة قديمة — a cutaway of an old apartment block:
// the stair zig-zags around its central void (بير السلم), and a new lift car
// on rails is being fitted inside that void; a measuring tape checks the gap.
export default {
  kicker: "دليل الشراء",
  lines: ["تركيب أسانسير", "في عمارة قديمة"],
  art: `
  <g transform="translate(80 90)">
    <!-- building shell + cornice -->
    <rect x="0" y="40" width="560" height="720" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <rect x="-16" y="24" width="592" height="22" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <!-- floor slabs -->
    <g fill="#1c2f52">
      <rect x="0" y="200" width="560" height="14"/><rect x="0" y="380" width="560" height="14"/><rect x="0" y="560" width="560" height="14"/>
    </g>
    <!-- side flats (windows with shutters) -->
    <g fill="#1c2f52" stroke="#8fa3bf" stroke-opacity="0.6" stroke-width="3">
      <rect x="30" y="90" width="70" height="80"/><rect x="30" y="260" width="70" height="80"/><rect x="30" y="440" width="70" height="80"/><rect x="30" y="620" width="70" height="80"/>
      <rect x="460" y="90" width="70" height="80"/><rect x="460" y="260" width="70" height="80"/><rect x="460" y="440" width="70" height="80"/><rect x="460" y="620" width="70" height="80"/>
    </g>
    <g fill="#f5b544" fill-opacity="0.3"><rect x="30" y="260" width="70" height="80"/><rect x="460" y="620" width="70" height="80"/></g>
    <!-- stair flights zig-zagging around the void -->
    <g stroke="#8fa3bf" stroke-width="7" stroke-linecap="round" fill="none">
      <path d="M130 750 L230 574 M430 574 L330 394 M130 394 L230 214 M430 214 L330 60"/>
    </g>
    <g stroke="#8fa3bf" stroke-opacity="0.5" stroke-width="4">
      <line x1="130" y1="574" x2="230" y2="574"/><line x1="330" y1="574" x2="430" y2="574"/>
      <line x1="130" y1="394" x2="230" y2="394"/><line x1="330" y1="394" x2="430" y2="394"/>
      <line x1="130" y1="214" x2="230" y2="214"/><line x1="330" y1="214" x2="430" y2="214"/>
    </g>
    <!-- the void and new lift -->
    <rect x="240" y="60" width="80" height="700" fill="#0b1426" stroke="#f5b544" stroke-width="3" stroke-dasharray="12 8"/>
    <g stroke="#c9d4e3" stroke-width="5"><line x1="246" y1="60" x2="246" y2="760"/><line x1="314" y1="60" x2="314" y2="760"/></g>
    <line x1="280" y1="60" x2="280" y2="300" stroke="#c9d4e3" stroke-width="3"/>
    <rect x="252" y="300" width="56" height="86" rx="6" fill="#f5b544"/>
    <rect x="262" y="312" width="36" height="62" rx="3" fill="#0b1426" fill-opacity="0.35"/>
    <!-- measuring tape across the void -->
    <g transform="translate(0 470)">
      <rect x="236" y="-10" width="88" height="20" fill="#f5b544" fill-opacity="0.9"/>
      <g stroke="#0b1426" stroke-width="2"><line x1="250" y1="-10" x2="250" y2="0"/><line x1="265" y1="-10" x2="265" y2="0"/><line x1="280" y1="-10" x2="280" y2="4"/><line x1="295" y1="-10" x2="295" y2="0"/><line x1="310" y1="-10" x2="310" y2="0"/></g>
    </g>
    <!-- helmet/check badge -->
    <g transform="translate(640 150)">
      <circle r="62" fill="#1c2f52" stroke="#3ecf8e" stroke-width="8"/>
      <path d="M-26 0 l18 20 l36 -40" fill="none" stroke="#3ecf8e" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <!-- ground -->
    <rect x="-40" y="760" width="760" height="10" fill="#8fa3bf" fill-opacity="0.5"/>
  </g>`,
};
