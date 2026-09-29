// Cover: الأسانسير الخارجي والبانوراما — an existing apartment block with a
// glazed steel-frame lift shaft bolted to its side, a lit panoramic car
// mid-travel, ties into every slab, and the sun beating on the glass.
export default {
  kicker: "دليل الشراء",
  lines: ["الأسانسير الخارجي", "والبانوراما"],
  art: `
  <g>
    <!-- sun -->
    <g stroke="#f5b544" stroke-width="6" stroke-linecap="round" stroke-opacity="0.7">
      <line x1="660" y1="70" x2="660" y2="95"/><line x1="660" y1="205" x2="660" y2="230"/>
      <line x1="580" y1="150" x2="605" y2="150"/><line x1="715" y1="150" x2="740" y2="150"/>
      <line x1="603" y1="93" x2="621" y2="111"/><line x1="699" y1="189" x2="717" y2="207"/>
      <line x1="717" y1="93" x2="699" y2="111"/><line x1="621" y1="189" x2="603" y2="207"/>
    </g>
    <circle cx="660" cy="150" r="40" fill="#f5b544"/>
    <!-- existing building -->
    <rect x="60" y="170" width="340" height="650" fill="#13213b" stroke="#1c2f52" stroke-width="4"/>
    <rect x="50" y="160" width="360" height="16" fill="#1c2f52"/>
    <g fill="#1c2f52">
      <rect x="95" y="215" width="70" height="80"/><rect x="200" y="215" width="70" height="80"/>
      <rect x="95" y="345" width="70" height="80"/><rect x="200" y="345" width="70" height="80"/>
      <rect x="95" y="475" width="70" height="80"/><rect x="200" y="475" width="70" height="80"/>
      <rect x="95" y="605" width="70" height="80"/><rect x="200" y="605" width="70" height="80"/>
    </g>
    <g fill="#f5b544" fill-opacity="0.35">
      <rect x="200" y="345" width="70" height="80"/><rect x="95" y="605" width="70" height="80"/>
    </g>
    <!-- entrance -->
    <rect x="120" y="720" width="80" height="100" fill="#0b1426" stroke="#8fa3bf" stroke-width="3"/>
    <!-- external shaft: foundation, steel frame and glazing -->
    <rect x="390" y="820" width="220" height="40" fill="#1c2f52" stroke="#8fa3bf" stroke-width="3"/>
    <rect x="410" y="100" width="180" height="720" fill="#c9d4e3" fill-opacity="0.12"/>
    <polygon points="430,100 470,100 420,300 410,300 410,180" fill="#ffffff" fill-opacity="0.12"/>
    <polygon points="560,500 585,500 520,780 500,780" fill="#ffffff" fill-opacity="0.1"/>
    <g stroke="#8fa3bf" stroke-width="10">
      <line x1="410" y1="95" x2="410" y2="822"/><line x1="590" y1="95" x2="590" y2="822"/>
    </g>
    <g stroke="#8fa3bf" stroke-width="6">
      <line x1="410" y1="170" x2="590" y2="170"/><line x1="410" y1="300" x2="590" y2="300"/>
      <line x1="410" y1="430" x2="590" y2="430"/><line x1="410" y1="560" x2="590" y2="560"/>
      <line x1="410" y1="690" x2="590" y2="690"/>
    </g>
    <!-- roof cap -->
    <polygon points="395,100 605,100 590,80 410,80" fill="#8fa3bf"/>
    <!-- ties into the slabs -->
    <g stroke="#f5b544" stroke-width="5">
      <line x1="400" y1="170" x2="410" y2="170"/><line x1="400" y1="300" x2="410" y2="300"/>
      <line x1="400" y1="430" x2="410" y2="430"/><line x1="400" y1="560" x2="410" y2="560"/>
      <line x1="400" y1="690" x2="410" y2="690"/>
    </g>
    <!-- guide rail -->
    <line x1="570" y1="100" x2="570" y2="820" stroke="#c9d4e3" stroke-width="4" stroke-opacity="0.6"/>
    <!-- panoramic car -->
    <rect x="428" y="330" width="126" height="160" rx="6" fill="#f5b544" fill-opacity="0.25" stroke="#f5b544" stroke-width="5"/>
    <rect x="428" y="322" width="126" height="12" fill="#8fa3bf"/>
    <rect x="428" y="488" width="126" height="12" fill="#8fa3bf"/>
    <line x1="436" y1="440" x2="546" y2="440" stroke="#ffffff" stroke-opacity="0.8" stroke-width="5" stroke-linecap="round"/>
    <circle cx="470" cy="382" r="13" fill="#c9d4e3"/>
    <rect x="458" y="398" width="24" height="62" rx="10" fill="#c9d4e3"/>
    <line x1="491" y1="100" x2="491" y2="322" stroke="#c9d4e3" stroke-width="2" stroke-opacity="0.6"/>
    <!-- ground -->
    <line x1="20" y1="822" x2="740" y2="822" stroke="#8fa3bf" stroke-width="4"/>
  </g>`,
};
