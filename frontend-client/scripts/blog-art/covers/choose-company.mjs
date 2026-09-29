// Cover: كيف تختار شركة مصاعد — a clipboard scorecard with ticks, a
// magnifier over a licence badge, and a small elevator front behind.
export default {
  kicker: "دليل الاختيار",
  lines: ["كيف تختار", "شركة مصاعد", "معايير وأسئلة"],
  art: `
  <g transform="translate(70 110)">
    <!-- elevator front behind -->
    <rect x="360" y="40" width="300" height="600" rx="14" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="390" y="120" width="120" height="500" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="510" y="120" width="120" height="500" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="455" y="62" width="110" height="36" rx="8" fill="#0b1426"/>
    <path d="M492 88 l18 -18 l18 18" fill="none" stroke="#f5b544" stroke-width="5" stroke-linecap="round"/>
    <!-- clipboard scorecard -->
    <g transform="translate(20 150)">
      <rect x="0" y="0" width="330" height="440" rx="20" fill="#c9d4e3"/>
      <rect x="18" y="30" width="294" height="392" rx="10" fill="#ffffff"/>
      <rect x="105" y="-20" width="120" height="44" rx="12" fill="#8fa3bf"/>
      <g stroke-linecap="round" stroke-linejoin="round">
        <rect x="236" y="70" width="44" height="44" rx="8" fill="#3ecf8e"/>
        <path d="M246 92 l10 10 l16 -20" stroke="#0b1426" stroke-width="6" fill="none"/>
        <line x1="50" y1="92" x2="210" y2="92" stroke="#1c2f52" stroke-width="10"/>
        <rect x="236" y="150" width="44" height="44" rx="8" fill="#3ecf8e"/>
        <path d="M246 172 l10 10 l16 -20" stroke="#0b1426" stroke-width="6" fill="none"/>
        <line x1="70" y1="172" x2="210" y2="172" stroke="#1c2f52" stroke-width="10"/>
        <rect x="236" y="230" width="44" height="44" rx="8" fill="#3ecf8e"/>
        <path d="M246 252 l10 10 l16 -20" stroke="#0b1426" stroke-width="6" fill="none"/>
        <line x1="60" y1="252" x2="210" y2="252" stroke="#1c2f52" stroke-width="10"/>
        <rect x="236" y="310" width="44" height="44" rx="8" fill="#ff6b6b"/>
        <path d="M248 322 l20 20 M268 322 l-20 20" stroke="#0b1426" stroke-width="6"/>
        <line x1="90" y1="332" x2="210" y2="332" stroke="#1c2f52" stroke-width="10"/>
      </g>
    </g>
    <!-- magnifier over licence badge -->
    <g transform="translate(440 470)">
      <circle cx="80" cy="80" r="92" fill="#0b1426" fill-opacity="0.6" stroke="#f5b544" stroke-width="14"/>
      <line x1="146" y1="146" x2="220" y2="220" stroke="#f5b544" stroke-width="26" stroke-linecap="round"/>
      <circle cx="80" cy="70" r="40" fill="#f5b544"/>
      <path d="M58 70 l16 16 l30 -32" stroke="#0b1426" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M52 100 l-12 50 l26 -12 l14 22 l0 -56 M108 100 l12 50 l-26 -12 l-14 22" fill="#f5b544"/>
    </g>
  </g>`,
};
