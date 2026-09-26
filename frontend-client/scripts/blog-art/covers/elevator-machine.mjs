// Cover: ماكينة الاسانسير — a geared traction machine on its bedplate:
// motor, brake drum, worm gearbox and grooved traction sheave with ropes.
export default {
  kicker: "دليل الشراء",
  lines: ["ماكينة الاسانسير", "جير أم جيرلس؟"],
  art: `
  <g transform="translate(40 170)">
    <!-- bedplate (the «كرسي») -->
    <rect x="0" y="420" width="500" height="34" rx="6" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <rect x="24" y="454" width="40" height="40" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="436" y="454" width="40" height="40" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <!-- motor -->
    <rect x="10" y="230" width="190" height="170" rx="22" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <g stroke="#8fa3bf" stroke-opacity="0.55" stroke-width="4">
      <line x1="40" y1="250" x2="40" y2="380"/><line x1="70" y1="250" x2="70" y2="380"/>
      <line x1="100" y1="250" x2="100" y2="380"/><line x1="130" y1="250" x2="130" y2="380"/>
      <line x1="160" y1="250" x2="160" y2="380"/>
    </g>
    <rect x="50" y="400" width="110" height="20" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <!-- brake drum + shoes -->
    <rect x="200" y="290" width="24" height="50" fill="#c9d4e3"/>
    <circle cx="262" cy="315" r="50" fill="#13213b" stroke="#c9d4e3" stroke-width="6"/>
    <circle cx="262" cy="315" r="14" fill="#f5b544"/>
    <path d="M208 268 Q262 232 316 268" fill="none" stroke="#f5b544" stroke-width="10" stroke-linecap="round"/>
    <path d="M208 362 Q262 398 316 362" fill="none" stroke="#f5b544" stroke-width="10" stroke-linecap="round"/>
    <!-- worm gearbox -->
    <rect x="316" y="210" width="150" height="210" rx="16" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <circle cx="391" cy="315" r="44" fill="none" stroke="#8fa3bf" stroke-width="4" stroke-dasharray="8 7"/>
    <circle cx="391" cy="315" r="12" fill="#8fa3bf"/>
    <rect x="336" y="186" width="40" height="24" rx="4" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <!-- shaft + traction sheave -->
    <rect x="466" y="300" width="60" height="30" fill="#c9d4e3"/>
    <circle cx="620" cy="315" r="104" fill="#13213b" stroke="#c9d4e3" stroke-width="6"/>
    <circle cx="620" cy="315" r="90" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="620" cy="315" r="78" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="620" cy="315" r="66" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="620" cy="315" r="30" fill="#1c2f52" stroke="#f5b544" stroke-width="8"/>
    <circle cx="620" cy="315" r="9" fill="#f5b544"/>
    <!-- ropes down the shaft -->
    <g stroke="#c9d4e3" stroke-width="4">
      <line x1="518" y1="315" x2="518" y2="730"/><line x1="528" y1="315" x2="528" y2="730"/><line x1="538" y1="315" x2="538" y2="730"/>
      <line x1="702" y1="315" x2="702" y2="730"/><line x1="712" y1="315" x2="712" y2="730"/><line x1="722" y1="315" x2="722" y2="730"/>
    </g>
    <!-- rating badge -->
    <g transform="translate(20 50)">
      <rect width="200" height="96" rx="18" fill="#f5b544"/>
      <text x="100" y="64" text-anchor="middle" font-family="Geeza Pro" font-weight="700" font-size="44" fill="#0b1426">kW / HP</text>
    </g>
  </g>`,
};
