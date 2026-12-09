import Script from "next/script";
import {
  ANALYTICS_ENABLED,
  CLARITY_PROJECT_ID,
  GA4_MEASUREMENT_ID,
  GTM_ID,
  META_PIXEL_ID,
} from "@/lib/analytics/config";
import { ContactClickTracker } from "./ContactClickTracker";

/**
 * GA4 + GTM + Microsoft Clarity, mounted once in the root layout.
 *
 * Renders nothing unless an id is configured AND the build is production (see
 * ANALYTICS_ENABLED), so this is safe to ship before the accounts exist.
 *
 * Server component. The tags load with `lazyOnload` — after the page's own
 * `load` event. `afterInteractive` emitted a high-priority preload for gtag
 * in <head> and ran GTM, GA and Clarity during hydration: on a throttled
 * phone that was ~300 ms of main-thread blocking and bandwidth taken from the
 * page itself. Core Web Vitals are a ranking input; a visit that leaves before
 * `load` is the only thing this gives up. The GA4 queue itself is defined
 * early (see ga4-init), so no event is dropped while the library waits.
 */
export function Analytics() {
  if (!ANALYTICS_ENABLED) return null;

  return (
    <>
      <ContactClickTracker />
      {GTM_ID ? (
        <Script id="gtm-init" strategy="lazyOnload">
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
            strategy="lazyOnload"
          />
          {/* Inline and tiny: defines the gtag queue up front, so events fired
              before the library arrives (view_item on mount) are queued in
              dataLayer and sent once it loads, not lost. */}
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA4_MEASUREMENT_ID}', { anonymize_ip: true });`}
          </Script>
        </>
      ) : null}

      {META_PIXEL_ID ? (
        <Script id="meta-pixel-init" strategy="lazyOnload">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${META_PIXEL_ID}');fbq('track','PageView');`}
        </Script>
      ) : null}

      {CLARITY_PROJECT_ID ? (
        <Script id="clarity-init" strategy="lazyOnload">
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
