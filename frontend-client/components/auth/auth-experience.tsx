"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, ArrowUp } from "lucide-react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { useI18n } from "@/lib/i18n";
import styles from "./auth-experience.module.css";

export function AuthExperience({ children, mode }: { children: ReactNode; mode: "login" | "register" }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => locale === "ar" ? ar : en;

  return (
    <div className={styles.experience}>
      <section className={styles.showcase} aria-label={L("مونترا للمصاعد", "Montra elevators")}>
        <div className={styles.topline}>
          <MontraLogo variant="mono" size="md" />
          <span>{L("متخصصون في المصاعد", "THE ELEVATOR SPECIALISTS")}</span>
        </div>
        <div className={styles.headline}>
          <p>{L("منصة واحدة لقطاع كامل", "ONE PLATFORM. AN ENTIRE INDUSTRY.")}</p>
          <h2>{L("كل ما تحتاجه", "Everything you need")}<br />{L("لأعمال المصاعد.", "to keep moving.")}</h2>
        </div>
        <div className={styles.architecture} dir="ltr" aria-hidden="true">
          <span className={styles.floor}>01</span>
          <div className={styles.elevator}>
            <div className={styles.display}><ArrowUp size={11} /><span>01</span></div>
            <div className={styles.frame}>
              <div className={styles.doors}><div /><div /></div>
            </div>
          </div>
          <div className={styles.callPanel}><ArrowUp size={9} /><span /></div>
          <div className={styles.ground} />
        </div>
        <div className={styles.caption}>
          <p>{L("من القطعة إلى المشروع.", "From a single part to a complete project.")}</p>
          <span>{L("تواصل مع الموردين، قارن المنتجات، وتابع طلباتك من مكان واحد.", "Connect with suppliers, compare products, and manage your orders in one place.")}</span>
        </div>
        <div className={styles.bottomline}><span>{L("قطع غيار المصاعد · تجهيزات · مشاريع", "PARTS · EQUIPMENT · PROJECTS")}</span><span>{L("مصر", "EGYPT")}</span></div>
      </section>
      <section className={styles.formPanel}>
        <div className={styles.formNav}>
          <Link href="/">{L("العودة إلى المتجر", "Back to marketplace")} <ArrowUpRight size={15} /></Link>
          <span>{mode === "login" ? L("حساب مونترا", "MONTRA ACCOUNT") : L("انضم إلى مونترا", "JOIN MONTRA")}</span>
        </div>
        <div className={styles.formBody}>{children}</div>
        <div className={styles.legal}>
          <span>© {new Date().getFullYear()} Montra</span>
          <div><Link href="/privacy">{L("الخصوصية", "Privacy")}</Link><Link href="/terms">{L("الشروط والأحكام", "Terms")}</Link></div>
        </div>
      </section>
    </div>
  );
}
