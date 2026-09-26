// Cover: أبواب الأسانسير — a landing door frame with centre-opening panels
// sliding apart, the lit car behind, and a hall call button beside it.
export default {
  kicker: "دليل الشراء",
  lines: ["أبواب الأسانسير", "أوتوماتيك ونصف", "أوتوماتيك وفولدنج"],
  art: `
  <g transform="translate(90 110)">
    <!-- wall -->
    <rect x="0" y="0" width="600" height="700" rx="10" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <!-- frame (jambs + header) -->
    <rect x="90" y="70" width="400" height="600" fill="#0b1426" stroke="#8fa3bf" stroke-width="10"/>
    <!-- lit car interior -->
    <rect x="100" y="80" width="380" height="580" fill="#1c2f52"/>
    <rect x="215" y="80" width="150" height="580" fill="#f5b544" fill-opacity="0.16"/>
    <rect x="215" y="80" width="150" height="10" fill="#f5b544" fill-opacity="0.8"/>
    <line x1="120" y1="400" x2="460" y2="400" stroke="#c9d4e3" stroke-opacity="0.45" stroke-width="6" stroke-linecap="round"/>
    <rect x="410" y="250" width="40" height="110" rx="6" fill="#13213b" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="430" cy="280" r="7" fill="#f5b544"/><circle cx="430" cy="305" r="7" fill="#8fa3bf"/><circle cx="430" cy="330" r="7" fill="#8fa3bf"/>
    <!-- sliding panels, parted from the centre -->
    <rect x="100" y="80" width="115" height="580" fill="#8fa3bf"/>
    <rect x="100" y="80" width="115" height="580" fill="none" stroke="#c9d4e3" stroke-width="3"/>
    <line x1="200" y1="100" x2="200" y2="640" stroke="#c9d4e3" stroke-opacity="0.6" stroke-width="3"/>
    <rect x="365" y="80" width="115" height="580" fill="#8fa3bf"/>
    <rect x="365" y="80" width="115" height="580" fill="none" stroke="#c9d4e3" stroke-width="3"/>
    <line x1="380" y1="100" x2="380" y2="640" stroke="#c9d4e3" stroke-opacity="0.6" stroke-width="3"/>
    <!-- light curtain edges -->
    <g stroke="#3ecf8e" stroke-width="2" stroke-opacity="0.7" stroke-dasharray="6 10">
      <line x1="215" y1="130" x2="365" y2="130"/><line x1="215" y1="220" x2="365" y2="220"/>
      <line x1="215" y1="310" x2="365" y2="310"/><line x1="215" y1="490" x2="365" y2="490"/>
      <line x1="215" y1="580" x2="365" y2="580"/>
    </g>
    <!-- sill -->
    <rect x="80" y="664" width="420" height="16" fill="#c9d4e3"/>
    <!-- motion arrows -->
    <g fill="none" stroke="#f5b544" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
      <path d="M250 30 H130 M160 8 L130 30 L160 52"/>
      <path d="M330 30 H450 M420 8 L450 30 L420 52"/>
    </g>
    <!-- hall call button -->
    <rect x="525" y="330" width="46" height="100" rx="8" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <circle cx="548" cy="360" r="12" fill="#f5b544"/>
    <circle cx="548" cy="400" r="12" fill="none" stroke="#8fa3bf" stroke-width="3"/>
  </g>`,
};
