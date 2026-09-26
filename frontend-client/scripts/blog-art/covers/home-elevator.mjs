// Cover: الأسانسير المنزلي — a two-storey villa cutaway with a compact
// glass home lift passing through the floor slab.
export default {
  kicker: "دليل الشراء",
  lines: ["الأسانسير المنزلي", "الأنواع والمساحة والسعر"],
  art: `
  <g transform="translate(90 110)">
    <!-- roof -->
    <path d="M0 200 L310 40 L620 200 Z" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6" stroke-linejoin="round"/>
    <!-- walls -->
    <rect x="30" y="200" width="560" height="480" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <!-- floor slab with the lift opening -->
    <rect x="30" y="432" width="300" height="18" fill="#8fa3bf"/>
    <rect x="450" y="432" width="140" height="18" fill="#8fa3bf"/>
    <line x1="-20" y1="680" x2="660" y2="680" stroke="#c9d4e3" stroke-width="6"/>
    <!-- windows -->
    <rect x="80" y="260" width="110" height="120" rx="6" fill="#0b1426" stroke="#8fa3bf" stroke-width="4"/>
    <line x1="135" y1="260" x2="135" y2="380" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="80" y="500" width="110" height="120" rx="6" fill="#0b1426" stroke="#8fa3bf" stroke-width="4"/>
    <line x1="135" y1="500" x2="135" y2="620" stroke="#8fa3bf" stroke-width="3"/>
    <!-- stairs -->
    <path d="M140 680 H180 V640 H220 V600 H260 V560 H300 V520" fill="none" stroke="#8fa3bf" stroke-width="5" stroke-opacity="0.6"/>
    <!-- home lift: glass tube through the slab -->
    <rect x="340" y="230" width="100" height="450" rx="50" fill="#f5b544" fill-opacity="0.08" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="352" y="236" width="76" height="28" rx="12" fill="#f5b544"/>
    <rect x="356" y="470" width="68" height="150" rx="10" fill="#c9d4e3"/>
    <rect x="370" y="490" width="40" height="60" rx="6" fill="#8fa3bf"/>
    <line x1="340" y1="630" x2="440" y2="630" stroke="#f5b544" stroke-width="5"/>
  </g>`,
};
