"use client";

import { useEffect } from "react";
import { APP_STORE_APP_URL, PLAY_STORE_URL } from "@/lib/landing-links";
import { isIpadAsMac } from "@/lib/store-for-device";

/**
 * Opens the store app where the browser allows it. iOS opens the App Store only from its own app link
 * (itms-apps://) or a tap: a redirect to the web App Store, inside WhatsApp's browser, ended on a blank page (Timi,
 * 10 Dec 2026). Where iOS refuses, the button on the page is there to tap. An iPad asking for the desktop site says
 * "Mac"; a phone whose browser hid its system is caught here too. A computer stays on the page.
 */
export default function IpadToAppStore({ iphone = false }: { iphone?: boolean }) {
  useEffect(() => {
    const ua = navigator.userAgent;
    if (iphone || isIpadAsMac(navigator.platform, navigator.maxTouchPoints) || /iPhone|iPad|iPod/.test(ua)) {
      window.location.href = APP_STORE_APP_URL;
    } else if (/Android/i.test(ua)) {
      window.location.replace(PLAY_STORE_URL);
    }
  }, [iphone]);
  return null;
}
