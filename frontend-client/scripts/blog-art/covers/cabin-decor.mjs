// Cover: ديكور كابينة الأسانسير — a one-point-perspective view into a
// finished car: panelled side walls, a lit LED ceiling, a back wall with a
// mirror and handrail, a stone floor and a COP strip on the right wall.
export default {
  kicker: "دليل الشراء",
  lines: ["ديكور كابينة", "الأسانسير"],
  art: `
  <g transform="translate(40 60)">
    <!-- outer car frame (the viewer stands in the doorway) -->
    <rect x="0" y="0" width="700" height="780" rx="8" fill="#0b1426" stroke="#8fa3bf" stroke-width="8"/>
    <!-- ceiling -->
    <polygon points="10,10 690,10 520,190 180,190" fill="#13213b"/>
    <g fill="#f5b544">
      <polygon points="120,40 330,40 320,80 150,80" fill-opacity="0.85"/>
      <polygon points="370,40 580,40 550,80 380,80" fill-opacity="0.85"/>
      <polygon points="170,100 335,100 330,140 195,140" fill-opacity="0.7"/>
      <polygon points="365,100 530,100 505,140 370,140" fill-opacity="0.7"/>
    </g>
    <line x1="180" y1="190" x2="520" y2="190" stroke="#f5b544" stroke-width="4" stroke-opacity="0.8"/>
    <!-- light wash -->
    <polygon points="180,190 520,190 690,770 10,770" fill="#f5b544" fill-opacity="0.05"/>
    <!-- left wall panels -->
    <polygon points="10,10 180,190 180,600 10,770" fill="#1c2f52"/>
    <line x1="68" y1="72" x2="68" y2="712" stroke="#0b1426" stroke-width="4"/>
    <line x1="126" y1="133" x2="126" y2="655" stroke="#0b1426" stroke-width="4"/>
    <g stroke="#8fa3bf" stroke-opacity="0.25" stroke-width="2">
      <line x1="25" y1="120" x2="25" y2="660"/><line x1="40" y1="130" x2="40" y2="650"/>
      <line x1="85" y1="170" x2="85" y2="620"/><line x1="100" y1="180" x2="100" y2="610"/>
    </g>
    <!-- right wall panels -->
    <polygon points="690,10 520,190 520,600 690,770" fill="#1c2f52"/>
    <line x1="632" y1="72" x2="632" y2="712" stroke="#0b1426" stroke-width="4"/>
    <line x1="574" y1="133" x2="574" y2="655" stroke="#0b1426" stroke-width="4"/>
    <!-- COP strip on right wall -->
    <polygon points="600,230 640,200 640,560 600,560" fill="#0b1426" stroke="#c9d4e3" stroke-width="3"/>
    <rect x="606" y="232" width="28" height="30" fill="#3ecf8e" fill-opacity="0.8"/>
    <g fill="#c9d4e3"><circle cx="620" cy="300" r="7"/><circle cx="620" cy="330" r="7"/><circle cx="620" cy="360" r="7"/><circle cx="620" cy="390" r="7"/><circle cx="620" cy="420" r="7"/></g>
    <circle cx="620" cy="460" r="8" fill="#f5b544"/>
    <!-- back wall -->
    <rect x="180" y="190" width="340" height="410" fill="#8fa3bf"/>
    <g stroke="#c9d4e3" stroke-opacity="0.55" stroke-width="2">
      <line x1="195" y1="200" x2="195" y2="590"/><line x1="210" y1="200" x2="210" y2="590"/>
      <line x1="490" y1="200" x2="490" y2="590"/><line x1="505" y1="200" x2="505" y2="590"/>
    </g>
    <!-- mirror -->
    <rect x="245" y="215" width="210" height="250" rx="6" fill="#c9d4e3" stroke="#ffffff" stroke-width="4"/>
    <polygon points="275,225 330,225 265,330 265,260" fill="#ffffff" fill-opacity="0.55"/>
    <polygon points="360,225 385,225 290,410 280,390" fill="#ffffff" fill-opacity="0.35"/>
    <!-- handrail across back wall + returns on side walls -->
    <line x1="190" y1="495" x2="510" y2="495" stroke="#f5b544" stroke-width="12" stroke-linecap="round"/>
    <line x1="60" y1="560" x2="170" y2="505" stroke="#f5b544" stroke-width="12" stroke-linecap="round"/>
    <line x1="640" y1="560" x2="530" y2="505" stroke="#f5b544" stroke-width="12" stroke-linecap="round"/>
    <!-- skirting -->
    <rect x="180" y="585" width="340" height="15" fill="#13213b"/>
    <!-- floor -->
    <polygon points="180,600 520,600 690,770 10,770" fill="#13213b"/>
    <g stroke="#8fa3bf" stroke-opacity="0.45" stroke-width="3">
      <line x1="265" y1="600" x2="180" y2="770"/><line x1="350" y1="600" x2="350" y2="770"/>
      <line x1="435" y1="600" x2="520" y2="770"/>
      <line x1="140" y1="640" x2="560" y2="640"/><line x1="85" y1="695" x2="615" y2="695"/>
    </g>
    <polygon points="230,620 330,620 300,680 170,680" fill="#c9d4e3" fill-opacity="0.12"/>
    <!-- door sill -->
    <rect x="0" y="770" width="700" height="14" fill="#c9d4e3"/>
  </g>`,
};
