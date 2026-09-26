// Cover: تكلفة تركيب الأسانسير — a building section with a shaft under
// construction: rails going up, a hoist hook, and a checklist clipboard.
export default {
  kicker: "دليل التركيب",
  lines: ["تكلفة تركيب", "الأسانسير"],
  art: `
  <g transform="translate(80 40)">
    <!-- building floors -->
    <g fill="#13213b" stroke="#8fa3bf" stroke-width="4">
      <rect x="20" y="120" width="440" height="620"/>
    </g>
    <g stroke="#8fa3bf" stroke-width="4">
      <line x1="20" y1="275" x2="460" y2="275"/><line x1="20" y1="430" x2="460" y2="430"/><line x1="20" y1="585" x2="460" y2="585"/>
    </g>
    <!-- shaft opening -->
    <rect x="180" y="120" width="170" height="660" fill="#0b1426" stroke="#c9d4e3" stroke-width="4" stroke-dasharray="14 10"/>
    <!-- pit -->
    <rect x="180" y="740" width="170" height="40" fill="#1c2f52"/>
    <!-- rails being installed (lower part solid, upper dashed) -->
    <rect x="200" y="360" width="10" height="420" fill="#c9d4e3"/>
    <rect x="320" y="360" width="10" height="420" fill="#c9d4e3"/>
    <g stroke="#c9d4e3" stroke-width="10" stroke-dasharray="20 18" stroke-opacity="0.45">
      <line x1="205" y1="130" x2="205" y2="350"/><line x1="325" y1="130" x2="325" y2="350"/>
    </g>
    <g fill="#8fa3bf"><rect x="186" y="420" width="38" height="10"/><rect x="186" y="560" width="38" height="10"/><rect x="306" y="420" width="38" height="10"/><rect x="306" y="560" width="38" height="10"/></g>
    <!-- hoist beam and hook -->
    <rect x="150" y="80" width="230" height="30" rx="4" fill="#8fa3bf"/>
    <line x1="265" y1="110" x2="265" y2="250" stroke="#c9d4e3" stroke-width="4"/>
    <path d="M265 250 v24 a20 20 0 1 1 -20 20" fill="none" stroke="#f5b544" stroke-width="8" stroke-linecap="round"/>
    <!-- door openings -->
    <g fill="#f5b544" fill-opacity="0.85">
      <rect x="350" y="330" width="12" height="100"/><rect x="350" y="485" width="12" height="100"/><rect x="350" y="640" width="12" height="100"/>
    </g>
    <!-- clipboard checklist -->
    <g transform="translate(470 330) rotate(6)">
      <rect x="0" y="0" width="190" height="250" rx="14" fill="#c9d4e3"/>
      <rect x="60" y="-16" width="70" height="32" rx="8" fill="#8fa3bf"/>
      <g stroke="#3ecf8e" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M146 52 l10 12 l18 -22"/><path d="M146 112 l10 12 l18 -22"/><path d="M146 172 l10 12 l18 -22"/>
      </g>
      <g fill="#13213b"><rect x="20" y="54" width="110" height="10" rx="5"/><rect x="20" y="114" width="100" height="10" rx="5"/><rect x="20" y="174" width="115" height="10" rx="5"/></g>
      <rect x="150" y="222" width="22" height="22" rx="4" fill="none" stroke="#13213b" stroke-width="4"/>
      <rect x="20" y="228" width="90" height="10" rx="5" fill="#13213b" fill-opacity="0.5"/>
    </g>
  </g>`,
};
