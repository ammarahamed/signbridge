import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { ClientLayout } from "./client-layout";
import { pageMeta } from "@/lib/page-meta";
import { COCOON, SITE_URL } from "@/lib/site";

// Analytics and ad tags load only in Cocoon's own build (see src/lib/site.ts).
// The IDs come from .env.local, which is not in the repository.
const { COCOON_GA_ID: GA_ID, COCOON_GTM_ID: GTM_ID, COCOON_LINKEDIN_ID: LINKEDIN_ID } = process.env;
if (COCOON && !(GA_ID && GTM_ID && LINKEDIN_ID)) throw new Error("build:cocoon needs the tag IDs in .env.local. Everyone else should use npm run build.");

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  ...pageMeta(
    "Learn sign language free, with a camera that coaches you | SignBridge",
    "Learn the American, British and Indian Sign Language alphabets and numbers. Sign to your camera with one hand or both and see what to fix. Free, with no sign-up.",
    "/",
  ),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col ">
        {/* Same snippet as every mycocoon.life page head: a saved opt-out applies before any tag loads. */}
        {COCOON && <Script id="cocoon-consent" strategy="beforeInteractive">
          {`/* cocoon-consent: a saved privacy choice applies before any tag below loads; contact details stay in this tab only */(function(w){var o=false;try{var L=w.localStorage,S=w.sessionStorage;o=L.getItem('cocoon_privacy_choice')==='optout';['cocoon-contact','cocoon_contact'].forEach(function(k){var v=L.getItem(k);if(v!==null){try{if(!S.getItem(k))S.setItem(k,v)}catch(x){}L.removeItem(k)}});var e=L.getItem('cocoon_known_email'),t=+L.getItem('cocoon_known_email_at')||0;if(!e){if(t)L.removeItem('cocoon_known_email_at')}else if(!t){L.setItem('cocoon_known_email_at',String(Date.now()))}else if(Date.now()-t>7776e6){L.removeItem('cocoon_known_email');L.removeItem('cocoon_known_email_at')}}catch(x){}w.__cocoonOptOut=o;w.dataLayer=w.dataLayer||[];w.gtag=w.gtag||function(){w.dataLayer.push(arguments)};var v=o?'denied':'granted';w.gtag('consent','default',{analytics_storage:v,ad_storage:v,ad_user_data:v,ad_personalization:v});if(o)w['ga-disable-${GA_ID}']=true})(window);`}
        </Script>}
        <ClientLayout>{children}</ClientLayout>
        {COCOON && <>
        <Script id="gtm" strategy="afterInteractive">
          {`if(!window.__cocoonOptOut)(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
        <Script id="linkedin-insight" strategy="afterInteractive">
          {`try{if(localStorage.getItem('cocoon_privacy_choice')!=='optout'){window._linkedin_partner_id="${LINKEDIN_ID}";window._linkedin_data_partner_ids=window._linkedin_data_partner_ids||[];window._linkedin_data_partner_ids.push("${LINKEDIN_ID}");(function(l){if(!l){window.lintrk=function(a,b){window.lintrk.q.push([a,b])};window.lintrk.q=[]}var s=document.getElementsByTagName("script")[0];var b=document.createElement("script");b.type="text/javascript";b.async=true;b.src="https://snap.licdn.com/li.lms-analytics/insight.min.js";s.parentNode.insertBefore(b,s);})(window.lintrk);}}catch(e){}`}
        </Script>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
        <Script id="ga4" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
        </Script>
        </>}
      </body>
    </html>
  );
}
