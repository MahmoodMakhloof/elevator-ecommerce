// Cover: ماركات قطع غيار المصاعد — three component "cards" (sheave/machine,
// contactor, breaker) each with a blank brand tag: the article is about
// matching brands to components, not ranking countries.
export default {
  kicker: "دليل الماركات",
  lines: ["ماركات قطع غيار", "المصاعد في مصر"],
  art: `
  <g transform="translate(80 150)">
    <!-- card 1: machine sheave -->
    <rect x="0" y="0" width="300" height="300" rx="26" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <circle cx="150" cy="140" r="92" fill="#1c2f52" stroke="#c9d4e3" stroke-width="6"/>
    <circle cx="150" cy="140" r="74" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="150" cy="140" r="60" fill="none" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="150" cy="140" r="24" fill="#13213b" stroke="#f5b544" stroke-width="7"/>
    <rect x="70" y="248" width="160" height="30" rx="15" fill="#f5b544"/>
    <!-- card 2: contactor -->
    <rect x="330" y="0" width="300" height="300" rx="26" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <rect x="400" y="46" width="160" height="180" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <g fill="#c9d4e3"><rect x="418" y="62" width="26" height="22" rx="4"/><rect x="467" y="62" width="26" height="22" rx="4"/><rect x="516" y="62" width="26" height="22" rx="4"/>
    <rect x="418" y="188" width="26" height="22" rx="4"/><rect x="467" y="188" width="26" height="22" rx="4"/><rect x="516" y="188" width="26" height="22" rx="4"/></g>
    <rect x="438" y="112" width="84" height="50" rx="8" fill="#13213b" stroke="#3ecf8e" stroke-width="4"/>
    <rect x="400" y="248" width="160" height="30" rx="15" fill="#3ecf8e"/>
    <!-- card 3: breaker -->
    <rect x="0" y="330" width="300" height="300" rx="26" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <rect x="60" y="370" width="180" height="180" rx="14" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <rect x="130" y="420" width="40" height="80" rx="8" fill="#c9d4e3"/>
    <rect x="136" y="426" width="28" height="34" rx="5" fill="#ff6b6b"/>
    <rect x="70" y="578" width="160" height="30" rx="15" fill="#8fa3bf"/>
    <!-- card 4: door lock / cam -->
    <rect x="330" y="330" width="300" height="300" rx="26" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <rect x="410" y="380" width="140" height="80" rx="12" fill="#1c2f52" stroke="#8fa3bf" stroke-width="5"/>
    <path d="M450 460 V520 H510 V460" fill="none" stroke="#c9d4e3" stroke-width="10" stroke-linecap="round"/>
    <circle cx="480" cy="420" r="14" fill="#f5b544"/>
    <rect x="400" y="578" width="160" height="30" rx="15" fill="#c9d4e3"/>
  </g>`,
};
