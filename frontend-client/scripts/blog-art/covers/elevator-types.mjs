// Cover: أنواع المصاعد — three shafts side by side: traction with a machine
// room, machine-room-less, and hydraulic.
const shaft = (x, top, h) =>
  `<rect x="${x}" y="${top}" width="150" height="${h}" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="5"/>`;
const cabin = (x, y) =>
  `<rect x="${x + 22}" y="${y}" width="84" height="110" rx="6" fill="#c9d4e3"/>
   <line x1="${x + 64}" y1="${y + 10}" x2="${x + 64}" y2="${y + 100}" stroke="#8fa3bf" stroke-width="3"/>`;

export default {
  kicker: "دليل الاختيار",
  lines: ["أنواع المصاعد", "وأيّها يناسب مبناك"],
  art: `
  <g transform="translate(70 90)">
    <line x1="0" y1="700" x2="745" y2="700" stroke="#c9d4e3" stroke-width="6"/>

    <!-- 1: traction with machine room -->
    <rect x="-10" y="40" width="170" height="90" rx="8" fill="#1c2f52" stroke="#f5b544" stroke-width="5"/>
    <circle cx="75" cy="85" r="34" fill="#0b1426" stroke="#c9d4e3" stroke-width="5"/>
    <circle cx="75" cy="85" r="8" fill="#f5b544"/>
    ${shaft(0, 130, 570)}
    <line x1="44" y1="85" x2="44" y2="330" stroke="#c9d4e3" stroke-width="4"/>
    <line x1="108" y1="85" x2="108" y2="230" stroke="#c9d4e3" stroke-width="4"/>
    <rect x="98" y="230" width="22" height="100" rx="3" fill="#f5b544"/>
    ${cabin(-20, 330)}

    <!-- 2: machine-room-less -->
    ${shaft(250, 130, 570)}
    <circle cx="325" cy="175" r="28" fill="#0b1426" stroke="#f5b544" stroke-width="5"/>
    <circle cx="325" cy="175" r="7" fill="#f5b544"/>
    <line x1="297" y1="175" x2="297" y2="440" stroke="#c9d4e3" stroke-width="4"/>
    <line x1="353" y1="175" x2="353" y2="260" stroke="#c9d4e3" stroke-width="4"/>
    <rect x="344" y="260" width="22" height="100" rx="3" fill="#f5b544"/>
    ${cabin(233, 440)}

    <!-- 3: hydraulic -->
    ${shaft(500, 390, 310)}
    ${cabin(500, 420)}
    <rect x="554" y="530" width="20" height="170" fill="#8fa3bf"/>
    <rect x="662" y="620" width="72" height="70" rx="8" fill="#1c2f52" stroke="#f5b544" stroke-width="4"/>
    <path d="M662 670 H640 V690 H574" fill="none" stroke="#f5b544" stroke-width="5"/>
  </g>`,
};
