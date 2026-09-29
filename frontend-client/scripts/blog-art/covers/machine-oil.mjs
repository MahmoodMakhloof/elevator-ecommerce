// Cover: زيت ماكينة الاسانسير — worm gearbox cutaway with oil level in the
// sight glass, an oil drop and an oil can.
export default {
  kicker: "صيانة المصاعد",
  lines: ["زيت ماكينة الاسانسير", "النوع ومتى يتغيّر"],
  art: `
  <g transform="translate(60 150)">
    <!-- gearbox housing cutaway -->
    <rect x="40" y="120" width="420" height="400" rx="30" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6"/>
    <!-- oil bath -->
    <path d="M46 360 H454 V490 q0 24 -24 24 H70 q-24 0 -24 -24z" fill="#f5b544" fill-opacity="0.35"/>
    <path d="M46 360 q34 -12 68 0 t68 0 t68 0 t68 0 t68 0 t68 0" fill="none" stroke="#f5b544" stroke-width="4"/>
    <!-- worm wheel -->
    <circle cx="250" cy="300" r="120" fill="#13213b" stroke="#c9d4e3" stroke-width="6"/>
    <circle cx="250" cy="300" r="104" fill="none" stroke="#c9d4e3" stroke-width="3" stroke-dasharray="10 8"/>
    <circle cx="250" cy="300" r="28" fill="#f5b544"/>
    <!-- worm shaft across the bottom -->
    <rect x="0" y="424" width="500" height="30" fill="#8fa3bf"/>
    <g stroke="#0b1426" stroke-width="5">
      <line x1="150" y1="424" x2="170" y2="454"/><line x1="180" y1="424" x2="200" y2="454"/><line x1="210" y1="424" x2="230" y2="454"/>
      <line x1="240" y1="424" x2="260" y2="454"/><line x1="270" y1="424" x2="290" y2="454"/><line x1="300" y1="424" x2="320" y2="454"/>
    </g>
    <!-- sight glass -->
    <circle cx="420" cy="360" r="30" fill="#0b1426" stroke="#c9d4e3" stroke-width="5"/>
    <path d="M392 364 H448 A30 30 0 0 1 392 364z" fill="#f5b544"/>
    <!-- filler cap -->
    <rect x="100" y="90" width="60" height="30" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="4"/>
    <!-- oil can pouring -->
    <g transform="translate(470 20)">
      <path d="M40 120 h150 v150 q0 20 -20 20 h-110 q-20 0 -20 -20z" fill="#13213b" stroke="#f5b544" stroke-width="6"/>
      <path d="M40 150 L-60 70" stroke="#f5b544" stroke-width="16" stroke-linecap="round"/>
      <path d="M150 120 v-40 h-60 v40" fill="none" stroke="#f5b544" stroke-width="6"/>
      <text x="115" y="225" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="40" fill="#f5b544">ISO VG</text>
    </g>
    <path d="M-10 120 q14 30 0 48 q-14 -18 0 -48z" transform="translate(412 70)" fill="#f5b544"/>
    <path d="M-10 120 q10 22 0 34 q-10 -12 0 -34z" transform="translate(412 150)" fill="#f5b544"/>
  </g>`,
};
