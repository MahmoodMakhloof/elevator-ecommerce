// Cover: صيانة الأسانسير — a gear, a maintenance checklist clipboard and a calendar mark.
export default {
  kicker: "دليل الصيانة",
  lines: ["صيانة الأسانسير", "وعقد الصيانة"],
  art: `
  <g transform="translate(90 140)">
    <!-- gear -->
    <g transform="translate(230 250)">
      <g fill="#1c2f52" stroke="#8fa3bf" stroke-width="5">
        <path d="M-26 -200 H26 L34 -150 A150 150 0 0 1 84 -129 L125 -158 L162 -121 L133 -80 A150 150 0 0 1 154 -30 L204 -22 V30 L154 38 A150 150 0 0 1 133 88 L162 129 L125 166 L84 137 A150 150 0 0 1 34 158 L26 208 H-26 L-34 158 A150 150 0 0 1 -84 137 L-125 166 L-162 129 L-133 88 A150 150 0 0 1 -154 38 L-204 30 V-22 L-154 -30 A150 150 0 0 1 -133 -80 L-162 -121 L-125 -158 L-84 -129 A150 150 0 0 1 -34 -150 Z"/>
      </g>
      <circle cx="0" cy="4" r="92" fill="#13213b" stroke="#c9d4e3" stroke-opacity="0.6" stroke-width="4"/>
      <circle cx="0" cy="4" r="40" fill="#f5b544"/>
      <circle cx="0" cy="4" r="14" fill="#0b1426"/>
    </g>
    <!-- clipboard checklist -->
    <g transform="translate(360 250)">
      <rect x="0" y="0" width="300" height="380" rx="18" fill="#13213b" stroke="#c9d4e3" stroke-width="5"/>
      <rect x="95" y="-22" width="110" height="46" rx="12" fill="#8fa3bf"/>
      <g stroke-linecap="round" stroke-linejoin="round">
        <rect x="36" y="70" width="40" height="40" rx="8" fill="#3ecf8e"/><path d="M46 90 L54 99 L67 81" fill="none" stroke="#0b1426" stroke-width="5"/>
        <rect x="36" y="150" width="40" height="40" rx="8" fill="#3ecf8e"/><path d="M46 170 L54 179 L67 161" fill="none" stroke="#0b1426" stroke-width="5"/>
        <rect x="36" y="230" width="40" height="40" rx="8" fill="#3ecf8e"/><path d="M46 250 L54 259 L67 241" fill="none" stroke="#0b1426" stroke-width="5"/>
        <rect x="36" y="310" width="40" height="40" rx="8" fill="none" stroke="#f5b544" stroke-width="4"/>
      </g>
      <g fill="#8fa3bf" fill-opacity="0.7">
        <rect x="96" y="80" width="170" height="16" rx="8"/><rect x="96" y="160" width="140" height="16" rx="8"/>
        <rect x="96" y="240" width="160" height="16" rx="8"/><rect x="96" y="320" width="120" height="16" rx="8"/>
      </g>
    </g>
  </g>`,
};
