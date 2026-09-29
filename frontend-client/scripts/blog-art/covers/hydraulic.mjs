// Cover: الأسانسير الهيدروليك — a shaft with the car riding on a polished ram,
// fed by a pump unit (tank, motor, valve block) through an amber oil line.
export default {
  kicker: "دليل الشراء",
  lines: ["الأسانسير الهيدروليك", "كيف يعمل", "ومتى يناسب مبناك"],
  art: `
  <g transform="translate(70 90)">
    <!-- ground -->
    <line x1="0" y1="640" x2="640" y2="640" stroke="#c9d4e3" stroke-width="5"/>
    <g stroke="#8fa3bf" stroke-opacity="0.25" stroke-width="3">
      <line x1="10" y1="700" x2="60" y2="650"/><line x1="70" y1="700" x2="120" y2="650"/><line x1="130" y1="700" x2="180" y2="650"/>
      <line x1="190" y1="700" x2="240" y2="650"/><line x1="250" y1="700" x2="300" y2="650"/><line x1="310" y1="700" x2="360" y2="650"/>
      <line x1="370" y1="700" x2="420" y2="650"/><line x1="430" y1="700" x2="480" y2="650"/><line x1="490" y1="700" x2="540" y2="650"/>
      <line x1="550" y1="700" x2="600" y2="650"/>
    </g>
    <!-- shaft -->
    <rect x="40" y="20" width="300" height="620" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>
    <line x1="62" y1="20" x2="62" y2="640" stroke="#8fa3bf" stroke-width="6"/>
    <line x1="318" y1="20" x2="318" y2="640" stroke="#8fa3bf" stroke-width="6"/>
    <!-- car -->
    <rect x="78" y="120" width="224" height="200" rx="10" fill="#c9d4e3"/>
    <rect x="96" y="140" width="90" height="160" rx="5" fill="#1c2f52"/>
    <rect x="194" y="140" width="90" height="160" rx="5" fill="#1c2f52"/>
    <rect x="70" y="320" width="240" height="22" rx="4" fill="#8fa3bf"/>
    <!-- ram + cylinder -->
    <rect x="172" y="342" width="36" height="300" fill="#c9d4e3"/>
    <rect x="178" y="342" width="8" height="300" fill="#ffffff" fill-opacity="0.5"/>
    <rect x="156" y="500" width="68" height="200" rx="6" fill="#1c2f52" stroke="#f5b544" stroke-width="5"/>
    <rect x="150" y="492" width="80" height="18" rx="4" fill="#f5b544"/>
    <!-- up arrow -->
    <path d="M120 470 V390 M100 410 L120 386 L140 410" fill="none" stroke="#3ecf8e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- oil line -->
    <path d="M430 520 H380 V600 H236" fill="none" stroke="#f5b544" stroke-width="12" stroke-linejoin="round"/>
    <circle cx="250" cy="600" r="14" fill="#ff6b6b"/>
    <!-- pump unit -->
    <rect x="410" y="470" width="220" height="170" rx="12" fill="#1c2f52" stroke="#c9d4e3" stroke-width="5"/>
    <rect x="416" y="540" width="208" height="94" rx="6" fill="#f5b544" fill-opacity="0.4"/>
    <rect x="470" y="560" width="110" height="54" rx="10" fill="#13213b" stroke="#c9d4e3" stroke-width="3" stroke-dasharray="7 5"/>
    <rect x="440" y="430" width="120" height="40" rx="6" fill="#8fa3bf"/>
    <g fill="#1c2f52"><circle cx="465" cy="450" r="9"/><circle cx="500" cy="450" r="9"/><circle cx="535" cy="450" r="9"/></g>
    <circle cx="600" cy="440" r="26" fill="#0b1426" stroke="#c9d4e3" stroke-width="5"/>
    <line x1="600" y1="440" x2="614" y2="424" stroke="#f5b544" stroke-width="5" stroke-linecap="round"/>
    <!-- oil drop -->
    <path d="M540 280 C540 280 500 330 500 356 A40 40 0 0 0 580 356 C580 330 540 280 540 280 Z" fill="#f5b544"/>
    <path d="M522 352 A20 20 0 0 0 538 374" fill="none" stroke="#0b1426" stroke-width="6" stroke-linecap="round"/>
  </g>`,
};
