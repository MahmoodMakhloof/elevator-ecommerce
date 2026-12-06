/**
 * Stylesheet of the motion scenes (approved prototype design/showcase,
 * 2026-12-06), scoped under `.mx` so it never touches the site's Tailwind
 * classes. Injected once by the engine, i.e. only after the first scene's
 * chunk loads: nothing of it is in the page's critical CSS.
 *
 * Scenes animate transform and opacity only (one exception: the
 * technician's route line draws with stroke-dashoffset).
 */
export const MOTION_CSS = `
.mx{--ink:#0B1B3A;--ink2:#17305A;--act:#0A6FD8;--act-t:#0A5FC2;--act-s:#E7F0FB;--sig:#F5A524;--sig-s:#FFF3DC;--sig-t:#7A4A00;
--bd:#E1E4EB;--bd2:#C9D1DE;--dv:#EEF0F4;--mut:#46546B;--fnt:#7A869A;--oim:#AFC0D8;--ok:#14652F;--ok-s:#E6F4EA;--sunk:#EEF1F6;
--s1:0 1px 2px rgba(11,27,58,.06),0 1px 1px rgba(11,27,58,.04);--s2:0 8px 20px rgba(11,27,58,.08),0 2px 4px rgba(11,27,58,.05);
--s3:0 24px 56px rgba(11,27,58,.16),0 6px 16px rgba(11,27,58,.08);--e:cubic-bezier(.2,.8,.2,1);
position:relative;width:100%;overflow:hidden;color:var(--ink);line-height:1.6;font-size:15px;-webkit-font-smoothing:antialiased}
.mx *{box-sizing:border-box}
.mx svg{display:block}
.mx .mx-stage{position:absolute;top:0;left:0;transform-origin:0 0}
.mx .mx-stage>*{position:absolute}
.mx .num{font-variant-numeric:tabular-nums;direction:ltr;unicode-bidi:isolate;display:inline-block}
.mx .price{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap}
.mx .price b{font-weight:700}
.mx .price small{font-size:12px;color:var(--mut);font-weight:400}
.mx .ic{display:inline-block;vertical-align:middle;flex:none}
.mx .fx{inset:0;pointer-events:none}
.mx .fx>*{position:absolute;left:0;top:0}
.mx .card{background:#fff;border-radius:16px;box-shadow:var(--s2)}
.mx .av{width:36px;height:36px;border-radius:50%;background:var(--act-s);color:var(--act-t);display:grid;place-items:center;font-weight:700;font-size:15px;flex:none}
.mx .pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;font-size:12px;padding:2px 8px;white-space:nowrap;font-weight:500}
.mx .pill-sig{background:var(--sig);color:var(--ink)}
.mx .pill-ok{background:var(--ok-s);color:var(--ok)}
.mx .pill-act{background:var(--act-s);color:var(--act-t)}
.mx .pill-soft{background:var(--sig-s);color:var(--sig-t)}
.mx .vf{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--act-t)}
.mx .muted{color:var(--mut)}.mx .faint{color:var(--fnt)}
.mx .row{display:flex;align-items:center;gap:12px}
.mx .grow{flex:1;min-width:0}
.mx .t12{font-size:12px}.mx .t13{font-size:13px}.mx .t15{font-size:15px}.mx .t18{font-size:18px}
.mx .w5{font-weight:500}.mx .w7{font-weight:700}
.mx .sbtn{height:40px;border-radius:12px;background:var(--act);color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:500;font-size:14px}
.mx .sbtn.ghost{background:var(--act-s);color:var(--act-t)}
.mx .star{color:#F5A524;fill:#F5A524}
.mx .rt{display:inline-flex;align-items:center;gap:2px}
.mx .o0{opacity:0}
.mx .cursor{width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(11,27,58,.18);box-shadow:0 0 0 2px #fff;opacity:0;z-index:9}
/* floor indicator */
.mx .floors{display:flex;align-items:flex-start}
.mx .floors.v{flex-direction:column-reverse}
.mx .fl{display:flex;flex-direction:column;align-items:center;gap:6px;width:96px;position:relative}
.mx .floors.v .fl{flex-direction:row;width:auto;height:52px;gap:12px}
.mx .fl b{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;background:var(--bd);color:var(--fnt);position:relative;z-index:2;transition:background .2s var(--e),color .2s var(--e)}
.mx .fl span{font-size:12px;color:var(--fnt);white-space:nowrap;transition:color .2s var(--e)}
.mx .fl.done b{background:var(--act);color:#fff}
.mx .fl.done span{color:var(--mut)}
.mx .fl.cur b{background:var(--sig);color:var(--ink)}
.mx .fl.cur span{color:var(--ink);font-weight:500}
.mx .fl::before{content:"";position:absolute;top:13px;inset-inline-end:50%;width:100%;height:2px;background:var(--bd);z-index:1}
.mx .fl:first-child::before{display:none}
.mx .fl.done::before,.mx .fl.cur::before{background:var(--act)}
.mx .floors.v .fl::before{top:40px;inset-inline-end:auto;inset-inline-start:13px;width:2px;height:24px}
.mx .fglow{position:absolute;left:0;top:0;width:28px;height:28px;border-radius:50%;box-shadow:0 0 0 3px rgba(245,165,36,.25),0 0 14px rgba(245,165,36,.55);z-index:1;pointer-events:none;opacity:0}
.mx .fglow.on{opacity:1}
/* hero network (on ink) */
.mx.ink{background:var(--ink);color:#fff}
.mx .nnode{width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:var(--ink2);color:var(--oim);display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(175,192,216,.14)}
.mx .nnode .ring{position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 2px #3B8EEA;opacity:0}
.mx .nnode .ring.am{box-shadow:0 0 0 2px var(--sig)}
.mx .nnode .lb{position:absolute;top:54px;left:50%;transform:translateX(-50%);font-size:13px;color:var(--oim);white-space:nowrap}
.mx .ncore{width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 0 0 8px rgba(10,111,216,.12),0 12px 32px rgba(0,0,0,.35)}
.mx .ncore svg{width:44px;height:auto}
.mx .halo{width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(59,142,234,.55)}
.mx .pdot{width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#3B8EEA;box-shadow:0 0 10px rgba(59,142,234,.9)}
.mx .pdot.w{background:#fff;box-shadow:0 0 10px rgba(255,255,255,.8)}
.mx .ncap{left:24px;right:24px;bottom:20px;height:44px;border-radius:12px;background:rgba(23,48,90,.75);display:flex;align-items:center;gap:12px;padding:0 16px;color:#fff;font-size:14px;box-shadow:inset 0 0 0 1px rgba(175,192,216,.1)}
.mx .ncap .live{width:8px;height:8px;border-radius:50%;background:#3B8EEA;box-shadow:0 0 0 4px rgba(59,142,234,.2);flex:none}
.mx .ncap .t{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mx .ncap .k{color:var(--oim);font-size:13px}
.mx .nleg{top:20px;inset-inline-start:24px;display:flex;gap:16px;font-size:12px;color:var(--oim)}
.mx .nleg span{display:flex;align-items:center;gap:6px}
.mx .nleg i{width:7px;height:7px;border-radius:50%;display:inline-block}
/* tenders */
.mx .tbom{width:340px;padding:20px;opacity:0}
.mx .tbom .line{display:flex;align-items:center;gap:8px;height:40px;border-bottom:1px solid var(--dv);font-size:14px;opacity:0}
.mx .tbom .line:last-of-type{border-bottom:0}
.mx .tbom .line .q{margin-inline-start:auto;color:var(--mut);font-size:13px}
.mx .tpanel{padding:16px;opacity:0}
.mx .appr{opacity:0}
.mx .ecard{padding:12px;opacity:0}
.mx .ewrap{position:relative;height:72px;margin:8px 0 4px}
.mx .eenv,.mx .ebid{position:absolute;inset:0;display:grid;place-items:center}
.mx .ebid{opacity:0;align-content:center;gap:2px;justify-items:center}
.mx .ebid .price b{font-size:18px}
.mx .rk{width:24px;height:24px;border-radius:50%;background:var(--ink);color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;opacity:0;flex:none}
.mx .eglow{position:absolute;inset:-3px;border-radius:19px;box-shadow:0 0 0 2px var(--sig),0 0 24px rgba(245,165,36,.45);opacity:0;pointer-events:none}
.mx .flap{transform-box:fill-box;transform-origin:50% 0}
.mx .seal{transform-box:fill-box;transform-origin:50% 50%}
.mx .stamp{width:110px;height:48px;border-radius:12px;border:2.5px solid var(--act);color:var(--act);display:grid;place-items:center;text-align:center;line-height:1.2;background:rgba(255,255,255,.88);opacity:0;left:0;top:0}
.mx .stamp b{font-size:18px}
/* market */
.mx .mmap{background-image:radial-gradient(#D5DCE8 1.2px,transparent 1.3px);background-size:16px 16px;border-radius:16px}
.mx .mtr{width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:var(--bd2);box-shadow:0 0 0 3px #fff}
.mx .mtr .on{position:absolute;inset:0;border-radius:50%;background:var(--act);opacity:0}
.mx .mring{width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;box-shadow:0 0 0 1.5px var(--act);opacity:0}
.mx .mpin{width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;box-shadow:var(--s2);opacity:0}
.mx .mcomp{width:180px;padding:12px;opacity:0}
.mx .mphoto{height:108px;border-radius:12px;background:var(--sunk);display:grid;place-items:center;position:relative;overflow:hidden}
.mx .mphoto .sv{opacity:0}
.mx .mflash{position:absolute;inset:0;background:#fff;opacity:0}
.mx .wave{display:flex;align-items:center;gap:3px;height:32px;padding:0 4px}
.mx .wave i{width:3px;height:24px;border-radius:2px;background:var(--act);transform-origin:50% 50%}
.mx .moffer{width:232px;height:60px;padding:0 12px;display:flex;align-items:center;gap:8px;opacity:0}
.mx .moffer .nm{font-size:13px;font-weight:500;line-height:1.3;white-space:nowrap}
.mx .moffer .rt{font-size:12px;color:var(--mut)}
.mx .moffer .pr{margin-inline-start:auto;line-height:1.2}
.mx .mbadge{opacity:0}
/* cabin */
.mx .copt{width:230px;padding:16px;opacity:0}
.mx .copt .orow{padding:8px 0;border-bottom:1px solid var(--dv)}
.mx .copt .orow:last-of-type{border-bottom:0}
.mx .sws{display:flex;gap:12px;margin-top:6px;position:relative}
.mx .swc{width:28px;height:28px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(11,27,58,.12)}
.mx .swring{position:absolute;top:-4px;inset-inline-start:-4px;width:36px;height:36px;border-radius:50%;box-shadow:0 0 0 2px var(--act)}
.mx .ctick{font-size:26px;font-weight:700}
.mx .corder{width:230px;padding:16px;opacity:0}
/* technicians */
.mx .tpin{width:32px;height:32px;margin:-32px 0 0 -16px;opacity:0}
.mx .tpin .p{width:32px;height:32px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--bd2);display:grid;place-items:center}
.mx .tpin .p .ic{transform:rotate(45deg);color:#fff}
.mx .tpin .on{position:absolute;inset:0;opacity:0}
.mx .tpin .on .p{background:var(--act)}
.mx .bpin{width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:14px;background:var(--ink);color:#fff;display:grid;place-items:center;box-shadow:var(--s2);z-index:3;opacity:0}
.mx .uring{width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;box-shadow:0 0 0 2px var(--sig);opacity:0}
.mx .tsheet{width:300px;padding:12px 16px;border-radius:20px 20px 16px 16px;box-shadow:var(--s3);opacity:0}
.mx .toffer{display:flex;align-items:center;gap:8px;height:56px;border-bottom:1px solid var(--dv);position:relative;opacity:0}
.mx .toffer:last-child{border-bottom:0}
.mx .toffer .hl{position:absolute;inset:4px -8px;border-radius:12px;background:var(--act-s);opacity:0;z-index:0}
.mx .toffer>*:not(.hl){position:relative;z-index:1}
.mx .tstatus{opacity:0}
/* bom */
.mx .bld{opacity:0}
.mx .bld .fr{position:absolute;left:0;width:120px;height:22px;border-radius:3px;background:#DCE3EE;transform-origin:50% 100%}
.mx .bld .sh{position:absolute;left:46px;width:28px;background:var(--act-s);border-radius:4px}
.mx .binp{width:290px;padding:20px;opacity:0}
.mx .slider{height:6px;border-radius:3px;background:var(--dv);position:relative;margin:16px 0 8px}
.mx .slider .fill{position:absolute;inset-inline-start:0;top:0;bottom:0;width:100%;background:var(--act);border-radius:3px}
.mx[dir=rtl] .slider .fill{transform-origin:100% 50%}
.mx[dir=ltr] .slider .fill{transform-origin:0 50%}
.mx .slider .th{position:absolute;top:-9px;inset-inline-start:-12px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:var(--s2)}
.mx .segs{display:flex;gap:8px;position:relative;margin-top:8px}
.mx .segs span{flex:1;height:40px;border-radius:12px;display:grid;place-items:center;font-size:13px;box-shadow:inset 0 0 0 1px var(--bd2)}
.mx .segring{position:absolute;top:0;inset-inline-start:0;height:40px;border-radius:12px;box-shadow:inset 0 0 0 2px var(--act);background:rgba(10,111,216,.06)}
.mx .blist{width:290px;padding:16px 20px;opacity:0}
.mx .blist .bl{display:flex;align-items:center;height:34px;font-size:13px;border-bottom:1px solid var(--dv);opacity:0}
.mx .blist .bl .q{margin-inline-start:auto;color:var(--mut)}
.mx .range{height:8px;border-radius:4px;background:var(--dv);position:relative;margin:8px 0}
.mx .range i{position:absolute;top:0;bottom:0;inset-inline-start:22%;inset-inline-end:30%;border-radius:4px;background:var(--act)}
/* used */
.mx .ucard{width:150px;padding:12px;text-align:center;opacity:0}
.mx .uhub{width:200px;padding:16px;opacity:0}
.mx .uitem{width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:16px;background:#fff;box-shadow:var(--s3);display:grid;place-items:center;opacity:0}
.mx .cchips{display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin:8px 0;position:relative}
.mx .cchips span{font-size:12px;padding:3px 8px;border-radius:6px;background:var(--sunk);color:var(--mut);transition:background .2s var(--e),color .2s var(--e)}
.mx .cchips span.on{background:var(--ink);color:#fff}
/* assistant */
.mx .chat{inset:16px;padding:0;display:flex;flex-direction:column;overflow:hidden}
.mx .chat .hd{height:56px;display:flex;align-items:center;gap:12px;padding:0 16px;border-bottom:1px solid var(--dv);flex:none}
.mx .chat .hd .av{width:32px;height:32px}
.mx .chat .body{position:relative;flex:1;overflow:hidden}
.mx .chat .body>*,.mx .chat .body>*>*{position:absolute}
.mx .bub{max-width:300px;padding:10px 14px;border-radius:16px;font-size:14px;line-height:1.6;opacity:0}
.mx .bub.me{background:var(--act);color:#fff;right:16px}
.mx .bub.ai{background:var(--sunk);color:var(--ink);left:16px}
.mx .typing{left:16px;display:flex;gap:4px;padding:12px 14px;background:var(--sunk);border-radius:16px;opacity:0}
.mx .typing i{width:6px;height:6px;border-radius:50%;background:var(--fnt);animation:mx-tdot 1s infinite}
.mx .typing i:nth-child(2){animation-delay:.15s}.mx .typing i:nth-child(3){animation-delay:.3s}
@keyframes mx-tdot{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-4px);opacity:1}}
@media (prefers-reduced-motion:reduce){.mx .typing i{animation:none}}
.mx .ocard{left:16px;width:300px;padding:16px;opacity:0;border-radius:16px}
.mx .ocard .ol{display:flex;font-size:13px;height:30px;align-items:center;opacity:0}
.mx .ocard .ol .price{margin-inline-start:auto}
/* replay control (the React wrapper renders it) */
.mx .mx-replay{position:absolute;bottom:12px;inset-inline-end:12px;z-index:5;width:44px;height:44px;border-radius:12px;border:0;background:rgba(255,255,255,.92);box-shadow:var(--s1);color:var(--mut);display:grid;place-items:center;cursor:pointer;opacity:0;transition:opacity .2s var(--e)}
.mx:hover .mx-replay,.mx .mx-replay:focus-visible,.mx.mx-ended .mx-replay{opacity:1}
.mx .mx-replay:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(10,111,216,.35)}
.mx.ink .mx-replay{background:rgba(23,48,90,.9);color:var(--oim)}
@media (hover:none){.mx .mx-replay{opacity:1}}
`;
