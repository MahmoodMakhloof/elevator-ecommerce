// Cover: أنواع قطع غيار المصاعد — an exploded set of the main parts:
// traction sheave, contactor, door lock, push-button panel and a rope coil.
export default {
  kicker: "دليل المكونات",
  lines: ["أنواع قطع غيار", "المصاعد ووظيفة", "كل قطعة"],
  art: `
  <g transform="translate(70 110)">
    <!-- dotted assembly guides -->
    <g stroke="#8fa3bf" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 8" fill="none">
      <path d="M250 250 L470 150"/><path d="M250 250 L480 420"/><path d="M250 250 L150 560"/><path d="M480 420 L420 610"/>
    </g>
    <!-- traction sheave -->
    <circle cx="250" cy="250" r="170" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6"/>
    <circle cx="250" cy="250" r="138" fill="none" stroke="#c9d4e3" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="10 12"/>
    <circle cx="250" cy="250" r="104" fill="none" stroke="#8fa3bf" stroke-width="4"/>
    <circle cx="250" cy="250" r="42" fill="#13213b" stroke="#f5b544" stroke-width="8"/>
    <circle cx="250" cy="250" r="11" fill="#f5b544"/>
    <g stroke="#8fa3bf" stroke-width="10" stroke-linecap="round">
      <line x1="250" y1="208" x2="250" y2="148"/><line x1="250" y1="292" x2="250" y2="352"/>
      <line x1="208" y1="250" x2="148" y2="250"/><line x1="292" y1="250" x2="352" y2="250"/>
    </g>
    <!-- contactor -->
    <g transform="translate(460 60)">
      <rect x="0" y="0" width="150" height="170" rx="16" fill="#c9d4e3"/>
      <rect x="16" y="18" width="118" height="34" rx="6" fill="#1c2f52"/>
      <g fill="#8fa3bf"><circle cx="40" cy="35" r="8"/><circle cx="75" cy="35" r="8"/><circle cx="110" cy="35" r="8"/></g>
      <rect x="45" y="80" width="60" height="52" rx="6" fill="#f5b544"/>
      <rect x="16" y="146" width="118" height="10" rx="4" fill="#8fa3bf"/>
    </g>
    <!-- door lock (كالون) -->
    <g transform="translate(470 360)">
      <rect x="0" y="0" width="190" height="110" rx="14" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
      <path d="M40 32 H120 L150 55 L120 78 H40 Z" fill="#f5b544"/>
      <circle cx="160" cy="55" r="14" fill="#c9d4e3"/>
      <rect x="18" y="90" width="50" height="10" rx="4" fill="#3ecf8e"/>
    </g>
    <!-- push-button panel -->
    <g transform="translate(40 470)">
      <rect x="0" y="0" width="120" height="230" rx="16" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
      <rect x="22" y="20" width="76" height="34" rx="6" fill="#0b1426"/>
      <path d="M50 44 L60 28 L70 44 Z" fill="#3ecf8e"/>
      <g fill="#13213b" stroke="#f5b544" stroke-width="4">
        <circle cx="40" cy="92" r="15"/><circle cx="80" cy="92" r="15"/>
        <circle cx="40" cy="136" r="15"/><circle cx="80" cy="136" r="15"/>
        <circle cx="40" cy="180" r="15"/><circle cx="80" cy="180" r="15"/>
      </g>
    </g>
    <!-- wire rope coil -->
    <g transform="translate(360 560)" fill="none">
      <ellipse cx="80" cy="60" rx="110" ry="54" stroke="#8fa3bf" stroke-width="12"/>
      <ellipse cx="80" cy="60" rx="86" ry="40" stroke="#c9d4e3" stroke-width="8"/>
      <ellipse cx="80" cy="60" rx="62" ry="27" stroke="#8fa3bf" stroke-width="8"/>
      <path d="M190 60 Q230 80 260 130" stroke="#c9d4e3" stroke-width="8" stroke-linecap="round"/>
    </g>
  </g>`,
};
