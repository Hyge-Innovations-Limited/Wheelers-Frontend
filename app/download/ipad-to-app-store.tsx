"use client";

import { useEffect } from "react";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/landing-links";
import { isIpadAsMac } from "@/lib/store-for-device";

/**
 * What the server could not tell: an iPad asking for the desktop site (it says "Mac") goes to the App Store, and a
 * phone whose browser hid its system is still sent to its store. A computer stays on the page.
 */
export default function IpadToAppStore() {
  useEffect(() => {
    const ua = navigator.userAgent;
    if (isIpadAsMac(navigator.platform, navigator.maxTouchPoints) || /iPhone|iPad|iPod/.test(ua)) {
      window.location.replace(APP_STORE_URL);
    } else if (/Android/i.test(ua)) {
      window.location.replace(PLAY_STORE_URL);
    }
  }, []);
  return null;
}
