// Cover: متى يجب تغيير قطع غيار المصعد — a wear gauge with the needle
// entering the red zone and a warning sign.
export default {
  kicker: "الصيانة والأعطال",
  lines: ["متى يجب تغيير", "قطع غيار المصعد؟"],
  art: `
  <g transform="translate(90 170)">
    <!-- wear gauge -->
    <circle cx="300" cy="320" r="250" fill="#1c2f52" stroke="#8fa3bf" stroke-width="6"/>
    <circle cx="300" cy="320" r="222" fill="#13213b"/>
    <g fill="none" stroke-width="34">
      <path d="M130 360 A175 175 0 0 1 180 193" stroke="#3ecf8e"/>
      <path d="M180 193 A175 175 0 0 1 420 193" stroke="#f5b544"/>
      <path d="M420 193 A175 175 0 0 1 470 360" stroke="#ff6b6b"/>
    </g>
    <g stroke="#c9d4e3" stroke-width="4" stroke-linecap="round">
      <line x1="112" y1="365" x2="92" y2="370"/><line x1="162" y1="180" x2="148" y2="165"/>
      <line x1="300" y1="126" x2="300" y2="106"/><line x1="438" y1="180" x2="452" y2="165"/>
      <line x1="488" y1="365" x2="508" y2="370"/>
    </g>
    <!-- needle into red zone -->
    <line x1="300" y1="320" x2="440" y2="232" stroke="#ffffff" stroke-width="10" stroke-linecap="round"/>
    <circle cx="300" cy="320" r="26" fill="#f5b544"/>
    <circle cx="300" cy="320" r="9" fill="#0b1426"/>
    <!-- warning sign -->
    <g transform="translate(470 440)">
      <path d="M90 0 L180 160 H0 Z" fill="#f5b544" stroke="#0b1426" stroke-width="6" stroke-linejoin="round"/>
      <rect x="82" y="50" width="16" height="62" rx="6" fill="#0b1426"/>
      <circle cx="90" cy="134" r="10" fill="#0b1426"/>
    </g>
  </g>`,
};
