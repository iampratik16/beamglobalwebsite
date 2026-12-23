"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { CONSENT_EVENT, STORAGE_KEY } from "@/components/layout/CookieBar";

// Public by design: the container id is visible in every visitor's page
// source, so there is nothing to protect by moving it to an env var, and
// inlining it means no dashboard config to forget on a future deploy.
const GTM_ID = "GTM-M2RR2FD3";

/**
 * Keep local dev and Vercel preview deploys out of the analytics property.
 * Deliberately a denylist, not an allowlist of production hosts: if a new
 * domain is added, this fails towards collecting data rather than silently
 * collecting none.
 */
function isTrackableHost() {
  const h = window.location.hostname;
  if (h === "localhost" || h === "127.0.0.1" || h === "[::1]") return false;
  if (h.endsWith(".vercel.app")) return false;
  return true;
}

/**
 * Remove the cookies Google's tags set. Blocking the container stops new
 * tracking, but cookies written during an earlier "accepted" session would
 * otherwise persist, so withdrawing consent would not actually undo anything.
 * `_ga*` is Analytics, `_gcl*` is the Ads conversion linker. They are written
 * to the registrable domain, so expire across the plausible domain variants.
 */
function clearGoogleCookies() {
  const host = window.location.hostname;
  const parent = host.split(".").slice(-2).join(".");
  const domains = ["", host, `.${host}`, `.${parent}`];
  for (const raw of document.cookie.split(";")) {
    const name = raw.split("=")[0].trim();
    if (!name.startsWith("_ga") && !name.startsWith("_gcl")) continue;
    for (const d of domains) {
      document.cookie =
        `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT` +
        (d ? `; domain=${d}` : "");
    }
  }
}

/**
 * Google Tag Manager, gated on cookie consent.
 *
 * The container is not injected until the visitor presses Accept in the
 * CookieBar, so nothing Google-owned loads and no analytics cookies are set
 * beforehand (UK GDPR / PECR require prior consent for non-essential cookies).
 * Declining, dismissing, or never answering all leave GTM off.
 *
 * Note there is deliberately no <noscript> iframe fallback: it would fire the
 * container for visitors who cannot run the consent UI, i.e. without consent.
 */
export function Analytics() {
  const [consented, setConsented] = useState(false);

  useEffect(() => {
    // Read in an effect, never at render: localStorage does not exist on the
    // server and reading it during render would cause a hydration mismatch.
    const read = () => {
      let accepted = false;
      try {
        accepted = localStorage.getItem(STORAGE_KEY) === "accepted";
      } catch {
        accepted = false; // storage blocked => treat as no consent
      }
      if (!accepted) clearGoogleCookies();
      setConsented(accepted && isTrackableHost());
    };
    read();
    window.addEventListener(CONSENT_EVENT, read);
    return () => window.removeEventListener(CONSENT_EVENT, read);
  }, []);

  if (!consented) return null;

  // Official GTM snippet. The gtm.start push must happen before gtm.js loads:
  // the container's own Page View trigger keys off that event.
  return (
    <Script id="gtm-init" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
    </Script>
  );
}
// ponytail: consent is enforced by not loading the container at all. If you add
// Ads/remarketing tags later, add Consent Mode v2 defaults (ad_storage etc.)
// so Google's own tags degrade instead of being withheld entirely.
