// Cover: الاسانسير المستعمل — a used cabin door + a geared machine on an
// inspection bench with a magnifier and a check/cross tag.
export default {
  kicker: "دليل الشراء",
  lines: ["الأسانسير المستعمل", "تشتري ولا لأ؟"],
  art: `
  <g transform="translate(60 150)">
    <!-- landing door frame with two panels -->
    <rect x="0" y="40" width="300" height="520" rx="8" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <rect x="22" y="70" width="124" height="470" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="154" y="70" width="124" height="470" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="120" y="280" width="18" height="60" rx="4" fill="#c9d4e3"/>
    <!-- scratches -->
    <g stroke="#8fa3bf" stroke-opacity="0.5" stroke-width="3" stroke-linecap="round">
      <line x1="40" y1="140" x2="90" y2="170"/><line x1="180" y1="420" x2="240" y2="440"/><line x1="60" y1="450" x2="100" y2="470"/>
    </g>
    <!-- lock highlighted (always new) -->
    <rect x="130" y="40" width="40" height="30" rx="4" fill="#ff6b6b"/>
    <!-- machine on bench -->
    <rect x="340" y="480" width="360" height="26" rx="6" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <rect x="360" y="506" width="24" height="70" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="656" y="506" width="24" height="70" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="350" y="340" width="130" height="130" rx="18" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="480" y="320" width="110" height="160" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <circle cx="640" cy="400" r="62" fill="#13213b" stroke="#c9d4e3" stroke-width="6"/>
    <circle cx="640" cy="400" r="48" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="640" cy="400" r="14" fill="#f5b544"/>
    <!-- oil drip -->
    <path d="M500 480 q8 18 0 30 q-8 -12 0 -30z" fill="#f5b544"/>
    <!-- magnifier -->
    <circle cx="560" cy="200" r="80" fill="#0b1426" fill-opacity="0.6" stroke="#f5b544" stroke-width="12"/>
    <line x1="505" y1="258" x2="440" y2="330" stroke="#f5b544" stroke-width="18" stroke-linecap="round"/>
    <path d="M522 200 l26 26 l48 -56" fill="none" stroke="#3ecf8e" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- tag -->
    <g transform="translate(340 60)">
      <rect width="130" height="70" rx="14" fill="#ff6b6b"/>
      <path d="M45 20 l40 30 M85 20 l-40 30" stroke="#0b1426" stroke-width="10" stroke-linecap="round"/>
    </g>
  </g>`,
};
