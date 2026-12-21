import type { Metadata } from "next";
import { headers } from "next/headers";
import { userAgent } from "next/server";
import StoreBadges from "@/components/landing/StoreBadges";
import { ANDROID_OPEN_APP_URL } from "@/lib/landing-links";
import { storeFor } from "@/lib/store-for-device";
import AndroidOpenApp from "./android-open-app";
import IpadToAppStore from "./ipad-to-app-store";
import "../../styles/landing.css";

export const metadata: Metadata = {
  title: "Get the Wheelers app",
  description: "Ride and drive with Wheelers. Download the app on the App Store or Google Play.",
  alternates: { canonical: "/download" },
  openGraph: {
    title: "Get the Wheelers app",
    description: "Ride and drive with Wheelers. Download the app on the App Store or Google Play.",
    url: "/download",
  },
};

/**
 * wheelersng.com/download (Timi, 10 Dec 2026): each phone to its own store. An Android phone opens the Wheelers app
 * when it is installed, else Google Play (21 Dec 2026: the link in the drivers' texts). An iPhone gets the App Store
 * button and is asked to open the App Store app at once (iOS lets a page open the store only that way or by a tap; a
 * redirect to the web App Store ended on a blank page inside WhatsApp); the store shows Open when it is installed.
 * Anyone else sees both buttons.
 */
export default async function DownloadPage() {
  const { os } = userAgent({ headers: await headers() });
  const store = storeFor(os);
  const iphone = store === "app-store";

  if (store === "play-store") {
    return (
      <main className="wh wh-download">
        <AndroidOpenApp />
        <h1>Opening Wheelers</h1>
        <a className="wh-download-open" href={ANDROID_OPEN_APP_URL}>Open Wheelers</a>
        <StoreBadges sameTab only="play-store" />
      </main>
    );
  }

  return (
    <main className="wh wh-download">
      <IpadToAppStore iphone={iphone} />
      <h1>Get the Wheelers app</h1>
      <StoreBadges sameTab only={iphone ? "app-store" : undefined} />
    </main>
  );
}
