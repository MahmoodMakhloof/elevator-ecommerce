// Cover: كنترول الأسانسير والكارت — an open control panel with the control
// card (processor, I/O terminals, status LEDs) wired to a call button and the
// machine, the safety chain drawn as a series of contacts along the bottom.
export default {
  kicker: "شرح مبسّط",
  lines: ["كنترول الأسانسير", "والكارت: كيف يعمل", "وما أنواعه"],
  art: `
  <defs>
    <marker id="cc-ar" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="#f5b544"/></marker>
  </defs>
  <g transform="translate(70 110)">
    <!-- cabinet -->
    <rect x="130" y="0" width="420" height="600" rx="18" fill="#13213b" stroke="#8fa3bf" stroke-width="6"/>
    <rect x="150" y="20" width="380" height="560" rx="10" fill="#0b1426" stroke="#8fa3bf" stroke-opacity="0.35" stroke-width="2"/>
    <!-- control card (PCB) -->
    <rect x="180" y="50" width="320" height="250" rx="12" fill="#1c2f52" stroke="#f5b544" stroke-width="4"/>
    <g stroke="#f5b544" stroke-opacity="0.55" stroke-width="3" fill="none">
      <path d="M230 120 H290 V170"/><path d="M430 120 H390 V160"/><path d="M340 230 V270 H250"/>
      <path d="M390 230 V260 H460"/><path d="M290 230 V250 H210"/>
    </g>
    <!-- processor -->
    <rect x="290" y="130" width="100" height="100" rx="8" fill="#0b1426" stroke="#c9d4e3" stroke-width="3"/>
    <g fill="#c9d4e3">
      <rect x="300" y="120" width="8" height="10"/><rect x="320" y="120" width="8" height="10"/><rect x="340" y="120" width="8" height="10"/><rect x="360" y="120" width="8" height="10"/><rect x="376" y="120" width="8" height="10"/>
      <rect x="300" y="230" width="8" height="10"/><rect x="320" y="230" width="8" height="10"/><rect x="340" y="230" width="8" height="10"/><rect x="360" y="230" width="8" height="10"/><rect x="376" y="230" width="8" height="10"/>
      <rect x="280" y="140" width="10" height="8"/><rect x="280" y="162" width="10" height="8"/><rect x="280" y="184" width="10" height="8"/><rect x="280" y="206" width="10" height="8"/>
      <rect x="390" y="140" width="10" height="8"/><rect x="390" y="162" width="10" height="8"/><rect x="390" y="184" width="10" height="8"/><rect x="390" y="206" width="10" height="8"/>
    </g>
    <text x="340" y="190" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="26" fill="#f5b544">CPU</text>
    <!-- display + LEDs -->
    <rect x="200" y="70" width="110" height="40" rx="6" fill="#0b1426" stroke="#8fa3bf" stroke-width="2"/>
    <text x="255" y="100" text-anchor="middle" font-family="Menlo, monospace" font-weight="700" font-size="26" fill="#3ecf8e">04</text>
    <circle cx="420" cy="80" r="9" fill="#3ecf8e"/><circle cx="448" cy="80" r="9" fill="#f5b544"/><circle cx="476" cy="80" r="9" fill="#ff6b6b" fill-opacity="0.35"/>
    <!-- terminal blocks on the card -->
    <g fill="#13213b" stroke="#8fa3bf" stroke-width="2">
      <rect x="196" y="270" width="120" height="22" rx="4"/><rect x="364" y="270" width="120" height="22" rx="4"/>
    </g>
    <g fill="#c9d4e3"><circle cx="212" cy="281" r="5"/><circle cx="236" cy="281" r="5"/><circle cx="260" cy="281" r="5"/><circle cx="284" cy="281" r="5"/><circle cx="380" cy="281" r="5"/><circle cx="404" cy="281" r="5"/><circle cx="428" cy="281" r="5"/><circle cx="452" cy="281" r="5"/></g>
    <!-- inverter + contactors -->
    <rect x="180" y="330" width="140" height="170" rx="10" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="200" y="350" width="100" height="44" rx="4" fill="#0b1426"/>
    <path d="M208 380 q12 -26 24 0 t24 0 t24 0" fill="none" stroke="#3ecf8e" stroke-width="3"/>
    <g fill="#13213b" stroke="#8fa3bf" stroke-width="3">
      <rect x="350" y="330" width="60" height="80" rx="6"/><rect x="430" y="330" width="60" height="80" rx="6"/>
      <rect x="350" y="425" width="60" height="75" rx="6"/><rect x="430" y="425" width="60" height="75" rx="6"/>
    </g>
    <g fill="#c9d4e3" fill-opacity="0.6"><rect x="362" y="346" width="36" height="10" rx="3"/><rect x="442" y="346" width="36" height="10" rx="3"/><rect x="362" y="440" width="36" height="10" rx="3"/><rect x="442" y="440" width="36" height="10" rx="3"/></g>
    <!-- safety chain: contacts in series -->
    <g stroke="#ff6b6b" stroke-width="4" fill="none">
      <path d="M170 545 H200"/><path d="M200 545 L228 530"/><path d="M232 545 H270"/><path d="M270 545 L298 530"/><path d="M302 545 H340"/><path d="M340 545 L368 530"/><path d="M372 545 H410"/><path d="M410 545 L438 530"/><path d="M442 545 H510"/>
    </g>
    <g fill="#ff6b6b"><circle cx="200" cy="545" r="5"/><circle cx="232" cy="545" r="5"/><circle cx="270" cy="545" r="5"/><circle cx="302" cy="545" r="5"/><circle cx="340" cy="545" r="5"/><circle cx="372" cy="545" r="5"/><circle cx="410" cy="545" r="5"/><circle cx="442" cy="545" r="5"/></g>
    <!-- call button (input) -->
    <g transform="translate(20 110)">
      <rect x="0" y="0" width="80" height="130" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
      <circle cx="40" cy="65" r="24" fill="#0b1426" stroke="#f5b544" stroke-width="4"/>
      <path d="M40 52 L52 72 H28 Z" fill="#f5b544"/>
    </g>
    <path d="M100 175 H176" stroke="#f5b544" stroke-width="4" marker-end="url(#cc-ar)" fill="none"/>
    <!-- machine (output) -->
    <g transform="translate(600 340)">
      <circle cx="40" cy="60" r="56" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
      <circle cx="40" cy="60" r="30" fill="#0b1426" stroke="#c9d4e3" stroke-width="4"/>
      <g stroke="#c9d4e3" stroke-width="3"><line x1="40" y1="30" x2="40" y2="90"/><line x1="10" y1="60" x2="70" y2="60"/></g>
      <line x1="20" y1="120" x2="20" y2="260" stroke="#8fa3bf" stroke-width="4"/>
      <line x1="60" y1="120" x2="60" y2="200" stroke="#8fa3bf" stroke-width="4"/>
      <rect x="44" y="200" width="32" height="44" rx="4" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    </g>
    <path d="M554 400 H592" stroke="#f5b544" stroke-width="4" marker-end="url(#cc-ar)" fill="none"/>
  </g>`,
};
