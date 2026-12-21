"use client";

import { useEffect } from "react";
import { ANDROID_OPEN_APP_URL, PLAY_STORE_URL } from "@/lib/landing-links";

/**
 * Android (Timi, 21 Dec 2026: a driver who has the app goes straight into it): asks for the app; Chrome opens it
 * when installed, or Google Play when not. A browser that cannot (some apps' own browsers) is sent to Google Play
 * after a moment, unless the app has opened and the page is hidden.
 */
export default function AndroidOpenApp() {
  useEffect(() => {
    const ask = window.setTimeout(() => { window.location.href = ANDROID_OPEN_APP_URL; }, 300);
    const fallback = window.setTimeout(() => {
      if (!document.hidden) window.location.replace(PLAY_STORE_URL);
    }, 2500);
    const left = () => { if (document.hidden) window.clearTimeout(fallback); };
    document.addEventListener("visibilitychange", left);
    return () => {
      window.clearTimeout(ask);
      window.clearTimeout(fallback);
      document.removeEventListener("visibilitychange", left);
    };
  }, []);
  return null;
}
