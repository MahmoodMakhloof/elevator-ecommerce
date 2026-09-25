import Script from "next/script";
import {
  ANALYTICS_ENABLED,
  CLARITY_PROJECT_ID,
  GA4_MEASUREMENT_ID,
  GTM_ID,
} from "@/lib/analytics/config";
import { ContactClickTracker } from "./ContactClickTracker";

/**
 * GA4 + GTM + Microsoft Clarity, mounted once in the root layout.
 *
 * Renders nothing unless an id is configured AND the build is production (see
 * ANALYTICS_ENABLED), so this is safe to ship before the accounts exist.
 *
 * Server component: the <Script> tags are emitted in the initial HTML and
 * loaded with `afterInteractive`, so measurement never blocks first paint.
 * Keeping this off the critical path matters — Core Web Vitals are a ranking
 * input, and an analytics tag that delays LCP costs more than it measures.
 */
export function Analytics() {
  if (!ANALYTICS_ENABLED) return null;

  return (
    <>
      <ContactClickTracker />
      {GTM_ID ? (
        <Script id="gtm-init" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
      ) : null}

      {GA4_MEASUREMENT_ID ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA4_MEASUREMENT_ID}', { anonymize_ip: true });`}
          </Script>
        </>
      ) : null}

      {CLARITY_PROJECT_ID ? (
        <Script id="clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){
c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window,document,"clarity","script","${CLARITY_PROJECT_ID}");`}
        </Script>
      ) : null}
    </>
  );
}

/**
 * GTM's <noscript> iframe. Must sit immediately after <body> opens, which is
 * why it is a separate export from the <head> scripts above.
 */
export function AnalyticsNoScript() {
  if (!ANALYTICS_ENABLED || !GTM_ID) return null;
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
      />
    </noscript>
  );
}
