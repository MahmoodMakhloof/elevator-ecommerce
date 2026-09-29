// Cover: مصعد الطعام — a wall section with two counter-height hatches (kitchen
// below, dining above); the stainless car carries a covered tray upward.
const hatch = (y, label) => `
  <rect x="120" y="${y}" width="300" height="200" rx="8" fill="#0b1426" stroke="#c9d4e3" stroke-width="5"/>
  <rect x="100" y="${y + 200}" width="340" height="20" rx="6" fill="#8fa3bf"/>
  <rect x="460" y="${y + 60}" width="44" height="80" rx="8" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
  <circle cx="482" cy="${y + 84}" r="9" fill="#f5b544"/>
  <circle cx="482" cy="${y + 116}" r="9" fill="#3ecf8e"/>
  ${label}`;

export default {
  kicker: "دليل الشراء",
  lines: ["مصعد الطعام", "الدمبويتر"],
  art: `
  <g transform="translate(60 60)">
    <!-- wall -->
    <rect x="60" y="20" width="520" height="780" rx="12" fill="#1c2f52" stroke="#8fa3bf" stroke-width="4"/>
    <line x1="60" y1="410" x2="580" y2="410" stroke="#8fa3bf" stroke-width="10"/>
    <!-- shaft behind hatches -->
    <rect x="140" y="30" width="260" height="760" fill="#13213b" stroke="#8fa3bf" stroke-opacity="0.5" stroke-width="3"/>
    ${hatch(130, "")}
    ${hatch(520, "")}
    <g stroke="#8fa3bf" stroke-width="3">
      <rect x="128" y="528" width="284" height="184" rx="4" fill="#8fa3bf" fill-opacity="0.25"/>
      <line x1="128" y1="620" x2="412" y2="620"/>
    </g>
    <!-- drive on top -->
    <rect x="200" y="36" width="140" height="56" rx="8" fill="#0b1426" stroke="#f5b544" stroke-width="4"/>
    <circle cx="270" cy="64" r="18" fill="none" stroke="#f5b544" stroke-width="5"/>
    <line x1="250" y1="92" x2="250" y2="152" stroke="#c9d4e3" stroke-width="3"/>
    <line x1="290" y1="92" x2="290" y2="152" stroke="#c9d4e3" stroke-width="3"/>
    <!-- car travelling between hatches -->
    <g transform="translate(160 150) scale(1 0.9)">
      <rect x="0" y="0" width="220" height="190" rx="8" fill="#c9d4e3"/>
      <rect x="12" y="12" width="196" height="166" rx="6" fill="#8fa3bf"/>
      <rect x="12" y="98" width="196" height="8" fill="#c9d4e3"/>
      <!-- cloche on upper shelf -->
      <path d="M50 92 Q110 20 170 92 Z" fill="#ffffff"/>
      <circle cx="110" cy="44" r="7" fill="#ffffff"/>
      <rect x="40" y="90" width="140" height="8" rx="4" fill="#f5b544"/>
      <!-- plates on lower shelf -->
      <ellipse cx="80" cy="160" rx="44" ry="10" fill="#ffffff"/>
      <ellipse cx="80" cy="150" rx="44" ry="10" fill="#ffffff" stroke="#8fa3bf" stroke-width="2"/>
      <ellipse cx="160" cy="158" rx="30" ry="10" fill="#f5b544"/>
    </g>
    <!-- motion arrow -->
    <path d="M640 520 V260" stroke="#f5b544" stroke-width="10" stroke-linecap="round"/>
    <path d="M615 290 L640 250 L665 290" fill="none" stroke="#f5b544" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`,
};
