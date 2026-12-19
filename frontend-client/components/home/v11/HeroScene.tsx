"use client";

/**
 * The home hero's scene (2026-12 redesign): a tower at night whose glass car
 * rides between floors, with the platform's three notifications floating on
 * it. Purely illustrative (role="img" with one sentence); the labels come from
 * the copy, so the managed market never names a trader. The car and the
 * stars move only while motion is allowed (home.module.css).
 */
import { Factory, Store, Wrench, CheckCircle2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import s from "./home.module.css";

export function HeroScene({
  label,
  cards,
  className,
}: {
  label: string;
  /** The floating notifications; left out (the sign-in panel), the tower stands alone. */
  cards?: { offer: string; offerBy: string; tech: string; techBy: string; cabin: string; cabinBy: string };
  className?: string;
}) {
  return (
    <div role="img" aria-label={label} className={cn("relative mx-auto w-full max-w-[32rem]", className)}>
      <svg viewBox="0 0 560 560" aria-hidden className="block h-auto w-full overflow-visible">
      <defs>
      <radialGradient id="home-hero-cl" cx="50%" cy="0%" r="100%">
      <stop offset="0" stopColor="#FFF3DC" />
      <stop offset="1" stopColor="#FFFFFF" />
      </radialGradient>
      </defs>
      <circle cx="280" cy="270" r="250" fill="#102449" />
      <circle cx="280" cy="270" r="190" fill="#132B55" />
      <circle cx="280" cy="270" r="250" fill="none" stroke="#23406F" strokeWidth="1.5" strokeDasharray="3 9" />
      <circle cx="60" cy="90" r="2.5" fill="#7DB6F5" className={s.twinkle} />
      <circle cx="118" cy="40" r="1.8" fill="#7DB6F5" className={s.twinkle} />
      <circle cx="470" cy="70" r="2.2" fill="#7DB6F5" className={s.twinkle} />
      <circle cx="520" cy="180" r="1.6" fill="#7DB6F5" className={s.twinkle} />
      <circle cx="40" cy="250" r="1.8" fill="#7DB6F5" className={s.twinkle} />
      <circle cx="500" cy="330" r="2" fill="#7DB6F5" className={s.twinkle} />
      <rect x="40" y="358" width="70" height="150" rx="5" fill="#0F2247" />
      <rect x="50" y="370" width="20" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="75" y="370" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="50" y="402" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="75" y="402" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="50" y="434" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="75" y="434" width="20" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="50" y="466" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="75" y="466" width="20" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="104" y="288" width="56" height="220" rx="5" fill="#0F2247" />
      <rect x="114" y="300" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="132" y="300" width="13" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="114" y="332" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="132" y="332" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="114" y="364" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="132" y="364" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="114" y="396" width="13" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="132" y="396" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="114" y="428" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="132" y="428" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="114" y="460" width="13" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="132" y="460" width="13" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="398" y="258" width="60" height="250" rx="5" fill="#0F2247" />
      <rect x="408" y="270" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="428" y="270" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="408" y="302" width="15" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="428" y="302" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="408" y="334" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="428" y="334" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="408" y="366" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="428" y="366" width="15" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="408" y="398" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="428" y="398" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="408" y="430" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="428" y="430" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="408" y="462" width="15" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="428" y="462" width="15" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="452" y="338" width="74" height="170" rx="5" fill="#0F2247" />
      <rect x="462" y="350" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="489" y="350" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="462" y="382" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="489" y="382" width="22" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="462" y="414" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="489" y="414" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="462" y="446" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="489" y="446" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="462" y="478" width="22" height="14" rx="2" fill="#F5C46B" opacity=".8" />
      <rect x="489" y="478" width="22" height="14" rx="2" fill="#17305A" opacity=".8" />
      <rect x="262" y="18" width="4" height="32" fill="#3A5578" />
      <circle cx="264" cy="16" r="5" fill="#F5A524" className={s.twinkle} />
      <rect x="228" y="44" width="104" height="20" rx="4" fill="#23406F" />
      <rect x="178" y="60" width="204" height="450" rx="10" fill="#1E3A6B" />
      <rect x="178" y="60" width="204" height="450" rx="10" fill="none" stroke="#3A5E98" strokeWidth="2" />
      <rect x="248" y="60" width="64" height="450" fill="#081530" />
      <rect x="248" y="60" width="64" height="450" fill="none" stroke="#3A5E98" strokeWidth="2" />
      <rect x="190" y="76" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="218" y="76" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="320" y="76" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="348" y="76" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="178" y="124" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="124" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="140" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="218" y="140" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="320" y="140" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="348" y="140" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="178" y="188" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="188" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="204" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="218" y="204" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="320" y="204" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="348" y="204" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="178" y="252" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="252" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="268" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="218" y="268" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="320" y="268" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="348" y="268" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="178" y="316" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="316" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="332" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="218" y="332" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="320" y="332" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="348" y="332" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="178" y="380" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="380" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="396" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="218" y="396" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="320" y="396" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="348" y="396" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="178" y="444" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="444" width="70" height="2" fill="#2C4A7C" />
      <rect x="190" y="460" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="218" y="460" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="320" y="460" width="22" height="40" rx="3" fill="#2F5088" />
      <rect x="348" y="460" width="22" height="40" rx="3" fill="#FFF3DC" />
      <rect x="178" y="508" width="70" height="2" fill="#2C4A7C" />
      <rect x="312" y="508" width="70" height="2" fill="#2C4A7C" />
      <line x1="280" y1="60" x2="280" y2="510" stroke="#3A5578" strokeWidth="2" />
      <g className={s.car}>
      <ellipse cx="280" cy="478" rx="70" ry="46" fill="#FFF3DC" opacity=".14" />
      <rect x="254" y="450" width="52" height="56" rx="6" fill="url(#home-hero-cl)" stroke="#0A6FD8" strokeWidth="3" />
      <line x1="280" y1="454" x2="280" y2="502" stroke="#C9D1DE" strokeWidth="1.5" />
      <circle cx="270" cy="474" r="5.5" fill="#0B1B3A" />
      <path d="M261 498c0-8 4-12 9-12s9 4 9 12z" fill="#0A6FD8" />
      <circle cx="291" cy="477" r="4.5" fill="#0B1B3A" />
      <path d="M284 498c0-7 3-10 7-10s7 3 7 10z" fill="#14652F" />
      </g>
      <rect x="150" y="508" width="260" height="8" rx="4" fill="#2C4A7C" />
      <rect x="20" y="514" width="520" height="3" rx="1.5" fill="#17305A" />
      <path d="M236 508v-30h88v30" fill="none" stroke="#3A5578" strokeWidth="3" />
      </svg>
      {cards ? (
        <>
        <SceneCard icon={Store} title={cards.offer} by={cards.offerBy} className={cn(s.float, "end-0 top-[12%] lg:end-[-4%] lg:top-[14%]")} />
        <SceneCard icon={Wrench} title={cards.tech} by={cards.techBy} className={cn(s.floatAlt, "start-[-6%] top-[46%] max-sm:hidden")} />
        <SceneCard icon={Factory} title={cards.cabin} by={cards.cabinBy} className={cn(s.float, "bottom-[10%] start-0 lg:start-auto lg:end-0 lg:bottom-[12%]")} />
        </>
      ) : null}
    </div>
  );
}

function SceneCard({ icon: Icon, title, by, className }: { icon: LucideIcon; title: string; by: string; className?: string }) {
  return (
    <div aria-hidden className={cn("absolute flex items-center gap-2 whitespace-nowrap rounded-lg bg-card py-2 pe-3 ps-2 text-foreground shadow-2 lg:gap-3 lg:pe-4 lg:ps-3", className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-action-soft text-action-text lg:size-10">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <span className="flex flex-col">
        <span className="text-[13px] font-bold leading-[1.6]">{title}</span>
        <span className="flex items-center gap-1 text-xs leading-[1.6] text-muted-foreground">
          <CheckCircle2 className="size-3 text-success" strokeWidth={2.5} />
          {by}
        </span>
      </span>
    </div>
  );
}
