"use client";

/**
 * Illustrations of the 2026-12 redesign (Montra design canvas), ported as
 * static SVG: tools, building types, partners and the two apps. Decorative
 * (aria-hidden); the motion classes stop under reduced motion (home.module.css).
 */
import s from "./home.module.css";

export function ToolArt({ kind, className }: { kind: "calc" | "bom" | "guide" | "codes"; className?: string }) {
  if (kind === "calc")
    return (
      <svg viewBox="0 0 320 160" aria-hidden className={className}>
        <rect width="320" height="160" fill="#E7F0FB" /><rect x="40" y="20" width="96" height="124" rx="12" fill="#0B1B3A" /><rect x="50" y="30" width="76" height="30" rx="5" fill="#FFFFFF" /><rect x="58" y="40" width="40" height="9" rx="4.5" fill="#0B1B3A" /><rect x="104" y="42" width="14" height="6" rx="3" fill="#C9D1DE" /><rect x="50" y="70" width="21" height="17" rx="5" fill="#17305A" /><rect x="77" y="70" width="21" height="17" rx="5" fill="#17305A" /><rect x="104" y="70" width="21" height="17" rx="5" fill="#17305A" /><rect x="50" y="94" width="21" height="17" rx="5" fill="#17305A" /><rect x="77" y="94" width="21" height="17" rx="5" fill="#17305A" /><rect x="104" y="94" width="21" height="17" rx="5" fill="#17305A" /><rect x="50" y="118" width="21" height="17" rx="5" fill="#17305A" /><rect x="77" y="118" width="21" height="17" rx="5" fill="#17305A" /><rect x="104" y="118" width="21" height="17" rx="5" fill="#F5A524" /><path d="M146 82h26m0 0l-7-7m7 7l-7 7" stroke="#0A6FD8" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="188" y="36" width="54" height="108" rx="4" fill="#17305A" /><rect x="208" y="36" width="14" height="108" fill="#081530" /><rect x="210" y="92" width="10" height="16" rx="2" fill="#FFFFFF" className={s.float} /><rect x="194" y="44" width="9" height="12" rx="1.5" fill="#3A5578" /><rect x="228" y="44" width="9" height="12" rx="1.5" fill="#FFF3DC" /><rect x="194" y="64" width="9" height="12" rx="1.5" fill="#FFF3DC" /><rect x="228" y="64" width="9" height="12" rx="1.5" fill="#3A5578" /><rect x="194" y="84" width="9" height="12" rx="1.5" fill="#3A5578" /><rect x="228" y="84" width="9" height="12" rx="1.5" fill="#3A5578" /><rect x="194" y="104" width="9" height="12" rx="1.5" fill="#3A5578" /><rect x="228" y="104" width="9" height="12" rx="1.5" fill="#FFF3DC" /><rect x="194" y="124" width="9" height="12" rx="1.5" fill="#FFF3DC" /><rect x="228" y="124" width="9" height="12" rx="1.5" fill="#3A5578" /><g className={s.floatAlt}><rect x="252" y="50" width="52" height="60" rx="10" fill="#FFFFFF" /><rect x="260" y="60" width="36" height="8" rx="4" fill="#0B1B3A" /><rect x="260" y="76" width="24" height="5" rx="2.5" fill="#C9D1DE" /><rect x="260" y="88" width="30" height="5" rx="2.5" fill="#C9D1DE" /></g>
      </svg>
    );
  if (kind === "bom")
    return (
      <svg viewBox="0 0 320 160" aria-hidden className={className}>
        <rect width="320" height="160" fill="#E7F0FB" /><g className={s.float}><rect x="24" y="22" width="88" height="116" rx="8" fill="#FFFFFF" /><rect x="34" y="34" width="44" height="7" rx="3.5" fill="#0B1B3A" /><path d="M34 54h68M34 66h68M34 78h50M34 90h60M34 102h40" stroke="#C9D1DE" strokeWidth="5" strokeLinecap="round" /><rect x="34" y="114" width="30" height="12" rx="6" fill="#E7F0FB" /></g><path d="M122 80h30m0 0l-8-8m8 8l-8 8" stroke="#0A6FD8" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="164" y="16" width="134" height="128" rx="8" fill="#FFFFFF" /><rect x="164" y="16" width="134" height="24" rx="8" fill="#0B1B3A" /><rect x="164" y="30" width="134" height="10" fill="#0B1B3A" /><rect x="172" y="24" width="40" height="6" rx="3" fill="#FFFFFF" /><rect x="262" y="24" width="14" height="6" rx="3" fill="#AFC0D8" /><rect x="280" y="24" width="10" height="6" rx="3" fill="#AFC0D8" /><rect x="172" y="48" width="14" height="14" rx="3" fill="#14652F" /><rect x="192" y="52" width="50" height="6" rx="3" fill="#0B1B3A" /><rect x="262" y="52" width="12" height="6" rx="3" fill="#C9D1DE" /><rect x="280" y="52" width="10" height="6" rx="3" fill="#C9D1DE" /><path d="M172 66h118" stroke="#EEF0F4" strokeWidth="1.5" /><rect x="172" y="70" width="14" height="14" rx="3" fill="#0A6FD8" /><rect x="192" y="74" width="40" height="6" rx="3" fill="#0B1B3A" /><rect x="262" y="74" width="12" height="6" rx="3" fill="#C9D1DE" /><rect x="280" y="74" width="10" height="6" rx="3" fill="#C9D1DE" /><path d="M172 88h118" stroke="#EEF0F4" strokeWidth="1.5" /><rect x="172" y="92" width="14" height="14" rx="3" fill="#0B1B3A" /><rect x="192" y="96" width="58" height="6" rx="3" fill="#0B1B3A" /><rect x="262" y="96" width="12" height="6" rx="3" fill="#C9D1DE" /><rect x="280" y="96" width="10" height="6" rx="3" fill="#C9D1DE" /><path d="M172 110h118" stroke="#EEF0F4" strokeWidth="1.5" /><rect x="172" y="114" width="14" height="14" rx="3" fill="#7A4A00" /><rect x="192" y="118" width="34" height="6" rx="3" fill="#0B1B3A" /><rect x="262" y="118" width="12" height="6" rx="3" fill="#C9D1DE" /><rect x="280" y="118" width="10" height="6" rx="3" fill="#C9D1DE" /><path d="M172 132h118" stroke="#EEF0F4" strokeWidth="1.5" /><g className={s.floatAlt}><rect x="236" y="118" width="74" height="30" rx="8" fill="#14652F" /><path d="M248 127l8 12M256 127l-8 12" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" /><rect x="264" y="130" width="34" height="6" rx="3" fill="#FFFFFF" /></g>
      </svg>
    );
  if (kind === "guide")
    return (
      <svg viewBox="0 0 320 160" aria-hidden className={className}>
        <rect width="320" height="160" fill="#E7F0FB" /><path d="M40 30h110a10 10 0 0 1 10 10v100H50a10 10 0 0 1-10-10z" fill="#FFFFFF" /><path d="M280 30H170a10 10 0 0 0-10 10v100h110a10 10 0 0 0 10-10z" fill="#FFFFFF" /><path d="M160 40v100" stroke="#C9D1DE" strokeWidth="2" /><path d="M100 50l22 38H78z" fill="#F5A524" stroke="#0B1B3A" strokeWidth="2.5" strokeLinejoin="round" /><path d="M100 63v12M100 81v.5" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" /><path d="M58 104h84M58 116h60" stroke="#C9D1DE" strokeWidth="5" strokeLinecap="round" /><circle cx="184" cy="54" r="8" fill="#0A6FD8" /><path d="M180 54l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" /><rect x="200" y="50" width="60" height="7" rx="3.5" fill="#0B1B3A" /><circle cx="184" cy="76" r="8" fill="#0A6FD8" /><path d="M180 76l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" /><rect x="200" y="72" width="48" height="7" rx="3.5" fill="#0B1B3A" /><circle cx="184" cy="98" r="8" fill="#EEF0F4" /><rect x="200" y="94" width="56" height="7" rx="3.5" fill="#C9D1DE" /><circle cx="184" cy="120" r="8" fill="#EEF0F4" /><rect x="200" y="116" width="40" height="7" rx="3.5" fill="#C9D1DE" />
      </svg>
    );
  if (kind === "codes")
    return (
      <svg viewBox="0 0 320 160" aria-hidden className={className}>
        <rect width="320" height="160" fill="#E7F0FB" /><rect x="60" y="20" width="200" height="124" rx="10" fill="#0B1B3A" /><rect x="76" y="34" width="168" height="54" rx="6" fill="#081530" /><text x="160" y="74" textAnchor="middle" fontSize="34" fontWeight="700" fill="#F5A524" fontFamily="monospace" className={s.twinkle}>E 07</text><circle cx="88" cy="108" r="6" fill="#5BC788" /><circle cx="108" cy="108" r="6" fill="#F5A524" /><circle cx="128" cy="108" r="6" fill="#F08A8A" /><circle cx="148" cy="108" r="6" fill="#3A5578" /><circle cx="168" cy="108" r="6" fill="#3A5578" /><rect x="196" y="100" width="48" height="16" rx="4" fill="#17305A" /><path d="M76 128h168" stroke="#17305A" strokeWidth="6" strokeLinecap="round" /><g className={s.float}><rect x="230" y="14" width="76" height="40" rx="10" fill="#FFFFFF" /><rect x="240" y="24" width="40" height="7" rx="3.5" fill="#0B1B3A" /><rect x="240" y="38" width="54" height="5" rx="2.5" fill="#C9D1DE" /></g>
      </svg>
    );
  return null;
}

export function BuildingArt({ kind, className }: { kind: "res" | "com" | "hos"; className?: string }) {
  if (kind === "res")
    return (
      <svg viewBox="0 0 320 180" aria-hidden className={className}>
        <rect width="320" height="180" fill="#E7F0FB" /><circle cx="262" cy="42" r="18" fill="#FFF3DC" /><rect x="0" y="160" width="320" height="20" fill="#C9D1DE" /><rect x="40" y="64" width="70" height="96" rx="4" fill="#17305A" /><rect x="48" y="74" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="60" y="74" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="83" y="74" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="94" y="74" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="48" y="90" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="60" y="90" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="83" y="90" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="94" y="90" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="48" y="106" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="60" y="106" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="83" y="106" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="94" y="106" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="48" y="122" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="60" y="122" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="83" y="122" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="94" y="122" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="48" y="138" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="60" y="138" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="83" y="138" width="7" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="94" y="138" width="7" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="71" y="72" width="7" height="88" fill="#081530" /><rect x="72" y="107" width="5" height="14" rx="2" fill="#F5A524" className={s.float} /><rect x="124" y="30" width="84" height="130" rx="4" fill="#0B1B3A" /><rect x="132" y="40" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="146" y="40" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="175" y="40" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="40" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="132" y="56" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="146" y="56" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="175" y="56" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="56" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="132" y="73" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="146" y="73" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="175" y="73" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="73" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="132" y="89" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="146" y="89" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="175" y="89" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="190" y="89" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="132" y="105" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="146" y="105" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="175" y="105" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="105" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="132" y="121" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="146" y="121" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="175" y="121" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="121" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="132" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="146" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="175" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="190" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="161" y="38" width="9" height="122" fill="#081530" /><rect x="162" y="88" width="7" height="14" rx="2" fill="#F5A524" className={s.float} /><rect x="222" y="80" width="62" height="80" rx="4" fill="#17305A" /><rect x="230" y="90" width="12" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="263" y="90" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="230" y="106" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="263" y="106" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="230" y="122" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="263" y="122" width="12" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="230" y="138" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="263" y="138" width="12" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="247" y="88" width="12" height="72" fill="#081530" /><rect x="248" y="116" width="10" height="14" rx="2" fill="#F5A524" className={s.float} />
      </svg>
    );
  if (kind === "com")
    return (
      <svg viewBox="0 0 320 180" aria-hidden className={className}>
        <rect width="320" height="180" fill="#E7F0FB" /><circle cx="262" cy="42" r="18" fill="#FFF3DC" /><rect x="0" y="160" width="320" height="20" fill="#C9D1DE" /><rect x="30" y="76" width="60" height="84" rx="4" fill="#17305A" /><rect x="38" y="86" width="11" height="10" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="70" y="86" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="38" y="103" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="70" y="103" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="38" y="120" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="70" y="120" width="11" height="10" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="38" y="137" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="70" y="137" width="11" height="10" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="54" y="84" width="11" height="76" fill="#081530" /><rect x="55" y="114" width="9" height="14" rx="2" fill="#F5A524" className={s.float} /><rect x="104" y="18" width="112" height="142" rx="4" fill="#0B1B3A" /><rect x="112" y="28" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="126" y="28" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="28" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="28" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="183" y="28" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="28" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="112" y="44" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="44" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="141" y="44" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="44" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="44" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="198" y="44" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="112" y="60" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="60" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="60" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="169" y="60" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="60" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="60" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="112" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="75" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="112" y="91" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="126" y="91" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="91" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="91" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="183" y="91" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="91" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="112" y="107" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="107" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="141" y="107" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="107" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="107" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="198" y="107" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="112" y="122" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="122" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="122" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="169" y="122" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="122" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="122" width="9" height="9" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="112" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="126" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="141" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="169" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="183" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="198" y="138" width="9" height="9" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="155" y="26" width="9" height="134" fill="#081530" /><rect x="156" y="82" width="7" height="14" rx="2" fill="#F5A524" className={s.float} /><rect x="230" y="52" width="64" height="108" rx="4" fill="#0A3F8F" /><rect x="238" y="62" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="248" y="62" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="269" y="62" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="280" y="62" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="238" y="77" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="248" y="77" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="269" y="77" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="280" y="77" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="238" y="93" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="248" y="93" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="269" y="93" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="280" y="93" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="238" y="108" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="248" y="108" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="269" y="108" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="280" y="108" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="238" y="123" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="248" y="123" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="269" y="123" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="280" y="123" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="238" y="139" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="248" y="139" width="5" height="8" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="269" y="139" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="280" y="139" width="5" height="8" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="259" y="60" width="5" height="100" fill="#081530" /><rect x="260" y="101" width="3" height="14" rx="2" fill="#F5A524" className={s.float} />
      </svg>
    );
  if (kind === "hos")
    return (
      <svg viewBox="0 0 320 180" aria-hidden className={className}>
        <rect width="320" height="180" fill="#E7F0FB" /><circle cx="262" cy="42" r="18" fill="#FFF3DC" /><rect x="0" y="160" width="320" height="20" fill="#C9D1DE" /><rect x="36" y="68" width="248" height="92" rx="4" fill="#0B1B3A" /><rect x="44" y="78" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="65" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="87" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="108" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="130" y="78" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="173" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="194" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="216" y="78" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="237" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="259" y="78" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="44" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="65" y="97" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="87" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="108" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="130" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="173" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="194" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="216" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="237" y="97" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="259" y="97" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="44" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="65" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="87" y="116" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="108" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="130" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="173" y="116" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="194" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="216" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="237" y="116" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="259" y="116" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="44" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="65" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="87" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="108" y="135" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="130" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="173" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="194" y="135" width="16" height="12" rx="1.5" fill="#FFF3DC" opacity=".9" /><rect x="216" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="237" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="259" y="135" width="16" height="12" rx="1.5" fill="#AFC0D8" opacity=".9" /><rect x="151" y="76" width="16" height="84" fill="#081530" /><rect x="152" y="109" width="14" height="14" rx="2" fill="#F5A524" className={s.float} /><rect x="136" y="40" width="48" height="30" rx="4" fill="#FFFFFF" /><path d="M160 46v18M151 55h18" stroke="#A12828" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  return null;
}

export function PartnerArt({ kind, className }: { kind: "trader" | "factory" | "installer" | "tech"; className?: string }) {
  if (kind === "trader")
    return (
      <svg viewBox="0 0 300 220" aria-hidden className={className}>
        <rect width="300" height="220" rx="16" fill="#081530" /><rect x="96" y="16" width="108" height="192" rx="16" fill="#FFFFFF" /><rect x="104" y="30" width="92" height="164" rx="6" fill="#EEF0F4" /><circle cx="150" cy="23" r="2.5" fill="#C9D1DE" /><g className={s.float}><rect x="110" y="40" width="64" height="58" rx="10" fill="#FFFFFF" /><rect x="116" y="46" width="52" height="30" rx="5" fill="#14652F" /><rect x="122" y="52" width="12" height="12" fill="#0B1B3A" /><path d="M140 56h22M140 62h14" stroke="#5BC788" strokeWidth="2" /><rect x="116" y="82" width="38" height="5" rx="2.5" fill="#C9D1DE" /></g><g className={s.floatAlt}><rect x="128" y="108" width="62" height="36" rx="10" fill="#0A6FD8" /><rect x="136" y="117" width="34" height="6" rx="3" fill="#FFFFFF" /><rect x="136" y="129" width="22" height="5" rx="2.5" fill="#7DB6F5" /></g><rect x="110" y="154" width="50" height="26" rx="10" fill="#FFFFFF" /><path d="M122 167l4 4 8-9" stroke="#14652F" strokeWidth="3" fill="none" strokeLinecap="round" /><rect x="140" y="164" width="14" height="5" rx="2.5" fill="#C9D1DE" /><rect x="22" y="60" width="56" height="44" rx="6" fill="#17305A" /><rect x="42" y="60" width="16" height="12" fill="#3A5578" /><rect x="32" y="86" width="36" height="5" rx="2.5" fill="#3A5578" /><rect x="22" y="112" width="56" height="44" rx="6" fill="#17305A" /><rect x="42" y="112" width="16" height="12" fill="#3A5578" /><rect x="32" y="138" width="36" height="5" rx="2.5" fill="#3A5578" /><rect x="222" y="86" width="56" height="44" rx="6" fill="#17305A" /><rect x="242" y="86" width="16" height="12" fill="#F5A524" /><rect x="232" y="112" width="36" height="5" rx="2.5" fill="#3A5578" /><rect x="222" y="138" width="56" height="44" rx="6" fill="#17305A" /><rect x="242" y="138" width="16" height="12" fill="#3A5578" /><rect x="232" y="164" width="36" height="5" rx="2.5" fill="#3A5578" />
      </svg>
    );
  if (kind === "factory")
    return (
      <svg viewBox="0 0 300 220" aria-hidden className={className}>
        <rect width="300" height="220" rx="16" fill="#081530" /><path d="M24 176V96l40 24V96l40 24V96l40 24V70h36v106z" fill="#17305A" /><rect x="150" y="34" width="14" height="40" fill="#17305A" /><g className={s.float}><circle cx="160" cy="24" r="8" fill="#3A5578" /><circle cx="172" cy="14" r="5" fill="#3A5578" /></g><rect x="40" y="140" width="22" height="20" rx="2" fill="#FFF3DC" /><rect x="80" y="140" width="22" height="20" rx="2" fill="#FFF3DC" /><rect x="120" y="140" width="22" height="20" rx="2" fill="#FFF3DC" /><rect x="16" y="176" width="268" height="10" rx="5" fill="#3A5578" /><circle cx="40" cy="194" r="7" fill="#17305A" stroke="#AFC0D8" strokeWidth="2" /><circle cx="90" cy="194" r="7" fill="#17305A" stroke="#AFC0D8" strokeWidth="2" /><circle cx="140" cy="194" r="7" fill="#17305A" stroke="#AFC0D8" strokeWidth="2" /><circle cx="190" cy="194" r="7" fill="#17305A" stroke="#AFC0D8" strokeWidth="2" /><circle cx="240" cy="194" r="7" fill="#17305A" stroke="#AFC0D8" strokeWidth="2" /><g className={s.floatAlt}><rect x="200" y="92" width="64" height="84" rx="5" fill="#FFFFFF" /><path d="M205 97h54l-8 8h-38z" fill="#FFF3DC" /><rect x="213" y="105" width="38" height="54" fill="#E7F0FB" /><path d="M205 171l8-12h38l8 12z" fill="#7A869A" /><path d="M215 136h34" stroke="#0B1B3A" strokeWidth="2.5" /></g><path d="M232 92V60h-30" stroke="#F5A524" strokeWidth="4" fill="none" /><rect x="186" y="54" width="18" height="12" rx="2" fill="#F5A524" />
      </svg>
    );
  if (kind === "installer")
    return (
      <svg viewBox="0 0 300 220" aria-hidden className={className}>
        <rect width="300" height="220" rx="16" fill="#081530" /><rect x="60" y="56" width="100" height="140" fill="#17305A" /><rect x="60" y="56" width="100" height="3" fill="#3A5578" /><rect x="70" y="64" width="20" height="16" rx="2" fill="#23406F" /><rect x="130" y="64" width="20" height="16" rx="2" fill="#23406F" /><rect x="60" y="84" width="100" height="3" fill="#3A5578" /><rect x="70" y="92" width="20" height="16" rx="2" fill="#FFF3DC" /><rect x="130" y="92" width="20" height="16" rx="2" fill="#FFF3DC" /><rect x="60" y="112" width="100" height="3" fill="#3A5578" /><rect x="70" y="120" width="20" height="16" rx="2" fill="#23406F" /><rect x="130" y="120" width="20" height="16" rx="2" fill="#23406F" /><rect x="60" y="140" width="100" height="3" fill="#3A5578" /><rect x="70" y="148" width="20" height="16" rx="2" fill="#FFF3DC" /><rect x="130" y="148" width="20" height="16" rx="2" fill="#FFF3DC" /><rect x="60" y="168" width="100" height="3" fill="#3A5578" /><rect x="70" y="176" width="20" height="16" rx="2" fill="#23406F" /><rect x="130" y="176" width="20" height="16" rx="2" fill="#23406F" /><rect x="100" y="56" width="20" height="140" fill="#081530" /><g className={s.carSmall}><rect x="102" y="170" width="16" height="22" rx="2" fill="#FFFFFF" stroke="#0A6FD8" strokeWidth="2" /></g><path d="M196 196V30M196 40h-110M196 40h52M196 30l-60 10M196 30l40 10" stroke="#F5A524" strokeWidth="4" fill="none" /><path d="M120 40v22" stroke="#AFC0D8" strokeWidth="2" /><rect x="110" y="62" width="20" height="8" fill="#AFC0D8" className={s.float} /><rect x="236" y="40" width="16" height="16" fill="#3A5578" /><rect x="20" y="196" width="260" height="8" rx="4" fill="#3A5578" /><g className={s.floatAlt}><rect x="214" y="92" width="64" height="80" rx="8" fill="#FFFFFF" /><path d="M224 110h44M224 124h44M224 138h28" stroke="#C9D1DE" strokeWidth="5" strokeLinecap="round" /><circle cx="262" cy="154" r="9" fill="#14652F" /><path d="M258 154l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" /></g>
      </svg>
    );
  if (kind === "tech")
    return (
      <svg viewBox="0 0 300 220" aria-hidden className={className}>
        <rect width="300" height="220" rx="16" fill="#081530" /><rect x="18" y="18" width="264" height="184" rx="12" fill="#17305A" /><path d="M18 80h264M18 140h264M90 18v184M170 18v184M240 18v184" stroke="#23406F" strokeWidth="6" /><path d="M60 170C100 150 110 110 150 104s60-30 86-56" stroke="#F5A524" strokeWidth="4" fill="none" strokeDasharray="8 8" strokeLinecap="round" /><g className={s.float}><path d="M236 70c-12-14-16-20-16-28a16 16 0 0 1 32 0c0 8-4 14-16 28z" fill="#0A6FD8" /><circle cx="236" cy="42" r="6" fill="#FFFFFF" /></g><g className={s.floatAlt}><path d="M126 172c-12-14-16-20-16-28a16 16 0 0 1 32 0c0 8-4 14-16 28z" fill="#3A5578" /><circle cx="126" cy="144" r="6" fill="#FFFFFF" /></g><g className={s.float}><path d="M206 150c-12-14-16-20-16-28a16 16 0 0 1 32 0c0 8-4 14-16 28z" fill="#3A5578" /><circle cx="206" cy="122" r="6" fill="#FFFFFF" /></g><g transform="translate(26,128)"><circle cx="34" cy="34" r="34" fill="#FFFFFF" /><path d="M8 74c0-16 12-24 26-24s26 8 26 24z" fill="#0A6FD8" /><circle cx="34" cy="32" r="13" fill="#E0AC7E" /><path d="M20 30a14 14 0 0 1 28 0z" fill="#F5A524" stroke="#0B1B3A" strokeWidth="1.5" /><rect x="17" y="28.5" width="34" height="4" rx="2" fill="#F5A524" stroke="#0B1B3A" strokeWidth="1.5" /><circle cx="30" cy="35" r="1.4" fill="#0B1B3A" /><circle cx="38" cy="35" r="1.4" fill="#0B1B3A" /></g>
      </svg>
    );
  return null;
}

export function PhoneArt({ kind, className }: { kind: "customer" | "business"; className?: string }) {
  if (kind === "customer")
    return (
      <svg viewBox="0 0 130 240" aria-hidden className={className}>
        <rect x="3" y="3" width="124" height="234" rx="20" fill="#0B1B3A" /><rect x="9" y="9" width="112" height="222" rx="15" fill="#F3F4F7" /><rect x="48" y="13" width="34" height="6" rx="3" fill="#0B1B3A" /><rect x="9" y="24" width="112" height="26" fill="#FFFFFF" /><rect x="76" y="33" width="36" height="7" rx="3.5" fill="#0B1B3A" /><circle cx="24" cy="37" r="6" fill="#E7F0FB" /><rect x="16" y="58" width="46" height="46" rx="8" fill="#FFFFFF" /><rect x="16" y="58" width="46" height="24" rx="8" fill="#E7F0FB" /><rect x="24" y="89" width="30" height="5" rx="2.5" fill="#0B1B3A" /><rect x="32" y="97" width="22" height="3" rx="1.5" fill="#0A6FD8" /><rect x="68" y="58" width="46" height="46" rx="8" fill="#FFFFFF" /><rect x="68" y="58" width="46" height="24" rx="8" fill="#FFF3DC" /><rect x="76" y="89" width="30" height="5" rx="2.5" fill="#0B1B3A" /><rect x="84" y="97" width="22" height="3" rx="1.5" fill="#0A6FD8" /><rect x="16" y="110" width="46" height="46" rx="8" fill="#FFFFFF" /><rect x="16" y="110" width="46" height="24" rx="8" fill="#E6F4EA" /><rect x="24" y="141" width="30" height="5" rx="2.5" fill="#0B1B3A" /><rect x="32" y="149" width="22" height="3" rx="1.5" fill="#0A6FD8" /><rect x="68" y="110" width="46" height="46" rx="8" fill="#FFFFFF" /><rect x="68" y="110" width="46" height="24" rx="8" fill="#EEF0F4" /><rect x="76" y="141" width="30" height="5" rx="2.5" fill="#0B1B3A" /><rect x="84" y="149" width="22" height="3" rx="1.5" fill="#0A6FD8" /><rect x="16" y="164" width="98" height="26" rx="8" fill="#FFFFFF" /><rect x="62" y="172" width="44" height="5" rx="2.5" fill="#0B1B3A" /><rect x="78" y="180" width="28" height="3" rx="1.5" fill="#C9D1DE" /><circle cx="30" cy="177" r="7" fill="#F5A524" /><rect x="9" y="200" width="112" height="31" rx="0" fill="#FFFFFF" /><path d="M9 216h112v0" stroke="none" /><rect x="19" y="212" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="39" y="212" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="81" y="212" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="101" y="212" width="10" height="10" rx="3" fill="#C9D1DE" /><circle cx="65" cy="206" r="13" fill="#0A6FD8" stroke="#FFFFFF" strokeWidth="4" /><path d="M65 200v12M59 206h12" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  if (kind === "business")
    return (
      <svg viewBox="0 0 130 240" aria-hidden className={className}>
        <rect x="3" y="3" width="124" height="234" rx="20" fill="#0B1B3A" /><rect x="9" y="9" width="112" height="222" rx="15" fill="#F3F4F7" /><rect x="48" y="13" width="34" height="6" rx="3" fill="#0B1B3A" /><rect x="9" y="24" width="112" height="46" fill="#0B1B3A" /><rect x="74" y="32" width="38" height="7" rx="3.5" fill="#FFFFFF" /><rect x="82" y="48" width="30" height="14" rx="7" fill="#FFFFFF" /><rect x="42" y="48" width="34" height="14" rx="7" fill="#17305A" /><rect x="12" y="48" width="28" height="14" rx="7" fill="#17305A" /><rect x="16" y="78" width="98" height="26" rx="8" fill="#FFFFFF" /><rect x="92" y="83" width="16" height="16" rx="5" fill="#E7F0FB" /><rect x="46" y="85" width="40" height="5" rx="2.5" fill="#0B1B3A" /><rect x="58" y="93" width="28" height="3" rx="1.5" fill="#C9D1DE" /><circle cx="26" cy="91" r="4" fill="#F5A524" className={s.twinkle} /><rect x="16" y="110" width="98" height="26" rx="8" fill="#FFFFFF" /><rect x="92" y="115" width="16" height="16" rx="5" fill="#E7F0FB" /><rect x="46" y="117" width="40" height="5" rx="2.5" fill="#0B1B3A" /><rect x="58" y="125" width="28" height="3" rx="1.5" fill="#C9D1DE" /><circle cx="26" cy="123" r="4" fill="#F5A524" className={s.twinkle} /><rect x="16" y="142" width="98" height="26" rx="8" fill="#FFFFFF" /><rect x="92" y="147" width="16" height="16" rx="5" fill="#E7F0FB" /><rect x="46" y="149" width="40" height="5" rx="2.5" fill="#0B1B3A" /><rect x="58" y="157" width="28" height="3" rx="1.5" fill="#C9D1DE" /><rect x="16" y="174" width="98" height="26" rx="8" fill="#FFFFFF" /><rect x="92" y="179" width="16" height="16" rx="5" fill="#E7F0FB" /><rect x="46" y="181" width="40" height="5" rx="2.5" fill="#0B1B3A" /><rect x="58" y="189" width="28" height="3" rx="1.5" fill="#C9D1DE" /><rect x="9" y="206" width="112" height="25" fill="#FFFFFF" /><rect x="21" y="213" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="47" y="213" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="73" y="213" width="10" height="10" rx="3" fill="#C9D1DE" /><rect x="99" y="213" width="10" height="10" rx="3" fill="#0A6FD8" />
      </svg>
    );
  return null;
}

/** The four services as the phone canvas draws them (320×160), for the 2×2 grid. */
export function ServiceArt({ kind, className }: { kind: "market" | "techs" | "tenders" | "cabin"; className?: string }) {
  return (
    <svg viewBox="0 0 320 160" aria-hidden className={className}>
      {kind === "market" ? (
        <>
          <rect width="320" height="160" fill="#E7F0FB" />
          <rect x="118" y="18" width="84" height="130" rx="12" fill="#0B1B3A" />
          <rect x="124" y="28" width="72" height="104" rx="5" fill="#FFFFFF" />
          <rect x="136" y="50" width="48" height="48" rx="5" fill="#14652F" />
          <rect x="146" y="60" width="16" height="16" rx="2" fill="#0B1B3A" />
          <rect x="166" y="62" width="10" height="6" fill="#F5A524" />
          <rect x="166" y="72" width="10" height="6" fill="#FFFFFF" />
          <path d="M144 84h32M144 90h20" stroke="#5BC788" strokeWidth="2" />
          <path d="M130 46v-8h8M190 46v-8h-8M130 102v8h8M190 102v8h-8" stroke="#0A6FD8" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="160" cy="139" r="5" fill="#FFFFFF" />
          <g className={s.float}>
          <rect x="22" y="34" width="78" height="34" rx="10" fill="#FFFFFF" />
          <circle cx="82" cy="51" r="9" fill="#E7F0FB" />
          <path d="M78 51l3 3 5-6" stroke="#0A6FD8" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="32" y="44" width="34" height="5" rx="2.5" fill="#0B1B3A" />
          <rect x="32" y="54" width="22" height="4" rx="2" fill="#C9D1DE" />
          </g>
          <g className={s.floatAlt}>
          <rect x="30" y="84" width="78" height="34" rx="10" fill="#FFFFFF" />
          <circle cx="90" cy="101" r="9" fill="#E7F0FB" />
          <path d="M86 101l3 3 5-6" stroke="#0A6FD8" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="40" y="94" width="34" height="5" rx="2.5" fill="#0B1B3A" />
          <rect x="40" y="104" width="22" height="4" rx="2" fill="#C9D1DE" />
          </g>
          <g className={s.float}>
          <rect x="222" y="50" width="78" height="34" rx="10" fill="#FFFFFF" />
          <circle cx="282" cy="67" r="9" fill="#E7F0FB" />
          <path d="M278 67l3 3 5-6" stroke="#0A6FD8" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="232" y="60" width="34" height="5" rx="2.5" fill="#0B1B3A" />
          <rect x="232" y="70" width="22" height="4" rx="2" fill="#C9D1DE" />
          </g>
          <g className={s.floatAlt}>
          <rect x="214" y="100" width="78" height="34" rx="10" fill="#FFFFFF" />
          <circle cx="274" cy="117" r="9" fill="#E7F0FB" />
          <path d="M270 117l3 3 5-6" stroke="#0A6FD8" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="224" y="110" width="34" height="5" rx="2.5" fill="#0B1B3A" />
          <rect x="224" y="120" width="22" height="4" rx="2" fill="#C9D1DE" />
          </g>
        </>
      ) : null}
      {kind === "techs" ? (
        <>
          <rect width="320" height="160" fill="#FFF3DC" />
          <rect x="40" y="24" width="110" height="124" rx="8" fill="#0B1B3A" />
          <rect x="50" y="36" width="43" height="112" fill="#DDE3EC" />
          <rect x="97" y="36" width="43" height="112" fill="#DDE3EC" />
          <rect x="78" y="14" width="34" height="14" rx="4" fill="#17305A" />
          <path d="M90 24l5-6 5 6z" fill="#F5A524" />
          <g className={s.float}>
          <path d="M95 62l22 38H73z" fill="#F5A524" stroke="#0B1B3A" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M95 75v12M95 93v.5" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" />
          </g>
          <g transform="translate(186,34)">
          <circle cx="50" cy="50" r="50" fill="#FFFFFF" />
          <path d="M14 108c0-22 16-34 36-34s36 12 36 34z" fill="#0A6FD8" />
          <rect x="42" y="58" width="16" height="20" rx="6" fill="#E0AC7E" />
          <circle cx="50" cy="46" r="18" fill="#E0AC7E" />
          <path d="M30 43a20 20 0 0 1 40 0z" fill="#FFFFFF" stroke="#0B1B3A" strokeWidth="2" />
          <rect x="26" y="41" width="48" height="5" rx="2.5" fill="#FFFFFF" stroke="#0B1B3A" strokeWidth="2" />
          <circle cx="44" cy="50" r="1.8" fill="#0B1B3A" />
          <circle cx="56" cy="50" r="1.8" fill="#0B1B3A" />
          <path d="M45 56q5 3.5 10 0" stroke="#0B1B3A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </g>
          <g transform="translate(160,96) rotate(-20)">
          <rect x="0" y="6" width="44" height="9" rx="4" fill="#0B1B3A" />
          <circle cx="46" cy="10" r="10" fill="#0B1B3A" />
          <circle cx="50" cy="10" r="5" fill="#FFF3DC" />
          </g>
        </>
      ) : null}
      {kind === "tenders" ? (
        <>
          <rect width="320" height="160" fill="#E6F4EA" />
          <rect x="34" y="26" width="92" height="122" rx="6" fill="#0B1B3A" />
          <rect x="46" y="38" width="16" height="13" rx="2" fill="#FFF3DC" />
          <rect x="72" y="38" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="98" y="38" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="46" y="59" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="72" y="59" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="98" y="59" width="16" height="13" rx="2" fill="#FFF3DC" />
          <rect x="46" y="80" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="72" y="80" width="16" height="13" rx="2" fill="#FFF3DC" />
          <rect x="98" y="80" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="46" y="101" width="16" height="13" rx="2" fill="#FFF3DC" />
          <rect x="72" y="101" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="98" y="101" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="46" y="122" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="72" y="122" width="16" height="13" rx="2" fill="#23406F" />
          <rect x="98" y="122" width="16" height="13" rx="2" fill="#FFF3DC" />
          <path d="M130 60h28" stroke="#14652F" strokeWidth="2.5" strokeDasharray="5 5" />
          <g className={s.float}>
          <rect x="168" y="22" width="96" height="40" rx="6" fill="#FFFFFF" stroke="#0B1B3A" strokeWidth="2" />
          <path d="M168 25l48 20 48-20" stroke="#0B1B3A" strokeWidth="2" fill="none" />
          <circle cx="216" cy="46" r="8" fill="#14652F" />
          <path d="M212 46l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          <g className={s.floatAlt}>
          <rect x="190" y="62" width="96" height="40" rx="6" fill="#FFFFFF" stroke="#0B1B3A" strokeWidth="2" />
          <path d="M190 65l48 20 48-20" stroke="#0B1B3A" strokeWidth="2" fill="none" />
          <circle cx="238" cy="86" r="8" fill="#14652F" />
          <path d="M234 86l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          <g className={s.float}>
          <rect x="168" y="102" width="96" height="40" rx="6" fill="#FFFFFF" stroke="#0B1B3A" strokeWidth="2" />
          <path d="M168 105l48 20 48-20" stroke="#0B1B3A" strokeWidth="2" fill="none" />
          <circle cx="216" cy="126" r="8" fill="#14652F" />
          <path d="M212 126l3 3 5-6" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
        </>
      ) : null}
      {kind === "cabin" ? (
        <>
          <rect width="320" height="160" fill="#EEF0F4" />
          <rect x="96" y="14" width="128" height="136" rx="8" fill="#0B1B3A" />
          <path d="M104 22h112l-18 18h-76z" fill="#FFFFFF" />
          <ellipse cx="160" cy="31" rx="28" ry="5" fill="#FFF3DC" />
          <path d="M104 22l18 18v84l-18 18z" fill="#C9D1DE" />
          <path d="M216 22l-18 18v84l18 18z" fill="#AFC0D8" />
          <rect x="122" y="40" width="76" height="84" fill="#E7F0FB" />
          <rect x="146" y="50" width="28" height="60" rx="3" fill="#FFFFFF" opacity="0.8" />
          <path d="M104 142l18-18h76l18 18z" fill="#7A869A" />
          <path d="M124 92h72" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" />
          <rect x="202" y="70" width="8" height="24" rx="2" fill="#0B1B3A" />
          <circle cx="206" cy="76" r="1.6" fill="#F5A524" />
          <g className={s.float}>
          <circle cx="48" cy="48" r="16" fill="#C9D1DE" stroke="#FFFFFF" strokeWidth="4" />
          </g>
          <g className={s.floatAlt}>
          <circle cx="48" cy="82" r="16" fill="#7A4A00" stroke="#FFFFFF" strokeWidth="4" />
          </g>
          <g className={s.float}>
          <circle cx="48" cy="116" r="16" fill="#0A3F8F" stroke="#FFFFFF" strokeWidth="4" />
          </g>
          <g className={s.floatAlt}>
          <rect x="246" y="52" width="52" height="56" rx="10" fill="#FFFFFF" />
          <path d="M258 68h28M258 80h28M258 92h18" stroke="#C9D1DE" strokeWidth="4" strokeLinecap="round" />
          <circle cx="286" cy="92" r="6" fill="#0A6FD8" />
          </g>
        </>
      ) : null}
    </svg>
  );
}
